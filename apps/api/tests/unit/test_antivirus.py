import pytest

from app.core.config import Settings
from app.core.exceptions import (
    AntivirusUnavailableError,
    InfectedFileError,
)
from app.services import antivirus


class FakeSocket:
    def __init__(self, response: bytes) -> None:
        self.response = response
        self.sent = b""

    def __enter__(self) -> "FakeSocket":
        return self

    def __exit__(self, *args) -> None:
        return None

    def sendall(self, data: bytes) -> None:
        self.sent += data

    def recv(self, size: int) -> bytes:
        if not self.response:
            return b""
        chunk, self.response = self.response, b""
        return chunk


def _settings(**overrides) -> Settings:
    data = {"clamav_host": "clamav", "clamav_port": 3310}
    data.update(overrides)
    return Settings(**data)


def test_scan_skipped_without_host() -> None:
    antivirus.scan_bytes(b"%PDF-1.7", settings=Settings(clamav_host=""))


def test_scan_accepts_clean_file(monkeypatch) -> None:
    monkeypatch.setattr(
        antivirus.socket,
        "create_connection",
        lambda address, timeout: FakeSocket(b"stream: OK\0"),
    )

    antivirus.scan_bytes(b"%PDF-1.7", settings=_settings())


def test_scan_rejects_infected_file(monkeypatch) -> None:
    monkeypatch.setattr(
        antivirus.socket,
        "create_connection",
        lambda address, timeout: FakeSocket(b"stream: Eicar FOUND\0"),
    )

    with pytest.raises(InfectedFileError):
        antivirus.scan_bytes(b"%PDF-1.7", settings=_settings())


def test_scan_reports_unavailable_scanner(monkeypatch) -> None:
    def fail(address, timeout):
        raise OSError("sin conexion")

    monkeypatch.setattr(antivirus.socket, "create_connection", fail)

    with pytest.raises(AntivirusUnavailableError):
        antivirus.scan_bytes(b"%PDF-1.7", settings=_settings())
