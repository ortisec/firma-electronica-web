Param(
  [switch]$Prod
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Host "Creado .env a partir de .env.example"
}

if ($Prod) {
  docker compose -f compose.yaml -f compose.prod.yaml up -d --build
} else {
  docker compose up --build
}
