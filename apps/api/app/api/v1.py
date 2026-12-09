from fastapi import APIRouter

from app.modules.documents.router import router as documents_router

router = APIRouter()

router.include_router(documents_router)


@router.get("/ping", tags=["meta"])
async def ping() -> dict[str, str]:
    return {"message": "pong"}
