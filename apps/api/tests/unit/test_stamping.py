import hashlib
from io import BytesIO

import pytest
from PIL import Image
from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject

from app.services.stamping import (
    EvidenceData,
    StampedSignature,
    effective_box,
    page_geometry,
    stamp_pdf,
)


def signature_image(width: int = 80, height: int = 30) -> bytes:
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    image.putpixel((1, 1), (0, 0, 0, 255))
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def build_pdf(*, pages: list[tuple[float, float, int]] | None = None) -> bytes:
    writer = PdfWriter()
    for width, height, rotation in pages or [(595, 842, 0)]:
        page = writer.add_blank_page(width=width, height=height)
        page.rotation = rotation
    buffer = BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def apply(matrix: tuple[float, ...], point: tuple[float, float]) -> tuple[float, float]:
    a, b, c, d, e, f = matrix
    x, y = point
    return (a * x + c * y + e, b * x + d * y + f)


def evidence() -> EvidenceData:
    return EvidenceData(
        document_id="11111111-1111-1111-1111-111111111111",
        filename="contrato.pdf",
        page_count=1,
        original_sha256="a" * 64,
        signed_sha256="",
        signer_name="Ana Perez",
        signer_email="ana@example.test",
        signature_count=1,
        placements=[{"page_number": 1, "x": 0.1, "y": 0.7}],
        audit_sequence=2,
        audit_hash="b" * 64,
        created_at=__import__("datetime").datetime(
            2026, 12, 9, 12, 0, tzinfo=__import__("datetime").UTC
        ),
    )


@pytest.mark.parametrize(
    ("rotation", "display", "corners"),
    [
        (
            0,
            (200, 400),
            {(0, 0): (10, 20), (200, 400): (210, 420)},
        ),
        (
            90,
            (400, 200),
            {(0, 0): (210, 20), (400, 200): (10, 420)},
        ),
        (
            180,
            (200, 400),
            {(0, 0): (210, 420), (200, 400): (10, 20)},
        ),
        (
            270,
            (400, 200),
            {(0, 0): (10, 420), (400, 200): (210, 20)},
        ),
    ],
)
def test_page_geometry_maps_display_corners(rotation, display, corners) -> None:
    geometry = page_geometry(rotation, (10, 20, 200, 400))

    assert (geometry.width, geometry.height) == display
    for source, target in corners.items():
        assert apply(geometry.matrix, source) == pytest.approx(target)


def test_page_geometry_rejects_unsupported_rotation() -> None:
    from app.core.exceptions import InvalidPdfError

    with pytest.raises(InvalidPdfError):
        page_geometry(45, (0, 0, 100, 100))


def test_effective_box_uses_cropbox_intersection() -> None:
    data = build_pdf()
    reader = PdfReader(BytesIO(data))
    page = reader.pages[0]
    page.cropbox = RectangleObject([20, 30, 400, 500])

    left, bottom, width, height = effective_box(page)

    assert (left, bottom) == (20, 30)
    assert (width, height) == pytest.approx((380, 470))


def test_stamp_pdf_adds_evidence_and_registers_hashes() -> None:
    original = build_pdf(pages=[(595, 842, 0), (595, 842, 90), (595, 842, 180), (595, 842, 270)])
    signature = StampedSignature(
        page_number=2,
        x=0.4,
        y=0.7,
        width=0.25,
        height=0.1,
        rotation=90,
        image=signature_image(),
        image_width=80,
        image_height=30,
    )

    stamped = stamp_pdf(original, signatures=[signature], evidence=evidence())

    assert stamped.sha256 == hashlib.sha256(stamped.data).hexdigest()
    assert stamped.content_sha256 != stamped.sha256
    assert len(stamped.sha256) == 64

    reader = PdfReader(BytesIO(stamped.data))
    assert len(reader.pages) == 5
    assert [int(page.rotation or 0) for page in reader.pages[:4]] == [0, 90, 180, 270]

    stamped_page = reader.pages[1]
    xobjects = stamped_page.get("/Resources", {}).get("/XObject", {})
    assert len(xobjects) >= 1


def test_evidence_page_contains_hashes() -> None:
    original = build_pdf()
    stamped = stamp_pdf(original, signatures=[], evidence=evidence())

    reader = PdfReader(BytesIO(stamped.data))
    text = reader.pages[-1].extract_text()

    assert "CONSTANCIA DE FIRMA" in text
    assert "a" * 64 in text.replace(" ", "")
    assert stamped.content_sha256[:16] in text.replace(" ", "")
