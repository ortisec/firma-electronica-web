import uuid
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_session
from app.models import Tenant, User

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class Principal:
    user_id: uuid.UUID
    tenant_id: uuid.UUID
    external_id: str
    email: str
    full_name: str | None


@lru_cache
def _jwks_client(url: str) -> PyJWKClient:
    return PyJWKClient(url)


def _decode_token(token: str, settings: Settings) -> dict[str, Any]:
    if not settings.jwks_url:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="AUTH_MODE=jwt requiere configurar JWKS_URL",
        )

    try:
        signing_key = _jwks_client(settings.jwks_url).get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256", "ES256"],
            audience=settings.jwt_audience or None,
            issuer=settings.jwt_issuer or None,
            options={"require": ["sub", "exp"]},
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token invalido o expirado",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


async def _provision_user(
    session: AsyncSession,
    *,
    tenant_slug: str,
    tenant_name: str,
    external_id: str,
    email: str,
    full_name: str | None,
) -> Principal:
    """Crea tenant y usuario si no existen (solo hasta integrar el sistema padre)."""

    async def lookup() -> tuple[Tenant | None, User | None]:
        tenant = await session.scalar(select(Tenant).where(Tenant.slug == tenant_slug))
        user = None
        if tenant is not None:
            user = await session.scalar(
                select(User).where(
                    User.tenant_id == tenant.id,
                    User.external_id == external_id,
                )
            )
        return tenant, user

    tenant, user = await lookup()

    try:
        if tenant is None:
            tenant = Tenant(name=tenant_name, slug=tenant_slug)
            session.add(tenant)
            await session.flush()

        if user is None:
            user = User(
                tenant_id=tenant.id,
                external_id=external_id,
                email=email,
                full_name=full_name,
            )
            session.add(user)
            await session.flush()

        await session.commit()
    except IntegrityError:
        await session.rollback()
        tenant, user = await lookup()
        if tenant is None or user is None:  # pragma: no cover - carrera muy improbable
            raise

    return Principal(
        user_id=user.id,
        tenant_id=tenant.id,
        external_id=user.external_id,
        email=user.email,
        full_name=user.full_name,
    )


async def get_principal(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> Principal:
    if settings.auth_mode == "dev":
        external_id = request.headers.get("x-debug-user", "dev-user").strip() or "dev-user"
        email = request.headers.get("x-debug-email", f"{external_id}@local.test")
        return await _provision_user(
            session,
            tenant_slug="dev",
            tenant_name="Entorno de desarrollo",
            external_id=external_id,
            email=email,
            full_name="Usuario de desarrollo",
        )

    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Se requiere un token Bearer",
            headers={"WWW-Authenticate": "Bearer"},
        )

    claims = _decode_token(credentials.credentials, settings)
    tenant_slug = str(claims.get("tenant") or "default")
    external_id = str(claims["sub"])

    return await _provision_user(
        session,
        tenant_slug=tenant_slug,
        tenant_name=str(claims.get("tenant_name") or tenant_slug),
        external_id=external_id,
        email=str(claims.get("email") or f"{external_id}@unknown"),
        full_name=claims.get("name"),
    )
