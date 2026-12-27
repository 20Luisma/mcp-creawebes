# MEMORY.md — mcp-creawebes

## Contexto General
- **Proyecto:** `mcp-creawebes` (repo público `https://github.com/20Luisma/mcp-creawebes`, licencia MIT).
- **Ruta local activa:** `/Users/admin/Proyectos/mcp-creawebes` (fuera de iCloud Drive).
- **Puertos locales:** `4194` (app dev/start) y `4195` (Playwright E2E).
- **Objetivo:** Carta de presentación interactiva y trilingüe (**ES / EN / CA**) del ecosistema Open-Data y servidores MCP de CREAWEBES (**Radar Vivienda BCN**, **Radar Salut CAT**, **Radar Escola CAT**, **Pulso Inmobiliario INE**, **ITV de Código** y **Simulador de Margen IA**).
- **Producción prevista:** `https://mcp.creawebes.com` (estático en Nginx + Certbot HTTPS, 0 procesos PM2, proxy same-origin `/status/<slug>`). Pendiente de alta DNS `A mcp -> 188.241.16.151` y aprobación explícita de Martín.

## Arquitectura Técnica
- **Catálogo único tipado (`src/domain/catalog.ts`):** fuente de verdad de las 6 entradas (`HUB_CATALOG`), validación estricta (`validateCatalog`), generador de configuración JSON (`buildMcpConfigJson` para `standard` y `vscode`) y generador de `/llms.txt` (`renderLlmsTxt`).
- **Servidor dev/E2E (`src/interfaces/http/server.ts`):** `node:http` nativo sin dependencias de runtime, CSP `'self'` estricta, cabeceras OWASP, `GET /api/health`, `GET /status/:slug` (allowlist + modo fixture/live) y servicio de estáticos anti path-traversal.
- **Frontend estático (`public/`):** `index.html`, `css/{tokens,styles,components}.css`, `js/{i18n,configBuilder,app}.js`, `data/catalog.json` y `llms.txt`. DOM 100 % seguro (`textContent`), cero `<script>`/`<style>` inline, trilingüe ES/EN/CA, tema oscuro/claro persistido y WCAG 2.1 AA.
- **Despliegue:** `deploy/nginx-mcp-creawebes.conf.template` + `bin/deploy.sh` (`--dry-run`, pre-flight, `rsync` de `public/`, verificación HTTP 200).
- **ADRs:** `docs/adr/ADR-001-arquitectura-mcp-creawebes.md`.

## Estado Actual y Próximos Pasos
- **Estado actual:** Bootstrap inicial y MVP completo implementados en local; pendiente instalación, pruebas, ITV 7/7 y publicación en GitHub.
- **Próximos pasos:**
  1. Verificar CI en verde en `20Luisma/mcp-creawebes`.
  2. Crear registro DNS `A mcp -> <VPS_IP> (TTL 300)` en Hostinger y desplegar en `https://mcp.creawebes.com` cuando Martín lo apruebe.
  3. Mantener actualizado `src/domain/catalog.ts` (y `public/data/catalog.json` + `public/llms.txt`) ante nuevas versiones o servidores MCP.

## Historial de Sesiones
- **2026-12-27 (Sesión 1 — Bootstrap y MVP):** Creación de estructura base ITV 7/7, dominio tipado del ecosistema (4 apps del póker + 2 herramientas de ingeniería), frontend trilingüe ES/EN/CA, generador interactivo `mcpServers` / VS Code, checks `/status/<slug>`, plantilla Nginx estática y suite Vitest + Playwright.
