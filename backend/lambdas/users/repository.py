from __future__ import annotations

from boto3.dynamodb.conditions import Key, Attr

from shared.constants import DEFAULT_PAGE_SIZE
from shared.dynamodb import (
    get_table,
    pk_user, sk_profile, sk_saved, sk_enquiry, sk_alert,
    decode_page_token, deserialize,
)
from shared.exceptions import NotFoundError


class UserRepository:

    def __init__(self):
        self._table = get_table()

    # ── User profile ──────────────────────────────────────────────────────────

    def get(self, user_id: str) -> dict:
        resp = self._table.get_item(
            Key={"PK": pk_user(user_id), "SK": sk_profile()}
        )
        item = resp.get("Item")
        if not item:
            raise NotFoundError(f"User '{user_id}' not found.")
        return deserialize(item)

    def update(self, user_id: str, updates: dict) -> dict:
        if not updates:
            return self.get(user_id)
        update_expr = "SET " + ", ".join(f"#{k} = :{k}" for k in updates)
        resp = self._table.update_item(
            Key={"PK": pk_user(user_id), "SK": sk_profile()},
            UpdateExpression=update_expr,
            ExpressionAttributeNames={f"#{k}": k for k in updates},
            ExpressionAttributeValues={f":{k}": v for k, v in updates.items()},
            ConditionExpression=Attr("PK").exists(),
            ReturnValues="ALL_NEW",
        )
        return deserialize(resp["Attributes"])

    def scan_all(
        self,
        role: str | None = None,
        limit: int = 50,
        page_token: str | None = None,
    ) -> tuple[list[dict], dict | None]:
        """Admin: scan users (with optional role filter). Avoid on large datasets."""
        kwargs: dict = {
            "FilterExpression": Attr("SK").eq("PROFILE"),
            "Limit": limit * 3,  # over-fetch to compensate for filter
        }
        if role:
            kwargs["FilterExpression"] &= Attr("role").eq(role)
        if page_token:
            kwargs["ExclusiveStartKey"] = decode_page_token(page_token)

        resp = self._table.scan(**kwargs)
        items = [deserialize(i) for i in resp.get("Items", [])][:limit]
        return items, resp.get("LastEvaluatedKey")

    # ── Saved properties ──────────────────────────────────────────────────────

    def get_saved(
        self,
        user_id: str,
        limit: int = DEFAULT_PAGE_SIZE,
        page_token: str | None = None,
    ) -> tuple[list[dict], dict | None]:
        resp = self._table.query(
            KeyConditionExpression=(
                Key("PK").eq(pk_user(user_id)) &
                Key("SK").begins_with("SAVED#")
            ),
            Limit=limit,
            **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
        )
        return [deserialize(i) for i in resp.get("Items", [])], resp.get("LastEvaluatedKey")

    def save_property(self, user_id: str, property_id: str, saved_at: str) -> None:
        self._table.put_item(Item={
            "PK": pk_user(user_id),
            "SK": sk_saved(property_id),
            "entity_type": "SAVED_PROPERTY",
            "user_id": user_id,
            "property_id": property_id,
            "saved_at": saved_at,
        })

    def unsave_property(self, user_id: str, property_id: str) -> None:
        self._table.delete_item(
            Key={"PK": pk_user(user_id), "SK": sk_saved(property_id)}
        )

    def is_saved(self, user_id: str, property_id: str) -> bool:
        resp = self._table.get_item(
            Key={"PK": pk_user(user_id), "SK": sk_saved(property_id)},
            ProjectionExpression="PK",
        )
        return "Item" in resp

    # ── Enquiry history ───────────────────────────────────────────────────────

    def list_enquiries(
        self,
        user_id: str,
        limit: int = DEFAULT_PAGE_SIZE,
        page_token: str | None = None,
    ) -> tuple[list[dict], dict | None]:
        resp = self._table.query(
            KeyConditionExpression=(
                Key("PK").eq(pk_user(user_id)) &
                Key("SK").begins_with("ENQUIRY#")
            ),
            ScanIndexForward=False,  # newest first
            Limit=limit,
            **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
        )
        return [deserialize(i) for i in resp.get("Items", [])], resp.get("LastEvaluatedKey")

    # ── Search alerts ─────────────────────────────────────────────────────────

    def list_alerts(self, user_id: str) -> list[dict]:
        resp = self._table.query(
            KeyConditionExpression=(
                Key("PK").eq(pk_user(user_id)) &
                Key("SK").begins_with("ALERT#")
            ),
        )
        return [deserialize(i) for i in resp.get("Items", [])]

    def put_alert(self, item: dict) -> None:
        self._table.put_item(Item=item)

    def delete_alert(self, user_id: str, alert_id: str) -> None:
        self._table.delete_item(
            Key={"PK": pk_user(user_id), "SK": sk_alert(alert_id)}
        )

    def get_alert(self, user_id: str, alert_id: str) -> dict:
        resp = self._table.get_item(
            Key={"PK": pk_user(user_id), "SK": sk_alert(alert_id)}
        )
        item = resp.get("Item")
        if not item:
            raise NotFoundError(f"Alert '{alert_id}' not found.")
        return deserialize(item)
