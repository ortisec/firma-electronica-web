import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import Principal, get_principal
from app.core.exceptions import InvalidPlacementError
from app.db.session import get_session
from app.modules.documents import service as documents_service
from app.modules.placements import service
from app.modules.placements.schemas import PlacementBatch, PlacementList, PlacementRead

router = APIRouter(prefix="/documents/{document_id}/placements", tags=["placements"])


async def _require_document(
    document_id: uuid.UUID,
    principal: Principal,
    session: AsyncSession,
):
    document = await documents_service.get_document(
        session, tenant_id=principal.tenant_id, document_id=document_id
    )
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Documento no encontrado")
    return document


@router.get("", response_model=PlacementList)
async def list_placements(
    document_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
) -> PlacementList:
    await _require_document(document_id, principal, session)

    placements = await service.list_placements(session, document_id=document_id)
    return PlacementList(
        items=[PlacementRead.model_validate(placement) for placement in placements],
        total=len(placements),
    )


@router.put("", response_model=PlacementList)
async def replace_placements(
    document_id: uuid.UUID,
    payload: PlacementBatch,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
) -> PlacementList:
    document = await _require_document(document_id, principal, session)

    try:
        placements = await service.replace_placements(
            session,
            document_id=document.id,
            tenant_id=principal.tenant_id,
            page_count=document.page_count,
            items=payload.items,
            actor_id=principal.user_id,
        )
    except InvalidPlacementError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc

    return PlacementList(
        items=[PlacementRead.model_validate(placement) for placement in placements],
        total=len(placements),
    )
