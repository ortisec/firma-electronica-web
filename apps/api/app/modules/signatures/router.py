import uuid
from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.api.deps import Principal, get_principal
from app.core.config import Settings, get_settings
from app.core.exceptions import FileTooLargeError, InvalidImageError
from app.db.session import get_session
from app.modules.signatures import service
from app.modules.signatures.schemas import SignatureList, SignatureRead
from app.services.storage import Storage, get_storage

router = APIRouter(prefix="/signatures", tags=["signatures"])


@router.post("", response_model=SignatureRead, status_code=status.HTTP_201_CREATED)
async def create_signature(
    file: UploadFile = File(..., description="Firma dibujada o imagen de la firma"),
    name: str | None = Form(None, max_length=160),
    kind: Literal["drawn", "image"] = Form("image"),
    remove_background: bool = Form(False),
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
    settings: Settings = Depends(get_settings),
) -> SignatureRead:
    try:
        signature = await service.create_signature(
            session,
            principal=principal,
            file=file,
            name=name,
            kind=kind,
            remove_background=remove_background,
            storage=storage,
            settings=settings,
        )
    except FileTooLargeError as exc:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, str(exc)) from exc
    except InvalidImageError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc

    return SignatureRead.model_validate(signature)


@router.get("", response_model=SignatureList)
async def list_signatures(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
) -> SignatureList:
    signatures, total = await service.list_signatures(
        session,
        tenant_id=principal.tenant_id,
        limit=limit,
        offset=offset,
    )
    return SignatureList(
        items=[SignatureRead.model_validate(signature) for signature in signatures],
        total=total,
    )


@router.get("/{signature_id}", response_model=SignatureRead)
async def get_signature(
    signature_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
) -> SignatureRead:
    signature = await service.get_signature(
        session, tenant_id=principal.tenant_id, signature_id=signature_id
    )
    if signature is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Firma no encontrada")

    return SignatureRead.model_validate(signature)


@router.get("/{signature_id}/file")
async def get_signature_file(
    signature_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
) -> Response:
    signature = await service.get_signature(
        session, tenant_id=principal.tenant_id, signature_id=signature_id
    )
    if signature is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Firma no encontrada")

    data = await run_in_threadpool(storage.read, signature.storage_key)

    return Response(
        content=data,
        media_type="image/png",
        headers={
            "Content-Disposition": f'inline; filename="signature-{signature.id}.png"',
            "X-Signature-SHA256": signature.sha256,
            "Cache-Control": "private, no-store",
        },
    )


@router.delete("/{signature_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_signature(
    signature_id: uuid.UUID,
    principal: Principal = Depends(get_principal),
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
) -> Response:
    deleted = await service.delete_signature(
        session,
        tenant_id=principal.tenant_id,
        signature_id=signature_id,
        storage=storage,
    )
    if not deleted:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Firma no encontrada")

    return Response(status_code=status.HTTP_204_NO_CONTENT)
