# ADR-001: Arquitectura estática con proxy de salud same-origin

- **Estado:** Aceptado (2026-12-27)

## Contexto
El ecosistema Open-Data y MCP de CREAWEBES consta de cuatro aplicaciones públicas en producción (vivienda, salud, educación e INE), un motor local de calidad (`itv-calidad`) y un simulador de costes (`margen-ia`). Se necesita una página central (`https://mcp.creawebes.com`) que presente el conjunto, muestre el estado `LIVE` real y permita conectar los servidores MCP en un clic, con coste operativo mínimo y cabeceras HTTP de seguridad estrictas.

## Decisión
1. **Producción 100 % estática en Nginx (0 procesos PM2):** servir `public/` directamente desde disco con cabeceras OWASP, `Content-Security-Policy: default-src 'self'` y `Content-Type: text/plain; charset=utf-8` para `/llms.txt`.
2. **Proxy same-origin `/status/<slug>`:** Nginx consulta los endpoints `/api/health` locales en `127.0.0.1` evitando errores de CORS y manteniendo limpia la consola del navegador.
3. **Catálogo tipado como fuente de verdad:** `src/domain/catalog.ts` define las 6 entradas, valida unicidad y esquemas `https://`, y su sincronía con `public/data/catalog.json` y `public/llms.txt` se verifica en tests unitarios.
4. **Servidor Node.js TS estricto para desarrollo y E2E:** cero dependencias de runtime, `OFFLINE_FIXTURES=true` por defecto para pruebas aisladas en CI.

## Consecuencias
- **Positivas:** consumo nulo de RAM en producción, cabeceras de seguridad reales (superior a alojamientos estáticos sin control de headers), tests deterministas y mantenimiento trivial.
- **Compromisos:** al añadir un nuevo subdominio al catálogo hay que añadir su bloque `location = /status/<slug>` en la plantilla de Nginx.
