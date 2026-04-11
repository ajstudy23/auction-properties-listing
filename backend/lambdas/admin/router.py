import json

from handler import app
from service import AdminService
from shared.auth import require_role, get_user_id
from shared.constants import Role
from shared.dynamodb import ok
from shared.exceptions import ValidationError

_svc = AdminService()


# ── Broker submissions queue ──────────────────────────────────────────────────

@app.get("/v1/admin/submissions")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def list_submissions():
    params = app.current_event.query_string_parameters or {}
    return _svc.list_submissions(
        status=params.get("status", "pending"),
        page_token=params.get("page_token"),
        limit=min(int(params.get("limit", 20)), 100),
    )


@app.get("/v1/admin/submissions/<submission_id>")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def get_submission(submission_id: str):
    return ok(_svc.get_submission(submission_id))


@app.post("/v1/admin/submissions/<submission_id>/approve")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def approve_submission(submission_id: str):
    return ok(_svc.approve_submission(submission_id, admin_id=get_user_id()))


@app.post("/v1/admin/submissions/<submission_id>/reject")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def reject_submission(submission_id: str):
    body = _body()
    notes = body.get("admin_notes", "").strip()
    if not notes:
        raise ValidationError("admin_notes (rejection reason) is required.")
    return ok(_svc.reject_submission(submission_id, admin_notes=notes, admin_id=get_user_id()))


# ── Enquiry management ────────────────────────────────────────────────────────

@app.get("/v1/admin/enquiries")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def list_enquiries():
    params = app.current_event.query_string_parameters or {}
    return _svc.list_enquiries(
        status=params.get("status"),
        property_id=params.get("property_id"),
        page_token=params.get("page_token"),
        limit=min(int(params.get("limit", 20)), 100),
    )


# ── Audit log ─────────────────────────────────────────────────────────────────

@app.get("/v1/admin/audit-log")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def get_audit_log():
    params = app.current_event.query_string_parameters or {}
    return _svc.list_audit_log(
        entity_type=params.get("entity_type"),
        entity_id=params.get("entity_id"),
        page_token=params.get("page_token"),
        limit=min(int(params.get("limit", 50)), 200),
    )


# ── Feature flags ─────────────────────────────────────────────────────────────

@app.get("/v1/feature-flags")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def list_flags():
    return ok(_svc.list_flags())


@app.get("/v1/feature-flags/<flag_name>")
def get_flag(flag_name: str):
    # Public endpoint — no auth required (frontend reads flags on boot)
    return ok(_svc.get_flag(flag_name))


@app.put("/v1/feature-flags/<flag_name>")
@require_role(Role.SUPER_ADMIN)
def update_flag(flag_name: str):
    body = _body()
    is_enabled = body.get("is_enabled")
    if is_enabled is None:
        raise ValidationError("is_enabled (boolean) is required.")
    return ok(_svc.update_flag(flag_name, bool(is_enabled), updated_by=get_user_id()))


# ── Dashboard stats ───────────────────────────────────────────────────────────

@app.get("/v1/admin/stats")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def get_stats():
    return ok(_svc.get_stats())


# ── Helpers ───────────────────────────────────────────────────────────────────

def _body() -> dict:
    try:
        raw = app.current_event.body
        return json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        raise ValidationError("Invalid JSON body")
