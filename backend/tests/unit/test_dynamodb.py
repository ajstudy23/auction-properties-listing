"""Unit tests for shared/dynamodb.py — pure Python, no AWS calls."""
import base64
import json
from decimal import Decimal

import pytest

import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "shared"))

from shared.dynamodb import (
    pk_property, pk_user, pk_config_flags, pk_audit,
    sk_metadata, sk_profile, sk_enquiry, sk_saved, sk_submission, sk_alert, sk_flag, sk_log,
    gsi1, gsi2, gsi3, gsi4, gsi5, gsi6, gsi7, gsi8, gsi9_active,
    encode_page_token, decode_page_token,
    deserialize, to_decimal, ok, ok_list,
)


# ── PK / SK builders ──────────────────────────────────────────────────────────

class TestPKBuilders:
    def test_pk_property(self):
        assert pk_property("ABC123") == "PROPERTY#ABC123"

    def test_pk_user(self):
        assert pk_user("user-1") == "USER#user-1"

    def test_pk_config_flags(self):
        assert pk_config_flags() == "CONFIG#FEATURE_FLAGS"

    def test_pk_audit(self):
        assert pk_audit("PROPERTY", "P1") == "AUDIT#PROPERTY#P1"


class TestSKBuilders:
    def test_sk_metadata(self):
        assert sk_metadata() == "METADATA"

    def test_sk_profile(self):
        assert sk_profile() == "PROFILE"

    def test_sk_enquiry(self):
        assert sk_enquiry("E1") == "ENQUIRY#E1"

    def test_sk_saved(self):
        assert sk_saved("P1") == "SAVED#P1"

    def test_sk_submission(self):
        assert sk_submission("S1") == "SUBMISSION#S1"

    def test_sk_alert(self):
        assert sk_alert("A1") == "ALERT#A1"

    def test_sk_flag(self):
        assert sk_flag("broker_submissions_enabled") == "FLAG#broker_submissions_enabled"

    def test_sk_log(self):
        assert sk_log("2026-01-01T00:00:00Z", "L1") == "LOG#2026-01-01T00:00:00Z#L1"


# ── GSI key builders ──────────────────────────────────────────────────────────

class TestGSIBuilders:
    def test_gsi1_uppercases_state(self):
        result = gsi1("mh", "mumbai", "P1")
        assert result["GSI1PK"] == "STATE#MH"
        assert result["GSI1SK"] == "CITY#mumbai#P1"

    def test_gsi2(self):
        result = gsi2("state-bank-of-india", "2026-05-15", "P1")
        assert result["GSI2PK"] == "BANK#state-bank-of-india"
        assert result["GSI2SK"] == "AUCTION_DATE#2026-05-15#P1"

    def test_gsi3(self):
        result = gsi3("residential", "active", "2026-05-15", "P1")
        assert result["GSI3PK"] == "PROP_TYPE#residential"
        assert result["GSI3SK"] == "STATUS#active#2026-05-15#P1"

    def test_gsi4(self):
        result = gsi4("active", "2026-05-15", "P1")
        assert result["GSI4PK"] == "STATUS#active"
        assert result["GSI4SK"] == "AUCTION_DATE#2026-05-15#P1"

    def test_gsi5_lowercases_email(self):
        result = gsi5("User@Example.COM", "U1")
        assert result["GSI5PK"] == "EMAIL#user@example.com"
        assert result["GSI5SK"] == "USER#U1"

    def test_gsi6(self):
        result = gsi6("P1", "2026-01-01T00:00:00Z", "E1")
        assert result["GSI6PK"] == "PROPERTY#P1"
        assert result["GSI6SK"] == "ENQUIRY#2026-01-01T00:00:00Z#E1"

    def test_gsi7(self):
        result = gsi7("new", "2026-01-01T00:00:00Z", "E1")
        assert result["GSI7PK"] == "ENQUIRY_STATUS#new"

    def test_gsi8(self):
        result = gsi8("pending", "2026-01-01T00:00:00Z", "S1")
        assert result["GSI8PK"] == "SUBMISSION_STATUS#pending"

    def test_gsi9_active(self):
        result = gsi9_active("2026-01-01T00:00:00Z", "A1")
        assert result["GSI9PK"] == "ALERT_ACTIVE#true"
        assert "A1" in result["GSI9SK"]


# ── Pagination ────────────────────────────────────────────────────────────────

class TestPagination:
    def test_encode_decode_roundtrip(self):
        key = {"PK": "PROPERTY#ABC", "SK": "METADATA"}
        token = encode_page_token(key)
        assert isinstance(token, str)
        decoded = decode_page_token(token)
        assert decoded == key

    def test_encode_handles_decimal(self):
        key = {"price": Decimal("4500000")}
        token = encode_page_token(key)
        decoded = decode_page_token(token)
        assert decoded["price"] == 4500000

    def test_decode_invalid_token_returns_empty(self):
        result = decode_page_token("!!!not-valid-base64!!!")
        assert result == {}

    def test_decode_empty_string_returns_empty(self):
        result = decode_page_token("")
        assert result == {}


# ── Type helpers ──────────────────────────────────────────────────────────────

class TestDeserialize:
    def test_converts_whole_decimal_to_int(self):
        item = {"price": Decimal("4500000")}
        result = deserialize(item)
        assert result["price"] == 4500000
        assert isinstance(result["price"], int)

    def test_converts_fractional_decimal_to_float(self):
        item = {"lat": Decimal("19.076")}
        result = deserialize(item)
        assert isinstance(result["lat"], float)

    def test_nested_dict(self):
        item = {"nested": {"val": Decimal("1")}}
        result = deserialize(item)
        assert result["nested"]["val"] == 1

    def test_list_of_dicts(self):
        item = {"docs": [{"size": Decimal("512")}]}
        result = deserialize(item)
        assert result["docs"][0]["size"] == 512

    def test_non_decimal_values_pass_through(self):
        item = {"title": "Test", "images": ["url1", "url2"]}
        result = deserialize(item)
        assert result == item

    def test_to_decimal(self):
        assert to_decimal(1000) == Decimal("1000")
        assert to_decimal(19.076) == Decimal("19.076")


# ── Response envelope ─────────────────────────────────────────────────────────

class TestResponseEnvelope:
    def test_ok_basic(self):
        result = ok({"id": "123"})
        assert result["success"] is True
        assert result["data"] == {"id": "123"}
        assert result["meta"]["next_page_token"] is None
        assert result["meta"]["total_count"] is None

    def test_ok_with_token(self):
        result = ok([], next_page_token="token123")
        assert result["meta"]["next_page_token"] == "token123"

    def test_ok_list_no_last_key(self):
        result = ok_list([{"id": "1"}, {"id": "2"}])
        assert len(result["data"]) == 2
        assert result["meta"]["next_page_token"] is None

    def test_ok_list_with_last_key(self):
        result = ok_list([], last_key={"PK": "PROPERTY#1", "SK": "METADATA"})
        assert result["meta"]["next_page_token"] is not None
