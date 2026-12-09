# Guía de despliegue

Despliegue del módulo con Docker Compose en un único host, detrás de Nginx y con
PostgreSQL, Redis, SeaweedFS, Mailpit y el worker de Celery.

## Requisitos

- Docker Engine 24+ con Compose v2.
- Un dominio o IP y terminación TLS (balanceador externo o Nginx con
  certificados).
- Acceso al SMTP corporativo o a un servicio transaccional.
- Un JWKS accesible desde el contenedor del API si se usa `AUTH_MODE=jwt`.

## Variables

Copie `.env.example` a `.env` y ajuste al menos:

| Variable          | Producción                                             |
| ----------------- | ------------------------------------------------------ |
| `POSTGRES_*`      | Credenciales robustas; no reutilice las de ejemplo     |
| `PUBLIC_WEB_URL`  | URL pública, por ejemplo `https://firma.empresa.com`   |
| `CORS_ORIGINS`    | Origen del panel, por ejemplo `https://firma.empresa.com` |
| `AUTH_MODE`       | `jwt`                                                   |
| `JWKS_URL`        | JWKS del proveedor de identidad                          |
| `JWT_ISSUER`      | Emisor esperado                                          |
| `JWT_AUDIENCE`    | Audiencia esperada                                       |
| `SMTP_*`          | Servidor, credenciales y remitente reales                |
| `MAX_UPLOAD_MB`   | Debe ser menor que el límite de Nginx (26 MB)            |
| `RATE_LIMIT_*`    | Ajuste según el tráfico esperado                         |
| `LOG_JSON`        | `true` para logs estructurados                           |
| `TRUST_PROXY_HEADERS` | `true` solo si la API está detrás de un proxy        |
| `CLAMAV_HOST`     | Vacío para desactivar; `antivirus` con el perfil         |

`DATABASE_URL`, `REDIS_URL` y `S3_*` se construyen en `compose.yaml` a partir de
las variables de Postgres y del almacenamiento.

## Arranque

```bash
docker compose -f compose.yaml -f compose.prod.yaml up -d --build
```

- El API aplica `alembic upgrade head` antes de arrancar.
- El worker espera a que el API esté saludable.
- El proxy publica todo en el puerto 80.
- Nginx sirve CSP, `X-Frame-Options`, `Referrer-Policy`, gzip y un límite de
  cuerpo de 26 MB.

Para TLS, coloque un balanceador o un Nginx con certificados delante del puerto
80, o añada un `server` 443 con los certificados correspondientes. Recuerde
reenviar `X-Forwarded-For` y `X-Forwarded-Proto`.

## Salud y métricas

| Ruta           | Uso                                                     |
| -------------- | ------------------------------------------------------- |
| `/health`      | Liveness; no consulta dependencias                      |
| `/ready`       | Readiness; comprueba Postgres, Redis y almacenamiento   |
| `/metrics`     | Métricas Prometheus del API (puerto 8000, uso interno)  |

`/metrics` no se publica por Nginx. Configure el scrape directamente contra
`api:8000` desde la red de monitoreo:

```yaml
scrape_configs:
  - job_name: firma-api
    static_configs:
      - targets: ["api:8000"]
```

El middleware registra cada solicitud con `request_id`, método, ruta, estado,
duración e IP. En producción `LOG_JSON=true` permite filtrar por esos campos.

## Antivirus opcional

```bash
CLAMAV_HOST=antivirus docker compose --profile antivirus up -d antivirus api worker
```

Si ClamAV no responde, las cargas se rechazan con `503` para no aceptar archivos
sin analizar. Con `CLAMAV_HOST` vacío el análisis se omite.

## Respaldos

```bash
./scripts/backup.sh
```

Genera `backups/<fecha>/db.dump` con `pg_dump` en formato custom,
`storage.tar.gz` con el volumen de SeaweedFS y `SHA256SUMS`.

Programe el respaldo con cron y copie el directorio a otro host:

```cron
30 2 * * * cd /srv/firma && ./scripts/backup.sh >> /var/log/firma-backup.log 2>&1
```

### Restauración

```bash
# Base de datos
docker compose exec -T db pg_restore -U firma -d firma --clean --if-exists < backups/<fecha>/db.dump

# Archivos
docker run --rm -v firma-electronica_storagedata:/data \
  -v "$PWD/backups/<fecha>:/backup" alpine:3.20 \
  sh -c "cd /data && tar xzf /backup/storage.tar.gz"
```

Detenga `api` y `worker` antes de restaurar y vuelva a levantarlos después. Si el
nombre del proyecto Compose cambia, ajuste `STORAGE_VOLUME` y el volumen del
comando `tar`.

## Actualizaciones

```bash
git pull
docker compose -f compose.yaml -f compose.prod.yaml up -d --build
```

El API aplica las migraciones al arrancar. Para cambios de esquema delicados,
ejecute antes `docker compose exec -T api alembic upgrade head` y verifique
`/ready`.

## Escalado

- Worker: `docker compose up -d --scale worker=2`.
- API: aumente réplicas detrás del proxy solo si comparte base de datos y Redis.
- Las tareas de firma son idempotentes por estado; un reintento manual se hace
  reenviando la solicitud.

## Diagnóstico rápido

- `429`: límite por IP; revise `RATE_LIMIT_*` o `Retry-After`.
- `503` al cargar: ClamAV no disponible o base/almacenamiento caídos.
- `not ready`: consulte el detalle de `/ready`.
- Correo no recibido: revise Mailpit en desarrollo o los logs del worker y SMTP.
- Errores de firma: `GET /api/v1/documents/{id}/audit` conserva el motivo en
  `document.signing_failed`.

## Lista de verificación

- [ ] Secretos fuera del repositorio y contraseñas rotadas.
- [ ] TLS activo y `PUBLIC_WEB_URL` con `https`.
- [ ] `AUTH_MODE=jwt` con JWKS, emisor y audiencia correctos.
- [ ] SMTP probado con un correo real.
- [ ] `/ready` en verde y `/metrics` accesible solo desde monitoreo.
- [ ] Respaldos programados y restauración probada.
- [ ] Antivirus habilitado si se reciben archivos de terceros.
- [ ] E2E ejecutado contra el entorno desplegado.
