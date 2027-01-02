export type JsonRpcId = string | number | null;

export interface JsonRpcRequest {
  readonly jsonrpc: '2.0';
  readonly id?: JsonRpcId;
  readonly method: string;
  readonly params?: Record<string, unknown>;
}

export interface JsonRpcSuccessResponse {
  readonly jsonrpc: '2.0';
  readonly id: JsonRpcId;
  readonly result: unknown;
}

export interface JsonRpcErrorObject {
  readonly code: number;
  readonly message: string;
  readonly data?: unknown;
}

export interface JsonRpcErrorResponse {
  readonly jsonrpc: '2.0';
  readonly id: JsonRpcId;
  readonly error: JsonRpcErrorObject;
}

export type JsonRpcResponse = JsonRpcSuccessResponse | JsonRpcErrorResponse;

export interface McpToolAnnotations {
  readonly readOnlyHint: true;
  readonly destructiveHint: false;
  readonly idempotentHint: true;
  readonly openWorldHint: true;
}

export interface McpJsonSchemaProperty {
  readonly type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  readonly description?: string;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly enum?: readonly string[];
  readonly items?: Readonly<Record<string, unknown>>;
}

export interface McpToolInputSchema {
  readonly type: 'object';
  readonly properties: Readonly<Record<string, McpJsonSchemaProperty>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean;
}

export interface McpToolDefinition {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: McpToolInputSchema;
  readonly annotations: McpToolAnnotations;
}

export interface McpTextContent {
  readonly type: 'text';
  readonly text: string;
}

export interface McpToolResult {
  readonly content: readonly McpTextContent[];
  readonly structuredContent?: Readonly<Record<string, unknown>>;
  readonly isError?: boolean;
}

export type McpBackendId = 'vivienda' | 'salut' | 'escola' | 'pulso' | 'composite' | 'explorer';

export const GATEWAY_SERVER_NAME = 'mcp-creawebes';
export const GATEWAY_SERVER_VERSION = '0.3.0';

export const SUPPORTED_PROTOCOL_VERSIONS: readonly string[] = [
  '2025-06-18',
  '2025-03-26',
  '2024-11-05'
];
export const DEFAULT_PROTOCOL_VERSION = '2025-03-26';

export const MCP_ATTRIBUTION_TEXT =
  'Fuentes oficiales (CC BY 4.0): Open Data BCN, Catastro, ICAEN, INCASÒL, ICGC, Transparència Catalunya (SIVIC, RCA, CatSalut, DEA, Educació 2026/2027) e INEbase (ADRH, Padrón, IPV, ETDP, HPT).';

export const MCP_DISCLAIMER_TEXT =
  'Gateway independiente y no oficial de CREAWEBES (licencia MIT). Solo lectura, sin rankings ni datos personales. Disponibilidad y exactitud sujetas a las APIs oficiales externas (sin garantía de continuidad). No representa ni sustituye a ningún organismo público.';

export const ZERO_PII_GUARANTEE =
  'Zero-PII by Design: allowlist cerrada de 8 series estadísticas agregadas (CC BY 4.0 / Llicència Oberta Catalunya). Cero columnas nominales, cero persistencia y tope de 50 filas.';

export const GATEWAY_INSTRUCTIONS = [
  'Guía de uso para agentes IA:',
  '1. Análisis territorial integral (vivienda, salud, educación e INE en una zona): comienza con `analizar_zona_catalunya`.',
  '2. Consulta puntual de un dominio: utiliza las herramientas directas de Radar Vivienda BCN, Radar Salut CAT, Radar Escola CAT o Pulso Inmobiliario INE.',
  '3. Exploración analítica o histórica (Zero-PII): sigue la secuencia `listar_series_catalunya` -> `inspeccionar_serie_catalunya` -> `consultar_serie_catalunya` sin inventar `serie_id` ni nombres de columnas.',
  '4. Citas y rigor: incluye siempre fuente oficial, licencia (CC BY 4.0) y fecha `updatedAt`; distingue datos observados de inferencias; no elabores rankings arbitrarios ni ofrezcas asesoramiento médico, legal ni inmobiliario.',
  '5. Indisponibilidad externa: si una herramienta devuelve error o `upstreamUnavailable`, indica claramente que puede deberse a una incidencia temporal de la API oficial externa (Catastro, INE o Generalitat), sin inventar datos y recomendando reintentar o verificar en el portal oficial.',
  MCP_ATTRIBUTION_TEXT,
  ZERO_PII_GUARANTEE,
  MCP_DISCLAIMER_TEXT,
  'La herramienta local itv-calidad permanece exclusivamente en transporte stdio local.'
].join(' ');
