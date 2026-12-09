from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuracion del servicio, leida de variables de entorno o .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "Firma Electronica API"
    app_version: str = "0.1.0"
    environment: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    database_url: str = "postgresql+asyncpg://firma:firma@localhost:5432/firma"
    redis_url: str = "redis://localhost:6379/0"

    cors_origins: str = "http://localhost:3000"

    # Autenticacion: en "dev" se acepta el header X-Debug-User; en "jwt" se
    # valida el token contra el JWKS del sistema padre.
    auth_mode: Literal["dev", "jwt"] = "dev"
    jwt_issuer: str = ""
    jwt_audience: str = ""
    jwks_url: str = ""

    max_upload_mb: int = 25

    # Enlaces publicos de firma.
    public_web_url: str = "http://localhost:3000"
    signing_expires_days: int = 7

    # Correo transaccional. Sin SMTP_HOST los envios se omiten.
    smtp_host: str = ""
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "Firma Electronica <firma@local.test>"
    smtp_starttls: bool = False
    smtp_ssl: bool = False
    smtp_timeout: int = 10

    # Si es true, Celery ejecuta las tareas en el mismo proceso (sin worker).
    celery_task_always_eager: bool = False

    # Observabilidad y proteccion.
    log_json: bool = False
    metrics_enabled: bool = True
    trust_proxy_headers: bool = False
    rate_limit_enabled: bool = True
    rate_limit_window_seconds: int = 60
    rate_limit_default: int = 240
    rate_limit_upload: int = 20
    rate_limit_public: int = 90
    rate_limit_signing: int = 30

    # Antivirus opcional (ClamAV). Vacio desactiva el analisis.
    clamav_host: str = ""
    clamav_port: int = 3310
    clamav_timeout: int = 10

    storage_backend: Literal["local", "s3"] = "local"
    local_storage_path: Path = Path(".data/uploads")
    s3_endpoint_url: str | None = None
    s3_access_key: str = ""
    s3_secret_key: str = ""
    s3_bucket: str = "firma-documents"
    s3_region: str = "us-east-1"
    s3_use_ssl: bool = False

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
