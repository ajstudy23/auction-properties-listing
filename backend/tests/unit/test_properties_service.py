"""Unit tests for lambdas/properties/service.py."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "shared"))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "lambdas", "properties"))

from decimal import Decimal
from datetime import date, timedelta
from unittest.mock import MagicMock, patch
import pytest

from shared.constants import PropertyStatus
from shared.exceptions import NotFoundError, ValidationError


# ── Fixtures ──────────────────────────────────────────────────────────────────

@pytest.fixture
def mock_repo(mocker):
    repo = MagicMock()
    mocker.patch("service.PropertyRepository", return_value=repo)
    return repo


@pytest.fixture
def svc(mock_repo):
    from service import PropertyService
    return PropertyService()


@pytest.fixture
def base_property():
    return {
        "property_id": "01HZTEST",
        "title": "2BHK Flat, Andheri West",
        "property_type": "residential",
        "bank_name": "SBI",
        "bank_slug": "sbi",
        "address": "Plot 12, Andheri West",
        "pincode": "400053",
        "city": "Mumbai",
        "city_slug": "mumbai",
        "state": "Maharashtra",
        "state_code": "MH",
        "reserve_price": Decimal("4500000"),
        "auction_date": "2026-05-15",
        "auction_mode": "online",
        "status": "active",
        "images": [],
        "documents": [],
        "view_count": 0,
    }


# ── list_properties ───────────────────────────────────────────────────────────

class TestListProperties:
    def test_default_uses_gsi4_status_query(self, svc, mock_repo, base_property):
        mock_repo.query_by_status.return_value = ([base_property], None)
        result = svc.list_properties()
        mock_repo.query_by_status.assert_called_once()
        assert result["success"] is True

    def test_state_code_uses_gsi1(self, svc, mock_repo, base_property):
        mock_repo.query_by_state_city.return_value = ([base_property], None)
        result = svc.list_properties(state_code="MH")
        mock_repo.query_by_state_city.assert_called_once()
        mock_repo.query_by_status.assert_not_called()

    def test_property_type_uses_gsi3(self, svc, mock_repo, base_property):
        mock_repo.query_by_type.return_value = ([base_property], None)
        result = svc.list_properties(property_type="residential")
        mock_repo.query_by_type.assert_called_once()

    def test_bank_slug_uses_gsi2(self, svc, mock_repo, base_property):
        mock_repo.query_by_bank.return_value = ([base_property], None)
        result = svc.list_properties(bank_slug="sbi")
        mock_repo.query_by_bank.assert_called_once()

    def test_post_filters_non_active(self, svc, mock_repo, base_property):
        archived = {**base_property, "status": "archived"}
        mock_repo.query_by_status.return_value = ([base_property, archived], None)
        result = svc.list_properties()
        # Only active items should survive
        assert all(p["status"] == "active" for p in result["data"])

    def test_post_filters_min_price(self, svc, mock_repo, base_property):
        cheap = {**base_property, "reserve_price": Decimal("1000000")}
        expensive = {**base_property, "property_id": "P2", "reserve_price": Decimal("5000000")}
        mock_repo.query_by_status.return_value = ([cheap, expensive], None)
        result = svc.list_properties(min_price=2000000)
        ids = [p["property_id"] for p in result["data"]]
        assert "P2" in ids
        assert "01HZTEST" not in ids

    def test_post_filters_max_price(self, svc, mock_repo, base_property):
        cheap = {**base_property, "reserve_price": Decimal("1000000")}
        expensive = {**base_property, "property_id": "P2", "reserve_price": Decimal("9000000")}
        mock_repo.query_by_status.return_value = ([cheap, expensive], None)
        result = svc.list_properties(max_price=5000000)
        ids = [p["property_id"] for p in result["data"]]
        assert "01HZTEST" in ids
        assert "P2" not in ids

    def test_post_filters_auction_mode(self, svc, mock_repo, base_property):
        physical = {**base_property, "property_id": "P2", "auction_mode": "physical"}
        mock_repo.query_by_status.return_value = ([base_property, physical], None)
        result = svc.list_properties(auction_mode="online")
        assert all(p["auction_mode"] == "online" for p in result["data"])

    def test_respects_limit(self, svc, mock_repo, base_property):
        many = [{**base_property, "property_id": f"P{i}"} for i in range(10)]
        mock_repo.query_by_status.return_value = (many, None)
        result = svc.list_properties(limit=3)
        assert len(result["data"]) == 3


# ── _timeline_to_dates ────────────────────────────────────────────────────────

class TestTimelineToDates:
    def test_immediate_returns_30_day_window(self):
        from service import PropertyService
        today = date.today()
        frm, to = PropertyService._timeline_to_dates("immediate")
        assert frm == str(today)
        assert to == str(today + timedelta(days=30))

    def test_near_term_returns_90_day_window(self):
        from service import PropertyService
        today = date.today()
        frm, to = PropertyService._timeline_to_dates("near_term")
        assert to == str(today + timedelta(days=90))

    def test_planning_returns_180_day_window(self):
        from service import PropertyService
        today = date.today()
        frm, to = PropertyService._timeline_to_dates("planning")
        assert to == str(today + timedelta(days=180))

    def test_unknown_returns_none_none(self):
        from service import PropertyService
        frm, to = PropertyService._timeline_to_dates("unknown")
        assert frm is None and to is None


# ── get_property ──────────────────────────────────────────────────────────────

class TestGetProperty:
    def test_returns_property(self, svc, mock_repo, base_property):
        mock_repo.get.return_value = base_property
        result = svc.get_property("01HZTEST")
        assert result["property_id"] == "01HZTEST"

    def test_increments_view_count(self, svc, mock_repo, base_property):
        mock_repo.get.return_value = base_property
        svc.get_property("01HZTEST")
        mock_repo.increment_view_count.assert_called_once_with("01HZTEST")

    def test_view_count_error_does_not_raise(self, svc, mock_repo, base_property):
        mock_repo.get.return_value = base_property
        mock_repo.increment_view_count.side_effect = Exception("DDB error")
        # Should not propagate
        result = svc.get_property("01HZTEST")
        assert result is not None


# ── create_property ───────────────────────────────────────────────────────────

class TestCreateProperty:
    VALID_DATA = {
        "title": "Test Property",
        "property_type": "residential",
        "bank_name": "SBI",
        "bank_slug": "sbi",
        "address": "123 Main St",
        "pincode": "400001",
        "city": "Mumbai",
        "city_slug": "mumbai",
        "state": "Maharashtra",
        "state_code": "MH",
        "reserve_price": 4500000,
        "auction_date": "2026-06-01",
        "auction_mode": "online",
    }

    def test_creates_property_with_all_gsi_keys(self, svc, mock_repo, base_property):
        mock_repo.put.return_value = None
        mock_repo.get.return_value = base_property

        svc.create_property(self.VALID_DATA.copy(), created_by="admin-1")

        call_args = mock_repo.put.call_args[0][0]
        assert "GSI1PK" in call_args
        assert "GSI2PK" in call_args
        assert "GSI3PK" in call_args
        assert "GSI4PK" in call_args
        assert call_args["status"] == PropertyStatus.ACTIVE

    def test_converts_price_to_decimal(self, svc, mock_repo, base_property):
        mock_repo.put.return_value = None
        mock_repo.get.return_value = base_property

        svc.create_property(self.VALID_DATA.copy(), created_by="admin-1")

        call_args = mock_repo.put.call_args[0][0]
        assert isinstance(call_args["reserve_price"], Decimal)

    def test_raises_validation_error_for_invalid_data(self, svc, mock_repo):
        with pytest.raises(ValidationError):
            svc.create_property({"title": "x"}, created_by="admin-1")


# ── update_status ─────────────────────────────────────────────────────────────

class TestUpdateStatus:
    def test_updates_gsi3_and_gsi4_keys(self, svc, mock_repo, base_property):
        mock_repo.get.return_value = base_property
        mock_repo.update.return_value = base_property

        svc.update_status("01HZTEST", "archived")

        call_kwargs = mock_repo.update.call_args[0][1]
        assert call_kwargs["status"] == "archived"
        assert "GSI3PK" in call_kwargs
        assert "GSI4PK" in call_kwargs

    def test_raises_validation_error_for_unknown_status(self, svc, mock_repo, base_property):
        mock_repo.get.return_value = base_property
        with pytest.raises(ValidationError):
            svc.update_status("01HZTEST", "invalid_status")
