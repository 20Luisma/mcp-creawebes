# Historial de auditorías en vivo (`tests/live/`)

Esta carpeta contiene la suite manual de **verificación de contratos en vivo** contra el gateway público (`https://mcp.creawebes.com/mcp`) y las APIs oficiales independientes:

- **Catastro:** `ovc.catastro.meh.es` (`Consulta_RCCOOR_Distancia` y `Consulta_DNPRC`)
- **ICAEN / CatSalut (Dades Obertes Catalunya):** `analisi.transparenciacatalunya.cat` (`j6ii-t3w2`, `tqzv-uu8e`, `ftq4-h9vk`, `wpud-ukyg`)
- **Bicing GBFS:** `barcelona.publicbikesystem.net`
- **INE:** `servicios.ine.es` (`DATOS_TABLA/29005`, `30824`, `80270`, `6150`, `76317`)

Está **completamente separada del CI offline** (`tests/unit/`, `tests/integration/`, `tests/e2e/`) para que las pruebas automáticas de GitHub Actions y la puerta ITV no dependan de internet ni de la disponibilidad temporal de terceros.

## Comandos

```bash
# Suite de regresión con todos los bugs históricos detectados (13 consultas)
npm run test:live -- --batch regression

# Tandas completas (60 consultas cada una, con pacing suave)
npm run test:live -- --batch batch-01-standard
npm run test:live -- --batch batch-02-complex
npm run test:live -- --batch batch-03-escola-composite

# Guardar informe JSON local (ignorado por Git en tests/live/reports/)
npm run test:live -- --batch regression --save-report
```

## Registro de tandas ejecutadas

| Tanda | Fecha | Consultas | Resultado inicial | Incidencias detectadas y PRs que las corrigieron | Resultado final |
|---|---|---:|---|---|---|
| `batch-01-standard` | 2026-12-30 | 60 (`20` Vivienda + `20` Salut + `20` INE) | `55/60` | 4 timeouts de `22 s` en INE en frío (`mcp-creawebes#35` amplió `MCP_INE_TIMEOUT_MS` a `35 s`) y 1 parcial en `Carrer de Muntaner 200` (`radar-vivienda-bcn#58` desacopló `DNPRC` en segundo plano sin cachear parciales). | **`60/60` exactas (`0` discrepancias)** |
| `batch-02-complex` | 2026-12-30 | 60 (`20` Vivienda + `20` Salut + `20` INE) | `54/60` | `S20 Roses` (`ABS 189`) superaba 2 MB por `abs.geometry` duplicado (~4,15 MB en MCP; `radar-salut-cat#46` omite `geometry` en `/mcp`, dejando el payload en ~34,7 KB); `I07 L'Alfàs del Pi` (`03011`) se cruzaba a `Aguilar del Alfambra` (`44005`; `pulso-ine-mcp#21` añade `IneMunicipalityIndex` por código oficial y bloquea el fallback silencioso); 4 cortes del proxy a ~25 s (`mcp-creawebes#36` + Nginx `proxy_read_timeout 45s`); `I16 Logroño` parcial puntual por `HTTP 500` intermitente de `servicios.ine.es` en `30824`. | **`60/60` exactas (`0` discrepancias)** |
| `batch-03-escola-composite` | 2026-12-31 | 40 (`16` Escola + `12` Composite + `12` Explorer) | `39/40` | `0` bugs en producción. El único fallo inicial (`E16 search Sabadell eso`) fue del criterio del test: `search_centres` devuelve correctamente 44 centros del registro de `radar-escola-cat` (incluye 4 aulas hospitalarias del Parc Taulí y 2 centros sin plazas publicadas en `99md-r3rq`); al filtrar `onlyWithOffer: true`, tanto MCP como Socrata `99md-r3rq` (`places_ofertades_a_la > 0`) coinciden exactamente en `38` centros (`3/3 OK`). Destacados: `analizar_zona_catalunya` `6/6` (Barcelona, Girona, L'Hospitalet y solo-coords sin falso Barcelona), `comparar_viviendas_barcelona` `6/6` y las 8 series Zero-PII de Socrata Explorer `12/12` (incluidas 0 claves PII en ICAEN `j6ii-t3w2`). | **`40/40` exactas (`0` discrepancias)** |

## Próximas tandas planificadas

- **`batch-04-dirty-inputs`:** homónimos exactos de España (`Moya`, `Mieres`, `Cieza`, `Cabanes`, etc.), entradas sin tildes ni apóstrofos, calles sin número y coordenadas fuera de rango.
