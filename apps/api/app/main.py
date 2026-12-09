import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

from app.api.v1 import router as v1_router
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.core.middleware import RequestContextMiddleware
from app.core.ratelimit import close_redis
from app.db.session import engine
from app.modules.health.router import router as health_router
from app.services.storage import get_storage

settings = get_settings()

configure_logging(
    level="DEBUG" if settings.debug else "INFO",
    as_json=settings.log_json,
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Iniciando %s v%s", settings.app_name, settings.app_version)
    try:
        await run_in_threadpool(get_storage().ensure_ready)
    except Exception:
        logger.warning("No se pudo preparar el almacenamiento al iniciar", exc_info=True)
    yield
    await close_redis()
    await engine.dispose()
    logger.info("Servicio detenido")


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(RequestContextMiddleware)

app.include_router(health_router)
app.include_router(v1_router, prefix=settings.api_v1_prefix)
