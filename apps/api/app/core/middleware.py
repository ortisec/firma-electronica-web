import logging
import re
import uuid
from time import perf_counter

from fastapi import Request, Response
from prometheus_client import Counter, Histogram
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

from app.core.config import get_settings
from app.core.http import client_ip

logger = logging.getLogger("app.access")

REQUESTS = Counter(
    "http_requests_total",
    "Solicitudes HTTP procesadas",
    ["method", "route", "status"],
)
LATENCY = Histogram(
    "http_request_duration_seconds",
    "Duracion de las solicitudes HTTP",
    ["method", "route"],
)

REQUEST_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]{8,64}$")
SKIP_LOG = {"/health", "/ready", "/metrics"}


def _route_label(request: Request) -> str:
    route = request.scope.get("route")
    path = getattr(route, "path", None)
    return path if isinstance(path, str) else "unmatched"


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Asigna un identificador, registra la peticion y expone metricas."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        settings = get_settings()
        incoming = request.headers.get("x-request-id", "")
        request_id = incoming if REQUEST_ID_PATTERN.match(incoming) else uuid.uuid4().hex

        start = perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            elapsed = (perf_counter() - start) * 1000
            logger.exception(
                "request failed",
                extra={
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.url.path,
                    "status_code": 500,
                    "duration_ms": round(elapsed, 1),
                    "client_ip": client_ip(request, settings),
                },
            )
            raise

        elapsed = (perf_counter() - start) * 1000
        route = _route_label(request)
        status_code = response.status_code

        if settings.metrics_enabled:
            REQUESTS.labels(request.method, route, str(status_code)).inc()
            LATENCY.labels(request.method, route).observe(elapsed / 1000)

        response.headers["X-Request-ID"] = request_id
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault(
            "Permissions-Policy", "geolocation=(), microphone=(), camera=()"
        )

        if request.url.path not in SKIP_LOG:
            logger.info(
                "request",
                extra={
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.url.path,
                    "status_code": status_code,
                    "duration_ms": round(elapsed, 1),
                    "client_ip": client_ip(request, settings),
                },
            )

        return response
