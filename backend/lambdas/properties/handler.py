import os
import json

from aws_lambda_powertools.event_handler import APIGatewayRestResolver
from aws_lambda_powertools.event_handler.api_gateway import CORSConfig
from aws_lambda_powertools.utilities.typing import LambdaContext

from shared import auth
from shared.middleware import logger, tracer, metrics
from shared.exceptions import AppError

_cors_origin = os.environ.get("CORS_ORIGIN", "http://localhost:5173")

cors_config = CORSConfig(
    allow_origin=_cors_origin,
    allow_headers=["Content-Type", "Authorization"],
)

app = APIGatewayRestResolver(cors=cors_config)
auth.set_app(app)

from router import *  # noqa: F401, F403, E402


@logger.inject_lambda_context(log_event=False)
@tracer.capture_lambda_handler
@metrics.log_metrics
def handler(event: dict, context: LambdaContext) -> dict:
    try:
        return app.resolve(event, context)
    except AppError as exc:
        logger.warning("Application error", error_code=exc.error_code, error_message=exc.message)
        return {
            "statusCode": exc.status_code,
            "headers": _cors_headers(event),
            "body": json.dumps(exc.to_dict()),
        }
    except Exception:
        logger.exception("Unhandled exception")
        return {
            "statusCode": 500,
            "headers": _cors_headers(event),
            "body": json.dumps({
                "success": False,
                "error": {"code": "INTERNAL_ERROR", "message": "An unexpected error occurred."},
            }),
        }


def _cors_headers(event: dict) -> dict:
    headers = event.get("headers") or {}
    req_origin = headers.get("origin") or headers.get("Origin") or ""
    # Echo back the request origin if it's localhost (local dev) or the configured origin
    allowed = req_origin if req_origin in ("http://localhost:5173", _cors_origin) else _cors_origin
    return {
        "Access-Control-Allow-Origin": allowed,
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
        "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
        "Content-Type": "application/json",
    }
