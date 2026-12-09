# Pruebas E2E

Flujo completo contra un stack levantado: carga de PDF, editor, solicitud por
enlace, firma pública, descarga y auditoría.

## Requisitos

- El stack en ejecución (`docker compose up --build`).
- Node 22 o superior.
- Un navegador Chromium/Edge instalado. Por defecto se usa el canal `msedge`.

## Ejecución

```bash
cd scripts/e2e
npm install
npm test
```

Variables opcionales:

| Variable             | Por defecto              |
| -------------------- | ------------------------ |
| `API_URL`            | `http://127.0.0.1:8000`  |
| `WEB_URL`            | `http://localhost:3000`  |
| `MAILPIT_URL`        | `http://127.0.0.1:8025`  |
| `PLAYWRIGHT_CHANNEL` | `msedge`                 |

En un entorno con Chromium propio:

```bash
PLAYWRIGHT_CHANNEL=chromium npm test
```

Si Mailpit no está disponible, la comprobación del correo se omite y el resto
del flujo continúa. El script crea un documento y una firma de prueba cada vez
que se ejecuta; conviene usar una base de datos de desarrollo.
