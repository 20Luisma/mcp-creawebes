import { CURATED_SERIES_IDS } from './curatedSeries.js';
import type { McpToolAnnotations, McpToolDefinition } from './mcpTypes.js';

const READ_ONLY_ANNOTATIONS: McpToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true
};

export const EXPLORER_MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'listar_series_catalunya',
    title: 'Listar series estadísticas curadas (Zero-PII)',
    description:
      'Devuelve el catálogo cerrado de 8 series estadísticas oficiales auditadas (SIVIC, CatSalut, INCASÒL, ICAEN, Educació y XVPCA) con licencia CC BY 4.0 y cero columnas personales.',
    inputSchema: {
      type: 'object',
      properties: {
        ambito: {
          type: 'string',
          enum: ['salut', 'vivienda', 'educacio', 'medi_ambient'],
          description: 'Filtro opcional por ámbito temático.'
        }
      },
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'inspeccionar_serie_catalunya',
    title: 'Inspeccionar esquema de serie estadística',
    description:
      'Devuelve las columnas permitidas (tipos y descripciones), metadatos de licencia/actualización y 3 filas de ejemplo de una serie de la allowlist.',
    inputSchema: {
      type: 'object',
      properties: {
        serie_id: {
          type: 'string',
          enum: CURATED_SERIES_IDS,
          description: 'Identificador de una serie verificada (ver listar_series_catalunya).'
        }
      },
      required: ['serie_id'],
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  },
  {
    name: 'consultar_serie_catalunya',
    title: 'Consultar serie estadística curada (SoQL seguro)',
    description:
      'Ejecuta consultas analíticas en vivo (filtros, agrupaciones y count/sum/avg/min/max) exclusivamente sobre columnas permitidas de una serie verificada. Tope duro de 50 filas y cero persistencia.',
    inputSchema: {
      type: 'object',
      properties: {
        serie_id: {
          type: 'string',
          enum: CURATED_SERIES_IDS,
          description: 'Identificador de una serie verificada.'
        },
        columnas: {
          type: 'array',
          items: { type: 'string' },
          description: 'Columnas a proyectar (opcional; nunca acepta "*").'
        },
        filtros: {
          type: 'array',
          items: { type: 'object' },
          description: 'Lista de hasta 6 filtros { campo, operador (eq|neq|gt|gte|lt|lte|contains), valor }.'
        },
        agrupar_por: {
          type: 'array',
          items: { type: 'string' },
          description: 'Hasta 4 columnas para agrupar (GROUP BY).'
        },
        metricas: {
          type: 'array',
          items: { type: 'object' },
          description: 'Hasta 5 métricas { fn (count|sum|avg|min|max), campo, alias }.'
        },
        ordenar_por: {
          type: 'string',
          description: 'Columna permitida o alias de métrica para ordenar.'
        },
        direccion: {
          type: 'string',
          enum: ['asc', 'desc'],
          description: 'Sentido de ordenación (default: desc).'
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          description: 'Máximo de filas devueltas (1–50, default 25).'
        }
      },
      required: ['serie_id'],
      additionalProperties: false
    },
    annotations: READ_ONLY_ANNOTATIONS
  }
];

export const EXPLORER_TOOL_NAMES: ReadonlySet<string> = new Set(
  EXPLORER_MCP_TOOLS.map((tool) => tool.name)
);
