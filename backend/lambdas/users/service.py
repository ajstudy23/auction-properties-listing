from __future__ import annotations

import boto3
from ulid import ULID

from repository import UserRepository
from shared.constants import Role, FeatureFlag, TABLE_NAME
from shared.dynamodb import ok_list, gsi5, gsi9_active, pk_user, pk_property, sk_metadata, sk_alert, deserialize
from shared.exceptions import ValidationError, NotFoundError, ForbiddenError
from shared.feature_flags import get_flag
from shared.models import UserProfileUpdate, AlertCreate
from shared.middleware import logger

_dynamodb = boto3.resource("dynamodb")

_MAX_ALERTS = 5


class UserService:

    def __init__(self):
        self._repo = UserRepository()

    # ── Profile ───────────────────────────────────────────────────────────────

    def get_user(self, user_id: str) -> dict:
        return self._repo.get(user_id)

    def update_user(self, user_id: str, data: dict) -> dict:
        try:
            validated = UserProfileUpdate(**data)
        except Exception as exc:
            raise ValidationError(f"Invalid profile data: {exc}")

        updates = {k: v for k, v in validated.model_dump().items() if v is not None}
        updates["updated_at"] = self._now()
        return self._repo.update(user_id, updates)

    def change_role(self, user_id: str, new_role: str) -> dict:
        try:
            role = Role(new_role)
        except ValueError:
            raise ValidationError(f"Invalid role '{new_role}'. Valid roles: {[r.value for r in Role]}")

        # Prevent self-promotion to SUPER_ADMIN from API (must be done directly in Cognito)
        if role == Role.SUPER_ADMIN:
            raise ForbiddenError("SUPER_ADMIN role cannot be assigned via the API.")

        updates = {"role": role.value, "updated_at": self._now()}
        return self._repo.update(user_id, updates)

    def set_active(self, user_id: str, is_active: bool) -> dict:
        return self._repo.update(user_id, {"is_active": is_active, "updated_at": self._now()})

    def list_users(
        self,
        role: str | None = None,
        page_token: str | None = None,
        limit: int = 50,
    ) -> dict:
        items, last_key = self._repo.scan_all(role=role, limit=limit, page_token=page_token)
        return ok_list(items, last_key)

    # ── Saved properties ──────────────────────────────────────────────────────

    def list_saved(self, user_id: str, page_token: str | None, limit: int) -> dict:
        items, last_key = self._repo.get_saved(user_id, limit=limit, page_token=page_token)
        # Enrich with full property data
        if items:
            property_ids = [i["property_id"] for i in items if i.get("property_id")]
            if property_ids:
                props = self._batch_get_properties(property_ids)
                enriched = []
                for item in items:
                    pid = item.get("property_id")
                    prop = props.get(pid) if pid else None
                    if prop:
                        enriched.append({**prop, "saved_at": item.get("saved_at")})
                    # Skip saved records whose property has been deleted
                if enriched:
                    items = enriched
        return ok_list(items, last_key)

    def _batch_get_properties(self, property_ids: list[str]) -> dict[str, dict]:
        result: dict[str, dict] = {}
        for i in range(0, len(property_ids), 100):
            chunk = property_ids[i:i + 100]
            keys = [{"PK": pk_property(pid), "SK": sk_metadata()} for pid in chunk]
            try:
                resp = _dynamodb.batch_get_item(
                    RequestItems={TABLE_NAME: {"Keys": keys}}
                )
                for item in resp.get("Responses", {}).get(TABLE_NAME, []):
                    d = deserialize(item)
                    if d.get("property_id"):
                        result[d["property_id"]] = d
            except Exception as exc:
                logger.warning("Failed to batch-fetch properties", error=str(exc))
        return result

    def save_property(self, user_id: str, property_id: str) -> dict:
        now = self._now()
        self._repo.save_property(user_id, property_id, saved_at=now)
        return {"property_id": property_id, "saved_at": now}

    def unsave_property(self, user_id: str, property_id: str) -> None:
        self._repo.unsave_property(user_id, property_id)

    # ── Enquiry history (read-only — writes are in enquiries Lambda) ──────────

    def list_my_enquiries(self, user_id: str, page_token: str | None, limit: int) -> dict:
        items, last_key = self._repo.list_enquiries(user_id, limit=limit, page_token=page_token)
        return ok_list(items, last_key)

    # ── Search alerts ─────────────────────────────────────────────────────────

    def list_alerts(self, user_id: str) -> list[dict]:
        return self._repo.list_alerts(user_id)

    def create_alert(self, user_id: str, data: dict) -> dict:
        # Check feature flag
        if not get_flag(FeatureFlag.ALERTS):
            from shared.exceptions import FeatureDisabledError
            raise FeatureDisabledError(FeatureFlag.ALERTS)

        # Enforce max alerts per user
        existing = self._repo.list_alerts(user_id)
        if len(existing) >= _MAX_ALERTS:
            raise ValidationError(f"Maximum {_MAX_ALERTS} search alerts allowed per account.")

        try:
            validated = AlertCreate(**data)
        except Exception as exc:
            raise ValidationError(f"Invalid alert data: {exc}")

        alert_id = str(ULID())
        now = self._now()
        item = {
            "PK": pk_user(user_id),
            "SK": sk_alert(alert_id),
            "entity_type": "SEARCH_ALERT",
            "alert_id": alert_id,
            "user_id": user_id,
            "created_at": now,
            "updated_at": now,
            **validated.model_dump(),
            **(gsi9_active(now, alert_id) if validated.is_active else {}),
        }
        self._repo.put_alert(item)
        logger.info("Alert created", alert_id=alert_id, user_id=user_id)
        return self._repo.get_alert(user_id, alert_id)

    def update_alert(self, user_id: str, alert_id: str, data: dict) -> dict:
        # Verify ownership
        self._repo.get_alert(user_id, alert_id)

        allowed = {"name", "is_active", "frequency", "filters"}
        updates = {k: v for k, v in data.items() if k in allowed}
        updates["updated_at"] = self._now()

        # Re-compute GSI9 key based on is_active
        is_active = data.get("is_active")
        if is_active is True:
            updates.update(gsi9_active(updates["updated_at"], alert_id))
        elif is_active is False:
            updates["GSI9PK"] = None
            updates["GSI9SK"] = None

        existing = self._repo.get_alert(user_id, alert_id)
        full = {**existing, **updates}
        full["PK"] = pk_user(user_id)
        full["SK"] = sk_alert(alert_id)
        self._repo.put_alert(full)
        return self._repo.get_alert(user_id, alert_id)

    def delete_alert(self, user_id: str, alert_id: str) -> None:
        self._repo.get_alert(user_id, alert_id)  # 404 check
        self._repo.delete_alert(user_id, alert_id)

    # ── Helpers ───────────────────────────────────────────────────────────────

    @staticmethod
    def _now() -> str:
        from datetime import datetime, timezone
        return datetime.now(timezone.utc).isoformat()
