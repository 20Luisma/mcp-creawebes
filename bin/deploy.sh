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
DEPLOY_USER="${DEPLOY_USER:-}"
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

if [[ -z "$DEPLOY_HOST" || -z "$DEPLOY_USER" ]]; then
  echo "Error: define DEPLOY_HOST y DEPLOY_USER en .env.deploy (basado en .env.deploy.example)." >&2
  exit 1
fi

SSH_OPTS=(-p "$DEPLOY_PORT" -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new)
if [[ -n "$DEPLOY_KEY" ]]; then
  KEY_EXPANDED="${DEPLOY_KEY/#\~/$HOME}"
  SSH_OPTS+=(-i "$KEY_EXPANDED")
fi

echo "==> [2/4] Sincronizando archivos estáticos y servicio /api/feedback hacia ${DEPLOY_USER}@${DEPLOY_HOST}:${DEPLOY_PATH}/..."
ssh "${SSH_OPTS[@]}" "${DEPLOY_USER}@${DEPLOY_HOST}" "mkdir -p '${DEPLOY_PATH}/public' '${DEPLOY_PATH}/dist' '${DEPLOY_PATH}/storage/logs'"
rsync -avz --delete -e "ssh ${SSH_OPTS[*]}" "$REPO_ROOT/public/" "${DEPLOY_USER}@${DEPLOY_HOST}:${DEPLOY_PATH}/public/"
rsync -avz --delete -e "ssh ${SSH_OPTS[*]}" "$REPO_ROOT/dist/" "${DEPLOY_USER}@${DEPLOY_HOST}:${DEPLOY_PATH}/dist/"
rsync -avz -e "ssh ${SSH_OPTS[*]}" "$REPO_ROOT/package.json" "$REPO_ROOT/package-lock.json" "${DEPLOY_USER}@${DEPLOY_HOST}:${DEPLOY_PATH}/"

echo "==> [3/4] Configurando .env (sin sobrescribir token) y reiniciando PM2 mcp-creawebes-feedback..."
ssh "${SSH_OPTS[@]}" "${DEPLOY_USER}@${DEPLOY_HOST}" "bash -s" <<EOF
set -euo pipefail
ENV_PATH="${DEPLOY_PATH}/.env"
touch "\$ENV_PATH"
chmod 600 "\$ENV_PATH"
ensure_kv() {
  local key="\$1" val="\$2"
  if ! grep -q "^\${key}=" "\$ENV_PATH"; then
    printf '%s=%s\n' "\$key" "\$val" >> "\$ENV_PATH"
  fi
}
ensure_kv PORT 4194
ensure_kv HOST 127.0.0.1
ensure_kv OFFLINE_FIXTURES false
ensure_kv TRUST_PROXY true
ensure_kv LOG_DIR storage/logs
ensure_kv GITHUB_FEEDBACK_REPO 20Luisma/creawebes-feedback
ensure_kv FEEDBACK_LOG_PATH storage/feedback-inbox.jsonl
ensure_kv GITHUB_FEEDBACK_TOKEN ""
ensure_kv MCP_UPSTREAM_VIVIENDA_URL http://127.0.0.1:4182/mcp
ensure_kv MCP_UPSTREAM_SALUT_URL http://127.0.0.1:4190/mcp
ensure_kv MCP_UPSTREAM_ESCOLA_URL http://127.0.0.1:4192/mcp
ensure_kv MCP_UPSTREAM_PULSO_URL http://127.0.0.1:4180
ensure_kv MCP_TIMEOUT_MS 10000
ensure_kv MCP_INE_TIMEOUT_MS 35000
sed -i -E 's/^MCP_INE_TIMEOUT_MS=(15000|22000)$/MCP_INE_TIMEOUT_MS=35000/' "\$ENV_PATH"
ensure_kv MCP_RATE_LIMIT_MAX 60
ensure_kv MCP_INE_RATE_LIMIT_MAX 12
ensure_kv MCP_EXPLORER_RATE_LIMIT_MAX 15
ensure_kv MCP_RATE_LIMIT_WINDOW_MS 60000
ensure_kv MCP_SOCRATA_BASE_URL https://analisi.transparenciacatalunya.cat
chmod 600 "\$ENV_PATH"

cd "${DEPLOY_PATH}"
set -a
source "\$ENV_PATH"
set +a
if pm2 describe mcp-creawebes-feedback >/dev/null 2>&1; then
  pm2 restart mcp-creawebes-feedback --update-env
else
  pm2 start dist/interfaces/http/index.js --name mcp-creawebes-feedback --cwd "${DEPLOY_PATH}"
fi
pm2 save
sleep 1
curl -fsS http://127.0.0.1:4194/api/health >/dev/null
echo "  ✓ PM2 mcp-creawebes-feedback en línea (127.0.0.1:4194)"
EOF

echo "==> [4/4] Verificación post-deploy HTTP 200..."
for url in \
  "${DEPLOY_PUBLIC_URL}/" \
  "${DEPLOY_PUBLIC_URL}/llms.txt" \
  "${DEPLOY_PUBLIC_URL}/data/catalog.json" \
  "${DEPLOY_PUBLIC_URL}/legal.html" \
  "${DEPLOY_PUBLIC_URL}/css/feedback-widget.css" \
  "${DEPLOY_PUBLIC_URL}/js/feedbackWidget.js" \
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

mcp_code="$(curl -s -o /dev/null -w "%{http_code}" -m 10 \
  -X POST "${DEPLOY_PUBLIC_URL}/mcp" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"ping","params":{}}')"
if [[ "$mcp_code" != "200" ]]; then
  echo "Error: ${DEPLOY_PUBLIC_URL}/mcp (ping) devolvió HTTP ${mcp_code}" >&2
  exit 1
fi
echo "  ✓ ${DEPLOY_PUBLIC_URL}/mcp (ping) -> HTTP ${mcp_code}"

echo "==> Despliegue completado y verificado."
