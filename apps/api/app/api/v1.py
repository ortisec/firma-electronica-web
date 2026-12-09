from fastapi import APIRouter

from app.modules.documents.router import router as documents_router
from app.modules.placements.router import router as placements_router
from app.modules.signatures.router import router as signatures_router

router = APIRouter()

router.include_router(documents_router)
router.include_router(signatures_router)
router.include_router(placements_router)


@router.get("/ping", tags=["meta"])
async def ping() -> dict[str, str]:
    return {"message": "pong"}
