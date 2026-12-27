# MEMORY.md — mcp-creawebes

## Contexto General
- **Proyecto:** `mcp-creawebes` (repo público `https://github.com/20Luisma/mcp-creawebes`, licencia MIT).
- **Ruta local activa:** `/Users/admin/Proyectos/mcp-creawebes` (fuera de iCloud Drive).
- **Puertos locales:** `4194` (app dev/start) y `4195` (Playwright E2E).
- **Objetivo:** Carta de presentación interactiva y trilingüe (**ES / EN / CA**) del ecosistema Open-Data y servidores MCP de CREAWEBES (**Radar Vivienda BCN**, **Radar Salut CAT**, **Radar Escola CAT**, **Pulso Inmobiliario INE**, **ITV de Código** y **Simulador de Margen IA**).
- **Producción activa:** **`https://mcp.creawebes.com`** (estático en Nginx + Certbot HTTPS Let's Encrypt válido hasta `2027-03-27` con renovación automática, 0 procesos PM2, proxy same-origin `/status/<slug>` hacia puertos `4180` pulso, `4181` margen, `4182` viviendabcn, `4190` salut y `4192` escola). `.env.deploy` local con `chmod 600` ignorado por Git.

## Arquitectura Técnica
- **Catálogo único tipado (`src/domain/catalog.ts`):** fuente de verdad de las 6 entradas (`HUB_CATALOG`), validación estricta (`validateCatalog`), generador de configuración JSON (`buildMcpConfigJson` para `standard` y `vscode`) y generador de `/llms.txt` (`renderLlmsTxt`).
- **Servidor dev/E2E (`src/interfaces/http/server.ts`):** `node:http` nativo sin dependencias de runtime, CSP `'self'` estricta, cabeceras OWASP, `GET /api/health`, `GET /status/:slug` (allowlist + modo fixture/live) y servicio de estáticos anti path-traversal.
- **Frontend estático (`public/`):** `index.html`, `css/{tokens,styles,components}.css`, `js/{i18n,configBuilder,app}.js`, `data/catalog.json` y `llms.txt`. DOM 100 % seguro (`textContent`), cero `<script>`/`<style>` inline, trilingüe ES/EN/CA, tema oscuro/claro persistido y WCAG 2.1 AA.
- **Despliegue:** `deploy/nginx-mcp-creawebes.conf.template` + `bin/deploy.sh` (`--dry-run`, pre-flight, `rsync` de `public/`, verificación HTTP 200).
- **ADRs:** `docs/adr/ADR-001-arquitectura-mcp-creawebes.md`.

## Estado Actual y Próximos Pasos
- **Estado actual:** En producción HTTPS en **`https://mcp.creawebes.com`** (`ff08494` + deploy Nginx/Certbot), **3 archivos / 8 tests** (`93.63%` stmts · `85.83%` branch · `96.15%` funcs · `95.17%` lines), **4/4 E2E Playwright Chromium**, **0 CVEs**, **ITV 7/7 `APTO`**, **GitHub Actions CI en verde** y **8/8 rutas HTTP 200**.
- **Próximos pasos:**
  1. Mantener actualizado `src/domain/catalog.ts` (y `public/data/catalog.json` + `public/llms.txt`) ante nuevas versiones o servidores MCP.
  2. Valorar crear tag estable (`v-estable-2026-12-27`) cuando Martín lo apruebe.
  3. Retomar `20Luisma/itv-calidad#41` (motor genérico declarativo de invariantes de datos y negocio).

## Historial de Sesiones
- **2026-12-27 (Sesión 1 — Bootstrap, MVP y Producción HTTPS):** Creación de estructura base ITV 7/7, dominio tipado del ecosistema (4 apps del póker + 2 herramientas de ingeniería), frontend trilingüe ES/EN/CA, generador interactivo `mcpServers` / VS Code, checks `/status/<slug>`, plantilla Nginx estática y suite Vitest + Playwright. Publicado en `20Luisma/mcp-creawebes` (`ff08494`) con CI en verde e ITV 7/7 `APTO`. Desplegado en producción HTTPS **`https://mcp.creawebes.com`** (Let's Encrypt hasta `2027-03-27`, 0 PM2, 8/8 rutas HTTP 200 con headers OWASP y CSP `'self'`).
