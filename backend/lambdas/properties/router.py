"""
Route definitions for /v1/properties/*, /v1/meta/*, /v1/health
"""
import json
from typing import Optional

from aws_lambda_powertools.event_handler.exceptions import NotFoundError as PtNotFoundError

from handler import app
from service import PropertyService
from shared.auth import require_role, require_auth, get_user_id, get_role
from shared.constants import Role
from shared.dynamodb import ok
from shared.exceptions import ValidationError
from shared.middleware import logger

_svc = PropertyService()


# Fields hidden from public callers — admins/super-admins see them in full.
_PUBLIC_REDACTED_FIELDS = ("address",)


def _redact_for_public(prop: dict) -> dict:
    """Strip the street address from a property dict.

    The full address is only meaningful for admins managing the listing; public
    visitors get city/state/pincode which is enough to evaluate location.
    """
    return {k: v for k, v in prop.items() if k not in _PUBLIC_REDACTED_FIELDS}


def _is_admin_viewer() -> bool:
    return get_role() in (Role.ADMIN, Role.SUPER_ADMIN)


# ── Health ─────────────────────────────────────────────────────────────────────

@app.get("/v1/health")
def health():
    return ok({"status": "ok"})


# ── Meta endpoints (public) ────────────────────────────────────────────────────

@app.get("/v1/meta/banks")
def list_banks():
    return ok(_svc.list_banks())


@app.get("/v1/meta/cities")
def list_cities():
    return ok(_svc.list_cities())


@app.get("/v1/meta/property-types")
def list_property_types():
    return ok(_svc.list_property_types())


# ── Property listing & search (public) ────────────────────────────────────────

@app.get("/v1/properties")
def list_properties():
    params = app.current_event.query_string_parameters or {}
    result = _svc.list_properties(
        state_code   = params.get("state"),
        city_slug    = params.get("city"),
        property_type = params.get("type"),
        bank_slug    = params.get("bank"),
        min_price    = _int(params.get("min_price")),
        max_price    = _int(params.get("max_price")),
        auction_date_from = params.get("auction_date_from"),
        auction_date_to   = params.get("auction_date_to"),
        buying_timeline   = params.get("buying_timeline"),
        auction_mode = params.get("auction_mode"),
        page_token   = params.get("page_token"),
        limit        = min(_int(params.get("limit")) or 20, 100),
        sort_by      = params.get("sort_by", "auction_date"),
    )
    if not _is_admin_viewer():
        result["data"] = [_redact_for_public(p) for p in result.get("data", [])]
    return result


@app.get("/v1/properties/<property_id>")
def get_property(property_id: str):
    prop = _svc.get_property(property_id)
    if not _is_admin_viewer():
        prop = _redact_for_public(prop)
    return ok(prop)


# ── Property images (public read, admin write) ─────────────────────────────────

@app.get("/v1/properties/<property_id>/images")
def list_images(property_id: str):
    return ok(_svc.list_images(property_id))


@app.post("/v1/properties/<property_id>/images")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def upload_image_url(property_id: str):
    body = _body()
    filename = body.get("filename")
    content_type = body.get("content_type", "image/jpeg")
    if not filename:
        raise ValidationError("filename is required")
    return ok(_svc.generate_image_upload_url(property_id, filename, content_type))


@app.delete("/v1/properties/<property_id>/images/<image_key>")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def delete_image(property_id: str, image_key: str):
    _svc.delete_image(property_id, image_key)
    return ok({"deleted": True})


# ── Property videos (public read, admin write) ────────────────────────────────

@app.get("/v1/properties/<property_id>/videos")
def list_videos(property_id: str):
    return ok(_svc.list_videos(property_id))


@app.post("/v1/properties/<property_id>/videos")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def upload_video_url(property_id: str):
    body = _body()
    filename = body.get("filename")
    content_type = body.get("content_type", "video/mp4")
    if not filename:
        raise ValidationError("filename is required")
    return ok(_svc.generate_video_upload_url(property_id, filename, content_type))


@app.delete("/v1/properties/<property_id>/videos/<video_key>")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def delete_video(property_id: str, video_key: str):
    _svc.delete_video(property_id, video_key)
    return ok({"deleted": True})


# ── Documents (auth required for download) ────────────────────────────────────

@app.get("/v1/properties/<property_id>/documents")
@require_auth
def list_documents(property_id: str):
    return ok(_svc.list_documents(property_id))


@app.post("/v1/properties/<property_id>/documents")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def upload_document_url(property_id: str):
    body = _body()
    filename = body.get("filename")
    doc_type = body.get("doc_type", "other")
    if not filename:
        raise ValidationError("filename is required")
    return ok(_svc.generate_document_upload_url(property_id, filename, doc_type))


@app.delete("/v1/properties/<property_id>/documents/<doc_key>")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def delete_document(property_id: str, doc_key: str):
    _svc.delete_document(property_id, doc_key)
    return ok({"deleted": True})


# ── Admin CRUD ─────────────────────────────────────────────────────────────────

@app.post("/v1/properties")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def create_property():
    body = _body()
    admin_id = get_user_id()
    return ok(_svc.create_property(body, created_by=admin_id))


@app.put("/v1/properties/<property_id>")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def update_property(property_id: str):
    return ok(_svc.update_property(property_id, _body()))


@app.patch("/v1/properties/<property_id>/status")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def update_status(property_id: str):
    body = _body()
    status = body.get("status")
    if not status:
        raise ValidationError("status is required")
    return ok(_svc.update_status(property_id, status))


@app.delete("/v1/properties/<property_id>")
@require_role(Role.SUPER_ADMIN)
def delete_property(property_id: str):
    _svc.delete_property(property_id)
    return ok({"deleted": True})


# ── Helpers ────────────────────────────────────────────────────────────────────

def _body() -> dict:
    try:
        raw = app.current_event.body
        return json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        raise ValidationError("Invalid JSON body")


def _int(value: Optional[str]) -> Optional[int]:
    if value is None:
        return None
    try:
        return int(value)
    except (ValueError, TypeError):
        return None
