#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Creado .env a partir de .env.example"
fi

if [ "${1:-}" = "--prod" ]; then
  docker compose -f compose.yaml -f compose.prod.yaml up -d --build
else
  docker compose up --build
fi
