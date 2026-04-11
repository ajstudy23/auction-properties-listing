"""Unit tests for shared/auth.py — role parsing and RBAC decorator."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "shared"))

from unittest.mock import MagicMock, patch
import pytest

from shared.constants import Role
from shared.exceptions import UnauthorizedError, ForbiddenError
import shared.auth as auth_module


# ── Helpers ───────────────────────────────────────────────────────────────────

def _make_app(claims: dict):
    """Build a mock APIGatewayRestResolver whose current_event returns given claims."""
    app = MagicMock()
    app.current_event.request_context.authorizer.claims = claims
    auth_module.set_app(app)
    return app


# ── get_user_id ───────────────────────────────────────────────────────────────

class TestGetUserId:
    def test_returns_sub(self):
        _make_app({"sub": "user-abc-123", "email": "test@example.com"})
        assert auth_module.get_user_id() == "user-abc-123"

    def test_raises_when_no_sub(self):
        _make_app({"email": "test@example.com"})
        with pytest.raises(UnauthorizedError):
            auth_module.get_user_id()

    def test_raises_when_empty_sub(self):
        _make_app({"sub": ""})
        with pytest.raises(UnauthorizedError):
            auth_module.get_user_id()


# ── get_role ──────────────────────────────────────────────────────────────────

class TestGetRole:
    def test_returns_super_admin_as_highest_precedence(self):
        _make_app({"sub": "u1", "cognito:groups": ["SUPER_ADMIN", "ADMIN"]})
        assert auth_module.get_role() == Role.SUPER_ADMIN

    def test_returns_admin(self):
        _make_app({"sub": "u1", "cognito:groups": ["ADMIN"]})
        assert auth_module.get_role() == Role.ADMIN

    def test_returns_broker(self):
        _make_app({"sub": "u1", "cognito:groups": ["BROKER"]})
        assert auth_module.get_role() == Role.BROKER

    def test_returns_investor(self):
        _make_app({"sub": "u1", "cognito:groups": ["INVESTOR"]})
        assert auth_module.get_role() == Role.INVESTOR

    def test_defaults_to_retail_buyer_when_no_groups(self):
        _make_app({"sub": "u1"})
        assert auth_module.get_role() == Role.RETAIL_BUYER

    def test_handles_comma_separated_groups_string(self):
        # API Gateway may serialise lists as comma-separated strings
        _make_app({"sub": "u1", "cognito:groups": "ADMIN,RETAIL_BUYER"})
        assert auth_module.get_role() == Role.ADMIN

    def test_handles_unknown_group_falls_back(self):
        _make_app({"sub": "u1", "cognito:groups": ["UNKNOWN_GROUP"]})
        assert auth_module.get_role() == Role.RETAIL_BUYER


# ── is_authenticated ──────────────────────────────────────────────────────────

class TestIsAuthenticated:
    def test_true_when_sub_present(self):
        _make_app({"sub": "user-1"})
        assert auth_module.is_authenticated() is True

    def test_false_when_no_sub(self):
        _make_app({})
        assert auth_module.is_authenticated() is False


# ── require_role decorator ────────────────────────────────────────────────────

class TestRequireRole:
    def test_allows_matching_role(self):
        _make_app({"sub": "u1", "cognito:groups": ["ADMIN"]})

        @auth_module.require_role(Role.ADMIN)
        def handler():
            return "ok"

        assert handler() == "ok"

    def test_raises_forbidden_for_insufficient_role(self):
        _make_app({"sub": "u1", "cognito:groups": ["RETAIL_BUYER"]})

        @auth_module.require_role(Role.ADMIN, Role.SUPER_ADMIN)
        def handler():
            return "ok"

        with pytest.raises(ForbiddenError):
            handler()

    def test_raises_unauthorized_when_no_sub(self):
        _make_app({})

        @auth_module.require_role(Role.ADMIN)
        def handler():
            return "ok"

        with pytest.raises(UnauthorizedError):
            handler()

    def test_allows_any_of_multiple_roles(self):
        _make_app({"sub": "u1", "cognito:groups": ["BROKER"]})

        @auth_module.require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
        def handler():
            return "ok"

        assert handler() == "ok"

    def test_preserves_function_name(self):
        @auth_module.require_role(Role.ADMIN)
        def my_handler():
            pass

        assert my_handler.__name__ == "my_handler"


# ── require_auth decorator ────────────────────────────────────────────────────

class TestRequireAuth:
    def test_allows_any_authenticated_user(self):
        _make_app({"sub": "u1", "cognito:groups": ["RETAIL_BUYER"]})

        @auth_module.require_auth
        def handler():
            return "ok"

        assert handler() == "ok"

    def test_rejects_unauthenticated(self):
        _make_app({})

        @auth_module.require_auth
        def handler():
            return "ok"

        with pytest.raises(UnauthorizedError):
            handler()


# ── set_app not called ────────────────────────────────────────────────────────

class TestSetAppNotCalled:
    def test_raises_runtime_error_when_app_none(self):
        auth_module._app = None
        with pytest.raises(RuntimeError, match="set_app"):
            auth_module.get_user_id()
