import json

from handler import app
from service import UserService
from shared.auth import require_auth, require_role, get_user_id
from shared.constants import Role
from shared.dynamodb import ok
from shared.exceptions import ValidationError

_svc = UserService()


# ── Own profile ───────────────────────────────────────────────────────────────

@app.get("/v1/users/me")
@require_auth
def get_my_profile():
    return ok(_svc.get_user(get_user_id()))


@app.put("/v1/users/me")
@require_auth
def update_my_profile():
    return ok(_svc.update_user(get_user_id(), _body()))


# ── Saved properties ──────────────────────────────────────────────────────────

@app.get("/v1/users/me/saved-properties")
@require_auth
def get_saved():
    params = app.current_event.query_string_parameters or {}
    return _svc.list_saved(
        get_user_id(),
        page_token=params.get("page_token"),
        limit=min(int(params.get("limit", 20)), 100),
    )


@app.post("/v1/users/me/saved-properties")
@require_auth
def save_property():
    body = _body()
    pid = body.get("property_id")
    if not pid:
        raise ValidationError("property_id is required")
    return ok(_svc.save_property(get_user_id(), pid))


@app.delete("/v1/users/me/saved-properties/<property_id>")
@require_auth
def unsave_property(property_id: str):
    _svc.unsave_property(get_user_id(), property_id)
    return ok({"removed": True})


# ── Enquiry history ───────────────────────────────────────────────────────────

@app.get("/v1/users/me/enquiries")
@require_auth
def get_my_enquiries():
    params = app.current_event.query_string_parameters or {}
    return _svc.list_my_enquiries(
        get_user_id(),
        page_token=params.get("page_token"),
        limit=min(int(params.get("limit", 20)), 100),
    )


# ── Search alerts ─────────────────────────────────────────────────────────────

@app.get("/v1/users/me/alerts")
@require_auth
def get_alerts():
    return ok(_svc.list_alerts(get_user_id()))


@app.post("/v1/users/me/alerts")
@require_auth
def create_alert():
    return ok(_svc.create_alert(get_user_id(), _body()))


@app.put("/v1/users/me/alerts/<alert_id>")
@require_auth
def update_alert(alert_id: str):
    return ok(_svc.update_alert(get_user_id(), alert_id, _body()))


@app.delete("/v1/users/me/alerts/<alert_id>")
@require_auth
def delete_alert(alert_id: str):
    _svc.delete_alert(get_user_id(), alert_id)
    return ok({"deleted": True})


# ── Admin: user management ────────────────────────────────────────────────────

@app.get("/v1/users")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def list_users():
    params = app.current_event.query_string_parameters or {}
    return _svc.list_users(
        role=params.get("role"),
        page_token=params.get("page_token"),
        limit=min(int(params.get("limit", 50)), 200),
    )


@app.get("/v1/users/<user_id>")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def get_user(user_id: str):
    return ok(_svc.get_user(user_id))


@app.patch("/v1/users/<user_id>/role")
@require_role(Role.SUPER_ADMIN)
def change_role(user_id: str):
    body = _body()
    role = body.get("role")
    if not role:
        raise ValidationError("role is required")
    return ok(_svc.change_role(user_id, role))


@app.patch("/v1/users/<user_id>/status")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def set_status(user_id: str):
    body = _body()
    active = body.get("is_active")
    if active is None:
        raise ValidationError("is_active is required")
    return ok(_svc.set_active(user_id, bool(active)))


# ── Helpers ───────────────────────────────────────────────────────────────────

def _body() -> dict:
    try:
        raw = app.current_event.body
        return json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        raise ValidationError("Invalid JSON body")
