"""
JWT claims extraction and role-based access control.

Routes with API Gateway auth=NONE receive no authorizer context, so we decode
the Bearer token from the Authorization header directly when needed.
"""
from __future__ import annotations

import base64
import functools
import json
import time
from typing import Callable

from aws_lambda_powertools.event_handler import APIGatewayRestResolver

from shared.constants import Role, ROLE_PRECEDENCE
from shared.exceptions import UnauthorizedError, ForbiddenError

_app: APIGatewayRestResolver | None = None


def set_app(app: APIGatewayRestResolver) -> None:
    global _app
    _app = app


def _get_claims() -> dict:
    if _app is None:
        raise RuntimeError("auth.set_app() not called — register the resolver first.")

    # Path 1: API Gateway Cognito authorizer context (used for auth=COGNITO_USER_POOLS routes)
    try:
        claims = _app.current_event.request_context.authorizer.claims
        if claims:
            return claims
    except AttributeError:
        pass

    # Path 2: Decode JWT from Authorization header (used for auth=NONE routes)
    try:
        auth_header = (_app.current_event.headers or {}).get("Authorization") or \
                      (_app.current_event.headers or {}).get("authorization") or ""
        if auth_header.startswith("Bearer "):
            return _decode_jwt(auth_header[7:])
    except Exception:
        pass

    return {}


def _decode_jwt(token: str) -> dict:
    """Decode JWT payload without signature verification. Checks expiry only."""
    parts = token.split(".")
    if len(parts) != 3:
        return {}
    try:
        # Add padding to make base64 valid
        payload = parts[1] + "=" * (4 - len(parts[1]) % 4)
        claims = json.loads(base64.urlsafe_b64decode(payload))
        # Reject expired tokens
        if time.time() > claims.get("exp", 0):
            return {}
        return claims
    except Exception:
        return {}


def get_user_id() -> str:
    claims = _get_claims()
    sub = claims.get("sub")
    if not sub:
        raise UnauthorizedError("Missing or invalid authorization token.")
    return sub


def get_role() -> Role:
    claims = _get_claims()
    groups_raw = claims.get("cognito:groups", "")
    if isinstance(groups_raw, str):
        groups = [g.strip() for g in groups_raw.split(",") if g.strip()]
    else:
        groups = list(groups_raw)

    for role in ROLE_PRECEDENCE:
        if role.value in groups:
            return role
    return Role.RETAIL_BUYER


def get_email() -> str | None:
    return _get_claims().get("email")


def is_authenticated() -> bool:
    return bool(_get_claims().get("sub"))


def require_role(*allowed_roles: Role) -> Callable:
    def decorator(func: Callable) -> Callable:
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            if not is_authenticated():
                raise UnauthorizedError("Authentication required.")
            role = get_role()
            if role not in allowed_roles:
                raise ForbiddenError(
                    f"Access denied. Required: {[r.value for r in allowed_roles]}, "
                    f"your role: {role.value}"
                )
            return func(*args, **kwargs)
        return wrapper
    return decorator


def require_auth(func: Callable) -> Callable:
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        if not is_authenticated():
            raise UnauthorizedError("Authentication required.")
        return func(*args, **kwargs)
    return wrapper
