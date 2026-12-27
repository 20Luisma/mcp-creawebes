#!/usr/bin/env bash
set -euo pipefail

DRY_RUN=false
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=true
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$REPO_ROOT/.env.deploy"

if [[ -f "$ENV_FILE" ]]; then
  # shellcheck source=/dev/null
  source "$ENV_FILE"
fi

DEPLOY_HOST="${DEPLOY_HOST:-}"
DEPLOY_USER="${DEPLOY_USER:-root}"
DEPLOY_PORT="${DEPLOY_PORT:-22}"
DEPLOY_KEY="${DEPLOY_KEY:-}"
DEPLOY_PATH="${DEPLOY_PATH:-/opt/mcp-creawebes}"
DEPLOY_PUBLIC_URL="${DEPLOY_PUBLIC_URL:-https://mcp.creawebes.com}"

echo "==> [1/3] Pre-flight local (typecheck, cobertura, build y auditoría)..."
cd "$REPO_ROOT"
npm run typecheck
npm run test:coverage
npm run build
npm run audit:deps

if [[ "$DRY_RUN" == "true" ]]; then
  echo "==> [DRY-RUN] Validación local correcta. No se sincronizó nada hacia el servidor."
  exit 0
fi

if [[ -z "$DEPLOY_HOST" ]]; then
  echo "Error: define DEPLOY_HOST en .env.deploy (basado en .env.deploy.example)." >&2
  exit 1
fi

SSH_OPTS=(-p "$DEPLOY_PORT" -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new)
if [[ -n "$DEPLOY_KEY" ]]; then
  KEY_EXPANDED="${DEPLOY_KEY/#\~/$HOME}"
  SSH_OPTS+=(-i "$KEY_EXPANDED")
fi

echo "==> [2/3] Sincronizando archivos estáticos hacia ${DEPLOY_USER}@${DEPLOY_HOST}:${DEPLOY_PATH}/public/..."
ssh "${SSH_OPTS[@]}" "${DEPLOY_USER}@${DEPLOY_HOST}" "mkdir -p '${DEPLOY_PATH}/public'"
rsync -avz --delete -e "ssh ${SSH_OPTS[*]}" "$REPO_ROOT/public/" "${DEPLOY_USER}@${DEPLOY_HOST}:${DEPLOY_PATH}/public/"

echo "==> [3/3] Verificación post-deploy HTTP 200..."
for url in \
  "${DEPLOY_PUBLIC_URL}/" \
  "${DEPLOY_PUBLIC_URL}/llms.txt" \
  "${DEPLOY_PUBLIC_URL}/data/catalog.json" \
  "${DEPLOY_PUBLIC_URL}/status/viviendabcn" \
  "${DEPLOY_PUBLIC_URL}/status/salut" \
  "${DEPLOY_PUBLIC_URL}/status/escola" \
  "${DEPLOY_PUBLIC_URL}/status/pulso" \
  "${DEPLOY_PUBLIC_URL}/status/margen"; do
  code="$(curl -s -o /dev/null -w "%{http_code}" -m 10 "$url")"
  if [[ "$code" != "200" ]]; then
    echo "Error: ${url} devolvió HTTP ${code}" >&2
    exit 1
  fi
  echo "  ✓ ${url} -> HTTP ${code}"
done

echo "==> Despliegue estático completado y verificado."
