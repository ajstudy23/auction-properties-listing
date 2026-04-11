from __future__ import annotations

from boto3.dynamodb.conditions import Key, Attr

from shared.constants import DEFAULT_PAGE_SIZE, GSI_PROPERTY_ENQUIRIES, GSI_ENQUIRY_STATUS
from shared.dynamodb import (
    get_table,
    pk_user, sk_enquiry,
    gsi6, gsi7,
    decode_page_token, deserialize,
)
from shared.exceptions import NotFoundError


class EnquiryRepository:

    def __init__(self):
        self._table = get_table()

    def put(self, item: dict) -> None:
        self._table.put_item(Item=item)

    def get(self, user_id: str, enquiry_id: str) -> dict:
        resp = self._table.get_item(
            Key={"PK": pk_user(user_id), "SK": sk_enquiry(enquiry_id)}
        )
        item = resp.get("Item")
        if not item:
            raise NotFoundError(f"Enquiry '{enquiry_id}' not found.")
        return deserialize(item)

    def get_by_id(self, enquiry_id: str) -> dict:
        """Lookup by enquiry_id alone via GSI6 (scan by property) — use sparingly.
        For most cases, we know the user_id from the token and can do a direct get."""
        # We store enquiry_id in the item; do a query on GSI7 with begins_with trick
        # Better: always pass user_id with enquiry_id where possible.
        # This method is kept for admin lookups where user_id is unknown.
        resp = self._table.query(
            IndexName=GSI_ENQUIRY_STATUS,
            KeyConditionExpression=Key("GSI7PK").eq("ENQUIRY_STATUS#new"),
            FilterExpression=Attr("enquiry_id").eq(enquiry_id),
            Limit=1,
        )
        # Try other statuses if not found in "new"
        for status in ("read", "responded", "closed"):
            if resp.get("Items"):
                break
            resp = self._table.query(
                IndexName=GSI_ENQUIRY_STATUS,
                KeyConditionExpression=Key("GSI7PK").eq(f"ENQUIRY_STATUS#{status}"),
                FilterExpression=Attr("enquiry_id").eq(enquiry_id),
                Limit=1,
            )
        items = resp.get("Items", [])
        if not items:
            raise NotFoundError(f"Enquiry '{enquiry_id}' not found.")
        return deserialize(items[0])

    def update_status(
        self,
        user_id: str,
        enquiry_id: str,
        new_status: str,
        admin_notes: str | None,
        old_status: str,
        updated_at: str,
    ) -> dict:
        updates = {
            "status": new_status,
            "updated_at": updated_at,
            **gsi7(new_status, updated_at, enquiry_id),
        }
        if admin_notes is not None:
            updates["admin_notes"] = admin_notes

        update_expr = "SET " + ", ".join(f"#{k} = :{k}" for k in updates)
        resp = self._table.update_item(
            Key={"PK": pk_user(user_id), "SK": sk_enquiry(enquiry_id)},
            UpdateExpression=update_expr,
            ExpressionAttributeNames={f"#{k}": k for k in updates},
            ExpressionAttributeValues={f":{k}": v for k, v in updates.items()},
            ReturnValues="ALL_NEW",
        )
        return deserialize(resp["Attributes"])

    def list_by_property(
        self,
        property_id: str,
        limit: int = DEFAULT_PAGE_SIZE,
        page_token: str | None = None,
    ) -> tuple[list[dict], dict | None]:
        resp = self._table.query(
            IndexName=GSI_PROPERTY_ENQUIRIES,
            KeyConditionExpression=Key("GSI6PK").eq(f"PROPERTY#{property_id}"),
            ScanIndexForward=False,
            Limit=limit,
            **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
        )
        return [deserialize(i) for i in resp.get("Items", [])], resp.get("LastEvaluatedKey")

    def list_by_status(
        self,
        status: str,
        limit: int = DEFAULT_PAGE_SIZE,
        page_token: str | None = None,
    ) -> tuple[list[dict], dict | None]:
        resp = self._table.query(
            IndexName=GSI_ENQUIRY_STATUS,
            KeyConditionExpression=Key("GSI7PK").eq(f"ENQUIRY_STATUS#{status}"),
            ScanIndexForward=False,
            Limit=limit,
            **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
        )
        return [deserialize(i) for i in resp.get("Items", [])], resp.get("LastEvaluatedKey")
