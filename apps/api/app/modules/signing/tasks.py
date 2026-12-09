import asyncio
import logging
import uuid

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import get_settings
from app.modules.signing.service import run_request_task, run_task
from app.modules.signing_requests.service import send_request_email
from app.services.storage import get_storage
from app.worker import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(name="signing.process_document")
def process_document_task(document_id: str) -> None:
    logger.info("Firmando documento %s", document_id)
    run_task(uuid.UUID(document_id), get_storage())


@celery_app.task(name="signing.process_signing_request")
def process_signing_request_task(request_id: str) -> None:
    logger.info("Firmando solicitud %s", request_id)
    run_request_task(uuid.UUID(request_id), get_storage())


@celery_app.task(name="signing.send_request_email")
def send_request_email_task(request_id: str, token: str) -> None:
    asyncio.run(_send_email(uuid.UUID(request_id), token))


async def _send_email(request_id: uuid.UUID, token: str) -> None:
    settings = get_settings()
    engine = create_async_engine(settings.database_url, pool_pre_ping=True)
    factory = async_sessionmaker(bind=engine, expire_on_commit=False)
    try:
        async with factory() as session:
            sent = await send_request_email(
                session,
                request_id=request_id,
                token=token,
                settings=settings,
            )
            if not sent:
                logger.info("Correo de solicitud %s omitido", request_id)
    finally:
        await engine.dispose()
