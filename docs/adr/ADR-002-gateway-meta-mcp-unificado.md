# ADR-002: Gateway Meta-MCP unificado (`POST /mcp`) en el proceso existente

- **Estado:** Propuesto / En implementación (2026-12-28) — Issue #7

## Contexto
Los clientes MCP necesitan hoy configurar tres URLs independientes (`viviendabcn`, `salut`, `escola`) y un cliente adicional para Pulso Inmobiliario INE (`es-ine/mcp`). Para simplificar la adopción, se requiere exponer una única URL Streamable HTTP JSON-RPC 2.0 (`POST https://mcp.creawebes.com/mcp`) de solo lectura y con CORS habilitado, manteniendo intactos los servidores MCP individuales y `itv-calidad` en transporte `stdio` local.

## Decisión
1. **Reutilización del proceso PM2 existente (`127.0.0.1:4194`):** montar `POST /mcp` y `OPTIONS /mcp` dentro del servidor `node:http` que ya atiende `POST /api/feedback` (`mcp-creawebes-feedback`), evitando levantar un segundo proceso Node (~30 MB RAM adicionales).
2. **Enrutamiento por loopback sin duplicar lógica ni cachés:**
   - Vivienda BCN (`4182/mcp`, 4 herramientas), Salut CAT (`4190/mcp`, 3 herramientas) y Escola CAT (`4192/mcp`, 4 herramientas) se reenvían mediante JSON-RPC 2.0 sobre `127.0.0.1`.
   - Pulso Inmobiliario INE (`4180`, 2 herramientas) consume los endpoints REST internos `/api/territorios` (recortando resultados a máx. 50) y `/api/dossier` (resolviendo nombre a código INE de 5 dígitos si es necesario).
   - Herramienta compuesta `analizar_zona_catalunya`: consulta las fuentes aplicables en paralelo con `Promise.allSettled`, tolerando fallos parciales y omitiendo vivienda fuera del término municipal de Barcelona.
3. **Protección en dos niveles y transparencia:**
   - Límite general `60 req/min/IP` en `/mcp` y límite estricto `12 req/min/IP` para herramientas que invocan INE (`obtener_ficha_ine_municipio` y `analizar_zona_catalunya`).
   - Tope de cuerpo de `16 KiB`, timeouts acotados (`10 s` general / `15 s` INE), cero exposición de URLs internas en errores y atribución explícita CC BY 4.0 / INEbase junto con aviso de independencia.
4. **Convivencia con servidores individuales y aplazamiento de `server.json`:**
   - La UI ofrece por defecto el modo «1 sola URL unificada», pero mantiene el modo «Servidores individuales» para reducir el consumo de tokens por esquema.
   - `itv-calidad` permanece estrictamente en local (`stdio`).
   - La publicación en el Official MCP Registry como `io.github.20Luisma/mcp-creawebes` (`server.json`) se aplaza hasta validar el gateway en producción.

## Consecuencias
- **Positivas:** 0 MB extra de RAM en el VPS, 0 dependencias de runtime nuevas, una sola URL para conectar los 4 servicios públicos, pruebas deterministas con `OFFLINE_FIXTURES=true` y degradación elegante ante caídas parciales.
- **Compromisos:**
  - **Tokens por esquema:** exponer 14 herramientas en una sola conexión consume más contexto que conectar únicamente un servidor individual (3–4 herramientas).
  - **Acoplamiento de proceso:** un reinicio del servicio `mcp-creawebes-feedback` reinicia brevemente `/mcp` (aceptable al ser stateless y de solo lectura).
  - **Nginx:** es necesario añadir `location = /mcp` con `proxy_buffering off` y `proxy_read_timeout 25s` en producción.
