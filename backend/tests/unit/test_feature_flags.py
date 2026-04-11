"""Unit tests for shared/feature_flags.py — cache behaviour and fallbacks."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "shared"))

import time
from unittest.mock import MagicMock, patch
import pytest

from shared.constants import FeatureFlag
import shared.feature_flags as ff_module


def _reset_cache():
    ff_module._cache = {}
    ff_module._cache_loaded_at = 0.0


def _make_dynamo_response(flags: dict[str, bool]):
    """Build a fake DynamoDB query response for feature flags."""
    items = [
        {"SK": f"FLAG#{name}", "is_enabled": enabled}
        for name, enabled in flags.items()
    ]
    return {"Items": items}


# ── Cache loading ─────────────────────────────────────────────────────────────

class TestCacheLoading:
    def setup_method(self):
        _reset_cache()

    def test_loads_flags_from_dynamodb_on_first_call(self, mocker):
        mock_table = MagicMock()
        mock_table.query.return_value = _make_dynamo_response({
            "broker_submissions_enabled": True,
            "user_registration_open":     False,
        })
        mocker.patch("boto3.resource").return_value.Table.return_value = mock_table

        result = ff_module.get_flag(FeatureFlag.BROKER_SUBMISSIONS)
        assert result is True
        mock_table.query.assert_called_once()

    def test_uses_cached_value_within_ttl(self, mocker):
        mock_table = MagicMock()
        mock_table.query.return_value = _make_dynamo_response({"broker_submissions_enabled": True})
        mocker.patch("boto3.resource").return_value.Table.return_value = mock_table

        ff_module.get_flag(FeatureFlag.BROKER_SUBMISSIONS)
        ff_module.get_flag(FeatureFlag.BROKER_SUBMISSIONS)
        ff_module.get_flag(FeatureFlag.BROKER_SUBMISSIONS)

        # Only one DynamoDB call despite three get_flag calls
        assert mock_table.query.call_count == 1

    def test_reloads_after_ttl_expires(self, mocker):
        mock_table = MagicMock()
        mock_table.query.return_value = _make_dynamo_response({"broker_submissions_enabled": True})
        mocker.patch("boto3.resource").return_value.Table.return_value = mock_table

        ff_module.get_flag(FeatureFlag.BROKER_SUBMISSIONS)
        # Expire cache
        ff_module._cache_loaded_at = time.time() - (ff_module._CACHE_TTL_SECONDS + 1)
        ff_module.get_flag(FeatureFlag.BROKER_SUBMISSIONS)

        assert mock_table.query.call_count == 2

    def test_invalidate_cache_forces_reload(self, mocker):
        mock_table = MagicMock()
        mock_table.query.return_value = _make_dynamo_response({"broker_submissions_enabled": True})
        mocker.patch("boto3.resource").return_value.Table.return_value = mock_table

        ff_module.get_flag(FeatureFlag.BROKER_SUBMISSIONS)
        ff_module.invalidate_cache()
        ff_module.get_flag(FeatureFlag.BROKER_SUBMISSIONS)

        assert mock_table.query.call_count == 2


# ── Fallbacks ─────────────────────────────────────────────────────────────────

class TestFallbacks:
    def setup_method(self):
        _reset_cache()

    def test_returns_default_for_unknown_flag(self, mocker):
        mock_table = MagicMock()
        mock_table.query.return_value = {"Items": []}
        mocker.patch("boto3.resource").return_value.Table.return_value = mock_table

        # Unknown flag — returns True (safe default)
        result = ff_module.get_flag("nonexistent_flag")
        assert result is True

    def test_explicit_default_overrides_global_default(self, mocker):
        mock_table = MagicMock()
        mock_table.query.return_value = {"Items": []}
        mocker.patch("boto3.resource").return_value.Table.return_value = mock_table

        result = ff_module.get_flag("nonexistent_flag", default=False)
        assert result is False

    def test_dynamodb_failure_returns_cached_value(self, mocker):
        # Seed cache manually
        ff_module._cache = {"broker_submissions_enabled": True}
        ff_module._cache_loaded_at = time.time() - (ff_module._CACHE_TTL_SECONDS + 1)

        mock_table = MagicMock()
        mock_table.query.side_effect = Exception("DynamoDB unavailable")
        mocker.patch("boto3.resource").return_value.Table.return_value = mock_table

        # Should not raise — falls back to stale cache
        result = ff_module.get_flag(FeatureFlag.BROKER_SUBMISSIONS)
        assert result is True

    def test_dynamodb_failure_with_empty_cache_returns_default(self, mocker):
        _reset_cache()

        mock_table = MagicMock()
        mock_table.query.side_effect = Exception("DynamoDB unavailable")
        mocker.patch("boto3.resource").return_value.Table.return_value = mock_table

        # Falls back to _DEFAULTS
        result = ff_module.get_flag(FeatureFlag.BROKER_SUBMISSIONS)
        assert result is True  # default is True


# ── Flag name handling ────────────────────────────────────────────────────────

class TestFlagNames:
    def setup_method(self):
        _reset_cache()

    def test_accepts_enum_value(self, mocker):
        mock_table = MagicMock()
        mock_table.query.return_value = _make_dynamo_response({"alerts_enabled": False})
        mocker.patch("boto3.resource").return_value.Table.return_value = mock_table

        assert ff_module.get_flag(FeatureFlag.ALERTS) is False

    def test_accepts_string_value(self, mocker):
        mock_table = MagicMock()
        mock_table.query.return_value = _make_dynamo_response({"alerts_enabled": False})
        mocker.patch("boto3.resource").return_value.Table.return_value = mock_table

        assert ff_module.get_flag("alerts_enabled") is False
