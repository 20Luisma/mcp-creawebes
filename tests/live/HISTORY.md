# Historial de auditorías en vivo (`tests/live/`)

Esta carpeta contiene la suite manual de **verificación de contratos en vivo** contra el gateway público (`https://mcp.creawebes.com/mcp`) y las APIs oficiales independientes:

- **Catastro:** `ovc.catastro.meh.es` (`Consulta_RCCOOR_Distancia` y `Consulta_DNPRC`)
- **ICAEN / CatSalut / Educació / Socrata Zero-PII (Dades Obertes Catalunya):** `analisi.transparenciacatalunya.cat` (`j6ii-t3w2`, `tqzv-uu8e`, `ftq4-h9vk`, `wpud-ukyg`, `99md-r3rq`, `wjaf-jxmt`, `44sy-txnv`, `hxw8-ertk`, `qww9-bvhh`, `tasf-thgu`)
- **Bicing GBFS:** `barcelona.publicbikesystem.net`
- **INE:** `servicios.ine.es` (`DATOS_TABLA/29005`, `30824`, `80270`, `6150`, `76317`)

Está **completamente separada del CI offline** (`tests/unit/`, `tests/integration/`, `tests/e2e/`) para que las pruebas automáticas de GitHub Actions y la puerta ITV no dependan de internet ni de la disponibilidad temporal de terceros.

## Tipos de tandas y qué valida cada una

