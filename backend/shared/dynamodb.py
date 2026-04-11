"""
DynamoDB helpers: table reference, PK/SK builders, and pagination utilities.
"""
from __future__ import annotations

import base64
import json
from decimal import Decimal
from typing import Any

import boto3
from boto3.dynamodb.conditions import Key, Attr  # re-exported for convenience

from shared.constants import TABLE_NAME

# ── Table reference (cached at module level — reused across warm invocations) ──

_dynamodb = boto3.resource("dynamodb")
_table = _dynamodb.Table(TABLE_NAME)


def get_table():
    """Return the cached DynamoDB Table resource."""
    return _table


# ── PK / SK builders ──────────────────────────────────────────────────────────

def pk_property(property_id: str) -> str:
    return f"PROPERTY#{property_id}"

def pk_user(user_id: str) -> str:
    return f"USER#{user_id}"

def pk_config_flags() -> str:
    return "CONFIG#FEATURE_FLAGS"

def pk_audit(entity_type: str, entity_id: str) -> str:
    return f"AUDIT#{entity_type}#{entity_id}"


def sk_metadata() -> str:
    return "METADATA"

def sk_profile() -> str:
    return "PROFILE"

def sk_enquiry(enquiry_id: str) -> str:
    return f"ENQUIRY#{enquiry_id}"

def sk_saved(property_id: str) -> str:
    return f"SAVED#{property_id}"

def sk_submission(submission_id: str) -> str:
    return f"SUBMISSION#{submission_id}"

def sk_alert(alert_id: str) -> str:
    return f"ALERT#{alert_id}"

def sk_flag(flag_name: str) -> str:
    return f"FLAG#{flag_name}"

def sk_log(created_at: str, log_id: str) -> str:
    return f"LOG#{created_at}#{log_id}"


# ── GSI key builders ──────────────────────────────────────────────────────────

def gsi1(state_code: str, city_slug: str, property_id: str) -> dict:
    return {
        "GSI1PK": f"STATE#{state_code.upper()}",
        "GSI1SK": f"CITY#{city_slug}#{property_id}",
    }

def gsi2(bank_slug: str, auction_date: str, property_id: str) -> dict:
    return {
        "GSI2PK": f"BANK#{bank_slug}",
        "GSI2SK": f"AUCTION_DATE#{auction_date}#{property_id}",
    }

def gsi3(property_type: str, status: str, auction_date: str, property_id: str) -> dict:
    return {
        "GSI3PK": f"PROP_TYPE#{property_type}",
        "GSI3SK": f"STATUS#{status}#{auction_date}#{property_id}",
    }

def gsi4(status: str, auction_date: str, property_id: str) -> dict:
    return {
        "GSI4PK": f"STATUS#{status}",
        "GSI4SK": f"AUCTION_DATE#{auction_date}#{property_id}",
    }

def gsi5(email: str, user_id: str) -> dict:
    return {
        "GSI5PK": f"EMAIL#{email.lower()}",
        "GSI5SK": f"USER#{user_id}",
    }

def gsi6(property_id: str, created_at: str, enquiry_id: str) -> dict:
    return {
        "GSI6PK": f"PROPERTY#{property_id}",
        "GSI6SK": f"ENQUIRY#{created_at}#{enquiry_id}",
    }

def gsi7(status: str, created_at: str, enquiry_id: str) -> dict:
    return {
        "GSI7PK": f"ENQUIRY_STATUS#{status}",
        "GSI7SK": f"CREATED_AT#{created_at}#{enquiry_id}",
    }

def gsi8(status: str, created_at: str, submission_id: str) -> dict:
    return {
        "GSI8PK": f"SUBMISSION_STATUS#{status}",
        "GSI8SK": f"CREATED_AT#{created_at}#{submission_id}",
    }

def gsi9_active(created_at: str, alert_id: str) -> dict:
    return {
        "GSI9PK": "ALERT_ACTIVE#true",
        "GSI9SK": f"CREATED_AT#{created_at}#{alert_id}",
    }


# ── Pagination helpers ────────────────────────────────────────────────────────

def encode_page_token(last_evaluated_key: dict) -> str:
    """Encode DynamoDB LastEvaluatedKey as a URL-safe base64 string."""
    return base64.urlsafe_b64encode(
        json.dumps(last_evaluated_key, cls=_DecimalEncoder).encode()
    ).decode()


def decode_page_token(token: str) -> dict:
    """Decode a page token back to a DynamoDB ExclusiveStartKey dict."""
    try:
        raw = base64.urlsafe_b64decode(token.encode()).decode()
        return json.loads(raw)
    except Exception:
        return {}


# ── DynamoDB → Python type helpers ────────────────────────────────────────────

class _DecimalEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, Decimal):
            return int(obj) if obj % 1 == 0 else float(obj)
        return super().default(obj)


# Internal DynamoDB keys that are never part of the API response
_INTERNAL_KEYS = frozenset({
    "PK", "SK",
    "GSI1PK", "GSI1SK", "GSI2PK", "GSI2SK",
    "GSI3PK", "GSI3SK", "GSI4PK", "GSI4SK",
    "GSI5PK", "GSI5SK", "GSI6PK", "GSI6SK",
    "GSI7PK", "GSI7SK", "GSI8PK", "GSI8SK",
    "GSI9PK", "GSI9SK",
})


def deserialize(item: dict, strip_keys: bool = False) -> dict:
    """Convert DynamoDB Decimal types to int/float for JSON serialisation.

    Pass strip_keys=True to remove internal PK/SK/GSI keys from the result
    before returning to API consumers.
    """
    result = {}
    for k, v in item.items():
        if strip_keys and k in _INTERNAL_KEYS:
            continue
        if isinstance(v, Decimal):
            result[k] = int(v) if v % 1 == 0 else float(v)
        elif isinstance(v, dict):
            result[k] = deserialize(v)
        elif isinstance(v, list):
            result[k] = [deserialize(i) if isinstance(i, dict) else i for i in v]
        else:
            result[k] = v
    return result


def to_decimal(value: int | float) -> Decimal:
    """Convert numeric values to Decimal for DynamoDB storage."""
    return Decimal(str(value))


# ── Response envelope ─────────────────────────────────────────────────────────

def ok(data: Any, next_page_token: str | None = None) -> dict:
    return {
        "success": True,
        "data": data,
        "meta": {
            "total_count": None,
            "next_page_token": next_page_token,
        },
    }


def ok_list(items: list, last_key: dict | None = None) -> dict:
    token = encode_page_token(last_key) if last_key else None
    return ok(items, next_page_token=token)
