import {
  MCP_ATTRIBUTION_TEXT,
  MCP_DISCLAIMER_TEXT,
  type McpTextContent,
  type McpToolResult
} from '../domain/mcpTypes.js';
import type { AppConfig } from './config.js';
import type { ErrorLogger } from './logger.js';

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

function matchTerritorioCode(list: readonly TerritorioRecord[], query: string): string | null {
  const target = query.trim().toLowerCase();
  const exact = list.find((item) => item.municipio.toLowerCase() === target);
  if (exact) return exact.codigoIne;
  return list[0]?.codigoIne ?? null;
}

/** Native HTTP client that routes gateway tool calls to local loopback services. */
export class HttpMcpUpstreamClient implements McpUpstreamClient {
  private readonly fetchFn: typeof fetch;
  private readonly backendUrls: Readonly<Record<McpHttpBackend, string>>;

  constructor(
    private readonly config: AppConfig,
    private readonly logger: ErrorLogger,
    fetchImpl?: typeof fetch
  ) {
    this.fetchFn = fetchImpl ?? fetch;
    this.backendUrls = {
      vivienda: config.mcpViviendaUrl,
      salut: config.mcpSalutUrl,
      escola: config.mcpEscolaUrl
    };
  }

  async callMcpTool(
    backend: McpHttpBackend,
    name: string,
    args: Record<string, unknown>
  ): Promise<McpToolResult> {
    const endpoint = this.backendUrls[backend];
    try {
      const response = await this.fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream'
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name, arguments: args }
        }),
        signal: AbortSignal.timeout(this.config.mcpTimeoutMs)
      });

      if (!response.ok) {
        this.logger.warn('mcp_upstream_http_error', { backend, tool: name, status: response.status });
        return errorResult(`El servicio ${backend} respondió con estado HTTP ${response.status}.`);
      }

      const raw = await response.text();
      const parsed = parseSseOrJson(raw, response.headers.get('content-type') ?? '');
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

  private async resolveIneCode(rawMunicipio: string): Promise<string | null> {
    if (CODIGO_INE_REGEX.test(rawMunicipio)) return rawMunicipio;
    const params = new URLSearchParams({ q: rawMunicipio });
    const response = await this.fetchFn(`${this.config.mcpPulsoUrl}/api/territorios?${params.toString()}`, {
      signal: AbortSignal.timeout(this.config.mcpTimeoutMs)
    });
    if (!response.ok) return null;
    const data = await response.json();
    return matchTerritorioCode(extractTerritorios(data), rawMunicipio);
  }

  private async fetchIneDossier(args: Record<string, unknown>): Promise<McpToolResult> {
    const rawMunicipio = typeof args['municipio'] === 'string' ? args['municipio'].trim() : '';
    if (rawMunicipio.length < 2) {
      return errorResult('Debe indicar un código INE de 5 dígitos o el nombre del municipio.');
    }

    try {
      const codigoIne = await this.resolveIneCode(rawMunicipio);
      if (!codigoIne) {
        return errorResult(
          `No se encontró código INE oficial de 5 dígitos para "${rawMunicipio}".`
        );
      }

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