| Lote | Consultas | Qué valida / tipo de riesgo que persigue | Cuándo ejecutarlo |
|---|---:|---|---|
| `regression` | 13 | Smoke de regresión con los fallos históricos reales detectados en producción (Roses 4,15 MB, L'Alfàs del Pi, Muntaner 200, Logroño, Illán de Vacas, etc.). | Tras cualquier cambio en upstreams, Nginx o caché. |
| `batch-01-standard` | 60 | Casos frecuentes y representativos (`20` Vivienda + `20` Salut + `20` INE) contrastados dato por dato contra Catastro, ICAEN, CatSalut, Bicing e INE. | Auditorías completas o cambios en parsers principales. |
| `batch-02-complex` | 60 | Topónimos y escenarios difíciles (apóstrofos, *punt volat*, costa recortada, Pirineos, ciudades autónomas, regímenes forales, islas y secreto estadístico). | Cambios en geocodificación, polígonos o tablas INE. |
| `batch-03-escola-composite` | 40 | `radar-escola-cat` (`16`), herramientas compuestas `analizar_zona_catalunya` / `comparar_viviendas_barcelona` (`12`) y las 8 series Zero-PII del explorador Socrata (`12`). | Cambios en Escola, orquestación compuesta o allowlist Socrata. |
| `batch-04-dirty-inputs` | 30 | Entradas adversarias y degradadas: homónimos exactos (`Moya`, `Mieres`, `Cieza`, `Cabanes`, `Torrent`), textos sin tildes/artículo/minúsculas, calles sin número, mar abierto, rangos inválidos, `SELECT *`, `limit: 999` e inyección SoQL. | Cambios en validación de esquemas, desambiguación o SoQL. |
| `batch-05-protocol-contracts` | 30 | Cierra **`17/17` herramientas MCP**: 6 directas pendientes (`8`), contratos HTTP/OWASP/JSON-RPC (`19`: `204`/`405`/`413`/`400`/`//[`/`initialize`/`tools/list`), `Promise.all` de 5 dominios y hits de caché caliente (`3`). | Pre-release o tras cambios en middleware HTTP / Nginx / CSP. |

## Comandos

```bash
# Suite de regresión con todos los bugs históricos detectados (13 consultas)
npm run test:live -- --batch regression

# Tandas completas (60 consultas cada una, con pacing suave)
npm run test:live -- --batch batch-01-standard
npm run test:live -- --batch batch-02-complex
npm run test:live -- --batch batch-03-escola-composite
npm run test:live -- --batch batch-04-dirty-inputs
npm run test:live -- --batch batch-05-protocol-contracts

# Guardar informe JSON local (ignorado por Git en tests/live/reports/)
npm run test:live -- --batch regression --save-report
```

## Registro de tandas ejecutadas

| Tanda | Fecha | Consultas | Resultado inicial | Incidencias detectadas y PRs que las corrigieron | Resultado final |
|---|---|---:|---|---|---|
| `batch-01-standard` | 2026-12-30 | 60 (`20` Vivienda + `20` Salut + `20` INE) | `55/60` | 4 timeouts de `22 s` en INE en frío (`mcp-creawebes#35` amplió `MCP_INE_TIMEOUT_MS` a `35 s`) y 1 parcial en `Carrer de Muntaner 200` (`radar-vivienda-bcn#58` desacopló `DNPRC` en segundo plano sin cachear parciales). | **`60/60` exactas (`0` discrepancias)** |
| `batch-02-complex` | 2026-12-30 | 60 (`20` Vivienda + `20` Salut + `20` INE) | `54/60` | `S20 Roses` (`ABS 189`) superaba 2 MB por `abs.geometry` duplicado (~4,15 MB en MCP; `radar-salut-cat#46` omite `geometry` en `/mcp`, dejando el payload en ~34,7 KB); `I07 L'Alfàs del Pi` (`03011`) se cruzaba a `Aguilar del Alfambra` (`44005`; `pulso-ine-mcp#21` añade `IneMunicipalityIndex` por código oficial y bloquea el fallback silencioso); 4 cortes del proxy a ~25 s (`mcp-creawebes#36` + Nginx `proxy_read_timeout 45s`); `I16 Logroño` parcial puntual por `HTTP 500` intermitente de `servicios.ine.es` en `30824`. | **`60/60` exactas (`0` discrepancias)** |
| `batch-03-escola-composite` | 2026-12-31 | 40 (`16` Escola + `12` Composite + `12` Explorer) | `39/40` | `0` bugs en producción. El único fallo inicial (`E16 search Sabadell eso`) fue del criterio del test: `search_centres` devuelve correctamente 44 centros del registro de `radar-escola-cat` (incluye 4 aulas hospitalarias del Parc Taulí y 2 centros sin plazas en `99md-r3rq`); al filtrar `onlyWithOffer: true`, tanto MCP como Socrata `99md-r3rq` (`places_ofertades_a_la > 0`) coinciden exactamente en `38` centros (`3/3 OK`). Destacados: `analizar_zona_catalunya` `6/6` (Barcelona, Girona, L'Hospitalet y solo-coords sin falso Barcelona), `comparar_viviendas_barcelona` `6/6` y las 8 series Zero-PII de Socrata Explorer `12/12` (incluidas 0 claves PII en ICAEN `j6ii-t3w2`). | **`40/40` exactas (`0` discrepancias)** |
| `batch-04-dirty-inputs` | 2027-01-01 | 30 (`6` homónimos + `6` sucias INE + `6` degradadas + `12` rechazos) | `30/30` | `0` bugs en producción, `0` HTTP 500 y `0` fugas de `127.0.0.1`. `Moya`, `Mieres`, `Cieza`, `Cabanes`, `Torrent` y `Santa` devuelven candidatos explícitos; `Valencia`, `Mataro`, `Alfas del Pi`, `Hospitalet de Llobregat`, `Sant Cugat del Valles` y `el prat de llobregat` resuelven su código INE exacto en ~`140–160 ms`; `SELECT *`, `limit: 999`, coordenadas fuera de rango e intento de inyección SoQL se neutralizan limpiamente. Nota menor en repo hermano `radar-escola-cat`: `"Hospitalet de Llobregat"` sin `L'` devuelve `0` centros (posible mejora futura de normalización de artículo). | **`30/30` exactas (`0` discrepancias)** |
| `batch-05-protocol-contracts` | 2027-01-01 | 30 (`8` herramientas directas + `19` HTTP/OWASP/RPC + `3` concurrencia/caché) | `30/30` | `0` bugs en producción. Cierra cobertura en vivo de **`17/17` herramientas MCP**: `OPTIONS /mcp` (`204` + CORS), `GET /mcp` (`405`), `>16 KiB` (`413`), JSON inválido (`400`), `//[` sin `500`, cabeceras OWASP en rutas públicas y los 5 `/status/*`, `initialize` (`2025-06-18`, `0.3.0`), `tools/list` (`17` tools `readOnlyHint: true`), `Promise.all` de 5 dominios (`1335 ms`) y caché caliente (`08019` en `133 ms`, `Balmes 100` en `513 ms`). | **`30/30` exactas (`0` discrepancias)** |

## Acumulado verificado en vivo

- **5 tandas completadas:** **`220/220` exactas** (`60` estándar + `60` complejas + `40` Escola/Composite/Explorer + `30` adversarias/dirty inputs + `30` protocolo/OWASP/directas), **`17/17` herramientas MCP cubiertas en vivo** y `regression` **`13/13` exactas**.
