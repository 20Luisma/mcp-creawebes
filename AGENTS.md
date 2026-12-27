# AGENTS.md — mcp-creawebes

## Identidad y stack
- **Proyecto:** `mcp-creawebes` (`https://github.com/20Luisma/mcp-creawebes`, licencia MIT).
- **Ubicación local:** `/Users/admin/Proyectos/mcp-creawebes` (fuera de iCloud Drive).
- **Objetivo:** Carta de presentación interactiva del ecosistema Open-Data y servidores MCP de CREAWEBES (**Radar Vivienda BCN**, **Radar Salut CAT**, **Radar Escola CAT**, **Pulso Inmobiliario INE**, **ITV de Código** y **Simulador de Margen IA**).
- **Stack:** Frontend 100 % estático en `public/` (**ES / EN / CA**, CSP `'self'` estricta, WCAG 2.1 AA, cero dependencias de runtime) + servidor local `node:http` en TypeScript estricto para dev/E2E y validación del catálogo tipado (`src/domain/catalog.ts`).
- **Puertos locales:** `4194` (dev/start) y `4195` (Playwright E2E).
- **Futuro despliegue:** `https://mcp.creawebes.com` servido 100 % estático por Nginx + Certbot HTTPS desde `/opt/mcp-creawebes/public` (0 procesos PM2, proxy same-origin `/status/<slug>` a los healthchecks locales). Nunca desplegar sin aprobación explícita de Martín.

## Restricciones de dominio y calidad
- Todo contenido público en **español neutro estricto (cero voseo)**, inglés y catalán correcto.
- Cero API keys pagas, cero login, cero rastreo, cero `innerHTML`, cero `<script>`/`<style>` inline.
- Archivos `<= 450` líneas y `<= 75` ramas de decisión.
- Gate obligatorio pre-push: `.githooks/pre-push` (`itv-calidad`) + `.github/workflows/ci.yml`.
- Flujo GitHub público: `Issue (#N) -> rama feat/<slug> o fix/<slug> -> PR (Closes #N) con CI verde -> squash merge a main`.

## Comandos de verificación
- `npm run typecheck` — `tsc --noEmit`
- `npm run test:coverage` — Vitest + v8 (`>= 75%` lines/stmts/funcs, `>= 70%` branches)
- `npm run build` — `tsc -p tsconfig.build.json`
- `npm run test:e2e` — Playwright Chromium (`PORT=4195 OFFLINE_FIXTURES=true`)
- `npm run audit:deps` — `npm audit --audit-level=moderate` (0 CVEs)

## Protocolo de Relevo Seguro (Handoff)
1. Leer `MEMORY.md`, `AGENTS.md`, `.agents/AGENTS.md` y ejecutar `git status`, `git log --oneline -5` y `git diff` antes de editar.
2. Prohibido `git checkout <commit/tag> -- <archivo>` o rollbacks destructivos sin auditar el diff y pedir permiso explícito.
3. Nunca hardcodear secretos ni IPs de producción; respetar CSP estricta y mantener sincronía entre `src/domain/catalog.ts`, `public/data/catalog.json` y `public/llms.txt`.
