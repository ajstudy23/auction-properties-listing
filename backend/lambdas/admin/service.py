from __future__ import annotations

import boto3
from ulid import ULID

from shared.constants import (
    TABLE_NAME, SubmissionStatus, PropertyStatus, EnquiryStatus,
    GSI_SUBMISSION_STATUS, GSI_ENQUIRY_STATUS, GSI_PROPERTY_ENQUIRIES, GSI_STATUS,
    COGNITO_USER_POOL_ID,
)
from shared.dynamodb import (
    get_table, ok_list, deserialize,
    pk_property, sk_metadata, pk_user, sk_submission, sk_log,
    gsi1, gsi2, gsi3, gsi4, gsi8,
    decode_page_token, to_decimal,
)
from shared.exceptions import ValidationError, NotFoundError
from shared.feature_flags import get_flag, invalidate_cache
from shared.models import PropertyCreate, FeatureFlagItem
from shared.ses import send_submission_status_email
from shared.middleware import logger

from boto3.dynamodb.conditions import Key

_dynamodb = boto3.resource("dynamodb")
_cognito  = boto3.client("cognito-idp")


class AdminService:

    def __init__(self):
        self._table = get_table()

    # ── Broker submission review ───────────────────────────────────────────────

    def list_submissions(
        self, status: str, page_token: str | None, limit: int
    ) -> dict:
        resp = self._table.query(
            IndexName=GSI_SUBMISSION_STATUS,
            KeyConditionExpression=Key("GSI8PK").eq(f"SUBMISSION_STATUS#{status}"),
            ScanIndexForward=False,
            Limit=limit,
            **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
        )
        return ok_list(
            [deserialize(i) for i in resp.get("Items", [])],
            resp.get("LastEvaluatedKey"),
        )

    def get_submission(self, submission_id: str) -> dict:
        """Find a submission by ID across all statuses (admin view)."""
        for status in (SubmissionStatus.PENDING, SubmissionStatus.APPROVED, SubmissionStatus.REJECTED):
            resp = self._table.query(
                IndexName=GSI_SUBMISSION_STATUS,
                KeyConditionExpression=Key("GSI8PK").eq(f"SUBMISSION_STATUS#{status}"),
                FilterExpression=boto3.dynamodb.conditions.Attr("submission_id").eq(submission_id),
                Limit=1,
            )
            if resp.get("Items"):
                return deserialize(resp["Items"][0])
        raise NotFoundError(f"Submission '{submission_id}' not found.")

    def approve_submission(self, submission_id: str, admin_id: str) -> dict:
        sub = self.get_submission(submission_id)
        if sub["status"] != SubmissionStatus.PENDING:
            raise ValidationError(f"Submission is already '{sub['status']}'.")

        # Get property data and unwrap double-nesting (old broker form wrapped data)
        property_data = sub.get("raw_property_data", {})
        if isinstance(property_data, dict) and "raw_property_data" in property_data:
            property_data = property_data["raw_property_data"]

        # Collect media uploaded directly to submission record
        images    = sub.get("images",    [])
        videos    = sub.get("videos",    [])
        documents = sub.get("documents", [])

        property_id = self._create_property_from_submission(
            property_data, admin_id, sub["broker_id"], images, videos, documents
        )

        # Update submission status
        now = self._now()
        updates = {
            "status": SubmissionStatus.APPROVED,
            "linked_property_id": property_id,
            "updated_at": now,
            **gsi8(SubmissionStatus.APPROVED, now, submission_id),
        }
        self._table.update_item(
            Key={"PK": pk_user(sub["broker_id"]), "SK": sk_submission(submission_id)},
            UpdateExpression="SET " + ", ".join(f"#{k} = :{k}" for k in updates),
            ExpressionAttributeNames={f"#{k}": k for k in updates},
            ExpressionAttributeValues={f":{k}": v for k, v in updates.items()},
        )

        # Notify broker
        title = property_data.get("title") or sub.get("raw_property_data", {}).get("title", "")
        self._notify_broker(sub["broker_id"], title, "approved", None)
        self._write_audit(admin_id, "APPROVE_SUBMISSION", "SUBMISSION", submission_id)
        logger.info("Submission approved", submission_id=submission_id, property_id=property_id)
        return {"submission_id": submission_id, "property_id": property_id}

    def reject_submission(self, submission_id: str, admin_notes: str, admin_id: str) -> dict:
        sub = self.get_submission(submission_id)
        if sub["status"] != SubmissionStatus.PENDING:
            raise ValidationError(f"Submission is already '{sub['status']}'.")

        now = self._now()
        updates = {
            "status": SubmissionStatus.REJECTED,
            "admin_notes": admin_notes,
            "updated_at": now,
            **gsi8(SubmissionStatus.REJECTED, now, submission_id),
        }
        self._table.update_item(
            Key={"PK": pk_user(sub["broker_id"]), "SK": sk_submission(submission_id)},
            UpdateExpression="SET " + ", ".join(f"#{k} = :{k}" for k in updates),
            ExpressionAttributeNames={f"#{k}": k for k in updates},
            ExpressionAttributeValues={f":{k}": v for k, v in updates.items()},
        )

        self._notify_broker(sub["broker_id"], sub.get("raw_property_data", {}).get("title", ""), "rejected", admin_notes)
        self._write_audit(admin_id, "REJECT_SUBMISSION", "SUBMISSION", submission_id)
        return {"submission_id": submission_id, "status": "rejected"}

    # ── Enquiry management ────────────────────────────────────────────────────

    def list_enquiries(
        self,
        status: str | None,
        property_id: str | None,
        page_token: str | None,
        limit: int,
    ) -> dict:
        if property_id:
            resp = self._table.query(
                IndexName=GSI_PROPERTY_ENQUIRIES,
                KeyConditionExpression=Key("GSI6PK").eq(f"PROPERTY#{property_id}"),
                ScanIndexForward=False,
                Limit=limit,
                **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
            )
        else:
            query_status = status or EnquiryStatus.NEW
            resp = self._table.query(
                IndexName=GSI_ENQUIRY_STATUS,
                KeyConditionExpression=Key("GSI7PK").eq(f"ENQUIRY_STATUS#{query_status}"),
                ScanIndexForward=False,
                Limit=limit,
                **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
            )
        items = [deserialize(i) for i in resp.get("Items", [])]

        # Enrich with user contact information
        user_ids = list({i["user_id"] for i in items if i.get("user_id")})
        if user_ids:
            user_map = self._batch_get_users(user_ids)
            for item in items:
                uid = item.get("user_id")
                if uid and uid in user_map:
                    u = user_map[uid]
                    item["user_name"]  = u.get("full_name") or u.get("name", "")
                    item["user_email"] = u.get("email", "")
                    item["user_phone"] = u.get("phone", "")

        return ok_list(items, resp.get("LastEvaluatedKey"))

    # ── Audit log ─────────────────────────────────────────────────────────────

    def list_audit_log(
        self,
        entity_type: str | None,
        entity_id: str | None,
        page_token: str | None,
        limit: int,
    ) -> dict:
        if not (entity_type and entity_id):
            raise ValidationError("entity_type and entity_id are required for audit log queries.")
        pk = f"AUDIT#{entity_type.upper()}#{entity_id}"
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq(pk),
            ScanIndexForward=False,
            Limit=limit,
            **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
        )
        return ok_list(
            [deserialize(i) for i in resp.get("Items", [])],
            resp.get("LastEvaluatedKey"),
        )

    # ── Feature flags ─────────────────────────────────────────────────────────

    def list_flags(self) -> list[dict]:
        resp = self._table.query(
            KeyConditionExpression=Key("PK").eq("CONFIG#FEATURE_FLAGS")
        )
        return [deserialize(i) for i in resp.get("Items", [])]

    def get_flag(self, flag_name: str) -> dict:
        is_enabled = get_flag(flag_name)
        return {"flag_name": flag_name, "is_enabled": is_enabled}

    def update_flag(self, flag_name: str, is_enabled: bool, updated_by: str) -> dict:
        now = self._now()
        self._table.put_item(Item={
            "PK": "CONFIG#FEATURE_FLAGS",
            "SK": f"FLAG#{flag_name}",
            "entity_type": "FEATURE_FLAG",
            "flag_name": flag_name,
            "is_enabled": is_enabled,
            "updated_by": updated_by,
            "updated_at": now,
        })
        invalidate_cache()
        self._write_audit(updated_by, "UPDATE_FLAG", "FEATURE_FLAG", flag_name)
        logger.info("Feature flag updated", flag=flag_name, is_enabled=is_enabled)
        return {"flag_name": flag_name, "is_enabled": is_enabled, "updated_at": now}

    # ── Dashboard stats ───────────────────────────────────────────────────────

    def get_stats(self) -> dict:
        """Basic stats from DynamoDB queries. Suitable for low-traffic dashboards."""
        active_resp = self._table.query(
            IndexName=GSI_STATUS,
            KeyConditionExpression=Key("GSI4PK").eq(f"STATUS#{PropertyStatus.ACTIVE}"),
            Select="COUNT",
        )
        pending_resp = self._table.query(
            IndexName=GSI_SUBMISSION_STATUS,
            KeyConditionExpression=Key("GSI8PK").eq(f"SUBMISSION_STATUS#{SubmissionStatus.PENDING}"),
            Select="COUNT",
        )
        new_enq_resp = self._table.query(
            IndexName=GSI_ENQUIRY_STATUS,
            KeyConditionExpression=Key("GSI7PK").eq(f"ENQUIRY_STATUS#{EnquiryStatus.NEW}"),
            Select="COUNT",
        )
        total_users = 0
        try:
            # list_users gives accurate counts; paginate until exhausted
            kwargs: dict = {"UserPoolId": COGNITO_USER_POOL_ID, "Limit": 60, "AttributesToGet": []}
            while True:
                resp = _cognito.list_users(**kwargs)
                total_users += len(resp.get("Users", []))
                token = resp.get("PaginationToken")
                if not token:
                    break
                kwargs["PaginationToken"] = token
        except Exception:
            pass
        return {
            "total_active_properties":   active_resp.get("Count", 0),
            "total_pending_submissions": pending_resp.get("Count", 0),
            "total_new_enquiries":       new_enq_resp.get("Count", 0),
            "total_users":               total_users,
        }

    # ── Private helpers ───────────────────────────────────────────────────────

    def _create_property_from_submission(
        self, data: dict, admin_id: str, broker_id: str,
        images: list | None = None,
        videos: list | None = None,
        documents: list | None = None,
    ) -> str:
        # Strip keys that are not part of PropertyCreate schema
        property_fields = {k: v for k, v in data.items()
                           if k not in ("images", "videos", "documents")}
        try:
            validated = PropertyCreate(**property_fields)
        except Exception as exc:
            raise ValidationError(f"Submission data is invalid: {exc}")

        property_id = str(ULID())
        now = self._now()
        auction_date_str = str(validated.auction_date)

        item = {
            "PK": pk_property(property_id),
            "SK": sk_metadata(),
            "entity_type": "PROPERTY",
            "property_id": property_id,
            "status": PropertyStatus.ACTIVE,
            "images": images or [],
            "videos": videos or [],
            "documents": documents or [],
            "view_count": 0,
            "created_by_admin_id": admin_id,
            "submitted_by_broker_id": broker_id,
            "created_at": now,
            "updated_at": now,
            **validated.model_dump(mode="json"),  # mode="json" converts date → ISO string
            **gsi1(validated.state_code, validated.city_slug, property_id),
            **gsi2(validated.bank_slug, auction_date_str, property_id),
            **gsi3(validated.property_type, PropertyStatus.ACTIVE, auction_date_str, property_id),
            **gsi4(PropertyStatus.ACTIVE, auction_date_str, property_id),
        }

        for field in ("reserve_price", "emd_amount", "market_price", "expected_monthly_rent", "area_sqft"):
            if item.get(field) is not None:
                item[field] = to_decimal(item[field])

        self._table.put_item(Item=item)
        return property_id

    def _batch_get_users(self, user_ids: list[str]) -> dict[str, dict]:
        """Batch-fetch user profiles from DynamoDB (max 100 per call)."""
        result: dict[str, dict] = {}
        for i in range(0, len(user_ids), 100):
            chunk = user_ids[i:i + 100]
            keys = [{"PK": pk_user(uid), "SK": "PROFILE"} for uid in chunk]
            try:
                resp = _dynamodb.batch_get_item(
                    RequestItems={
                        TABLE_NAME: {
                            "Keys": keys,
                            "ProjectionExpression": "PK, full_name, email, phone",
                        }
                    }
                )
                for item in resp.get("Responses", {}).get(TABLE_NAME, []):
                    pk_val = item.get("PK", "")
                    uid = pk_val.replace("USER#", "") if isinstance(pk_val, str) else ""
                    if uid:
                        result[uid] = item
            except Exception as exc:
                logger.warning("Failed to batch-fetch users", error=str(exc))
        return result

    def _notify_broker(
        self, broker_id: str, title: str, status: str, notes: str | None
    ) -> None:
        try:
            resp = self._table.get_item(
                Key={"PK": pk_user(broker_id), "SK": "PROFILE"},
                ProjectionExpression="email, full_name",
            )
            broker = resp.get("Item", {})
            send_submission_status_email(
                broker_email=broker.get("email", ""),
                broker_name=broker.get("full_name", ""),
                property_title=title,
                status=status,
                admin_notes=notes,
            )
        except Exception as exc:
            logger.warning("Failed to notify broker", broker_id=broker_id, error=str(exc))

    def _write_audit(
        self, actor_id: str, action: str, entity_type: str, entity_id: str
    ) -> None:
        try:
            now = self._now()
            log_id = str(ULID())
            import time
            self._table.put_item(Item={
                "PK": f"AUDIT#{entity_type}#{entity_id}",
                "SK": sk_log(now, log_id),
                "entity_type": "AUDIT_LOG",
                "log_id": log_id,
                "actor_user_id": actor_id,
                "action": action,
                "entity_type_ref": entity_type,
                "entity_id": entity_id,
                "created_at": now,
                "ttl_expiry": int(time.time()) + (2 * 365 * 24 * 3600),  # 2 years
            })
        except Exception as exc:
            logger.warning("Failed to write audit log", action=action, error=str(exc))

    @staticmethod
    def _now() -> str:
        from datetime import datetime, timezone
        return datetime.now(timezone.utc).isoformat()
