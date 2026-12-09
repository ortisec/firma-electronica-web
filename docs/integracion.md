# Integración con el sistema padre

El módulo puede desplegarse detrás de una aplicación mayor. La autenticación se
delega en el sistema padre mediante un token JWT y los enlaces públicos de firma
no requieren sesión.

## Autenticación JWT/OIDC

Configuración:

| Variable       | Descripción                                              |
| -------------- | -------------------------------------------------------- |
| `AUTH_MODE`    | `jwt` en producción; `dev` acepta `X-Debug-User`          |
| `JWKS_URL`     | URL del JWKS del proveedor (OIDC discovery o directa)     |
| `JWT_ISSUER`   | Emisor esperado (`iss`)                                   |
| `JWT_AUDIENCE` | Audiencia esperada (`aud`)                                |
| `CORS_ORIGINS` | Orígenes permitidos del panel, separados por coma        |

El sistema padre debe emitir tokens firmados con `RS256` o `ES256` y publicar la
clave pública en el JWKS. Claims utilizados:

| Claim         | Uso                                                        |
| ------------- | ---------------------------------------------------------- |
| `sub`         | Identificador del usuario en el sistema padre (obligatorio)|
| `exp`         | Expiración (obligatorio)                                   |
| `tenant`      | Identificador de la organización; por defecto `default`    |
| `tenant_name` | Nombre visible de la organización                          |
| `email`       | Correo del usuario                                         |
| `name`        | Nombre completo                                            |

Al recibir un token válido, el módulo aprovisiona el tenant y el usuario si aún
no existen. Las instalaciones nuevas pueden desactivar ese aprovisionamiento
automático cuando el sistema padre gestione el alta de usuarios.

En desarrollo se puede usar `AUTH_MODE=dev` y el header `X-Debug-User`; cada
valor crea un usuario distinto dentro del tenant `dev`.

## Enlaces públicos de firma

El propietario del documento envía una solicitud con el correo del firmante. El
API genera un token aleatorio de 256 bits y guarda únicamente su hash SHA-256.

- El enlace es `PUBLIC_WEB_URL/sign/{token}`.
- Vence según `SIGNING_EXPIRES_DAYS` (por defecto 7 días).
- Solo puede usarse una vez: al aceptar o rechazar el token deja de ser válido.
- "Reenviar" rota el token y extiende la vigencia; el enlace anterior deja de
  funcionar.
- Las acciones quedan registradas en la auditoría encadenada del documento
  (`signing_request.created`, `viewed`, `accepted`, `signed`, `rejected`,
  `cancelled`, `expired`).

`PUBLIC_WEB_URL` debe ser una URL alcanzable por el firmante, no solo por la red
interna.

## Correo transaccional

| Variable        | Descripción                                        |
| --------------- | -------------------------------------------------- |
| `SMTP_HOST`     | Servidor SMTP; vacío desactiva el envío            |
| `SMTP_PORT`     | Puerto SMTP (por defecto 1025)                     |
| `SMTP_USER`     | Usuario, si el servidor requiere autenticación     |
| `SMTP_PASSWORD` | Contraseña SMTP                                    |
| `SMTP_FROM`     | Remitente visible                                  |
| `SMTP_STARTTLS` | Activa STARTTLS                                    |
| `SMTP_SSL`      | Usa TLS directo                                    |

En desarrollo, Mailpit captura los correos en <http://localhost:8025> y expone
su API en `/api/v1/messages`. El envío se realiza en el worker de Celery; si el
SMTP falla, la solicitud sigue existiendo y el enlace se puede copiar desde el
editor o reenviar.
