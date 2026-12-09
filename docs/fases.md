# Plan por fases

Cada fase termina con una verificación manual concreta y uno o varios commits
pequeños. Ninguna fase depende de código que aún no exista.

## Fase 0 · Bootstrap

**Estado:** completada.

**Objetivo:** dejar el monorepo, los contenedores y el entorno listos.

Entregables:

- Estructura `apps/api`, `apps/web`, `infra`, `docs`, `scripts`.
- `compose.yaml` con PostgreSQL, Redis, SeaweedFS, API y Web.
- Dockerfiles multi-stage y archivos de entorno de ejemplo.
- Endpoint `/health` y pantalla inicial monocromática.

Verificación:

```bash
docker compose up --build
curl http://localhost:8000/health
```

Debe responder `{"status":"ok"}` y la web debe cargar en `http://localhost:3000`.

## Fase 1 · Documentos

**Estado:** completada.

**Objetivo:** subir un PDF, guardarlo de forma inmutable y listarlo.

Entregables:

- Tablas `tenants`, `users`, `documents`, `document_versions` con migración.
- Abstracción de almacenamiento local/S3 y bucket en SeaweedFS.
- Endpoints `POST/GET /api/v1/documents` y descarga del original.
- Validación de tipo, tamaño y estructura del PDF; hash SHA-256.
- Interfaz de carga con arrastrar y soltar, progreso y tabla de documentos.

Verificación:

1. Subir un PDF desde `/documents`.
2. Comprobar que aparece con páginas, tamaño y fecha.
3. Descargar el original y verificar que el SHA-256 coincide.
4. Reiniciar los contenedores y comprobar que el documento persiste.

Verificado en desarrollo y en el stack de producción con Nginx: la carga, el
listado y la descarga conservan el mismo SHA-256, incluso después de reiniciar
los contenedores.

## Fase 2 · Firmas

**Estado:** completada.

**Objetivo:** crear y reutilizar firmas.

Entregables:

- Tabla `signatures` y endpoints de biblioteca.
- Lienzo de dibujo con puntero/táctil, limpieza y transparencia.
- Carga de imagen con recorte, eliminación de fondo y vista previa.
- Selección de firma activa en el editor.

Verificación: crear una firma dibujada, recargar la página y confirmar que sigue
disponible; subir una foto de firma y comprobar el fondo transparente.

Verificado: el lienzo y la carga de imagen guardan PNG con transparencia, el
recorte elimina los márgenes vacíos y las firmas persisten y se pueden eliminar.

## Fase 3 · Editor de posición

**Estado:** completada.

**Objetivo:** colocar la firma con precisión.

Entregables:

- Visor pdf.js con navegación, zoom y miniaturas.
- Capa de superposición para mover, redimensionar, rotar, duplicar y eliminar.
- Coordenadas normalizadas (0–1) independientes del zoom y del tamaño de página.
- Autoguardado del layout, deshacer/rehacer y aviso de cambios sin guardar.
- Tabla `placements` y guardado masivo.

Verificación: colocar dos firmas en páginas distintas, recargar y comprobar que
quedan en el mismo lugar con distinto zoom.

Verificado: el visor renderiza el PDF, las firmas se colocan por página y se
mueven, redimensionan, giran, duplican y eliminan con deshacer/rehacer. El
guardado automático persiste las coordenadas normalizadas y se mantienen tras
recargar y al cambiar el zoom. La API rechaza posiciones fuera de la página,
incluidas las de firmas giradas.

Nota: las coordenadas `x`/`y` guardan la esquina de la caja sin girar; `width` y
`height` son proporciones de la página. El cliente mantiene la caja girada dentro
de los límites y el servidor valida la caja girada real.

## Fase 4 · Estampado y evidencia

**Estado:** completada.

**Objetivo:** generar el PDF firmado.

Entregables:

- Servicio PDF (pypdf + Pillow + reportlab) con manejo de rotación y `CropBox`.
- Worker de Celery que estampa y genera la página de evidencia.
- Nueva versión firmada, hash, descarga y registro de auditoría encadenado.
- Estado del documento y errores de procesamiento.

Verificación: finalizar un documento, descargar el firmado, revisar la firma en su
posición y comprobar la página de evidencia con los hashes.

Verificado: `POST /documents/{id}/sign` encola el trabajo en Celery, el worker
estampa las firmas sobre cada página y agrega una hoja de constancia con el hash
original, el hash del contenido firmado y el eslabón de auditoría. La versión
firmada se descarga con su SHA-256 en la cabecera y la auditoría encadenada
verifica correctamente. Un documento firmado queda en solo lectura en el editor.

## Fase 5 · Flujo de firma

**Estado:** completada.

**Objetivo:** firmar sin pertenecer a la organización.

Entregables:

- `signing_requests` con token de un solo uso, expiración y estados.
- Correo transaccional (SMTP/Mailpit) y enlaces públicos `/sign/[token]`.
- Estados: invitado, visto, firmado, rechazado.
- Integración de autenticación JWT/OIDC con el sistema padre.

Verificación: enviar un enlace, abrirlo en una ventana privada, firmar y confirmar
que el token no se puede reutilizar.

Verificado: el editor envía solicitudes por correo (capturado en Mailpit), el
firmante abre el enlace público, revisa el documento con las firmas preparadas,
firma o rechaza, y el token queda inutilizado. El documento firmado desde el
enlace registra la identidad del firmante en la constancia y en la auditoría.
Reenviar rota el token y el anterior responde 404. La validación JWT con JWKS
está cubierta por pruebas y documentada en [`integracion.md`](integracion.md).

## Fase 6 · Endurecimiento

**Estado:** completada.

**Objetivo:** preparar producción.

Entregables:

- Pruebas unitarias de geometría y PDF, integración de API y E2E del editor.
- Rate limiting, límites de subida, validación de contenido y antivirus opcional.
- Logs estructurados, métricas, healthchecks y backups.
- Proxy Nginx, variables de producción y guía de despliegue.

Verificación: suite de pruebas en verde y despliegue reproducible con
`docker compose -f compose.yaml -f compose.prod.yaml up -d --build`.

Verificado: el API limita por IP, rechaza PDF con JavaScript y más de 500
páginas, puede analizar cargas con ClamAV y expone `/ready` y `/metrics`. Nginx
aplica CSP y headers de seguridad; el worker y la web tienen healthchecks. El
respaldo de base de datos y archivos se probó manualmente y el E2E completo corre
contra desarrollo y producción. La guía está en [`despliegue.md`](despliegue.md).
