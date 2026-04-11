import json

from handler import app
from service import SubmissionService
from shared.auth import require_role, get_user_id
from shared.constants import Role
from shared.dynamodb import ok
from shared.exceptions import ValidationError

_svc = SubmissionService()


@app.post("/v1/submissions")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def create_submission():
    return ok(_svc.create(get_user_id(), _body()))


@app.get("/v1/submissions")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def list_submissions():
    params = app.current_event.query_string_parameters or {}
    return _svc.list_own(
        get_user_id(),
        page_token=params.get("page_token"),
        limit=min(int(params.get("limit", 20)), 100),
    )


@app.get("/v1/submissions/<submission_id>")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def get_submission(submission_id: str):
    return ok(_svc.get_own(get_user_id(), submission_id))


@app.put("/v1/submissions/<submission_id>")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def update_submission(submission_id: str):
    return ok(_svc.update(get_user_id(), submission_id, _body()))


@app.delete("/v1/submissions/<submission_id>")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def withdraw_submission(submission_id: str):
    _svc.withdraw(get_user_id(), submission_id)
    return ok({"withdrawn": True})


# ── Submission media upload ───────────────────────────────────────────────────

@app.post("/v1/submissions/<submission_id>/images")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def upload_submission_image(submission_id: str):
    body = _body()
    return ok(_svc.generate_image_upload_url(
        get_user_id(), submission_id,
        body.get("filename", "image.jpg"),
        body.get("content_type", "image/jpeg"),
    ))


@app.delete("/v1/submissions/<submission_id>/images/<image_key>")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def delete_submission_image(submission_id: str, image_key: str):
    _svc.delete_submission_image(get_user_id(), submission_id, image_key)
    return ok({"deleted": True})


@app.post("/v1/submissions/<submission_id>/videos")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def upload_submission_video(submission_id: str):
    body = _body()
    return ok(_svc.generate_video_upload_url(
        get_user_id(), submission_id,
        body.get("filename", "video.mp4"),
        body.get("content_type", "video/mp4"),
    ))


@app.delete("/v1/submissions/<submission_id>/videos/<video_key>")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def delete_submission_video(submission_id: str, video_key: str):
    _svc.delete_submission_video(get_user_id(), submission_id, video_key)
    return ok({"deleted": True})


@app.post("/v1/submissions/<submission_id>/documents")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def upload_submission_document(submission_id: str):
    body = _body()
    return ok(_svc.generate_document_upload_url(
        get_user_id(), submission_id,
        body.get("filename", "document.pdf"),
        body.get("doc_type", "other"),
    ))


@app.delete("/v1/submissions/<submission_id>/documents/<doc_key>")
@require_role(Role.BROKER, Role.ADMIN, Role.SUPER_ADMIN)
def delete_submission_document(submission_id: str, doc_key: str):
    _svc.delete_submission_document(get_user_id(), submission_id, doc_key)
    return ok({"deleted": True})


def _body() -> dict:
    try:
        raw = app.current_event.body
        return json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        raise ValidationError("Invalid JSON body")
