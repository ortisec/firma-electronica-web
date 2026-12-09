import logging
import uuid

from app.modules.signing.service import run_request_task, run_task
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
