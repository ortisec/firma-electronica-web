from dataclasses import dataclass
from hashlib import sha256
from io import BytesIO

from PIL import Image, ImageChops, UnidentifiedImageError

from app.core.exceptions import InvalidImageError

MAX_DIMENSION = 2000
MIN_DIMENSION = 8
BACKGROUND_THRESHOLD = 235
BACKGROUND_FEATHER = 30
CROP_MARGIN = 8


@dataclass(frozen=True)
class ProcessedImage:
    data: bytes
    width: int
    height: int
    sha256: str


def _alpha_lut() -> list[int]:
    """Convierte luminancia en alfa: blanco transparente, trazo opaco."""

    lut: list[int] = []
    opaque_limit = BACKGROUND_THRESHOLD - BACKGROUND_FEATHER

    for value in range(256):
        if value >= BACKGROUND_THRESHOLD:
            lut.append(0)
        elif value <= opaque_limit:
            lut.append(255)
        else:
            ratio = (BACKGROUND_THRESHOLD - value) / BACKGROUND_FEATHER
            lut.append(round(ratio * 255))

    return lut


def _remove_light_background(image: Image.Image) -> Image.Image:
    gray = image.convert("L")
    result = image.copy()
    result.putalpha(gray.point(_alpha_lut()))
    return result


def _content_bbox(image: Image.Image) -> tuple[int, int, int, int] | None:
    alpha = image.getchannel("A")
    if alpha.getextrema()[0] < 255:
        return alpha.getbbox()

    white = Image.new("RGB", image.size, (255, 255, 255))
    return ImageChops.difference(image.convert("RGB"), white).getbbox()


def _crop_with_margin(image: Image.Image, bbox: tuple[int, int, int, int]) -> Image.Image:
    left = max(bbox[0] - CROP_MARGIN, 0)
    top = max(bbox[1] - CROP_MARGIN, 0)
    right = min(bbox[2] + CROP_MARGIN, image.width)
    bottom = min(bbox[3] + CROP_MARGIN, image.height)
    return image.crop((left, top, right, bottom))


def process_signature(data: bytes, *, remove_background: bool) -> ProcessedImage:
    """Normaliza una firma a PNG con transparencia y recorte al trazo."""

    if not data:
        raise InvalidImageError("La imagen esta vacia")

    try:
        with Image.open(BytesIO(data)) as source:
            source.load()
            image = source.convert("RGBA")
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise InvalidImageError("El archivo no es una imagen valida") from exc

    if remove_background:
        image = _remove_light_background(image)

    bbox = _content_bbox(image)
    if bbox is None:
        raise InvalidImageError("La imagen no contiene una firma visible")

    image = _crop_with_margin(image, bbox)

    if max(image.size) > MAX_DIMENSION:
        image.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.LANCZOS)

    if min(image.size) < MIN_DIMENSION:
        raise InvalidImageError("La firma es demasiado pequena")

    buffer = BytesIO()
    image.save(buffer, format="PNG", optimize=True)
    png = buffer.getvalue()

    return ProcessedImage(
        data=png,
        width=image.width,
        height=image.height,
        sha256=sha256(png).hexdigest(),
    )
