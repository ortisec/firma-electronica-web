import hashlib
from dataclasses import dataclass
from io import BytesIO
from typing import Any

from pypdf import PdfReader
from pypdf.generic import IndirectObject

from app.core.exceptions import InvalidPdfError

MAX_PAGES = 500
ACTIVE_CONTENT_KEYS = {"/JS", "/JavaScript"}
ACTIVE_CONTENT_DEPTH = 7


def _has_active_content(node: Any, depth: int = 0) -> bool:
    """Detecta JavaScript en acciones, anotaciones o nombres del documento."""

    if depth > ACTIVE_CONTENT_DEPTH:
        return False

    if isinstance(node, IndirectObject):
        node = node.get_object()

    if isinstance(node, dict):
        for key, value in node.items():
            if key in ACTIVE_CONTENT_KEYS:
                return True
            if _has_active_content(value, depth + 1):
                return True
        return False

    if isinstance(node, list):
        return any(_has_active_content(item, depth + 1) for item in node)

    return False


@dataclass(frozen=True)
class PdfPageInfo:
    number: int
    width: float
    height: float
    rotation: int

    def as_dict(self) -> dict[str, float | int]:
        return {
            "number": self.number,
            "width": round(self.width, 2),
            "height": round(self.height, 2),
            "rotation": self.rotation,
        }


@dataclass(frozen=True)
class PdfInfo:
    sha256: str
    page_count: int
    pages: list[PdfPageInfo]


def inspect_pdf(data: bytes) -> PdfInfo:
    """Valida y extrae metadatos basicos de un PDF en memoria."""
    if not data.startswith(b"%PDF-"):
        raise InvalidPdfError("El archivo no tiene una cabecera PDF valida")

    try:
        reader = PdfReader(BytesIO(data), strict=False)
        if reader.is_encrypted:
            raise InvalidPdfError("Los PDF protegidos con contrasena no estan soportados")

        if len(reader.pages) > MAX_PAGES:
            raise InvalidPdfError(f"El PDF supera el limite de {MAX_PAGES} paginas")

        if _has_active_content(reader.trailer.get("/Root")):
            raise InvalidPdfError("El PDF contiene JavaScript o acciones no permitidas")

        pages: list[PdfPageInfo] = []
        for index, page in enumerate(reader.pages, start=1):
            box = page.mediabox
            pages.append(
                PdfPageInfo(
                    number=index,
                    width=float(box.width),
                    height=float(box.height),
                    rotation=int(page.rotation or 0),
                )
            )
    except InvalidPdfError:
        raise
    except Exception as exc:
        raise InvalidPdfError("No fue posible leer el PDF: archivo danado o invalido") from exc

    if not pages:
        raise InvalidPdfError("El PDF no contiene paginas")

    return PdfInfo(
        sha256=hashlib.sha256(data).hexdigest(),
        page_count=len(pages),
        pages=pages,
    )
