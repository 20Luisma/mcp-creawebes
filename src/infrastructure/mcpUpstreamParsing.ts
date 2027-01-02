import { MCP_DISCLAIMER_TEXT, type McpTextContent, type McpToolResult } from '../domain/mcpTypes.js';

export type McpHttpBackend = 'vivienda' | 'salut' | 'escola';

export interface TerritorioRecord {
  readonly codigoIne: string;
  readonly municipio: string;
  readonly provincia?: string;
  readonly comunidadAutonoma?: string;
}

export type TerritorioResolution =
  | { readonly kind: 'found'; readonly code: string }
  | { readonly kind: 'not_found' }
  | { readonly kind: 'ambiguous'; readonly candidates: readonly TerritorioRecord[] };

const TRAILING_ARTICLE_REGEX =
  /^(.+?),\s*(l'|el|la|los|las|els|les|lo|sa|ses|es|as|os|o|a)$/;
const LEADING_ARTICLE_REGEX =
  /^(?:l'|el\s+|la\s+|los\s+|las\s+|els\s+|les\s+|lo\s+|sa\s+|ses\s+|es\s+|as\s+|os\s+|o\s+|a\s+)(.+)$/i;

export function errorResult(message: string): McpToolResult {
  return {
    content: [{ type: 'text', text: message }],
    isError: true
  };
}

export function upstreamUnavailableResult(source: string, message: string): McpToolResult {
  return {
    content: [
      {
        type: 'text',
        text: `${message} Puede deberse a una incidencia temporal de la fuente oficial externa ajena a CREAWEBES; reintente más tarde o verifique en el portal oficial.`
      }
    ],
    structuredContent: {
      upstreamUnavailable: true,
      source,
      disclaimer: MCP_DISCLAIMER_TEXT
    },
    isError: true
  };
}

export function parseSseOrJson(raw: string, contentType: string): unknown {
  if (contentType.toLowerCase().includes('text/event-stream')) {
    const dataLines = raw
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter((line) => line.length > 0 && line !== '[DONE]');
    const lastPayload = dataLines[dataLines.length - 1];
    if (!lastPayload) {
      throw new Error('empty_sse_response');
    }
    return JSON.parse(lastPayload);
  }
  return JSON.parse(raw);
}

export function normalizeUpstreamToolResult(parsed: unknown, backend: McpHttpBackend): McpToolResult {
  if (typeof parsed !== 'object' || parsed === null) {
    return errorResult(`Respuesta inválida del servicio ${backend}.`);
  }
  const envelope = parsed as Record<string, unknown>;
  if (envelope['error'] && typeof envelope['error'] === 'object') {
    const rpcErr = envelope['error'] as Record<string, unknown>;
    const detail = typeof rpcErr['message'] === 'string' ? rpcErr['message'] : 'Error upstream';
    return errorResult(`El servicio ${backend} devolvió un error: ${detail}`);
  }
  const result = envelope['result'];
  if (typeof result !== 'object' || result === null) {
    return errorResult(`El servicio ${backend} no devolvió un resultado válido.`);
  }
  const record = result as Record<string, unknown>;
  const rawContent = Array.isArray(record['content']) ? record['content'] : [];
  const content: McpTextContent[] = [];
  for (const item of rawContent) {
    if (typeof item === 'object' && item !== null) {
      const entry = item as Record<string, unknown>;
      if (entry['type'] === 'text' && typeof entry['text'] === 'string') {
        content.push({ type: 'text', text: entry['text'] });
      }
    }
  }
  if (content.length === 0) {
    content.push({ type: 'text', text: JSON.stringify(record) });
  }
  const structuredContent =
    typeof record['structuredContent'] === 'object' && record['structuredContent'] !== null
      ? (record['structuredContent'] as Readonly<Record<string, unknown>>)
      : undefined;
  return {
    content,
    ...(structuredContent ? { structuredContent } : {}),
    isError: record['isError'] === true
  };
}

export function extractTerritorios(payload: unknown): readonly TerritorioRecord[] {
  if (typeof payload !== 'object' || payload === null) return [];
  const record = payload as Record<string, unknown>;
  const list = record['territorios'];
  if (!Array.isArray(list)) return [];
  return list.filter((item): item is TerritorioRecord => {
    if (typeof item !== 'object' || item === null) return false;
    const candidate = item as Record<string, unknown>;
    return typeof candidate['codigoIne'] === 'string' && typeof candidate['municipio'] === 'string';
  });
}

function canonicalizeMunicipio(raw: string): string {
  const normalized = raw
    .trim()
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
  const trailing = TRAILING_ARTICLE_REGEX.exec(normalized);
  if (!trailing) return normalized;
  const base = trailing[1]!.trim();
  const article = trailing[2]!;
  return article === "l'" ? `${article}${base}` : `${article} ${base}`;
}

export function stripLeadingArticle(raw: string): string | null {
  const cleaned = raw.trim().replace(/[’‘]/g, "'");
  const match = LEADING_ARTICLE_REGEX.exec(cleaned);
  if (!match) return null;
  const stripped = match[1]!.trim();
  return stripped.length >= 2 ? stripped : null;
}

export function resolveTerritorioMatch(
  list: readonly TerritorioRecord[],
  query: string
): TerritorioResolution {
  if (list.length === 0) return { kind: 'not_found' };
  const target = canonicalizeMunicipio(query);
  const exactMatches = list.filter((item) => canonicalizeMunicipio(item.municipio) === target);
  if (exactMatches.length === 1) {
    return { kind: 'found', code: exactMatches[0]!.codigoIne };
  }
  if (list.length === 1) {
    return { kind: 'found', code: list[0]!.codigoIne };
  }
  return { kind: 'ambiguous', candidates: (exactMatches.length > 1 ? exactMatches : list).slice(0, 8) };
}
