from __future__ import annotations

from boto3.dynamodb.conditions import Key, Attr

from shared.constants import DEFAULT_PAGE_SIZE, GSI_SUBMISSION_STATUS
from shared.dynamodb import (
    get_table,
    pk_user, sk_submission,
    gsi8,
    decode_page_token, deserialize,
)
from shared.exceptions import NotFoundError


class SubmissionRepository:

    def __init__(self):
        self._table = get_table()

    def put(self, item: dict) -> None:
        self._table.put_item(Item=item)

    def get(self, broker_id: str, submission_id: str) -> dict:
        resp = self._table.get_item(
            Key={"PK": pk_user(broker_id), "SK": sk_submission(submission_id)}
        )
        item = resp.get("Item")
        if not item:
            raise NotFoundError(f"Submission '{submission_id}' not found.")
        return deserialize(item)

    def list_own(
        self,
        broker_id: str,
        limit: int = DEFAULT_PAGE_SIZE,
        page_token: str | None = None,
    ) -> tuple[list[dict], dict | None]:
        resp = self._table.query(
            KeyConditionExpression=(
                Key("PK").eq(pk_user(broker_id)) &
                Key("SK").begins_with("SUBMISSION#")
            ),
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
            IndexName=GSI_SUBMISSION_STATUS,
            KeyConditionExpression=Key("GSI8PK").eq(f"SUBMISSION_STATUS#{status}"),
            ScanIndexForward=False,
            Limit=limit,
            **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
        )
        return [deserialize(i) for i in resp.get("Items", [])], resp.get("LastEvaluatedKey")

    def update(self, broker_id: str, submission_id: str, updates: dict) -> dict:
        update_expr = "SET " + ", ".join(f"#{k} = :{k}" for k in updates)
        resp = self._table.update_item(
            Key={"PK": pk_user(broker_id), "SK": sk_submission(submission_id)},
            UpdateExpression=update_expr,
            ExpressionAttributeNames={f"#{k}": k for k in updates},
            ExpressionAttributeValues={f":{k}": v for k, v in updates.items()},
            ConditionExpression=Attr("PK").exists(),
            ReturnValues="ALL_NEW",
        )
        return deserialize(resp["Attributes"])

    def delete(self, broker_id: str, submission_id: str) -> None:
        self._table.delete_item(
            Key={"PK": pk_user(broker_id), "SK": sk_submission(submission_id)}
        )
