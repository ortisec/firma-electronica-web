from fastapi import Request

from app.core.config import Settings


def client_ip(request: Request, settings: Settings) -> str:
    """IP del cliente; respeta X-Forwarded-For solo detras de un proxy."""

    if settings.trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()[:60]
    if request.client is not None:
        return request.client.host
    return "unknown"
