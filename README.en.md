[Español](README.md) | [English]

# MCP · CREAWEBES (`mcp.creawebes.com`)

[![CI](https://github.com/20Luisma/mcp-creawebes/actions/workflows/ci.yml/badge.svg)](https://github.com/20Luisma/mcp-creawebes/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live-mcp.creawebes.com-0f766e?logo=googlechrome&logoColor=white)](https://mcp.creawebes.com)
[![Code ITV](https://img.shields.io/badge/Code%20ITV%207%2F7-PASS-16a34a)](https://github.com/20Luisma/mcp-creawebes/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Open Data](https://img.shields.io/badge/Open%20Data-CC%20BY%204.0-0284c7)](https://registry.modelcontextprotocol.io/v0/servers?search=20Luisma)

Interactive, trilingual (**ES / EN / CA**) landing hub for the CREAWEBES Open-Data and **Model Context Protocol (MCP)** ecosystem: **Radar Vivienda BCN**, **Radar Salut CAT**, **Radar Escola CAT**, **Pulso Inmobiliario INE**, **ITV de Código**, and **Simulador de Margen IA**.

> **Live production:** **https://mcp.creawebes.com** (AI index at [`https://mcp.creawebes.com/llms.txt`](https://mcp.creawebes.com/llms.txt) · Official MCP Registry: [`io.github.20Luisma/mcp-creawebes`](https://registry.modelcontextprotocol.io/v0/servers?search=mcp-creawebes)) — showcases all four live official-data viewers on a single fast, static, auditable page (**zero paid API keys, zero tracking, zero runtime dependencies**) with a one-click JSON generator (unified or individual mode) and a read-only Meta-MCP gateway at `POST /mcp`.

### Unified Meta-MCP Gateway (`POST /mcp`)

The `https://mcp.creawebes.com/mcp` gateway exposes **17 read-only tools (`readOnlyHint: true`)** over Streamable HTTP JSON-RPC 2.0 with CORS enabled, routing locally over `127.0.0.1` without duplicating business logic or caches:
- **14 direct domain tools:** **Radar Vivienda BCN** (4), **Radar Salut CAT** (3), **Radar Escola CAT** (4), **Pulso Inmobiliario INE** (2), and the composite **`analizar_zona_catalunya`** tool (`Promise.allSettled`).
- **3 curated statistical explorer tools (`Zero-PII by Design`):** `listar_series_catalunya`, `inspeccionar_serie_catalunya`, and `consultar_serie_catalunya` locked to a Git-audited allowlist of **8 official aggregated datasets** (SIVIC infections/vaccination, CatSalut ABS, INCASÒL rent, address-free ICAEN energy, Educació compulsory/post-compulsory, and XVPCA air quality) with a strict SoQL builder, `limit <= 50`, zero persistence, and dynamic CC BY 4.0 attribution. *("Zero-PII" refers to our non-nominal column allowlist, zero local persistence, and zero tracking; it is not a legal certification of upstream portals.)*
- **`itv-calidad`** remains strictly local (`stdio`) because it inspects the user's local repository.
- **Token trade-off:** a single URL simplifies setup, while loading all 17 tool schemas uses more context tokens than connecting a single individual server (3–4 tools). The UI config generator supports both modes.

### Quick ecosystem links

| Project | Web | MCP / Official Registry |
| --- | --- | --- |
| **Radar Vivienda BCN** | [viviendabcn.creawebes.com](https://viviendabcn.creawebes.com) | [`/mcp`](https://viviendabcn.creawebes.com/mcp) · [Registry](https://registry.modelcontextprotocol.io/v0/servers?search=radar-vivienda-bcn) |
| **Radar Salut CAT** | [salut.creawebes.com](https://salut.creawebes.com) | [`/mcp`](https://salut.creawebes.com/mcp) · [Registry](https://registry.modelcontextprotocol.io/v0/servers?search=radar-salut-cat) |
| **Radar Escola CAT** | [escola.creawebes.com](https://escola.creawebes.com) | [`/mcp`](https://escola.creawebes.com/mcp) · [Registry](https://registry.modelcontextprotocol.io/v0/servers?search=radar-escola-cat) |
| **Pulso Inmobiliario INE** | [pulso.creawebes.com](https://pulso.creawebes.com) | [`es-ine/mcp`](https://github.com/es-ine/mcp) client |
| **ITV de Código** | [github.com/20Luisma/itv-calidad](https://github.com/20Luisma/itv-calidad) | `npx -y itv-calidad --mcp` · [Glama](https://glama.ai/mcp/servers/20Luisma/itv-calidad) |
| **Simulador de Margen IA** | [margen.creawebes.com](https://margen.creawebes.com) | Deterministic web app (8 LLMs) |

## Architecture

```mermaid
flowchart LR
  UI["Static Web UI (ES / EN / CA · WCAG AA · CSP 'self')"]
  CLIENT["AI Clients (Claude / Cursor / VS Code / Antigravity)"]
  NGX["Nginx HTTPS (public/ + /llms.txt + OWASP headers)"]
  GW["Meta-MCP Gateway (POST /mcp · :4194 · 3-tier rate limit)"]
  ST["Same-Origin Proxy (/status/:slug)"]
  APPS["CREAWEBES Services (127.0.0.1: 4180/4182/4190/4192)"]
  CAT["Typed Catalog (src/domain/catalog.ts -> catalog.json)"]

  UI --> NGX
  CLIENT --> NGX
  NGX --> GW
  NGX --> ST
  GW --> APPS
  ST --> APPS
  CAT --> UI
```

**Key engineering decisions:**
- **Single lightweight Node process on `:4194`:** `POST /mcp` shares the existing `mcp-creawebes-feedback` HTTP server (zero extra PM2 processes, zero runtime dependencies).
- **Three-tier rate limiting:** `60 req/min/IP` globally on `/mcp`, `15 req/min/IP` on the curated Zero-PII statistical explorer, and `12 req/min/IP` on INE-backed tools (`obtener_ficha_ine_municipio` and `analizar_zona_catalunya`).
- **Same-origin `/status/<slug>` proxy:** avoids CORS errors and keeps browser DevTools clean when checking live service status.
- **Single source of truth:** `src/domain/catalog.ts` enforces `https://` URLs, uniqueness, and exact parity with `public/data/catalog.json` and `public/llms.txt` in unit tests.

## Quick local run (Mac / Linux)

Requirements: **Node.js >= 22 LTS**.

```bash
git clone https://github.com/20Luisma/mcp-creawebes.git && cd mcp-creawebes && npm ci && npm run build && npm start
```

Open in your browser: `http://127.0.0.1:4194` (`GET /api/health`, `GET /llms.txt`, `GET /data/catalog.json`).

## Local quality & tests (Code ITV 7/7)

```bash
npm run typecheck && npm run test:coverage && npm run build && npm run test:e2e && npm run audit:deps
```

Environment variables live in [`.env.example`](.env.example). Architecture decisions live in [`docs/adr/`](docs/adr/).

### Decoupled Live Verification (`tests/live/`)

Manual live suite (kept strictly separate from offline CI) cross-checking `https://mcp.creawebes.com/mcp` directly against upstream official APIs (**`220/220` exact matches**, **`17/17` MCP tools covered live**):

| Batch | Queries | Scope | Result |
|---|---:|---|---|
| `regression` | 13 | Historical production bug regressions | `13/13` |
| `batch-01-standard` | 60 | Standard Housing, Health, and INE cases | `60/60` |
| `batch-02-complex` | 60 | Apostrophes, coastline, Pyrenees, islands, and statistical secrecy | `60/60` |
| `batch-03-escola-composite` | 40 | Escola CAT, composite tools, and 8 Zero-PII Socrata series | `40/40` |
| `batch-04-dirty-inputs` | 30 | Homonyms, missing accents/articles, open sea, and SoQL injection | `30/30` |
| `batch-05-protocol-contracts` | 30 | Remaining 6 direct tools, HTTP/OWASP, JSON-RPC, concurrency, and cache | `30/30` |

```bash
npm run test:live -- --batch regression
```

Full batch breakdown, findings, and commands live in [`tests/live/HISTORY.md`](tests/live/HISTORY.md).

## Static VPS deployment (Nginx + Certbot)

Copy [`.env.deploy.example`](.env.deploy.example) to `.env.deploy` (gitignored, `chmod 600`), install [`deploy/nginx-mcp-creawebes.conf.template`](deploy/nginx-mcp-creawebes.conf.template), and validate with:

```bash
./bin/deploy.sh --dry-run
```

## Legal notice

`mcp-creawebes` is an independent, unofficial open-source index by CREAWEBES (MIT License). It does not represent any public agency. Linked datasets remain subject to their official portals (CC BY 4.0).
