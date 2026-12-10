"""One error shape for every failure the API can return."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException

logger = logging.getLogger(__name__)

HTTP_ERROR_CODES = {404: "not_found", 405: "method_not_allowed"}


class ApiError(Exception):
    """A problem with the request that the caller can fix."""

    def __init__(self, code: str, message: str, field: str | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.field = field


class ErrorDetail(BaseModel):
    code: str
    message: str
    field: str | None = None


class ErrorResponse(BaseModel):
    error: ErrorDetail


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def invalid_request(_: Request, exc: ApiError) -> JSONResponse:
        return _error(422, exc.code, exc.message, exc.field)

    @app.exception_handler(RequestValidationError)
    async def failed_validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        problem = exc.errors()[0]
        field = str(problem["loc"][-1])
        if problem["type"] == "missing":
            return _error(422, "missing_parameter", f"Missing required parameter: {field}.", field)
        return _error(422, "invalid_parameter", f"Invalid value for {field}.", field)

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException) -> JSONResponse:
        code = HTTP_ERROR_CODES.get(exc.status_code, "http_error")
        return _error(exc.status_code, code, str(exc.detail))

    @app.exception_handler(Exception)
    async def unexpected(request: Request, exc: Exception) -> JSONResponse:
        logger.error("Unhandled error on %s %s", request.method, request.url.path, exc_info=exc)
        return _error(500, "internal_error", "Something went wrong on our side. Please try again.")


def _error(status: int, code: str, message: str, field: str | None = None) -> JSONResponse:
    body = ErrorResponse(error=ErrorDetail(code=code, message=message, field=field))
    return JSONResponse(status_code=status, content=body.model_dump())
