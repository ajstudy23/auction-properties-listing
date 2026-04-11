"""
DynamoDB access layer for property listings.
All reads/writes go through this module — service.py never touches DynamoDB directly.
"""
from __future__ import annotations

from typing import Optional

from boto3.dynamodb.conditions import Key, Attr

from shared.constants import (
    TABLE_NAME, PropertyStatus,
    GSI_STATE_CITY, GSI_BANK, GSI_PROP_TYPE, GSI_STATUS,
    DEFAULT_PAGE_SIZE,
)
from shared.dynamodb import (
    get_table,
    pk_property, sk_metadata,
    gsi1, gsi2, gsi3, gsi4,
    decode_page_token,
    deserialize,
)
from shared.exceptions import NotFoundError


class PropertyRepository:

    def __init__(self):
        self._table = get_table()

    # ── Read ──────────────────────────────────────────────────────────────────

    def get(self, property_id: str) -> dict:
        resp = self._table.get_item(
            Key={"PK": pk_property(property_id), "SK": sk_metadata()},
        )
        item = resp.get("Item")
        if not item:
            raise NotFoundError(f"Property '{property_id}' not found.")
        return deserialize(item, strip_keys=True)

    def query_by_status(
        self,
        status: str,
        *,
        limit: int = DEFAULT_PAGE_SIZE,
        page_token: str | None = None,
        auction_date_from: str | None = None,
        auction_date_to: str | None = None,
    ) -> tuple[list[dict], dict | None]:
        """Browse all active listings sorted by auction date (GSI4)."""
        kwargs: dict = {
            "IndexName": GSI_STATUS,
            "KeyConditionExpression": Key("GSI4PK").eq(f"STATUS#{status}"),
            "ScanIndexForward": True,
            "Limit": limit,
        }

        if auction_date_from or auction_date_to:
            sk_expr = Key("GSI4SK")
            if auction_date_from and auction_date_to:
                kwargs["KeyConditionExpression"] &= sk_expr.between(
                    f"AUCTION_DATE#{auction_date_from}",
                    f"AUCTION_DATE#{auction_date_to}#~",
                )
            elif auction_date_from:
                kwargs["KeyConditionExpression"] &= sk_expr.gte(
                    f"AUCTION_DATE#{auction_date_from}"
                )
            elif auction_date_to:
                kwargs["KeyConditionExpression"] &= sk_expr.lte(
                    f"AUCTION_DATE#{auction_date_to}#~"
                )

        if page_token:
            kwargs["ExclusiveStartKey"] = decode_page_token(page_token)

        resp = self._table.query(**kwargs)
        items = [deserialize(i, strip_keys=True) for i in resp.get("Items", [])]
        return items, resp.get("LastEvaluatedKey")

    def query_by_state_city(
        self,
        state_code: str,
        city_slug: str | None = None,
        *,
        limit: int = DEFAULT_PAGE_SIZE,
        page_token: str | None = None,
    ) -> tuple[list[dict], dict | None]:
        """Browse by state, optionally filtered to a city (GSI1)."""
        key_expr = Key("GSI1PK").eq(f"STATE#{state_code.upper()}")
        if city_slug:
            key_expr &= Key("GSI1SK").begins_with(f"CITY#{city_slug}#")

        resp = self._table.query(
            IndexName=GSI_STATE_CITY,
            KeyConditionExpression=key_expr,
            Limit=limit,
            **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
        )
        return [deserialize(i, strip_keys=True) for i in resp.get("Items", [])], resp.get("LastEvaluatedKey")

    def query_by_bank(
        self,
        bank_slug: str,
        *,
        limit: int = DEFAULT_PAGE_SIZE,
        page_token: str | None = None,
    ) -> tuple[list[dict], dict | None]:
        resp = self._table.query(
            IndexName=GSI_BANK,
            KeyConditionExpression=Key("GSI2PK").eq(f"BANK#{bank_slug}"),
            ScanIndexForward=True,
            Limit=limit,
            **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
        )
        return [deserialize(i, strip_keys=True) for i in resp.get("Items", [])], resp.get("LastEvaluatedKey")

    def query_by_type(
        self,
        property_type: str,
        status: str = PropertyStatus.ACTIVE.value,
        *,
        limit: int = DEFAULT_PAGE_SIZE,
        page_token: str | None = None,
    ) -> tuple[list[dict], dict | None]:
        resp = self._table.query(
            IndexName=GSI_PROP_TYPE,
            KeyConditionExpression=(
                Key("GSI3PK").eq(f"PROP_TYPE#{property_type}") &
                Key("GSI3SK").begins_with(f"STATUS#{status}#")
            ),
            ScanIndexForward=True,
            Limit=limit,
            **({"ExclusiveStartKey": decode_page_token(page_token)} if page_token else {}),
        )
        return [deserialize(i, strip_keys=True) for i in resp.get("Items", [])], resp.get("LastEvaluatedKey")

    def get_distinct_banks(self) -> list[dict]:
        """Query active listings and collect distinct banks with counts."""
        seen: dict[str, dict] = {}
        kwargs: dict = dict(
            IndexName=GSI_STATUS,
            KeyConditionExpression=Key("GSI4PK").eq(f"STATUS#{PropertyStatus.ACTIVE.value}"),
            ProjectionExpression="bank_slug, bank_name",
        )
        while True:
            resp = self._table.query(**kwargs)
            for item in resp.get("Items", []):
                slug = item.get("bank_slug")
                if not slug:
                    continue
                if slug not in seen:
                    seen[slug] = {"bank_name": item.get("bank_name", slug), "count": 0}
                seen[slug]["count"] += 1
            last = resp.get("LastEvaluatedKey")
            if not last:
                break
            kwargs["ExclusiveStartKey"] = last
        return sorted(
            [{"bank_slug": k, "bank_name": v["bank_name"], "count": v["count"]} for k, v in seen.items()],
            key=lambda x: x["bank_name"],
        )

    def get_distinct_cities(self) -> list[dict]:
        """Query active listings and return distinct states + cities with counts."""
        state_map: dict[str, dict] = {}
        # 'state' and 'name' are DynamoDB reserved words — alias them
        kwargs: dict = dict(
            IndexName=GSI_STATUS,
            KeyConditionExpression=Key("GSI4PK").eq(f"STATUS#{PropertyStatus.ACTIVE.value}"),
            ProjectionExpression="#st, state_code, city, city_slug",
            ExpressionAttributeNames={"#st": "state"},
        )
        while True:
            resp = self._table.query(**kwargs)
            for item in resp.get("Items", []):
                sc = item.get("state_code")
                if not sc:
                    continue
                if sc not in state_map:
                    state_map[sc] = {
                        "state":      item.get("state", sc),
                        "state_code": sc,
                        "cities":     {},
                    }
                cs = item.get("city_slug")
                if cs:
                    if cs not in state_map[sc]["cities"]:
                        state_map[sc]["cities"][cs] = {
                            "city":      item.get("city", cs),
                            "city_slug": cs,
                            "count":     0,
                        }
                    state_map[sc]["cities"][cs]["count"] += 1
            last = resp.get("LastEvaluatedKey")
            if not last:
                break
            kwargs["ExclusiveStartKey"] = last
        return sorted(
            [
                {
                    "state":      sd["state"],
                    "state_code": sd["state_code"],
                    "cities":     sorted(sd["cities"].values(), key=lambda c: c["city"]),
                }
                for sd in state_map.values()
            ],
            key=lambda x: x["state"],
        )

    # ── Write ─────────────────────────────────────────────────────────────────

    def put(self, item: dict) -> None:
        self._table.put_item(Item=item)

    def update(self, property_id: str, updates: dict) -> dict:
        if not updates:
            return self.get(property_id)

        update_expr = "SET " + ", ".join(f"#{k} = :{k}" for k in updates)
        expr_names  = {f"#{k}": k for k in updates}
        expr_values = {f":{k}": v for k, v in updates.items()}

        resp = self._table.update_item(
            Key={"PK": pk_property(property_id), "SK": sk_metadata()},
            UpdateExpression=update_expr,
            ExpressionAttributeNames=expr_names,
            ExpressionAttributeValues=expr_values,
            ConditionExpression=Attr("PK").exists(),
            ReturnValues="ALL_NEW",
        )
        return deserialize(resp["Attributes"], strip_keys=True)

    def increment_view_count(self, property_id: str) -> None:
        self._table.update_item(
            Key={"PK": pk_property(property_id), "SK": sk_metadata()},
            UpdateExpression="ADD view_count :inc",
            ExpressionAttributeValues={":inc": 1},
        )

    def delete(self, property_id: str) -> None:
        self._table.delete_item(
            Key={"PK": pk_property(property_id), "SK": sk_metadata()},
        )
