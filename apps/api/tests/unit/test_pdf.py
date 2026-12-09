import hashlib
from io import BytesIO

import pytest
from pypdf import PdfWriter

from app.core.exceptions import InvalidPdfError
from app.services.pdf import inspect_pdf


def build_pdf(*, pages: int = 1, width: float = 595, height: float = 842) -> bytes:
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=width, height=height)
    buffer = BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def test_inspect_pdf_extracts_pages_and_hash() -> None:
    data = build_pdf(pages=2, width=612, height=792)

    info = inspect_pdf(data)

    assert info.page_count == 2
    assert info.sha256 == hashlib.sha256(data).hexdigest()
    assert len(info.pages) == 2
    assert info.pages[0].number == 1
    assert info.pages[0].width == pytest.approx(612, abs=0.1)
    assert info.pages[0].height == pytest.approx(792, abs=0.1)
    assert info.pages[0].rotation == 0


def test_inspect_pdf_rejects_non_pdf_data() -> None:
    with pytest.raises(InvalidPdfError):
        inspect_pdf(b"esto no es un pdf")


def test_inspect_pdf_rejects_truncated_file() -> None:
    with pytest.raises(InvalidPdfError):
        inspect_pdf(b"%PDF-1.7\ncontenido incompleto")


def test_inspect_pdf_rejects_javascript() -> None:
    from pypdf.actions import JavaScript

    writer = PdfWriter()
    writer.add_blank_page(width=595, height=842)
    writer.add_open_action(JavaScript("app.alert('hola')"))
    buffer = BytesIO()
    writer.write(buffer)

    with pytest.raises(InvalidPdfError, match="JavaScript"):
        inspect_pdf(buffer.getvalue())


def test_inspect_pdf_rejects_too_many_pages(monkeypatch) -> None:
    from app.services import pdf

    monkeypatch.setattr(pdf, "MAX_PAGES", 1)
    data = build_pdf(pages=2)

    with pytest.raises(InvalidPdfError, match="limite"):
        inspect_pdf(data)
