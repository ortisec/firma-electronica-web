import hashlib
from dataclasses import dataclass
from datetime import UTC, datetime
from io import BytesIO
from typing import Any

from pypdf import PdfReader, PdfWriter, Transformation
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as pdf_canvas

from app.core.exceptions import InvalidPdfError, SigningError

ROTATIONS = {0, 90, 180, 270}
Matrix = tuple[float, float, float, float, float, float]


@dataclass(frozen=True)
class StampedSignature:
    page_number: int
    x: float
    y: float
    width: float
    height: float
    rotation: float
    image: bytes
    image_width: int
    image_height: int


@dataclass(frozen=True)
class PageGeometry:
    """Mapeo entre la pagina tal como se ve y su contenido sin girar."""

    width: float
    height: float
    matrix: Matrix


@dataclass(frozen=True)
class EvidenceData:
    document_id: str
    filename: str
    page_count: int
    original_sha256: str
    signed_sha256: str
    signer_name: str
    signer_email: str
    signature_count: int
    placements: list[dict[str, Any]]
    audit_sequence: int | None
    audit_hash: str | None
    created_at: datetime


@dataclass(frozen=True)
class StampedPdf:
    data: bytes
    content_sha256: str
    sha256: str
    page_count: int


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def page_geometry(rotation: int, box: tuple[float, float, float, float]) -> PageGeometry:
    """Calcula el tamano visible y la matriz que lleva el contenido girado.

    `box` es (izquierda, abajo, ancho, alto) en coordenadas del PDF. La matriz
    transforma puntos de la pagina visible (origen abajo-izquierda, ancho y alto
    visibles) a coordenadas del contenido.
    """

    left, bottom, width, height = box
    angle = int(round(rotation)) % 360
    if angle not in ROTATIONS:
        raise InvalidPdfError(
            "El documento usa una rotacion de pagina no soportada (solo 0, 90, 180 o 270)"
        )

    if angle in (0, 180):
        display_width, display_height = width, height
    else:
        display_width, display_height = height, width

    if angle == 0:
        matrix: Matrix = (1, 0, 0, 1, left, bottom)
    elif angle == 90:
        # La pagina visible tiene el contenido girado 90 grados en sentido horario.
        matrix = (0, 1, -1, 0, left + width, bottom)
    elif angle == 180:
        matrix = (-1, 0, 0, -1, left + width, bottom + height)
    else:  # 270
        matrix = (0, -1, 1, 0, left, bottom + height)

    return PageGeometry(width=display_width, height=display_height, matrix=matrix)


def effective_box(page: Any) -> tuple[float, float, float, float]:
    """Interseccion de CropBox y MediaBox; si es invalida usa el MediaBox."""

    media = page.mediabox
    crop = page.cropbox

    left = max(float(crop.left), float(media.left))
    bottom = max(float(crop.bottom), float(media.bottom))
    right = min(float(crop.right), float(media.right))
    top = min(float(crop.top), float(media.top))

    if right <= left or top <= bottom:
        return (
            float(media.left),
            float(media.bottom),
            float(media.width),
            float(media.height),
        )

    return (left, bottom, right - left, top - bottom)


def _draw_signature(
    canvas: pdf_canvas.Canvas,
    signature: StampedSignature,
    geometry: PageGeometry,
) -> None:
    width = signature.width * geometry.width
    height = signature.height * geometry.height
    if width <= 0 or height <= 0:
        return

    center_x = (signature.x + signature.width / 2) * geometry.width
    center_y = geometry.height - (signature.y + signature.height / 2) * geometry.height

    # Equivalente a object-fit: contain del editor.
    image_ratio = signature.image_width / signature.image_height
    box_ratio = width / height
    if image_ratio > box_ratio:
        draw_width = width
        draw_height = width / image_ratio
    else:
        draw_height = height
        draw_width = height * image_ratio

    canvas.saveState()
    canvas.translate(center_x, center_y)
    canvas.rotate(-signature.rotation)
    canvas.drawImage(
        ImageReader(BytesIO(signature.image)),
        -draw_width / 2,
        -draw_height / 2,
        width=draw_width,
        height=draw_height,
        mask="auto",
        preserveAspectRatio=False,
    )
    canvas.restoreState()


def _render_overlay(
    *,
    geometry: PageGeometry,
    signatures: list[StampedSignature],
) -> PdfReader:
    buffer = BytesIO()
    canvas = pdf_canvas.Canvas(buffer, pagesize=(geometry.width, geometry.height))
    for signature in signatures:
        _draw_signature(canvas, signature, geometry)
    canvas.showPage()
    canvas.save()
    buffer.seek(0)
    return PdfReader(buffer)


def _safe(text: str) -> str:
    return text.encode("cp1252", errors="replace").decode("cp1252")


