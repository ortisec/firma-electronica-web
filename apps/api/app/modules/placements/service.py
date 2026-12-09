import uuid

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidPlacementError
from app.models import Placement, Signature
from app.modules.placements.schemas import PlacementInput


async def list_placements(session: AsyncSession, *, document_id: uuid.UUID) -> list[Placement]:
    result = await session.scalars(
        select(Placement)
        .where(Placement.document_id == document_id)
        .order_by(Placement.page_number.asc(), Placement.created_at.asc())
    )
    return list(result)


async def replace_placements(
    session: AsyncSession,
    *,
    document_id: uuid.UUID,
    tenant_id: uuid.UUID,
    page_count: int,
    items: list[PlacementInput],
) -> list[Placement]:
    signature_ids = {item.signature_id for item in items}
    if signature_ids:
        found = set(
            await session.scalars(
                select(Signature.id).where(
                    Signature.tenant_id == tenant_id,
                    Signature.id.in_(signature_ids),
                )
            )
        )
        missing = signature_ids - found
        if missing:
            raise InvalidPlacementError("Alguna de las firmas seleccionadas no existe")

    for item in items:
        if item.page_number > page_count:
            raise InvalidPlacementError(f"El documento solo tiene {page_count} paginas")

    await session.execute(delete(Placement).where(Placement.document_id == document_id))

    placements = [
        Placement(
            document_id=document_id,
            signature_id=item.signature_id,
            page_number=item.page_number,
            x=item.x,
            y=item.y,
            width=item.width,
            height=item.height,
            rotation=item.rotation,
        )
        for item in items
    ]
    session.add_all(placements)
    await session.commit()

    return placements
