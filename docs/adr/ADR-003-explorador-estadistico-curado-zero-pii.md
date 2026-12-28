# ADR-003: Explorador Estadístico Curado de Catalunya y BCN (Zero-PII by Design)

- **Estado:** Propuesto / En implementación (2026-12-28) — Issue #17

## Contexto
Las 14 herramientas rápidas del gateway `POST /mcp` responden de forma directa y barata en tokens a las consultas más habituales de los cuatro visores. Sin embargo, los clientes IA no podían realizar consultas analíticas históricas o agrupadas (como las que ofrece `es-ine/mcp` sobre INEbase) para cruzar semanas epidemiológicas por virus, evolución de alquileres INCASÒL o agregados educativos y ambientales.

Abrir un explorador genérico hacia cualquier `dataset_id` público de internet implicaría riesgo RGPD (datasets nominales con personas físicas o texto libre sin anonimizar) y riesgo de SSRF.

## Decisión
1. **Allowlist cerrada y auditada en Git (`src/domain/curatedSeries.ts`):** incorporar únicamente 8 series estadísticas oficiales verificadas en vivo en `analisi.transparenciacatalunya.cat` bajo `Llicència Oberta d'Ús d'Informació - Catalunya` (compatible `CC BY 4.0`):
   - `sivic_infeccions` (`44sy-txnv`), `sivic_vacunacio` (`hxw8-ertk`), `catsalut_poblacio_abs` (`ftq4-h9vk`)
   - `incasol_lloguer_municipis` (`qww9-bvhh`), `icaen_energia_edificis` (`j6ii-t3w2`, excluyendo expresamente dirección exacta, piso, puerta y referencia catastral)
   - `educacio_preinscripcio_obligatoria` (`99md-r3rq`), `educacio_preinscripcio_postobligatoria` (`wjaf-jxmt`)
   - `qualitat_aire_catalunya` (`tasf-thgu`)
2. **Constructor SoQL determinista (`src/domain/soqlBuilder.ts`):** prohibir `$select`/`$where` crudos y `SELECT *`. Cada columna, operador (`eq|neq|gt|gte|lt|lte|contains`), función de agregación (`count|sum|avg|min|max` sobre columnas numéricas), alias (`/^[a-z][a-z0-9_]{0,31}$/`) y límite (`1..50`) se valida estrictamente antes de llamar al upstream.
3. **3 herramientas analíticas (`readOnlyHint: true`, total 17 en el gateway):** `listar_series_catalunya`, `inspeccionar_serie_catalunya` y `consultar_serie_catalunya`.
4. **Cero persistencia y protección de upstream:** rate limiter independiente (`15 req/min/IP`), `User-Agent: mcp-creawebes/0.3.0 (+https://mcp.creawebes.com)`, respeto estricto a HTTP `429 Retry-After` sin reintentos, cero almacenamiento en disco y cero volcado de filas en logs.

## Consecuencias
- **Positivas:** capacidad analítica tipo `es-ine/mcp` en un único endpoint público sin API keys, trazabilidad `CC BY 4.0` dinámica por respuesta y riesgo legal/RGPD minimizado por diseño (0 columnas nominales, 0 persistencia).
- **Alcance de «Zero-PII by Design»:** significa ausencia de columnas nominales en la allowlist auditada, ausencia de persistencia propia (`no-store`, sin logs de filas) y ausencia de rastreo; no equivale a una certificación jurídica sobre los procesos internos de los portales externos.
- **Compromisos:** añadir una nueva serie requiere auditar sus columnas en vivo y actualizar la allowlist en Git. Las 3 herramientas adicionales incrementan ligeramente el tamaño del catálogo enviado en `tools/list`. La publicación en Official MCP Registry (`server.json`) se valorará tras validar estabilidad en producción.
