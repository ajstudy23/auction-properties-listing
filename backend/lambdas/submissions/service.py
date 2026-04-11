from __future__ import annotations

import base64
import re
from ulid import ULID

from repository import SubmissionRepository
from shared.constants import SubmissionStatus, FeatureFlag
from shared.dynamodb import ok_list, pk_user, sk_submission, gsi8, get_table
from shared.exceptions import ValidationError, ForbiddenError, FeatureDisabledError
from shared.feature_flags import get_flag
from shared.middleware import logger
from shared.s3 import presigned_put, delete_object, image_cdn_url, video_cdn_url, UPLOAD_EXPIRES, VIDEO_UPLOAD_EXPIRES


class SubmissionService:

    def __init__(self):
        self._repo = SubmissionRepository()

    def create(self, broker_id: str, data: dict) -> dict:
        if not get_flag(FeatureFlag.BROKER_SUBMISSIONS):
            raise FeatureDisabledError(FeatureFlag.BROKER_SUBMISSIONS)

        if not data:
            raise ValidationError("Submission data is required.")

        submission_id = str(ULID())
        now = self._now()

        item = {
            "PK": pk_user(broker_id),
            "SK": sk_submission(submission_id),
            "entity_type": "BROKER_SUBMISSION",
            "submission_id": submission_id,
            "broker_id": broker_id,
            "raw_property_data": data,
            "status": SubmissionStatus.PENDING,
            "admin_notes": None,
            "linked_property_id": None,
            "created_at": now,
            "updated_at": now,
            **gsi8(SubmissionStatus.PENDING, now, submission_id),
        }

        self._repo.put(item)
        logger.info("Submission created", submission_id=submission_id, broker_id=broker_id)
        return self._repo.get(broker_id, submission_id)

    def get_own(self, broker_id: str, submission_id: str) -> dict:
        sub = self._repo.get(broker_id, submission_id)
        # Ownership enforced implicitly by PK=USER#<broker_id>
        # If the item doesn't exist under this broker's PK → 404 (correct behaviour)
        return sub

    def list_own(self, broker_id: str, page_token: str | None, limit: int) -> dict:
        items, last_key = self._repo.list_own(broker_id, limit=limit, page_token=page_token)
        return ok_list(items, last_key)

    def update(self, broker_id: str, submission_id: str, data: dict) -> dict:
        sub = self._repo.get(broker_id, submission_id)
        if sub["status"] != SubmissionStatus.PENDING:
            raise ForbiddenError(
                f"Cannot edit a submission with status '{sub['status']}'. "
                "Only pending submissions can be updated."
            )
        updates = {
            "raw_property_data": data,
            "updated_at": self._now(),
        }
        return self._repo.update(broker_id, submission_id, updates)

    # ── Media upload for submissions ──────────────────────────────────────────

    def generate_image_upload_url(
        self, broker_id: str, submission_id: str, filename: str, content_type: str
    ) -> dict:
        self._repo.get(broker_id, submission_id)  # ownership check / 404
        safe_name = re.sub(r"[^a-zA-Z0-9._\-]", "_", filename)
        key = f"submissions/{submission_id}/images/{safe_name}"
        url = presigned_put(key, content_type)
        cdn_url = image_cdn_url(key)
        get_table().update_item(
            Key={"PK": pk_user(broker_id), "SK": sk_submission(submission_id)},
            UpdateExpression="SET images = list_append(if_not_exists(images, :empty), :new_img)",
            ExpressionAttributeValues={":new_img": [cdn_url], ":empty": []},
        )
        return {"upload_url": url, "object_key": key, "cdn_url": cdn_url, "expires_in": UPLOAD_EXPIRES}

    def delete_submission_image(self, broker_id: str, submission_id: str, encoded_key: str) -> None:
        key = base64.urlsafe_b64decode(encoded_key + "==").decode()
        delete_object(key)
        cdn_url = image_cdn_url(key)
        sub = self._repo.get(broker_id, submission_id)
        images = [img for img in sub.get("images", []) if img != cdn_url]
        get_table().update_item(
            Key={"PK": pk_user(broker_id), "SK": sk_submission(submission_id)},
            UpdateExpression="SET images = :imgs",
            ExpressionAttributeValues={":imgs": images},
        )

    def generate_video_upload_url(
        self, broker_id: str, submission_id: str, filename: str, content_type: str
    ) -> dict:
        self._repo.get(broker_id, submission_id)
        safe_name = re.sub(r"[^a-zA-Z0-9._\-]", "_", filename)
        key = f"submissions/{submission_id}/videos/{safe_name}"
        url = presigned_put(key, content_type, expires=VIDEO_UPLOAD_EXPIRES)
        cdn_url = video_cdn_url(key)
        get_table().update_item(
            Key={"PK": pk_user(broker_id), "SK": sk_submission(submission_id)},
            UpdateExpression="SET videos = list_append(if_not_exists(videos, :empty), :new_vid)",
            ExpressionAttributeValues={":new_vid": [cdn_url], ":empty": []},
        )
        return {"upload_url": url, "object_key": key, "cdn_url": cdn_url, "expires_in": VIDEO_UPLOAD_EXPIRES}

    def delete_submission_video(self, broker_id: str, submission_id: str, encoded_key: str) -> None:
        key = base64.urlsafe_b64decode(encoded_key + "==").decode()
        delete_object(key)
        cdn_url = video_cdn_url(key)
        sub = self._repo.get(broker_id, submission_id)
        videos = [v for v in sub.get("videos", []) if v != cdn_url]
        get_table().update_item(
            Key={"PK": pk_user(broker_id), "SK": sk_submission(submission_id)},
            UpdateExpression="SET videos = :vids",
            ExpressionAttributeValues={":vids": videos},
        )

    def generate_document_upload_url(
        self, broker_id: str, submission_id: str, filename: str, doc_type: str
    ) -> dict:
        self._repo.get(broker_id, submission_id)
        safe_name = re.sub(r"[^a-zA-Z0-9._\-]", "_", filename)
        key = f"submissions/{submission_id}/documents/{safe_name}"
        url = presigned_put(key, "application/pdf")
        doc_entry = {
            "key": key,
            "name": filename,
            "doc_type": doc_type,
            "uploaded_at": self._now(),
        }
        get_table().update_item(
            Key={"PK": pk_user(broker_id), "SK": sk_submission(submission_id)},
            UpdateExpression="SET documents = list_append(if_not_exists(documents, :empty), :new_doc)",
            ExpressionAttributeValues={":new_doc": [doc_entry], ":empty": []},
        )
        return {"upload_url": url, "object_key": key, "expires_in": UPLOAD_EXPIRES}

    def delete_submission_document(self, broker_id: str, submission_id: str, encoded_key: str) -> None:
        key = base64.urlsafe_b64decode(encoded_key + "==").decode()
        delete_object(key)
        sub = self._repo.get(broker_id, submission_id)
        documents = [d for d in sub.get("documents", []) if d.get("key") != key]
        get_table().update_item(
            Key={"PK": pk_user(broker_id), "SK": sk_submission(submission_id)},
            UpdateExpression="SET documents = :docs",
            ExpressionAttributeValues={":docs": documents},
        )

    def withdraw(self, broker_id: str, submission_id: str) -> None:
        sub = self._repo.get(broker_id, submission_id)
        if sub["status"] not in (SubmissionStatus.PENDING, SubmissionStatus.DRAFT):
            raise ForbiddenError(
                f"Cannot withdraw a submission with status '{sub['status']}'."
            )
        self._repo.delete(broker_id, submission_id)
        logger.info("Submission withdrawn", submission_id=submission_id)

    def list_all_by_status(self, status: str, page_token: str | None, limit: int) -> dict:
        """Admin only."""
        items, last_key = self._repo.list_by_status(status, limit=limit, page_token=page_token)
        return ok_list(items, last_key)

    def get_any(self, submission_id: str) -> dict:
        """Admin lookup — scans GSI8 to find submission without knowing broker_id."""
        for status in (SubmissionStatus.PENDING, SubmissionStatus.APPROVED, SubmissionStatus.REJECTED):
            items, _ = self._repo.list_by_status(status, limit=200)
            for item in items:
                if item.get("submission_id") == submission_id:
                    return item
        from shared.exceptions import NotFoundError
        raise NotFoundError(f"Submission '{submission_id}' not found.")

    @staticmethod
    def _now() -> str:
        from datetime import datetime, timezone
        return datetime.now(timezone.utc).isoformat()
