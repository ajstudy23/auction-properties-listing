"""Custom exceptions mapped to HTTP status codes by the error handler in each Lambda."""


class AppError(Exception):
    """Base class for all application errors."""
    status_code: int = 500
    error_code: str = "INTERNAL_ERROR"

    def __init__(self, message: str, error_code: str | None = None):
        super().__init__(message)
        self.message = message
        if error_code:
            self.error_code = error_code

    def to_dict(self) -> dict:
        return {
            "success": False,
            "error": {
                "code": self.error_code,
                "message": self.message,
            },
        }


class NotFoundError(AppError):
    status_code = 404
    error_code  = "NOT_FOUND"


class ForbiddenError(AppError):
    status_code = 403
    error_code  = "FORBIDDEN"


class UnauthorizedError(AppError):
    status_code = 401
    error_code  = "UNAUTHORIZED"


class ValidationError(AppError):
    status_code = 400
    error_code  = "VALIDATION_ERROR"


class ConflictError(AppError):
    status_code = 409
    error_code  = "CONFLICT"


class FeatureDisabledError(AppError):
    status_code = 403
    error_code  = "FEATURE_DISABLED"

    def __init__(self, flag_name: str):
        super().__init__(f"Feature '{flag_name}' is currently disabled.")
