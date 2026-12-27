[Español] | [English](README.en.md)

# MCP · CREAWEBES (`mcp.creawebes.com`)

[![CI](https://github.com/20Luisma/mcp-creawebes/actions/workflows/ci.yml/badge.svg)](https://github.com/20Luisma/mcp-creawebes/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live-mcp.creawebes.com-0f766e?logo=googlechrome&logoColor=white)](https://mcp.creawebes.com)
[![ITV de Código](https://img.shields.io/badge/ITV%207%2F7-APTO-16a34a)](https://github.com/20Luisma/mcp-creawebes/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Open Data](https://img.shields.io/badge/Datos%20Oficiales-CC%20BY%204.0-0284c7)](https://registry.modelcontextprotocol.io/v0/servers?search=20Luisma)

Carta de presentación interactiva y trilingüe (**ES / EN / CA**) del ecosistema Open-Data y servidores **Model Context Protocol (MCP)** de CREAWEBES: **Radar Vivienda BCN**, **Radar Salut CAT**, **Radar Escola CAT**, **Pulso Inmobiliario INE**, **ITV de Código** y **Simulador de Margen IA**.

> **Producción activa:** **https://mcp.creawebes.com** (índice IA en [`https://mcp.creawebes.com/llms.txt`](https://mcp.creawebes.com/llms.txt)) — reúne en una sola página rápida, estática y auditable (**0 claves API, 0 rastreo, 0 dependencias de runtime**) los cuatro visores de datos oficiales vivos y un generador JSON de un clic para conectar los servidores MCP en Claude, Cursor, VS Code o Antigravity.

### Accesos rápidos del ecosistema

| Proyecto | Web | MCP / Registro Oficial |
| --- | --- | --- |
| **Radar Vivienda BCN** | [viviendabcn.creawebes.com](https://viviendabcn.creawebes.com) | [`/mcp`](https://viviendabcn.creawebes.com/mcp) · [Registry](https://registry.modelcontextprotocol.io/v0/servers?search=radar-vivienda-bcn) |
| **Radar Salut CAT** | [salut.creawebes.com](https://salut.creawebes.com) | [`/mcp`](https://salut.creawebes.com/mcp) · [Registry](https://registry.modelcontextprotocol.io/v0/servers?search=radar-salut-cat) |
| **Radar Escola CAT** | [escola.creawebes.com](https://escola.creawebes.com) | [`/mcp`](https://escola.creawebes.com/mcp) · [Registry](https://registry.modelcontextprotocol.io/v0/servers?search=radar-escola-cat) |
| **Pulso Inmobiliario INE** | [pulso.creawebes.com](https://pulso.creawebes.com) | Cliente [`es-ine/mcp`](https://github.com/es-ine/mcp) |
| **ITV de Código** | [github.com/20Luisma/itv-calidad](https://github.com/20Luisma/itv-calidad) | `npx -y itv-calidad --mcp` · [Glama](https://glama.ai/mcp/servers/20Luisma/itv-calidad) |
| **Simulador de Margen IA** | [margen.creawebes.com](https://margen.creawebes.com) | Web determinista (8 LLMs) |

## Arquitectura

```mermaid
flowchart LR
  UI["Web Estática (ES / EN / CA · WCAG AA · CSP 'self')"]
  NGX["Nginx HTTPS (public/ + /llms.txt + cabeceras OWASP)"]
  ST["Proxy Same-Origin (/status/:slug)"]
  APPS["Servicios CREAWEBES (/api/health locales)"]
  CAT["Catálogo Tipado (src/domain/catalog.ts -> catalog.json)"]

  UI --> NGX
  NGX --> ST
  ST --> APPS
  CAT --> UI
```

**Decisiones técnicas clave:**
- **Producción 100 % estática (0 RAM en PM2):** Nginx sirve `public/` directamente desde disco con `Content-Security-Policy` estricta y `Content-Type: text/plain; charset=utf-8` para `/llms.txt`.
- **Proxy same-origin `/status/<slug>`:** evita errores de CORS y mantiene la consola del navegador limpia al comprobar el estado `LIVE` real de cada servicio.
- **Fuente única de verdad:** `src/domain/catalog.ts` valida URLs `https://`, unicidad y sincronía exacta con `public/data/catalog.json` y `public/llms.txt` en cada ejecución de Vitest.

## Ejecución rápida en local (Mac / Linux)

Requisitos: **Node.js >= 22 LTS**.

```bash
git clone https://github.com/20Luisma/mcp-creawebes.git && cd mcp-creawebes && npm ci && npm run build && npm start
```

Abrir en el navegador: `http://127.0.0.1:4194` (`GET /api/health`, `GET /llms.txt`, `GET /data/catalog.json`).

## Calidad y pruebas (ITV 7/7)

```bash
npm run typecheck && npm run test:coverage && npm run build && npm run test:e2e && npm run audit:deps
```

Variables de entorno en [`.env.example`](.env.example). Decisiones técnicas en [`docs/adr/`](docs/adr/).

## Despliegue estático en VPS (Nginx + Certbot)

Copia [`.env.deploy.example`](.env.deploy.example) a `.env.deploy` (ignorado por Git, `chmod 600`), instala [`deploy/nginx-mcp-creawebes.conf.template`](deploy/nginx-mcp-creawebes.conf.template) y valida con:

```bash
./bin/deploy.sh --dry-run
```

## Aviso legal

`mcp-creawebes` es un índice independiente y open-source de CREAWEBES (licencia MIT). No representa ni sustituye a ningún organismo oficial. Los datos referenciados pertenecen a sus respectivos portales públicos (CC BY 4.0).
