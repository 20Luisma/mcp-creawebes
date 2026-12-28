import { EXPLORER_MCP_TOOLS } from './mcpExplorerTools.js';
import type {
  McpBackendId,
  McpJsonSchemaProperty,
  McpToolAnnotations,
  McpToolDefinition
} from './mcpTypes.js';

const READ_ONLY_ANNOTATIONS: McpToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true
};

const ESCOLA_ETAPA_ENUM: readonly string[] = [
  'i3',
  'infantil',
  'primaria',
  'eso',
  'batxillerat',
  'cfpm',
  'cfps',
  'pfi',
  'cfpb',
  'arts',
  'einf1c',
  'einf2c',
  'epri',
  'batx',
  'ee',
  'idi',
  'adults',
  'altres'
];

const ESCOLA_FILTER_PROPERTIES: Readonly<Record<string, McpJsonSchemaProperty>> = {
  comarca: { type: 'string', description: 'Código o nombre de comarca (ej.: 13 o Barcelonès).' },
  municipi: { type: 'string', description: 'Código de 5 dígitos o nombre de municipio (ej.: Barcelona).' },
  districte: { type: 'string', description: 'Código o nombre de distrito municipal (ej.: Eixample).' },
  naturalesa: { type: 'string', enum: ['public', 'privat'], description: 'Titularidad del centro.' },
  etapa: { type: 'string', enum: ESCOLA_ETAPA_ENUM, description: 'Etapa educativa o de preinscripción.' },
  nivell: { type: 'string', description: 'Número de nivel dentro de la etapa (ej.: 1 para I3).' },
  demanda: {
    type: 'string',
    enum: ['alta', 'moderada', 'baixa', 'sense_oferta'],
    description: 'Tramo objetivo de demanda en primera opción.'
  },
  q: { type: 'string', description: 'Búsqueda libre por nombre, código, dirección o estudio.' },
  onlyWithOffer: {
    type: 'boolean',
    description: 'Si es true, solo devuelve centros con plazas ofertadas en 2026/2027.'
  },
  bbox: { type: 'string', description: 'Caja WGS84: minLon,minLat,maxLon,maxLat.' }
};

