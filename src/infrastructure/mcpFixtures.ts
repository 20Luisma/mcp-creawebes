import {
  MCP_ATTRIBUTION_TEXT,
  MCP_DISCLAIMER_TEXT,
  type McpToolResult
} from '../domain/mcpTypes.js';

function fixtureResult(
  summary: string,
  structured: Readonly<Record<string, unknown>>
): McpToolResult {
  const payload = {
    mode: 'fixtures',
    ...structured,
    attribution: MCP_ATTRIBUTION_TEXT,
    disclaimer: MCP_DISCLAIMER_TEXT
  };
  return {
    content: [{ type: 'text', text: `${summary}\n\n${JSON.stringify(payload, null, 2)}` }],
    structuredContent: payload,
    isError: false
  };
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Deterministic offline fixture responses for CI and local testing without network calls. */
export function callFixtureTool(toolName: string, args: Record<string, unknown>): McpToolResult {
  switch (toolName) {
    case 'buscar_direcciones_barcelona': {
      const query = asString(args['query'], 'Carrer de Balmes');
      return fixtureResult(`Direcciones encontradas para "${query}" (fixture).`, {
        query,
        results: [{ label: `${query}, Barcelona`, lat: 41.3917, lng: 2.1649 }]
      });
    }
    case 'analizar_coordenadas_barcelona': {
      const lat = asNumber(args['lat'], 41.3917);
      const lng = asNumber(args['lng'], 2.1649);
      return fixtureResult(`Radiografía urbana de (${lat}, ${lng}) en Barcelona (fixture).`, {
        coordinates: { lat, lng },
        barrio: 'Dreta de l’Eixample',
        alquilerMedioEur: 1185,
        eficienciaEnergetica: 'E',
        huts100m: 4
      });
    }
    case 'analizar_direccion_barcelona': {
      const direccion = asString(args['direccion'], 'Carrer de Balmes 100');
      return fixtureResult(`Radiografía urbana para "${direccion}" (fixture).`, {
        direccion,
        coordinates: { lat: 41.3917, lng: 2.1649 },
        barrio: 'Dreta de l’Eixample',
        alquilerMedioEur: 1185,
        eficienciaEnergetica: 'E',
        huts100m: 4
      });
    }
    case 'comparar_viviendas_barcelona': {
      const a = asString(args['direccion_a'], 'Carrer de Balmes 100');
      const b = asString(args['direccion_b'], 'Carrer Gran de Gràcia 80');
      return fixtureResult(`Comparación urbana entre "${a}" y "${b}" (fixture).`, {
        a: { direccion: a, alquilerMedioEur: 1185, ruidoNocturnoDb: 58 },
        b: { direccion: b, alquilerMedioEur: 1090, ruidoNocturnoDb: 54 }
      });
    }
    case 'search_catalunya_health_location': {
      const query = asString(args['query'], 'Barcelona');
      return fixtureResult(`Ubicaciones sanitarias para "${query}" (fixture).`, {
        query,
        results: [{ name: query, abs: 'ABS 05B Dreta de l’Eixample', lat: 41.3917, lng: 2.1649 }]
      });
    }
    case 'get_health_radiografia': {
      const lat = asNumber(args['lat'], 41.3917);
      const lng = asNumber(args['lng'], 2.1649);
      const radiusMeters = asNumber(args['radiusMeters'], 1000);
      return fixtureResult(`Radiografía sanitaria 2026 para (${lat}, ${lng}) (fixture).`, {
        coordinates: { lat, lng },
        radiusMeters,
        abs: 'ABS 05B Dreta de l’Eixample',
        sivicTasaSemanal: 412,
        vacunacionGripe60Pct: 54.2,
        centrosCercanos: 3,
        deasCercanos: 6
      });
    }
    case 'list_catalunya_abs': {
      const region = asString(args['region'], 'Barcelona Ciutat');
      return fixtureResult(`Listado de ABS para "${region}" (fixture).`, {
        region,
        abs: [{ code: '05B', name: 'Dreta de l’Eixample', poblacion: 41200 }]
      });
    }
    case 'list_locations':
      return fixtureResult('Catálogo territorial educativo 2026/2027 (fixture).', {
        comarques: [{ code: '13', name: 'Barcelonès', centres: 920 }],
        municipis: [{ code: '08019', name: 'Barcelona', centres: 810 }]
      });
    case 'search_centres': {
      const municipi = asString(args['municipi'], 'Barcelona');
      return fixtureResult(`Centros educativos en "${municipi}" (fixture).`, {
        municipi,
        total: 1,
        centres: [{ codi_centre: '08005771', nom_centre: 'Escola Exemple', oferta: 50, demanda: 'moderada' }]
      });
    }
    case 'get_centre_detail': {
      const code = asString(args['codi_centre'], '08005771');
      return fixtureResult(`Detalle oficial del centro ${code} (fixture).`, {
        codi_centre: code,
        nom_centre: 'Escola Exemple',
        municipi: 'Barcelona',
        plazasOfertadasI3: 50,
        asignacionesPrimeraOpcion: 44
      });
    }
    case 'get_territory_radiografia': {
      const municipi = asString(args['municipi'], 'Barcelona');
      const etapa = typeof args['etapa'] === 'string' ? args['etapa'] : 'i3';
      return fixtureResult(`Radiografía educativa 2026/2027 en "${municipi}" (fixture).`, {
        municipi,
        etapa,
        centrosConOferta: 128,
        plazasOfertadas: 5400,
        primeraOpcionPct: 86.4
      });
    }
    case 'buscar_municipios_ine': {
      const q = asString(args['q'], 'Barcelona');
      const limit = Math.min(50, Math.max(1, asNumber(args['limit'], 25)));
      return fixtureResult(`Municipios INE encontrados para "${q}" (fixture).`, {
        query: q,
        total: 8192,
        returned: 1,
        limit,
        territorios: [
          {
            codigoIne: '08019',
            municipio: 'Barcelona',
            provincia: 'Barcelona',
            comunidadAutonoma: 'Cataluña'
          }
        ]
      });
    }
    case 'obtener_ficha_ine_municipio': {
      const municipio = asString(args['municipio'], '08019');
      return fixtureResult(`Ficha oficial INEbase para "${municipio}" (fixture).`, {
        territorio: {
          codigoIne: /^\d{5}$/.test(municipio) ? municipio : '08019',
          municipio: /^\d{5}$/.test(municipio) ? 'Barcelona' : municipio,
          provincia: 'Barcelona',
          comunidadAutonoma: 'Cataluña'
        },
        indicadores: [
          { id: 'renta_neta_media', valorFormateado: '21.340 €', periodo: '2023' },
          { id: 'poblacion', valorFormateado: '1.702.547', periodo: '2024' }
        ]
      });
    }
    default:
      return {
        content: [{ type: 'text', text: `Fixture no disponible para "${toolName}".` }],
        isError: true
      };
  }
}
