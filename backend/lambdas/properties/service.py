"""
Business logic layer for property listings.
Orchestrates repository calls, model validation, S3 operations, and filter logic.
"""
from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Optional

from ulid import ULID

from repository import PropertyRepository
from shared.constants import PropertyStatus, DEFAULT_PAGE_SIZE
from shared.dynamodb import ok_list, ok, to_decimal, gsi1, gsi2, gsi3, gsi4
from shared.exceptions import NotFoundError, ValidationError
from shared.models import PropertyCreate, PropertyUpdate, Property
from shared.s3 import (
    image_key, video_key, document_key, image_cdn_url, video_cdn_url,
    presigned_put, presigned_get, delete_object, list_objects,
    UPLOAD_EXPIRES, VIDEO_UPLOAD_EXPIRES, DOWNLOAD_EXPIRES,
)
from shared.middleware import logger


class PropertyService:

    def __init__(self):
        self._repo = PropertyRepository()

    # ── Public browse & search ────────────────────────────────────────────────

    def list_properties(
        self,
        *,
        state_code: Optional[str] = None,
        city_slug: Optional[str] = None,
        property_type: Optional[str] = None,
        bank_slug: Optional[str] = None,
        min_price: Optional[int] = None,
        max_price: Optional[int] = None,
        auction_date_from: Optional[str] = None,
        auction_date_to: Optional[str] = None,
        buying_timeline: Optional[str] = None,
        auction_mode: Optional[str] = None,
        page_token: Optional[str] = None,
        limit: int = DEFAULT_PAGE_SIZE,
        sort_by: str = "auction_date",
    ) -> dict:
        """
        Multi-strategy query:
        - If state_code provided → GSI1 (state/city)
        - If property_type provided → GSI3 (type)
        - If bank_slug provided → GSI2 (bank)
        - Default → GSI4 (all active listings by date)
        Price filtering and buying_timeline are applied as in-memory post-filters
        (DynamoDB doesn't support range filters on non-key attributes without a FilterExpression).
        """
        # Translate buying_timeline → auction_date_from/to
        if buying_timeline and not (auction_date_from or auction_date_to):
            auction_date_from, auction_date_to = self._timeline_to_dates(buying_timeline)

        # Choose query strategy
        if state_code:
            items, last_key = self._repo.query_by_state_city(
                state_code, city_slug, limit=limit * 2, page_token=page_token
            )
        elif property_type:
            items, last_key = self._repo.query_by_type(
                property_type, limit=limit * 2, page_token=page_token
            )
        elif bank_slug:
            items, last_key = self._repo.query_by_bank(
                bank_slug, limit=limit * 2, page_token=page_token
            )
        else:
            items, last_key = self._repo.query_by_status(
                PropertyStatus.ACTIVE.value,
                limit=limit * 2,
                page_token=page_token,
                auction_date_from=auction_date_from,
                auction_date_to=auction_date_to,
            )

        # Post-filter: only active listings (GSI1/2/3 include all statuses)
        items = [i for i in items if i.get("status") == PropertyStatus.ACTIVE.value]

        # Post-filter: auction date range (GSI1/2/3 don't filter by date in the key condition)
        if auction_date_from:
            items = [i for i in items if i.get("auction_date", "") >= auction_date_from]
        if auction_date_to:
            items = [i for i in items if i.get("auction_date", "") <= auction_date_to]

        # Post-filter: price range
        if min_price is not None:
            items = [i for i in items if i.get("reserve_price", 0) >= min_price]
        if max_price is not None:
            items = [i for i in items if i.get("reserve_price", 0) <= max_price]

        # Post-filter: auction mode
        if auction_mode:
            items = [i for i in items if i.get("auction_mode") == auction_mode]

        # In-memory sort (DynamoDB GSI ordering only guarantees auction_date via GSI4)
        if sort_by == "price_asc":
            items.sort(key=lambda i: float(i.get("reserve_price") or 0))
        elif sort_by == "price_desc":
            items.sort(key=lambda i: float(i.get("reserve_price") or 0), reverse=True)
        elif sort_by == "newest":
            items.sort(key=lambda i: i.get("created_at", ""), reverse=True)
        else:
            # auction_date ascending (default; GSI4 already sorted, but normalise for other GSIs)
            items.sort(key=lambda i: i.get("auction_date", ""))

        # Trim to requested page size
        items = items[:limit]

        return ok_list(items, last_key)

    def get_property(self, property_id: str) -> dict:
        prop = self._repo.get(property_id)
        # Increment view count asynchronously (fire-and-forget, errors ignored)
        try:
            self._repo.increment_view_count(property_id)
        except Exception:
            pass
        return prop

    # ── Images ────────────────────────────────────────────────────────────────

    def list_images(self, property_id: str) -> list[str]:
        self._repo.get(property_id)  # raises 404 if not found
        prop = self._repo.get(property_id)
        return prop.get("images", [])

    def generate_image_upload_url(
        self, property_id: str, filename: str, content_type: str
    ) -> dict:
        self._repo.get(property_id)
        safe_name = re.sub(r"[^a-zA-Z0-9._\-]", "_", filename)
        key = image_key(property_id, safe_name)
        url = presigned_put(key, content_type)
        cdn_url = image_cdn_url(key)
        # Append to images list in DynamoDB
        from shared.dynamodb import get_table, pk_property, sk_metadata
        from boto3.dynamodb.conditions import Attr
        get_table().update_item(
            Key={"PK": pk_property(property_id), "SK": sk_metadata()},
            UpdateExpression="SET images = list_append(if_not_exists(images, :empty), :new_img)",
            ExpressionAttributeValues={":new_img": [cdn_url], ":empty": []},
        )
        return {"upload_url": url, "object_key": key, "cdn_url": cdn_url, "expires_in": UPLOAD_EXPIRES}

    def delete_image(self, property_id: str, encoded_key: str) -> None:
        import base64
        key = base64.urlsafe_b64decode(encoded_key + "==").decode()
        delete_object(key)
        cdn_url = image_cdn_url(key)
        prop = self._repo.get(property_id)
        images = [img for img in prop.get("images", []) if img != cdn_url]
        self._repo.update(property_id, {"images": images})

    # ── Videos ────────────────────────────────────────────────────────────────

    def list_videos(self, property_id: str) -> list[str]:
        prop = self._repo.get(property_id)
        return prop.get("videos", [])

    def generate_video_upload_url(
        self, property_id: str, filename: str, content_type: str
    ) -> dict:
        self._repo.get(property_id)
        safe_name = re.sub(r"[^a-zA-Z0-9._\-]", "_", filename)
        key = video_key(property_id, safe_name)
        url = presigned_put(key, content_type, expires=VIDEO_UPLOAD_EXPIRES)
        cdn_url = video_cdn_url(key)
        from shared.dynamodb import get_table, pk_property, sk_metadata
        get_table().update_item(
            Key={"PK": pk_property(property_id), "SK": sk_metadata()},
            UpdateExpression="SET videos = list_append(if_not_exists(videos, :empty), :new_vid)",
            ExpressionAttributeValues={":new_vid": [cdn_url], ":empty": []},
        )
        return {"upload_url": url, "object_key": key, "cdn_url": cdn_url, "expires_in": VIDEO_UPLOAD_EXPIRES}

    def delete_video(self, property_id: str, encoded_key: str) -> None:
        import base64
        key = base64.urlsafe_b64decode(encoded_key + "==").decode()
        delete_object(key)
        cdn_url = video_cdn_url(key)
        prop = self._repo.get(property_id)
        videos = [v for v in prop.get("videos", []) if v != cdn_url]
        self._repo.update(property_id, {"videos": videos})

    # ── Documents ─────────────────────────────────────────────────────────────

    def list_documents(self, property_id: str) -> list[dict]:
        prop = self._repo.get(property_id)
        docs = prop.get("documents", [])
        return [
            {
                **doc,
                "download_url": presigned_get(doc["key"], download_filename=doc.get("name")),
                "expires_in": DOWNLOAD_EXPIRES,
            }
            for doc in docs
        ]

    def generate_document_upload_url(
        self, property_id: str, filename: str, doc_type: str
    ) -> dict:
        self._repo.get(property_id)
        safe_name = re.sub(r"[^a-zA-Z0-9._\-]", "_", filename)
        key = document_key(property_id, safe_name)
        url = presigned_put(key, "application/pdf")
        doc_entry = {
            "key": key,
            "name": filename,
            "doc_type": doc_type,
            "uploaded_at": self._now(),
        }
        from shared.dynamodb import get_table, pk_property, sk_metadata
        get_table().update_item(
            Key={"PK": pk_property(property_id), "SK": sk_metadata()},
            UpdateExpression="SET documents = list_append(if_not_exists(documents, :empty), :new_doc)",
            ExpressionAttributeValues={":new_doc": [doc_entry], ":empty": []},
        )
        return {"upload_url": url, "object_key": key, "expires_in": UPLOAD_EXPIRES}

    def delete_document(self, property_id: str, doc_key: str) -> None:
        delete_object(doc_key)
        prop = self._repo.get(property_id)
        docs = [d for d in prop.get("documents", []) if d.get("key") != doc_key]
        self._repo.update(property_id, {"documents": docs})

    # ── Admin CRUD ────────────────────────────────────────────────────────────

    def create_property(self, data: dict, created_by: str) -> dict:
        try:
            validated = PropertyCreate(**data)
        except Exception as exc:
            raise ValidationError(f"Invalid property data: {exc}")

        property_id = str(ULID())
        now = self._now()
        auction_date_str = str(validated.auction_date)

        item = {
            "PK": f"PROPERTY#{property_id}",
            "SK": "METADATA",
            "entity_type": "PROPERTY",
            "property_id": property_id,
            "status": PropertyStatus.ACTIVE.value,
            "images": [],
            "videos": [],
            "documents": [],
            "view_count": 0,
            "created_by_admin_id": created_by,
            "created_at": now,
            "updated_at": now,
            **validated.model_dump(mode="json"),
            # GSI keys — use .value to avoid Python 3.12 str-enum repr bug
            **gsi1(validated.state_code, validated.city_slug, property_id),
            **gsi2(validated.bank_slug, auction_date_str, property_id),
            **gsi3(validated.property_type, PropertyStatus.ACTIVE.value, auction_date_str, property_id),
            **gsi4(PropertyStatus.ACTIVE.value, auction_date_str, property_id),
        }

        # Convert numeric fields to Decimal for DynamoDB
        for field in ("reserve_price", "emd_amount", "market_price", "expected_monthly_rent", "area_sqft"):
            if item.get(field) is not None:
                item[field] = to_decimal(item[field])

        self._repo.put(item)
        logger.info("Property created", property_id=property_id)
        return self._repo.get(property_id)

    def update_property(self, property_id: str, data: dict) -> dict:
        try:
            validated = PropertyUpdate(**data)
        except Exception as exc:
            raise ValidationError(f"Invalid update data: {exc}")

        updates = {k: v for k, v in validated.model_dump(mode="json").items() if v is not None}
        updates["updated_at"] = self._now()

        # Re-compute GSI keys if key fields changed
        prop = self._repo.get(property_id)
        state_code   = updates.get("state_code", prop.get("state_code"))
        city_slug    = updates.get("city_slug",  prop.get("city_slug"))
        bank_slug    = updates.get("bank_slug",  prop.get("bank_slug"))
        auction_date = str(updates.get("auction_date", prop.get("auction_date", "")))
        status       = prop.get("status", PropertyStatus.ACTIVE.value)
        prop_type    = updates.get("property_type", prop.get("property_type"))

        updates.update(gsi1(state_code, city_slug, property_id))
        updates.update(gsi2(bank_slug, auction_date, property_id))
        updates.update(gsi3(prop_type, status, auction_date, property_id))
        updates.update(gsi4(status, auction_date, property_id))

        # Convert numeric fields to Decimal for DynamoDB (floats not supported)
        for field in ("reserve_price", "emd_amount", "market_price", "expected_monthly_rent",
                      "area_sqft", "floor", "property_age_years", "latitude", "longitude"):
            if updates.get(field) is not None:
                updates[field] = to_decimal(updates[field])

        return self._repo.update(property_id, updates)

    def update_status(self, property_id: str, new_status: str) -> dict:
        if new_status not in PropertyStatus.__members__.values():
            raise ValidationError(f"Invalid status '{new_status}'")
        prop = self._repo.get(property_id)
        auction_date = str(prop.get("auction_date", ""))
        updates = {
            "status": new_status,
            "updated_at": self._now(),
            **gsi3(prop.get("property_type"), new_status, auction_date, property_id),
            **gsi4(new_status, auction_date, property_id),
        }
        return self._repo.update(property_id, updates)

    def delete_property(self, property_id: str) -> None:
        self._repo.get(property_id)  # 404 if not exists
        self._repo.delete(property_id)
        logger.info("Property deleted", property_id=property_id)

    # ── Meta ──────────────────────────────────────────────────────────────────

    def list_banks(self) -> list[dict]:
        return self._repo.get_distinct_banks()

    def list_cities(self) -> list[dict]:
        return self._repo.get_distinct_cities()

    def list_property_types(self) -> list[dict]:
        from shared.constants import PropertyType
        return [{"type": t.value} for t in PropertyType]

    # ── Helpers ───────────────────────────────────────────────────────────────

    @staticmethod
    def _now() -> str:
        from datetime import datetime, timezone
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _timeline_to_dates(timeline: str) -> tuple[str, str]:
        today = date.today()
        if timeline == "immediate":
            return str(today), str(today + timedelta(days=30))
        elif timeline == "near_term":
            return str(today + timedelta(days=1)), str(today + timedelta(days=90))
        elif timeline == "planning":
            return str(today + timedelta(days=1)), str(today + timedelta(days=180))
        return None, None
