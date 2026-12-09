from io import BytesIO

import pytest
from PIL import Image, ImageDraw

from app.core.exceptions import InvalidImageError
from app.services.images import process_signature


def _png(image: Image.Image) -> bytes:
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def test_crops_transparent_margins() -> None:
    image = Image.new("RGBA", (240, 120), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.line((80, 60, 160, 60), fill=(0, 0, 0, 255), width=8)

    result = process_signature(_png(image), remove_background=False)

    assert result.width < 240
    assert result.height < 120
    assert result.sha256
    assert Image.open(BytesIO(result.data)).mode == "RGBA"


def test_removes_light_background() -> None:
    image = Image.new("RGB", (180, 100), (255, 255, 255))
    draw = ImageDraw.Draw(image)
    draw.line((50, 50, 130, 50), fill=(10, 10, 10), width=6)

    result = process_signature(_png(image), remove_background=True)

    output = Image.open(BytesIO(result.data)).convert("RGBA")
    assert output.getpixel((0, 0))[3] == 0
    assert output.width < 180


def test_rejects_non_image() -> None:
    with pytest.raises(InvalidImageError):
        process_signature(b"no es una imagen", remove_background=False)


def test_rejects_blank_image() -> None:
    image = Image.new("RGBA", (100, 60), (0, 0, 0, 0))

    with pytest.raises(InvalidImageError):
        process_signature(_png(image), remove_background=False)
