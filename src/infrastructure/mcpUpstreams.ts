import {
  MCP_ATTRIBUTION_TEXT,
  MCP_DISCLAIMER_TEXT,
  type McpTextContent,
  type McpToolResult
} from '../domain/mcpTypes.js';
import type { AppConfig } from './config.js';
import type { ErrorLogger } from './logger.js';
import { postJsonViaNodeHttp, type NodeHttpResponse } from './nodeHttpRequest.js';

export type McpHttpBackend = 'vivienda' | 'salut' | 'escola';
export type PulsoToolName = 'buscar_municipios_ine' | 'obtener_ficha_ine_municipio';

export interface McpUpstreamClient {
  callMcpTool(
    backend: McpHttpBackend,
    name: string,
    args: Record<string, unknown>
  ): Promise<McpToolResult>;
  callPulsoTool(name: PulsoToolName, args: Record<string, unknown>): Promise<McpToolResult>;
}

const CODIGO_INE_REGEX = /^\d{5}$/;
const DEFAULT_INE_SEARCH_LIMIT = 25;
const MAX_INE_SEARCH_LIMIT = 50;

function errorResult(message: string): McpToolResult {
  return {
    content: [{ type: 'text', text: message }],
    isError: true
  };
}

function parseSseOrJson(raw: string, contentType: string): unknown {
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

function normalizeUpstreamToolResult(parsed: unknown, backend: McpHttpBackend): McpToolResult {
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

interface TerritorioRecord {
  readonly codigoIne: string;
  readonly municipio: string;
  readonly provincia?: string;
  readonly comunidadAutonoma?: string;
}

function extractTerritorios(payload: unknown): readonly TerritorioRecord[] {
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

const TRAILING_ARTICLE_REGEX =
  /^(.+?),\s*(l'|el|la|los|las|els|les|lo|sa|ses|es|as|os|o|a)$/;
const LEADING_ARTICLE_REGEX =
  /^(?:l'|el\s+|la\s+|los\s+|las\s+|els\s+|les\s+|lo\s+|sa\s+|ses\s+|es\s+|as\s+|os\s+|o\s+|a\s+)(.+)$/i;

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

function stripLeadingArticle(raw: string): string | null {
  const cleaned = raw.trim().replace(/[’‘]/g, "'");
  const match = LEADING_ARTICLE_REGEX.exec(cleaned);
  if (!match) return null;
  const stripped = match[1]!.trim();
  return stripped.length >= 2 ? stripped : null;
}

type TerritorioResolution =
  | { readonly kind: 'found'; readonly code: string }
  | { readonly kind: 'not_found' }
  | { readonly kind: 'ambiguous'; readonly candidates: readonly TerritorioRecord[] };

function resolveTerritorioMatch(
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

/** Native HTTP client that routes gateway tool calls to local loopback services. */
export class HttpMcpUpstreamClient implements McpUpstreamClient {
  private readonly customFetch: typeof fetch | undefined;
  private readonly fetchFn: typeof fetch;
  private readonly backendUrls: Readonly<Record<McpHttpBackend, string>>;

  constructor(
    private readonly config: AppConfig,
    private readonly logger: ErrorLogger,
    fetchImpl?: typeof fetch
  ) {
    this.customFetch = fetchImpl;
    this.fetchFn = fetchImpl ?? fetch;
    this.backendUrls = {
      vivienda: config.mcpViviendaUrl,
      salut: config.mcpSalutUrl,
      escola: config.mcpEscolaUrl
    };
  }

  private async sendMcpWithFetch(endpoint: string, payload: string): Promise<NodeHttpResponse> {
    const response = await this.customFetch!(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream'
      },
      body: payload,
      signal: AbortSignal.timeout(this.config.mcpTimeoutMs)
    });
    return {
      ok: response.ok,
      status: response.status,
      contentType: response.headers.get('content-type') ?? '',
      text: await response.text()
    };
  }

  async callMcpTool(
    backend: McpHttpBackend,
    name: string,
    args: Record<string, unknown>
  ): Promise<McpToolResult> {
    const endpoint = this.backendUrls[backend];
    const payload = JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args }
    });
    try {
      const response = this.customFetch
        ? await this.sendMcpWithFetch(endpoint, payload)
        : await postJsonViaNodeHttp(endpoint, payload, this.config.mcpTimeoutMs);

      if (!response.ok) {
        this.logger.warn('mcp_upstream_http_error', { backend, tool: name, status: response.status });
        return errorResult(`El servicio ${backend} respondió con estado HTTP ${response.status}.`);
      }

      const parsed = parseSseOrJson(response.text, response.contentType);
      return normalizeUpstreamToolResult(parsed, backend);
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.name : 'unknown_error';
      this.logger.warn('mcp_upstream_failed', { backend, tool: name, detail });
      return errorResult(`No se pudo consultar el servicio ${backend} en este momento.`);
    }
  }

  async callPulsoTool(name: PulsoToolName, args: Record<string, unknown>): Promise<McpToolResult> {
    if (name === 'buscar_municipios_ine') {
      return this.searchIneMunicipios(args);
    }
    return this.fetchIneDossier(args);
  }

  private async searchIneMunicipios(args: Record<string, unknown>): Promise<McpToolResult> {
    const params = new URLSearchParams();
    if (typeof args['q'] === 'string' && args['q'].trim().length > 0) {
      params.set('q', args['q'].trim());
    }
    if (typeof args['provincia'] === 'string' && args['provincia'].trim().length > 0) {
      params.set('provincia', args['provincia'].trim());
    }
    const rawLimit = typeof args['limit'] === 'number' ? args['limit'] : DEFAULT_INE_SEARCH_LIMIT;
    const limit = Math.min(MAX_INE_SEARCH_LIMIT, Math.max(1, Math.trunc(rawLimit)));
    const qs = params.toString();
    const url = `${this.config.mcpPulsoUrl}/api/territorios${qs ? `?${qs}` : ''}`;

    try {
      const response = await this.fetchFn(url, { signal: AbortSignal.timeout(this.config.mcpTimeoutMs) });
      if (!response.ok) {
        this.logger.warn('pulso_territorios_http_error', { status: response.status });
        return errorResult(`Pulso INE respondió con estado HTTP ${response.status}.`);
      }
      const data = (await response.json()) as Record<string, unknown>;
      const all = extractTerritorios(data);
      const territorios = all.slice(0, limit);
      const totalCatalog = typeof data['total'] === 'number' ? data['total'] : all.length;
      const structured: Readonly<Record<string, unknown>> = {
        total: totalCatalog,
        matched: all.length,
        returned: territorios.length,
        territorios,
        attribution: MCP_ATTRIBUTION_TEXT,
        disclaimer: MCP_DISCLAIMER_TEXT
      };
      return {
        content: [
          {
            type: 'text',
            text: `Se devolvieron ${territorios.length} municipios (de ${all.length} coincidentes).\n\n${JSON.stringify(structured, null, 2)}`
          }
        ],
        structuredContent: structured,
        isError: false
      };
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.name : 'unknown_error';
      this.logger.warn('pulso_territorios_failed', { detail });
      return errorResult('No se pudo consultar el catálogo de municipios de Pulso INE.');
    }
  }

  private async fetchTerritoriosByQuery(query: string): Promise<readonly TerritorioRecord[] | null> {
    const params = new URLSearchParams({ q: query });
    const response = await this.fetchFn(`${this.config.mcpPulsoUrl}/api/territorios?${params.toString()}`, {
      signal: AbortSignal.timeout(this.config.mcpTimeoutMs)
    });
    if (!response.ok) return null;
    const data = await response.json();
    return extractTerritorios(data);
  }

  private async resolveIneCode(rawMunicipio: string): Promise<TerritorioResolution> {
    if (CODIGO_INE_REGEX.test(rawMunicipio)) {
      return { kind: 'found', code: rawMunicipio };
    }
    const firstList = await this.fetchTerritoriosByQuery(rawMunicipio);
    if (!firstList) return { kind: 'not_found' };
    const firstMatch = resolveTerritorioMatch(firstList, rawMunicipio);
    if (firstMatch.kind !== 'not_found') return firstMatch;

    const stripped = stripLeadingArticle(rawMunicipio);
    if (!stripped) return { kind: 'not_found' };
    const fallbackList = await this.fetchTerritoriosByQuery(stripped);
    if (!fallbackList) return { kind: 'not_found' };
    return resolveTerritorioMatch(fallbackList, rawMunicipio);
  }

  private async fetchIneDossier(args: Record<string, unknown>): Promise<McpToolResult> {
    const rawMunicipio = typeof args['municipio'] === 'string' ? args['municipio'].trim() : '';
    if (rawMunicipio.length < 2) {
      return errorResult('Debe indicar un código INE de 5 dígitos o el nombre del municipio.');
    }

    try {
      const match = await this.resolveIneCode(rawMunicipio);
      if (match.kind === 'not_found') {
        return errorResult(
          `No se encontró código INE oficial de 5 dígitos para "${rawMunicipio}".`
        );
      }
      if (match.kind === 'ambiguous') {
        const listText = match.candidates
          .map((item) => `- ${item.codigoIne} — ${item.municipio}${item.provincia ? ` (${item.provincia})` : ''}`)
          .join('\n');
        return {
          content: [
            {
              type: 'text',
              text: `Búsqueda ambigua para "${rawMunicipio}". Especifique el código INE oficial de 5 dígitos:\n${listText}`
            }
          ],
          structuredContent: {
            ambiguous: true,
            query: rawMunicipio,
            candidates: match.candidates
          },
          isError: true
        };
      }
      const codigoIne = match.code;

      const params = new URLSearchParams({ municipio: codigoIne });
      const response = await this.fetchFn(`${this.config.mcpPulsoUrl}/api/dossier?${params.toString()}`, {
        signal: AbortSignal.timeout(this.config.mcpIneTimeoutMs)
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        const msg =
          typeof body?.error === 'string'
            ? body.error
            : `Pulso INE respondió con estado HTTP ${response.status}.`;
        return errorResult(msg);
      }

      const dossier = (await response.json()) as Record<string, unknown>;
      const structured: Readonly<Record<string, unknown>> = {
        ...dossier,
        attribution: MCP_ATTRIBUTION_TEXT,
        disclaimer: MCP_DISCLAIMER_TEXT
      };
      const summary =
        typeof dossier['resumenEjecutivo'] === 'string' && dossier['resumenEjecutivo'].length > 0
          ? dossier['resumenEjecutivo']
          : `Ficha oficial INEbase generada para el municipio ${codigoIne}.`;
      return {
        content: [{ type: 'text', text: `${summary}\n\n${JSON.stringify(structured, null, 2)}` }],
        structuredContent: structured,
        isError: false
      };
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.name : 'unknown_error';
      this.logger.warn('pulso_dossier_failed', { detail });
      return errorResult('No se pudo consultar la ficha oficial de Pulso INE en este momento.');
    }
  }
}
