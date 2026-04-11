import json

from handler import app
from service import EnquiryService
from shared.auth import require_auth, require_role, get_user_id
from shared.constants import Role
from shared.dynamodb import ok
from shared.exceptions import ValidationError, ForbiddenError

_svc = EnquiryService()


@app.post("/v1/enquiries")
@require_auth
def submit_enquiry():
    return ok(_svc.create(get_user_id(), _body()))


@app.get("/v1/enquiries/<enquiry_id>")
@require_auth
def get_enquiry(enquiry_id: str):
    enq = _svc.get(enquiry_id)
    # Users can only view their own enquiries
    from shared.auth import get_role
    from shared.constants import Role
    role = get_role()
    if role not in (Role.ADMIN, Role.SUPER_ADMIN) and enq.get("user_id") != get_user_id():
        raise ForbiddenError("Access denied.")
    return ok(enq)


@app.patch("/v1/enquiries/<enquiry_id>/status")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def update_status(enquiry_id: str):
    return ok(_svc.update_status(enquiry_id, _body()))


@app.post("/v1/enquiries/<enquiry_id>/reply")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def reply(enquiry_id: str):
    body = _body()
    message = body.get("message", "").strip()
    if not message:
        raise ValidationError("message is required")
    return ok(_svc.send_reply(enquiry_id, message, admin_id=get_user_id()))


def _body() -> dict:
    try:
        raw = app.current_event.body
        return json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        raise ValidationError("Invalid JSON body")
