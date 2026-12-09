import logging
import socket
import struct

from app.core.config import Settings
from app.core.exceptions import AntivirusUnavailableError, InfectedFileError

logger = logging.getLogger(__name__)

CHUNK_SIZE = 8192


def scan_bytes(data: bytes, *, settings: Settings) -> None:
    """Analiza el archivo con ClamAV via INSTREAM.

    Sin `CLAMAV_HOST` configurado no hace nada. Un fallo de conexion se trata
    como servicio no disponible para no aceptar archivos sin analizar.
    """

    if not settings.clamav_host:
        return

    try:
        with socket.create_connection(
            (settings.clamav_host, settings.clamav_port),
            timeout=settings.clamav_timeout,
        ) as sock:
            sock.sendall(b"zINSTREAM\0")
            for start in range(0, len(data), CHUNK_SIZE):
                chunk = data[start : start + CHUNK_SIZE]
                sock.sendall(struct.pack("!I", len(chunk)))
                sock.sendall(chunk)
            sock.sendall(struct.pack("!I", 0))

            response = b""
            while not response.endswith(b"\0") and len(response) < 4096:
                part = sock.recv(1024)
                if not part:
                    break
                response += part
    except OSError as exc:
        logger.warning("ClamAV no disponible: %s", exc)
        raise AntivirusUnavailableError(
            "El servicio de analisis de archivos no esta disponible"
        ) from exc

    result = response.rstrip(b"\0").decode("utf-8", errors="replace").strip()
    if not result.startswith("stream: OK"):
        logger.warning("ClamAV rechazo el archivo: %s", result)
        raise InfectedFileError("El archivo no supero el analisis de seguridad")
