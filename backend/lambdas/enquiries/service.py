from __future__ import annotations

import boto3
from ulid import ULID

from repository import EnquiryRepository
from shared.constants import EnquiryStatus, TABLE_NAME
from shared.dynamodb import ok_list, pk_user, sk_enquiry, gsi6, gsi7
from shared.exceptions import ValidationError, NotFoundError
from shared.models import EnquiryCreate, EnquiryStatusUpdate
from shared.ses import send_enquiry_confirmation, notify_admin_new_enquiry
from shared.middleware import logger

_dynamodb = boto3.resource("dynamodb")


class EnquiryService:

    def __init__(self):
        self._repo = EnquiryRepository()

    def create(self, user_id: str, data: dict) -> dict:
        try:
            validated = EnquiryCreate(**data)
        except Exception as exc:
            raise ValidationError(f"Invalid enquiry data: {exc}")

        # Fetch property title for email notifications
        property_title = self._get_property_title(validated.property_id)

        enquiry_id = str(ULID())
        now = self._now()

        item = {
            "PK": pk_user(user_id),
            "SK": sk_enquiry(enquiry_id),
            "entity_type": "ENQUIRY",
            "enquiry_id": enquiry_id,
            "user_id": user_id,
            "property_id": validated.property_id,
            "message": validated.message,
            "status": EnquiryStatus.NEW,
            "admin_notes": None,
            "created_at": now,
            "updated_at": now,
            **gsi6(validated.property_id, now, enquiry_id),
            **gsi7(EnquiryStatus.NEW, now, enquiry_id),
        }

        self._repo.put(item)
        logger.info("Enquiry created", enquiry_id=enquiry_id, property_id=validated.property_id)

        # Send confirmation email to buyer and notify admin (best-effort)
        try:
            user = self._get_user(user_id)
            send_enquiry_confirmation(
                user_email=user.get("email", ""),
                user_name=user.get("full_name", ""),
                property_title=property_title,
            )
            notify_admin_new_enquiry(
                enquiry_id=enquiry_id,
                property_title=property_title,
                user_email=user.get("email", ""),
                message=validated.message,
            )
        except Exception as exc:
            logger.warning("Failed to send enquiry emails", error=str(exc))

        return self._repo.get(user_id, enquiry_id)

    def get(self, enquiry_id: str) -> dict:
        return self._repo.get_by_id(enquiry_id)

    def update_status(self, enquiry_id: str, data: dict) -> dict:
        try:
            validated = EnquiryStatusUpdate(**data)
        except Exception as exc:
            raise ValidationError(f"Invalid status update: {exc}")

        enquiry = self._repo.get_by_id(enquiry_id)
        now = self._now()

        return self._repo.update_status(
            user_id=enquiry["user_id"],
            enquiry_id=enquiry_id,
            new_status=validated.status,
            admin_notes=validated.admin_notes,
            old_status=enquiry["status"],
            updated_at=now,
        )

    def send_reply(self, enquiry_id: str, message: str, admin_id: str) -> dict:
        enquiry = self._repo.get_by_id(enquiry_id)
        now = self._now()

        # Update status to "responded"
        updated = self._repo.update_status(
            user_id=enquiry["user_id"],
            enquiry_id=enquiry_id,
            new_status=EnquiryStatus.RESPONDED,
            admin_notes=message,
            old_status=enquiry["status"],
            updated_at=now,
        )

        # Send reply email to buyer
        try:
            from shared.ses import send_email
            user = self._get_user(enquiry["user_id"])
            property_title = self._get_property_title(enquiry["property_id"])
            send_email(
                to=user.get("email", ""),
                subject=f"Re: Your enquiry about '{property_title}'",
                html_body=f"""
                <p>Hi {user.get('full_name', 'there')},</p>
                <p>Our team has responded to your enquiry about <strong>{property_title}</strong>:</p>
                <blockquote>{message}</blockquote>
                <p>— Auction Properties Team</p>
                """,
            )
        except Exception as exc:
            logger.warning("Failed to send reply email", error=str(exc))

        logger.info("Reply sent", enquiry_id=enquiry_id, admin_id=admin_id)
        return updated

    def list_by_property(self, property_id: str, page_token: str | None, limit: int) -> dict:
        items, last_key = self._repo.list_by_property(property_id, limit=limit, page_token=page_token)
        return ok_list(items, last_key)

    def list_by_status(self, status: str, page_token: str | None, limit: int) -> dict:
        items, last_key = self._repo.list_by_status(status, limit=limit, page_token=page_token)
        return ok_list(items, last_key)

    # ── Helpers ───────────────────────────────────────────────────────────────

    def _get_property_title(self, property_id: str) -> str:
        try:
            table = _dynamodb.Table(TABLE_NAME)
            resp = table.get_item(
                Key={"PK": f"PROPERTY#{property_id}", "SK": "METADATA"},
                ProjectionExpression="title",
            )
            return resp.get("Item", {}).get("title", f"Property {property_id}")
        except Exception:
            return f"Property {property_id}"

    def _get_user(self, user_id: str) -> dict:
        try:
            table = _dynamodb.Table(TABLE_NAME)
            resp = table.get_item(
                Key={"PK": f"USER#{user_id}", "SK": "PROFILE"},
                ProjectionExpression="email, full_name",
            )
            return resp.get("Item", {})
        except Exception:
            return {}

    @staticmethod
    def _now() -> str:
        from datetime import datetime, timezone
        return datetime.now(timezone.utc).isoformat()
