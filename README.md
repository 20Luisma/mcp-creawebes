[Español] | [English](README.en.md)

# MCP · CREAWEBES (`mcp.creawebes.com`)

[![CI](https://github.com/20Luisma/mcp-creawebes/actions/workflows/ci.yml/badge.svg)](https://github.com/20Luisma/mcp-creawebes/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live-mcp.creawebes.com-0f766e?logo=googlechrome&logoColor=white)](https://mcp.creawebes.com)
[![ITV de Código](https://img.shields.io/badge/ITV%207%2F7-APTO-16a34a)](https://github.com/20Luisma/mcp-creawebes/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Open Data](https://img.shields.io/badge/Datos%20Oficiales-CC%20BY%204.0-0284c7)](https://registry.modelcontextprotocol.io/v0/servers?search=20Luisma)

Carta de presentación interactiva y trilingüe (**ES / EN / CA**) del ecosistema Open-Data y servidores **Model Context Protocol (MCP)** de CREAWEBES: **Radar Vivienda BCN**, **Radar Salut CAT**, **Radar Escola CAT**, **Pulso Inmobiliario INE**, **ITV de Código** y **Simulador de Margen IA**.

> **Producción activa:** **https://mcp.creawebes.com** (índice IA en [`https://mcp.creawebes.com/llms.txt`](https://mcp.creawebes.com/llms.txt) · Official MCP Registry: [`io.github.20Luisma/mcp-creawebes`](https://registry.modelcontextprotocol.io/v0/servers?search=mcp-creawebes)) — reúne en una sola página rápida, estática y auditable (**0 claves API, 0 rastreo, 0 dependencias de runtime**) los cuatro visores de datos oficiales vivos, un generador JSON de un clic (modo unificado o individual) y el gateway Meta-MCP de solo lectura en `POST /mcp`.

### Gateway Meta-MCP unificado (`POST /mcp`)

El gateway `https://mcp.creawebes.com/mcp` expone **17 herramientas de solo lectura (`readOnlyHint: true`)** sobre Streamable HTTP JSON-RPC 2.0 con CORS habilitado, enrutando hacia los servicios locales por `127.0.0.1` sin duplicar lógica ni cachés:
- **14 herramientas directas:** **Radar Vivienda BCN** (4), **Radar Salut CAT** (3), **Radar Escola CAT** (4), **Pulso Inmobiliario INE** (2) y la herramienta compuesta **`analizar_zona_catalunya`** (`Promise.allSettled`).
- **3 herramientas del explorador estadístico curado (`Zero-PII by Design`):** `listar_series_catalunya`, `inspeccionar_serie_catalunya` y `consultar_serie_catalunya` sobre una allowlist cerrada de **8 series oficiales auditadas** (SIVIC infecciones/vacunación, CatSalut ABS, INCASÒL alquiler, ICAEN agregado sin direcciones, Educació obligatoria/post-obligatoria y XVPCA aire) con constructor SoQL seguro, `limit <= 50`, cero persistencia y atribución CC BY 4.0 dinámica. *(«Zero-PII» describe la allowlist sin columnas nominales, la ausencia de persistencia propia y de rastreo; no equivale a una certificación legal de los portales externos).*
- **`itv-calidad`** permanece estrictamente en transporte local (`stdio`) por requerir acceso al repositorio local del usuario.
- **Trade-off de tokens:** una sola URL facilita la conexión, aunque cargar las 17 definiciones consume más tokens de esquema que conectar únicamente un servidor individual (3–4 herramientas). El generador de la interfaz permite elegir ambos modos.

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
  CLIENT["Clientes IA (Claude / Cursor / VS Code / Antigravity)"]
  NGX["Nginx HTTPS (public/ + /llms.txt + cabeceras OWASP)"]
  GW["Gateway Meta-MCP (POST /mcp · :4194 · rate limit 3 niveles)"]
  ST["Proxy Same-Origin (/status/:slug)"]
  APPS["Servicios CREAWEBES (127.0.0.1: 4180/4182/4190/4192)"]
  CAT["Catálogo Tipado (src/domain/catalog.ts -> catalog.json)"]

  UI --> NGX
  CLIENT --> NGX
  NGX --> GW
  NGX --> ST
  GW --> APPS
  ST --> APPS
  CAT --> UI
```

**Decisiones técnicas clave:**
- **Proceso único ligero en `:4194`:** `POST /mcp` reutiliza el servidor `node:http` de `mcp-creawebes-feedback` (0 procesos PM2 extra, 0 dependencias de runtime).
- **Rate limiting en tres niveles:** `60 req/min/IP` general en `/mcp`, `15 req/min/IP` en el explorador estadístico curado Zero-PII y `12 req/min/IP` para herramientas que consultan INE (`obtener_ficha_ine_municipio` y `analizar_zona_catalunya`).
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

### Auditoría en vivo desacoplada (`tests/live/`)

Suite manual (separada del CI offline) que contrasta respuestas reales de `https://mcp.creawebes.com/mcp` frente a las APIs oficiales independientes (**`220/220` exactas**, **`17/17` herramientas MCP cubiertas en vivo**):

| Lote | Consultas | Enfoque | Resultado |
|---|---:|---|---|
| `regression` | 13 | Bugs históricos reales detectados en producción | `13/13` |
| `batch-01-standard` | 60 | Casos frecuentes de Vivienda, Salut e INE | `60/60` |
| `batch-02-complex` | 60 | Apóstrofos, costa, Pirineos, forales, islas y secreto estadístico | `60/60` |
| `batch-03-escola-composite` | 40 | Escola CAT, compuestas y 8 series Zero-PII de Socrata | `40/40` |
| `batch-04-dirty-inputs` | 30 | Homónimos, sin tildes/artículo, mar abierto e inyección SoQL | `30/30` |
| `batch-05-protocol-contracts` | 30 | 6 directas pendientes, HTTP/OWASP, JSON-RPC, concurrencia y caché | `30/30` |

```bash
npm run test:live -- --batch regression
```

Detalle completo de cada tanda, hallazgos y comandos en [`tests/live/HISTORY.md`](tests/live/HISTORY.md).

## Despliegue estático en VPS (Nginx + Certbot)

Copia [`.env.deploy.example`](.env.deploy.example) a `.env.deploy` (ignorado por Git, `chmod 600`), instala [`deploy/nginx-mcp-creawebes.conf.template`](deploy/nginx-mcp-creawebes.conf.template) y valida con:

```bash
./bin/deploy.sh --dry-run
```

## Aviso legal

`mcp-creawebes` es un índice independiente y open-source de CREAWEBES (licencia MIT). No representa ni sustituye a ningún organismo oficial. Los datos referenciados pertenecen a sus respectivos portales públicos (CC BY 4.0).
