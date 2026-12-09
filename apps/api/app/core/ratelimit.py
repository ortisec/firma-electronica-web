import logging
import time
from functools import lru_cache

from fastapi import Depends, HTTPException, Request, status
from redis.asyncio import Redis

from app.core.config import Settings, get_settings
from app.core.http import client_ip

logger = logging.getLogger(__name__)


@lru_cache
def get_redis() -> Redis:
    settings = get_settings()
    return Redis.from_url(
        settings.redis_url,
        decode_responses=True,
        socket_timeout=2,
        socket_connect_timeout=2,
    )


async def close_redis() -> None:
    client = get_redis()
    await client.aclose()


def rate_limit(scope: str, setting: str = "rate_limit_default"):
    """Limite fijo por IP y ventana usando Redis.

    Si Redis no responde se deja pasar la peticion (fail-open) para no tumbar
    el servicio por un problema del limitador.
    """

    async def dependency(request: Request, settings: Settings = Depends(get_settings)) -> None:
        if not settings.rate_limit_enabled:
            return

        limit = int(getattr(settings, setting, settings.rate_limit_default) or 0)
        if limit <= 0:
            return

        window = max(1, settings.rate_limit_window_seconds)
        now = int(time.time())
        bucket = now // window
        key = f"ratelimit:{scope}:{client_ip(request, settings)}:{bucket}"

        try:
            client = get_redis()
            count = await client.incr(key)
            if count == 1:
                await client.expire(key, window + 1)
        except Exception:
            logger.warning("Limitador no disponible; se omite", exc_info=True)
            return

        if count > limit:
            retry_after = window - (now % window)
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Demasiadas solicitudes; intente de nuevo en unos segundos",
                headers={"Retry-After": str(retry_after)},
            )

    return dependency
