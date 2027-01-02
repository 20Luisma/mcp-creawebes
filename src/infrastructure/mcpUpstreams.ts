import {
  MCP_ATTRIBUTION_TEXT,
  MCP_DISCLAIMER_TEXT,
  type McpToolResult
} from '../domain/mcpTypes.js';
import type { AppConfig } from './config.js';
import { buildForwardHeaders, readBoundedText, type McpRequestContext } from './httpForwarding.js';
import type { ErrorLogger } from './logger.js';
import {
  errorResult,
  extractTerritorios,
  normalizeUpstreamToolResult,
  parseSseOrJson,
  resolveTerritorioMatch,
  stripLeadingArticle,
  upstreamUnavailableResult,
  type McpHttpBackend,
  type TerritorioRecord,
  type TerritorioResolution
} from './mcpUpstreamParsing.js';
import { postJsonViaNodeHttp, type NodeHttpResponse } from './nodeHttpRequest.js';

export type { McpRequestContext } from './httpForwarding.js';
export type { McpHttpBackend } from './mcpUpstreamParsing.js';
export type PulsoToolName = 'buscar_municipios_ine' | 'obtener_ficha_ine_municipio';

export interface McpUpstreamClient {
  callMcpTool(
    backend: McpHttpBackend,
    name: string,
    args: Record<string, unknown>,
    context?: McpRequestContext
  ): Promise<McpToolResult>;
  callPulsoTool(
    name: PulsoToolName,
    args: Record<string, unknown>,
    context?: McpRequestContext
  ): Promise<McpToolResult>;
}

const CODIGO_INE_REGEX = /^\d{5}$/;
const DEFAULT_INE_SEARCH_LIMIT = 25;
const MAX_INE_SEARCH_LIMIT = 50;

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

  private async sendMcpWithFetch(
    endpoint: string,
    payload: string,
    forwardHeaders: Readonly<Record<string, string>>
  ): Promise<NodeHttpResponse> {
    const response = await this.customFetch!(endpoint, {
      method: 'POST',
      headers: {
        ...forwardHeaders,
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
      text: await readBoundedText(response)
    };
  }

  async callMcpTool(
    backend: McpHttpBackend,
    name: string,
    args: Record<string, unknown>,
    context?: McpRequestContext
  ): Promise<McpToolResult> {
    const endpoint = this.backendUrls[backend];
    const forwardHeaders = buildForwardHeaders(context);
    const payload = JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args }
    });
    try {
      const response = this.customFetch
        ? await this.sendMcpWithFetch(endpoint, payload, forwardHeaders)
        : await postJsonViaNodeHttp(endpoint, payload, this.config.mcpTimeoutMs, forwardHeaders);

      if (!response.ok) {
        this.logger.warn('mcp_upstream_http_error', { backend, tool: name, status: response.status });
        return upstreamUnavailableResult(
          backend,
          `El servicio ${backend} respondió con estado HTTP ${response.status}.`
        );
      }

      const parsed = parseSseOrJson(response.text, response.contentType);
      return normalizeUpstreamToolResult(parsed, backend);
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.name : 'unknown_error';
      this.logger.warn('mcp_upstream_failed', { backend, tool: name, detail });
      return upstreamUnavailableResult(
        backend,
        `No se pudo consultar el servicio ${backend} en este momento.`
      );
    }
  }

  async callPulsoTool(
    name: PulsoToolName,
    args: Record<string, unknown>,
    context?: McpRequestContext
  ): Promise<McpToolResult> {
    const forwardHeaders = buildForwardHeaders(context);
    if (name === 'buscar_municipios_ine') {
      return this.searchIneMunicipios(args, forwardHeaders);
    }
    return this.fetchIneDossier(args, forwardHeaders);
  }

  private async searchIneMunicipios(
    args: Record<string, unknown>,
    forwardHeaders: Readonly<Record<string, string>>
  ): Promise<McpToolResult> {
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
      const response = await this.fetchFn(url, {
        headers: forwardHeaders,
        signal: AbortSignal.timeout(this.config.mcpTimeoutMs)
      });
      if (!response.ok) {
        this.logger.warn('pulso_territorios_http_error', { status: response.status });
        return upstreamUnavailableResult(
          'Pulso INE / INEbase',
          `Pulso INE respondió con estado HTTP ${response.status}.`
        );
      }
      const data = JSON.parse(await readBoundedText(response)) as Record<string, unknown>;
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
      return upstreamUnavailableResult(
        'Pulso INE / INEbase',
        'No se pudo consultar el catálogo de municipios de Pulso INE.'
      );
    }
  }

  private async fetchTerritoriosByQuery(
    query: string,
    forwardHeaders: Readonly<Record<string, string>>
  ): Promise<readonly TerritorioRecord[] | null> {
    const params = new URLSearchParams({ q: query });
    const response = await this.fetchFn(`${this.config.mcpPulsoUrl}/api/territorios?${params.toString()}`, {
      headers: forwardHeaders,
      signal: AbortSignal.timeout(this.config.mcpTimeoutMs)
    });
    if (!response.ok) return null;
    const data = JSON.parse(await readBoundedText(response)) as unknown;
    return extractTerritorios(data);
  }

  private async resolveIneCode(
    rawMunicipio: string,
    forwardHeaders: Readonly<Record<string, string>>
  ): Promise<TerritorioResolution> {
    if (CODIGO_INE_REGEX.test(rawMunicipio)) {
      return { kind: 'found', code: rawMunicipio };
    }
    const firstList = await this.fetchTerritoriosByQuery(rawMunicipio, forwardHeaders);
    if (!firstList) return { kind: 'not_found' };
    const firstMatch = resolveTerritorioMatch(firstList, rawMunicipio);
    if (firstMatch.kind !== 'not_found') return firstMatch;

    const stripped = stripLeadingArticle(rawMunicipio);
    if (!stripped) return { kind: 'not_found' };
    const fallbackList = await this.fetchTerritoriosByQuery(stripped, forwardHeaders);
    if (!fallbackList) return { kind: 'not_found' };
    return resolveTerritorioMatch(fallbackList, rawMunicipio);
  }

  private async fetchIneDossier(
    args: Record<string, unknown>,
    forwardHeaders: Readonly<Record<string, string>>
  ): Promise<McpToolResult> {
    const rawMunicipio = typeof args['municipio'] === 'string' ? args['municipio'].trim() : '';
    if (rawMunicipio.length < 2) {
      return errorResult('Debe indicar un código INE de 5 dígitos o el nombre del municipio.');
    }

    try {
      const match = await this.resolveIneCode(rawMunicipio, forwardHeaders);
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
        headers: forwardHeaders,
        signal: AbortSignal.timeout(this.config.mcpIneTimeoutMs)
      });
      if (!response.ok) {
        const rawErr = await readBoundedText(response).catch(() => '');
        let body: { error?: string } | null = null;
        try {
          body = rawErr ? (JSON.parse(rawErr) as { error?: string }) : null;
        } catch {
          body = null;
        }
        const msg =
          typeof body?.error === 'string'
            ? body.error
            : `Pulso INE respondió con estado HTTP ${response.status}.`;
        return response.status >= 500
          ? upstreamUnavailableResult('Pulso INE / INEbase', msg)
          : errorResult(msg);
      }

      const dossier = JSON.parse(await readBoundedText(response)) as Record<string, unknown>;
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
      return upstreamUnavailableResult(
        'Pulso INE / INEbase',
        'No se pudo consultar la ficha oficial de Pulso INE en este momento.'
      );
    }
  }
}