const CORE_MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'buscar_direcciones_barcelona',
    title: 'Buscar direcciones en Barcelona',
    description:
      'Autocompletado geocodificado oficial (ICGC Catalunya) filtrado estrictamente al término municipal de Barcelona.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          minLength: 2,
          maxLength: 120,
          description: 'Dirección parcial o nombre de calle en Barcelona.'
        }
      },
      required: ['query'],
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'analizar_coordenadas_barcelona',
    title: 'Analizar coordenadas en Barcelona',
    description:
      'Radiografía urbana oficial por coordenadas en Barcelona (Catastro/ITE, ICAEN, INCASÒL, HUTs, obras, aire, Bicing, servicios, ruido y terrazas).',
    inputSchema: {
      type: 'object',
      properties: {
        lat: { type: 'number', minimum: 41.315, maximum: 41.475, description: 'Latitud WGS84 en Barcelona.' },
        lng: { type: 'number', minimum: 2.05, maximum: 2.235, description: 'Longitud WGS84 en Barcelona.' }
      },
      required: ['lat', 'lng'],
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'analizar_direccion_barcelona',
    title: 'Analizar dirección en Barcelona',
    description:
      'Geocodifica una dirección de Barcelona y devuelve la radiografía urbana oficial completa con atribución de fuentes.',
    inputSchema: {
      type: 'object',
      properties: {
        direccion: {
          type: 'string',
          minLength: 2,
          maxLength: 120,
          description: 'Dirección en Barcelona (ej.: "Carrer de la Diputació 160").'
        }
      },
      required: ['direccion'],
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'comparar_viviendas_barcelona',
    title: 'Comparar dos viviendas en Barcelona',
    description:
      'Compara lado a lado dos direcciones candidatas de Barcelona (edificio, ITE, energía, alquiler INCASÒL, HUTs, obras, aire, Bicing, ruido y terrazas).',
    inputSchema: {
      type: 'object',
      properties: {
        direccion_a: { type: 'string', minLength: 2, maxLength: 120, description: 'Primera dirección.' },
        direccion_b: { type: 'string', minLength: 2, maxLength: 120, description: 'Segunda dirección.' }
      },
      required: ['direccion_a', 'direccion_b'],
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'search_catalunya_health_location',
    title: 'Search Catalonia Health Locations',
    description:
      'Busca Áreas Básicas de Salud (ABS), municipios, centros sanitarios o direcciones en Catalunya.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', minLength: 2, maxLength: 120, description: 'Texto de búsqueda territorial.' },
        limit: { type: 'integer', minimum: 1, maximum: 15, description: 'Máximo de resultados (1–15).' }
      },
      required: ['query'],
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'get_health_radiografia',
    title: 'Get Territorial Health Overview',
    description:
      'Radiografía sanitaria territorial 2026 (ABS, población 65+, SIVIC semanal, vacunación 60+, CAP/CUAP, hospitales y desfibriladores DEA).',
    inputSchema: {
      type: 'object',
      properties: {
        lat: { type: 'number', minimum: 40.5, maximum: 42.9, description: 'Latitud WGS84 en Catalunya.' },
        lng: { type: 'number', minimum: 0.1, maximum: 3.4, description: 'Longitud WGS84 en Catalunya.' },
        radiusMeters: {
          type: 'integer',
          minimum: 250,
          maximum: 15000,
          description: 'Radio de búsqueda en metros (250–15000).'
        }
      },
      required: ['lat', 'lng'],
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'list_catalunya_abs',
    title: 'List Catalonia Basic Health Areas (ABS)',
    description: 'Lista Áreas Básicas de Salud (ABS) en Catalunya con resúmenes de población registrada.',
    inputSchema: {
      type: 'object',
      properties: {
        region: { type: 'string', minLength: 2, maxLength: 80, description: 'Filtro opcional por región sanitaria.' }
      },
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'list_locations',
    title: 'Listar ubicaciones educativas (Catalunya)',
    description:
      'Devuelve el catálogo territorial 2026/2027 de comarcas, municipios y distritos con conteo de centros.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'search_centres',
    title: 'Buscar centros educativos (Catalunya)',
    description:
      'Busca centros educativos en Catalunya (2026/2027) con oferta y demanda en primera opción, ordenados alfabéticamente sin rankings.',
    inputSchema: {
      type: 'object',
      properties: {
        ...ESCOLA_FILTER_PROPERTIES,
        limit: { type: 'integer', minimum: 1, maximum: 500, description: 'Máximo de resultados (default 100).' },
        offset: { type: 'integer', minimum: 0, maximum: 10000, description: 'Desplazamiento de paginación.' }
      },
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'get_centre_detail',
    title: 'Detalle de centro educativo',
    description:
      'Devuelve metadatos y plazas oficiales 2026/2027 de un único centro educativo por su código oficial de 8 dígitos.',
    inputSchema: {
      type: 'object',
      properties: {
        codi_centre: {
          type: 'string',
          minLength: 8,
          maxLength: 8,
          description: 'Código oficial de centro de 8 dígitos (ej.: 08005771).'
        }
      },
      required: ['codi_centre'],
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'get_territory_radiografia',
    title: 'Radiografía educativa territorial',
    description:
      'Calcula estadísticas agregadas 2026/2027 de oferta, asignación en primera opción y demanda para un territorio filtrado.',
    inputSchema: {
      type: 'object',
      properties: ESCOLA_FILTER_PROPERTIES,
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'buscar_municipios_ine',
    title: 'Buscar municipios en INEbase',
    description:
      'Busca municipios entre los 8.192 disponibles en el catálogo INE (Pulso Inmobiliario INE), recortando resultados para proteger el contexto.',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', minLength: 1, maxLength: 100, description: 'Nombre parcial o código INE.' },
        provincia: { type: 'string', minLength: 1, maxLength: 80, description: 'Filtro por provincia.' },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          description: 'Máximo de municipios devueltos (default 25, máx 50).'
        }
      },
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'obtener_ficha_ine_municipio',
    title: 'Obtener ficha oficial INE de municipio',
    description:
      'Devuelve la ficha oficial INEbase (renta neta, padrón, IPV, compraventas e hipotecas) a partir de un código INE de 5 dígitos o nombre de municipio.',
    inputSchema: {
      type: 'object',
      properties: {
        municipio: {
          type: 'string',
          minLength: 2,
          maxLength: 100,
          description: 'Código INE de 5 dígitos (ej.: 08019) o nombre del municipio (ej.: Barcelona).'
        }
      },
      required: ['municipio'],
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'analizar_zona_catalunya',
    title: 'Analizar zona de Catalunya (compuesta)',
    description:
      'Cruza en paralelo (Promise.allSettled) vivienda en Barcelona, salud pública SIVIC/ABS, oferta educativa 2026/2027 e indicadores oficiales del INE.',
    inputSchema: {
      type: 'object',
      properties: {
        direccion: {
          type: 'string',
          minLength: 2,
          maxLength: 120,
          description: 'Dirección en Barcelona (activa vivienda, salud, escuela e INE).'
        },
        municipio: {
          type: 'string',
          minLength: 2,
          maxLength: 100,
          description: 'Nombre o código INE del municipio en Catalunya.'
        },
        lat: { type: 'number', minimum: 40.5, maximum: 42.9, description: 'Latitud WGS84 opcional.' },
        lng: { type: 'number', minimum: 0.1, maximum: 3.4, description: 'Longitud WGS84 opcional.' },
        etapa: {
          type: 'string',
          enum: ESCOLA_ETAPA_ENUM,
          description: 'Filtro opcional de etapa educativa para la radiografía escolar.'
        },
        radiusMeters: {
          type: 'integer',
          minimum: 250,
          maximum: 15000,
          description: 'Radio sanitario en metros (250–15000).'
        }
      },
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  }
];

export const MCP_TOOLS: readonly McpToolDefinition[] = [...CORE_MCP_TOOLS, ...EXPLORER_MCP_TOOLS];

export const MCP_TOOL_ROUTES: Readonly<Record<string, McpBackendId>> = {
  buscar_direcciones_barcelona: 'vivienda',
  analizar_coordenadas_barcelona: 'vivienda',
  analizar_direccion_barcelona: 'vivienda',
  comparar_viviendas_barcelona: 'vivienda',
  search_catalunya_health_location: 'salut',
  get_health_radiografia: 'salut',
  list_catalunya_abs: 'salut',
  list_locations: 'escola',
  search_centres: 'escola',
  get_centre_detail: 'escola',
  get_territory_radiografia: 'escola',
  buscar_municipios_ine: 'pulso',
  obtener_ficha_ine_municipio: 'pulso',
  analizar_zona_catalunya: 'composite',
  listar_series_catalunya: 'explorer',
  inspeccionar_serie_catalunya: 'explorer',
  consultar_serie_catalunya: 'explorer'
};

export const INE_SENSITIVE_TOOLS: ReadonlySet<string> = new Set([
  'obtener_ficha_ine_municipio',
  'analizar_zona_catalunya'
]);

const TOOL_MAP = new Map<string, McpToolDefinition>(MCP_TOOLS.map((tool) => [tool.name, tool]));

function validatePropertyValue(
  key: string,
  value: unknown,
  schema: McpJsonSchemaProperty
): string | null {
  if (schema.type === 'string') {
    if (typeof value !== 'string') return `El parámetro "${key}" debe ser texto.`;
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      return `El parámetro "${key}" debe tener al menos ${schema.minLength} caracteres.`;
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      return `El parámetro "${key}" supera la longitud máxima (${schema.maxLength}).`;
    }
    if (schema.enum && !schema.enum.includes(value)) {
      return `El parámetro "${key}" no tiene un valor permitido.`;
    }
    return null;
  }

  if (schema.type === 'boolean') {
    return typeof value === 'boolean' ? null : `El parámetro "${key}" debe ser booleano.`;
  }

  if (schema.type === 'array') {
    return Array.isArray(value) ? null : `El parámetro "${key}" debe ser un array.`;
  }

  if (schema.type === 'object') {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? null
      : `El parámetro "${key}" debe ser un objeto.`;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return `El parámetro "${key}" debe ser numérico.`;
  }
  if (schema.type === 'integer' && !Number.isInteger(value)) {
    return `El parámetro "${key}" debe ser un número entero.`;
  }
  if (schema.minimum !== undefined && value < schema.minimum) {
    return `El parámetro "${key}" debe ser >= ${schema.minimum}.`;
  }
  if (schema.maximum !== undefined && value > schema.maximum) {
    return `El parámetro "${key}" debe ser <= ${schema.maximum}.`;
  }
  return null;
}

export type ToolValidationResult =
  | { readonly ok: true; readonly args: Record<string, unknown> }
  | { readonly ok: false; readonly message: string };

/** Validates tool call arguments against the gateway tool definition schema. */
export function validateToolArguments(toolName: string, rawArgs: unknown): ToolValidationResult {
  const definition = TOOL_MAP.get(toolName);
  if (!definition) {
    return { ok: false, message: `Herramienta desconocida: ${toolName}` };
  }

  const candidate = rawArgs === undefined ? {} : rawArgs;
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) {
    return { ok: false, message: 'El campo "arguments" debe ser un objeto JSON.' };
  }

  const args = candidate as Record<string, unknown>;
  const { properties, required = [], additionalProperties } = definition.inputSchema;

  for (const reqKey of required) {
    if (args[reqKey] === undefined || args[reqKey] === null) {
      return { ok: false, message: `Falta el parámetro obligatorio "${reqKey}".` };
    }
  }

  for (const [key, value] of Object.entries(args)) {
    const propSchema = properties[key];
    if (!propSchema) {
      if (additionalProperties === false) {
        return { ok: false, message: `Parámetro no permitido: "${key}".` };
      }
      continue;
    }
    const err = validatePropertyValue(key, value, propSchema);
    if (err) return { ok: false, message: err };
  }

  return { ok: true, args };
}
