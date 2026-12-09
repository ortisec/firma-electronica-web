import hashlib
from dataclasses import dataclass
from io import BytesIO

from pypdf import PdfReader

from app.core.exceptions import InvalidPdfError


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
