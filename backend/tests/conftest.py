"""Shared pytest fixtures for unit and integration tests."""
import os
import sys
import pytest

# Ensure shared/ is importable in tests
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "shared"))

# Set test environment variables before any imports
os.environ.setdefault("DYNAMODB_TABLE",  "auction-properties-test-table")
os.environ.setdefault("MEDIA_BUCKET",    "auction-properties-test-media")
os.environ.setdefault("MEDIA_CDN_DOMAIN", "test.cloudfront.net")
os.environ.setdefault("SES_FROM_EMAIL",  "noreply@test.com")
os.environ.setdefault("ALERT_EMAIL",     "admin@test.com")
os.environ.setdefault("ENV",             "test")
os.environ.setdefault("LOG_LEVEL",       "DEBUG")
os.environ.setdefault("POWERTOOLS_SERVICE_NAME", "auction-properties-test")


@pytest.fixture
def mock_table(mocker):
    """Return a MagicMock that replaces the DynamoDB table in tests."""
    import shared.dynamodb as db_module
    mock = mocker.MagicMock()
    mocker.patch.object(db_module, "_table", mock)
    return mock


@pytest.fixture
def sample_property_item():
    return {
        "PK": "PROPERTY#01HZTEST",
        "SK": "METADATA",
        "entity_type": "PROPERTY",
        "property_id": "01HZTEST",
        "title": "2BHK Flat, Andheri West",
        "property_type": "residential",
        "sub_type": "flat",
        "bank_name": "State Bank of India",
        "bank_slug": "state-bank-of-india",
        "address": "Plot 12, Andheri West",
        "pincode": "400053",
        "city": "Mumbai",
        "city_slug": "mumbai",
        "state": "Maharashtra",
        "state_code": "MH",
        "reserve_price": 4500000,
        "emd_amount": 450000,
        "auction_date": "2026-05-15",
        "auction_mode": "online",
        "status": "active",
        "images": [],
        "documents": [],
        "view_count": 0,
        "GSI1PK": "STATE#MH",
        "GSI1SK": "CITY#mumbai#01HZTEST",
        "GSI2PK": "BANK#state-bank-of-india",
        "GSI2SK": "AUCTION_DATE#2026-05-15#01HZTEST",
        "GSI3PK": "PROP_TYPE#residential",
        "GSI3SK": "STATUS#active#2026-05-15#01HZTEST",
        "GSI4PK": "STATUS#active",
        "GSI4SK": "AUCTION_DATE#2026-05-15#01HZTEST",
        "created_at": "2026-04-10T00:00:00+00:00",
        "updated_at": "2026-04-10T00:00:00+00:00",
    }
