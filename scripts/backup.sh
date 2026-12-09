#!/usr/bin/env bash
# Respaldo de PostgreSQL y del volumen de archivos (SeaweedFS).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

COMPOSE="${COMPOSE:-docker compose}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
STORAGE_VOLUME="${STORAGE_VOLUME:-firma-electronica_storagedata}"
POSTGRES_USER="${POSTGRES_USER:-firma}"
POSTGRES_DB="${POSTGRES_DB:-firma}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DEST="$BACKUP_DIR/$STAMP"

mkdir -p "$DEST"

echo "Respaldando base de datos en $DEST/db.dump"
$COMPOSE exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  --format=custom --no-owner >"$DEST/db.dump"

echo "Respaldando archivos del volumen $STORAGE_VOLUME"
docker run --rm \
  -v "$STORAGE_VOLUME:/data:ro" \
  -v "$DEST:/backup" \
  alpine:3.20 sh -c "tar czf /backup/storage.tar.gz -C /data ."

(
  cd "$DEST"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum db.dump storage.tar.gz >SHA256SUMS
  else
    shasum -a 256 db.dump storage.tar.gz >SHA256SUMS
  fi
)

echo "Respaldo listo: $DEST"
