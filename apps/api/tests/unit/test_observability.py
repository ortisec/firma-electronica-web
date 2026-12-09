import json
import logging

from starlette.requests import Request

from app.core.config import Settings
from app.core.http import client_ip
from app.core.logging import JsonFormatter


def _request(
    headers: dict[str, str], client: tuple[str, int] | None = ("10.0.0.5", 1234)
) -> Request:
    return Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/",
            "headers": [(key.lower().encode(), value.encode()) for key, value in headers.items()],
            "client": client,
        }
    )


def test_client_ip_uses_connection_by_default() -> None:
    request = _request({"x-forwarded-for": "203.0.113.9"})
    settings = Settings(trust_proxy_headers=False)

    assert client_ip(request, settings) == "10.0.0.5"


def test_client_ip_uses_first_forwarded_address() -> None:
    request = _request({"x-forwarded-for": "203.0.113.9, 10.0.0.1"})
    settings = Settings(trust_proxy_headers=True)

    assert client_ip(request, settings) == "203.0.113.9"


def test_client_ip_without_connection() -> None:
    request = _request({}, client=None)

    assert client_ip(request, Settings()) == "unknown"


def test_json_formatter_includes_request_fields() -> None:
    record = logging.LogRecord("app.access", logging.INFO, __file__, 10, "request", (), None)
    record.request_id = "abc12345"
    record.method = "GET"
    record.path = "/health"
    record.status_code = 200

    payload = json.loads(JsonFormatter().format(record))

    assert payload["message"] == "request"
    assert payload["request_id"] == "abc12345"
    assert payload["status_code"] == 200
    assert payload["level"] == "INFO"
