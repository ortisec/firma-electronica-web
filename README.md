# Firma Electrónica Web

Módulo de firma electrónica simple para estampar firmas (dibujadas o cargadas como
imagen) sobre documentos PDF en la posición exacta que el usuario elija.

El proyecto está pensado como un **módulo independiente** de una aplicación mayor:
expone su propia API, guarda sus propios datos y se integra por JWT/OIDC.

## Stack

| Capa        | Tecnología                                              |
| ----------- | ------------------------------------------------------- |
| Frontend    | Next.js (App Router), React, TypeScript y Tailwind CSS   |
| Backend     | FastAPI, SQLAlchemy 2, Alembic y Pydantic v2             |
| PDF         | pypdf, Pillow y reportlab                                |
| Datos       | PostgreSQL 16                                            |
| Cola        | Redis 7 + Celery                                         |
| Archivos    | SeaweedFS (S3) con abstracción para almacenamiento local |
| Contenedores| Docker y Docker Compose                                  |

## Estado actual

- [x] Fase 0 · Estructura, Docker y entorno de desarrollo
- [x] Fase 1 · Carga y listado de documentos PDF
- [x] Fase 2 · Biblioteca de firmas
- [x] Fase 3 · Editor de posición
- [x] Fase 4 · Estampado y evidencia
- [x] Fase 5 · Enlaces de firma y correo
- [ ] Fase 6 · Endurecimiento y despliegue

El detalle de cada fase, sus criterios de aceptación y las verificaciones manuales
están en [`docs/fases.md`](docs/fases.md). La autenticación JWT/OIDC, los enlaces
públicos y el correo se describen en [`docs/integracion.md`](docs/integracion.md).

## Inicio rápido

### Docker (recomendado)

```bash
cp .env.example .env
docker compose up --build
```

- Web: <http://localhost:3000>
- API y documentación: <http://localhost:8000/docs>
- S3 compatible (SeaweedFS): <http://localhost:8333>
- Explorador de archivos: <http://localhost:8888>
- Correo de desarrollo (Mailpit): <http://localhost:8025>
- Worker de firma (Celery): estampa los PDF en segundo plano, sin puerto.

### Flujo de firma con enlace

1. Suba un PDF en `/documents` y ábralo con **Firmar**.
2. Coloque y ajuste las firmas; no hace falta finalizar el documento.
3. En **Solicitudes de firma**, indique el correo del firmante y envíe el enlace.
4. El firmante abre el correo (en Mailpit durante el desarrollo) y firma o rechaza.
5. La versión firmada queda disponible desde el editor y la tabla de documentos.

### Producción

```bash
docker compose -f compose.yaml -f compose.prod.yaml up -d --build
```

- Web y API a través de Nginx: <http://localhost>
- Nginx enruta `/health` y `/api/` al API y el resto a la web.

### Desarrollo local

Backend:

```bash
cd apps/api
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\Activate.ps1
pip install -e ".[dev]"
cp ../../.env.example .env       # ajusta DATABASE_URL y S3_ENDPOINT_URL a localhost
alembic upgrade head
uvicorn app.main:app --reload
```

Frontend:

```bash
cd apps/web
npm install
npm run dev
```

> Para desarrollo sin almacenamiento S3 usa `STORAGE_BACKEND=local` en el `.env` del API.

## Estructura

```
apps/api     Servicio FastAPI (monolito modular por dominios)
apps/web     Aplicación Next.js con Tailwind CSS
packages/    Cliente SDK generado a partir del OpenAPI (futuro)
infra/       Dockerfiles, Compose, Nginx e init de base de datos
docs/        Arquitectura, fases y decisiones
scripts/     Utilidades de desarrollo
```

## Convención de commits

Se usa [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(api): ...` nueva funcionalidad
- `fix(web): ...` corrección de errores
- `docs: ...` documentación
- `chore: ...` configuración o mantenimiento
- `test: ...` pruebas
- `refactor: ...` cambios sin alterar comportamiento
