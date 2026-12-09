from fastapi import APIRouter, Depends, HTTPException, Response, status
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.core.config import Settings, get_settings
from app.core.ratelimit import get_redis
from app.db.session import get_session
from app.services.storage import Storage, get_storage

router = APIRouter(tags=["health"])


@router.get("/health")
async def health(settings: Settings = Depends(get_settings)) -> dict[str, str]:
    """Liveness: el proceso responde aunque las dependencias no esten listas."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.environment,
    }


@router.get("/ready")
async def ready(
    session: AsyncSession = Depends(get_session),
    storage: Storage = Depends(get_storage),
) -> dict[str, object]:
    """Readiness: comprueba base de datos, Redis y almacenamiento."""

    checks: dict[str, str] = {}

    try:
        await session.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception:
        checks["database"] = "error"

    try:
        await get_redis().ping()
        checks["redis"] = "ok"
    except Exception:
        checks["redis"] = "error"

    try:
        await run_in_threadpool(storage.check)
        checks["storage"] = "ok"
    except Exception:
        checks["storage"] = "error"

    if any(value != "ok" for value in checks.values()):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"status": "not ready", "checks": checks},
        )

    return {"status": "ready", "checks": checks}


@router.get("/metrics", include_in_schema=False)
async def metrics(settings: Settings = Depends(get_settings)) -> Response:
    if not settings.metrics_enabled:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Metricas desactivadas")
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)
