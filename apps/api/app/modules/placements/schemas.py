from math import cos, radians, sin
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class PlacementInput(BaseModel):
    signature_id: UUID
    page_number: int = Field(ge=1)
    x: float = Field(ge=-1, le=1)
    y: float = Field(ge=-1, le=1)
    width: float = Field(gt=0, le=1)
    height: float = Field(gt=0, le=1)
    rotation: float = Field(default=0, ge=-180, le=180)

    @model_validator(mode="after")
    def stays_inside_page(self) -> "PlacementInput":
        tolerance = 0.005
        angle = radians(self.rotation)
        cos_angle = abs(cos(angle))
        sin_angle = abs(sin(angle))

        # La rotacion se aplica alrededor del centro: hay que validar la caja
        # girada real, no solo las dimensiones originales.
        visual_width = self.width * cos_angle + self.height * sin_angle
        visual_height = self.width * sin_angle + self.height * cos_angle
        left = self.x + (self.width - visual_width) / 2
        top = self.y + (self.height - visual_height) / 2

        if left < -tolerance or left + visual_width > 1 + tolerance:
            raise ValueError("La firma se sale del ancho de la pagina")
        if top < -tolerance or top + visual_height > 1 + tolerance:
            raise ValueError("La firma se sale del alto de la pagina")
        return self


class PlacementBatch(BaseModel):
    items: list[PlacementInput] = Field(default_factory=list, max_length=100)


class PlacementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    signature_id: UUID
    page_number: int
    x: float
    y: float
    width: float
    height: float
    rotation: float


class PlacementList(BaseModel):
    items: list[PlacementRead]
    total: int
