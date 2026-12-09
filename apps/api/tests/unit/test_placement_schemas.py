import uuid

import pytest
from pydantic import ValidationError

from app.modules.placements.schemas import PlacementInput


def _placement(**overrides) -> dict:
    data = {
        "signature_id": uuid.uuid4(),
        "page_number": 1,
        "x": 0.1,
        "y": 0.1,
        "width": 0.3,
        "height": 0.1,
        "rotation": 0,
    }
    data.update(overrides)
    return data


def test_accepts_placement_inside_page() -> None:
    placement = PlacementInput(**_placement(x=0.7, width=0.3))

    assert placement.x + placement.width == pytest.approx(1)


def test_rejects_placement_outside_page() -> None:
    with pytest.raises(ValidationError):
        PlacementInput(**_placement(x=0.8, width=0.3))


def test_rejects_invalid_page_number() -> None:
    with pytest.raises(ValidationError):
        PlacementInput(**_placement(page_number=0))


def test_rejects_negative_rotation_limits() -> None:
    with pytest.raises(ValidationError):
        PlacementInput(**_placement(rotation=200))


def test_accepts_rotated_placement_inside_page() -> None:
    placement = PlacementInput(**_placement(x=0.35, y=0.45, width=0.3, height=0.1, rotation=90))

    assert placement.rotation == 90


def test_rejects_rotated_placement_outside_page() -> None:
    with pytest.raises(ValidationError):
        PlacementInput(**_placement(x=0.35, y=0.85, width=0.3, height=0.1, rotation=90))


def test_accepts_tall_rotated_placement_touching_top() -> None:
    # Caja alta girada 90 grados: su y puede ser negativo y aun asi quedar
    # dentro de la pagina.
    placement = PlacementInput(**_placement(x=0.45, y=-0.1, width=0.1, height=0.3, rotation=90))

    assert placement.y == -0.1
