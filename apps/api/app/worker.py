from celery import Celery

from app.core.config import get_settings

settings = get_settings()

celery_app = Celery(
    "firma",
    broker=settings.redis_url,
    backend=settings.redis_url,
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    enable_utc=True,
    timezone="UTC",
    task_track_started=True,
    task_always_eager=settings.celery_task_always_eager,
    task_eager_propagates=True,
    broker_connection_retry_on_startup=True,
)

celery_app.autodiscover_tasks(["app.modules.signing"])