def _fit(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    return text[: limit - 1] + "…"


def render_evidence(evidence: EvidenceData) -> bytes:
    buffer = BytesIO()
    canvas = pdf_canvas.Canvas(buffer, pagesize=A4)
    width, height = A4
    margin = 56
    cursor = height - margin

    canvas.setTitle("Constancia de firma electronica")
    canvas.setAuthor("Firma Electronica")

    canvas.setFillColorRGB(0, 0, 0)
    canvas.setFont("Helvetica-Bold", 18)
    canvas.drawString(margin, cursor, "CONSTANCIA DE FIRMA")
    cursor -= 22
    canvas.setFont("Helvetica", 10)
    canvas.setFillColorRGB(0.35, 0.35, 0.35)
    canvas.drawString(margin, cursor, "Documento firmado electronicamente en este sistema.")
    cursor -= 24

    def rule() -> None:
        nonlocal cursor
        canvas.setStrokeColorRGB(0.85, 0.85, 0.85)
        canvas.setLineWidth(0.6)
        canvas.line(margin, cursor, width - margin, cursor)
        cursor -= 18

    def label(text: str) -> None:
        nonlocal cursor
        canvas.setFillColorRGB(0.42, 0.42, 0.42)
        canvas.setFont("Helvetica", 7.5)
        canvas.drawString(margin, cursor, text.upper())
        cursor -= 13

    def value(text: str, *, font: str = "Helvetica", size: float = 10) -> None:
        nonlocal cursor
        canvas.setFillColorRGB(0, 0, 0)
        canvas.setFont(font, size)
        canvas.drawString(margin, cursor, _safe(_fit(text, 96)))
        cursor -= 18

    rule()
    label("Documento")
    value(_fit(evidence.filename, 74))
    label("Identificador")
    value(evidence.document_id, font="Courier", size=8.5)
    label("Paginas originales")
    value(str(evidence.page_count))
    label("Firmas estampadas")
    value(str(evidence.signature_count))

    pages_with_signatures: dict[int, int] = {}
    for placement in evidence.placements:
        page_number = int(placement.get("page_number", 0))
        pages_with_signatures[page_number] = pages_with_signatures.get(page_number, 0) + 1
    if pages_with_signatures:
        detail = " · ".join(
            f"Pag. {page_number}: {count}"
            for page_number, count in sorted(pages_with_signatures.items())
        )
        label("Detalle por pagina")
        value(detail)

    cursor -= 4
    rule()
    label("SHA-256 del documento original")
    value(evidence.original_sha256, font="Courier", size=8)
    label("SHA-256 del contenido firmado")
    value(evidence.signed_sha256, font="Courier", size=8)
    if evidence.audit_hash:
        label("Hash de auditoria previo")
        value(evidence.audit_hash, font="Courier", size=8)
    if evidence.audit_sequence is not None:
        label("Eventos de auditoria")
        value(str(evidence.audit_sequence))

    cursor -= 4
    rule()
    label("Firmante")
    value(
        f"{evidence.signer_name} <{evidence.signer_email}>",
        size=9.5,
    )
    label("Fecha y hora (UTC)")
    value(evidence.created_at.astimezone(UTC).strftime("%Y-%m-%d %H:%M:%S UTC"))

    cursor -= 4
    rule()
    canvas.setFillColorRGB(0.42, 0.42, 0.42)
    canvas.setFont("Helvetica", 8)
    canvas.drawString(
        margin,
        cursor,
        "Las posiciones de cada firma quedan registradas en la auditoria del documento.",
    )
    cursor -= 11
    canvas.drawString(
        margin,
        cursor,
        "Verifique la integridad comparando los hashes SHA-256 con los del archivo.",
    )

    canvas.showPage()
    canvas.save()
    buffer.seek(0)
    return buffer.getvalue()


def stamp_pdf(
    original: bytes,
    *,
    signatures: list[StampedSignature],
    evidence: EvidenceData,
) -> StampedPdf:
    try:
        reader = PdfReader(BytesIO(original), strict=False)
    except Exception as exc:  # pragma: no cover - el original ya fue validado
        raise InvalidPdfError("No fue posible leer el PDF original") from exc

    if reader.is_encrypted:
        raise SigningError("El PDF esta protegido y no se puede firmar")

    by_page: dict[int, list[StampedSignature]] = {}
    for signature in signatures:
        by_page.setdefault(signature.page_number, []).append(signature)

    writer = PdfWriter(clone_from=reader)

    for index, page in enumerate(writer.pages, start=1):
        placed = by_page.get(index)
        if not placed:
            continue

        geometry = page_geometry(int(page.rotation or 0), effective_box(page))
        overlay = _render_overlay(geometry=geometry, signatures=placed)
        page.merge_transformed_page(
            overlay.pages[0], Transformation(ctm=geometry.matrix), over=True
        )

    content_buffer = BytesIO()
    writer.write(content_buffer)
    content = content_buffer.getvalue()

    evidence_data = EvidenceData(
        document_id=evidence.document_id,
        filename=evidence.filename,
        page_count=evidence.page_count,
        original_sha256=evidence.original_sha256,
        signed_sha256=sha256_hex(content),
        signer_name=evidence.signer_name,
        signer_email=evidence.signer_email,
        signature_count=evidence.signature_count,
        placements=evidence.placements,
        audit_sequence=evidence.audit_sequence,
        audit_hash=evidence.audit_hash,
        created_at=evidence.created_at,
    )
    evidence_pdf = render_evidence(evidence_data)

    final_writer = PdfWriter(clone_from=PdfReader(BytesIO(content)))
    final_writer.add_page(PdfReader(BytesIO(evidence_pdf)).pages[0])

    final_buffer = BytesIO()
    final_writer.write(final_buffer)
    final = final_buffer.getvalue()

    return StampedPdf(
        data=final,
        content_sha256=sha256_hex(content),
        sha256=sha256_hex(final),
        page_count=len(reader.pages) + 1,
    )
