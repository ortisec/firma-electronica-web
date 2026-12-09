import pytest

from app.services.storage import LocalStorage


def test_local_storage_roundtrip(tmp_path) -> None:
    storage = LocalStorage(tmp_path)

    storage.save("tenants/1/documentos/a.pdf", b"%PDF-1.7", "application/pdf")

    assert storage.read("tenants/1/documentos/a.pdf") == b"%PDF-1.7"
    assert (tmp_path / "tenants/1/documentos/a.pdf").exists()

    storage.delete("tenants/1/documentos/a.pdf")
    assert not (tmp_path / "tenants/1/documentos/a.pdf").exists()
    storage.delete("tenants/1/documentos/a.pdf")


def test_local_storage_rejects_traversal(tmp_path) -> None:
    storage = LocalStorage(tmp_path)

    with pytest.raises(ValueError):
        storage.save("../fuera.pdf", b"x", "application/pdf")
