import {
  buildSeriesAttribution,
  getCuratedSeries,
  summarizeCuratedSeries
} from '../domain/curatedSeries.js';
import {
  GATEWAY_SERVER_VERSION,
  MCP_DISCLAIMER_TEXT,
  ZERO_PII_GUARANTEE,
  type McpToolResult
} from '../domain/mcpTypes.js';
import { buildSafeSoqlQuery } from '../domain/soqlBuilder.js';
import type { AppConfig } from './config.js';
import type { ErrorLogger } from './logger.js';
import { upstreamUnavailableResult } from './mcpUpstreamParsing.js';

export interface SocrataExplorerClient {
  listSeries(args: Record<string, unknown>): McpToolResult;
  inspectSeries(args: Record<string, unknown>): Promise<McpToolResult>;
  querySeries(args: Record<string, unknown>): Promise<McpToolResult>;
}

const USER_AGENT = `mcp-creawebes/${GATEWAY_SERVER_VERSION} (+https://mcp.creawebes.com)`;

function explorerError(message: string): McpToolResult {
  return {
    content: [{ type: 'text', text: message }],
    isError: true
  };
}

function wrapResult(summary: string, structured: Readonly<Record<string, unknown>>): McpToolResult {
  return {
    content: [{ type: 'text', text: `${summary}\n\n${JSON.stringify(structured, null, 2)}` }],
    structuredContent: structured,
    isError: false
  };
}

function parseUpdatedAt(meta: unknown): string | null {
  if (typeof meta !== 'object' || meta === null) return null;
  const raw = (meta as Record<string, unknown>)['rowsUpdatedAt'];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  return new Date(raw * 1000).toISOString().slice(0, 10);
}

const SOCRATA_SOURCE_LABEL = 'Transparència Catalunya (Socrata)';

function handleUpstreamStatus(status: number, retryAfter: string | null): McpToolResult {
  if (status === 429) {
    const waitHint = retryAfter ? ` Reintente tras ${retryAfter} segundos.` : '';
    return upstreamUnavailableResult(
      SOCRATA_SOURCE_LABEL,
      `El portal oficial de datos aplicó un límite temporal (HTTP 429).${waitHint}`
    );
  }
  return upstreamUnavailableResult(
    SOCRATA_SOURCE_LABEL,
    `El portal oficial de datos respondió con estado HTTP ${status}.`
  );
}

/** Zero-PII ephemeral Socrata client locked strictly to the curated dataset allowlist. */
export class HttpSocrataExplorerClient implements SocrataExplorerClient {
  private readonly fetchFn: typeof fetch;
  private readonly baseUrl: string;

  constructor(
    private readonly config: AppConfig,
    private readonly logger: ErrorLogger,
    fetchImpl?: typeof fetch
  ) {
    this.fetchFn = fetchImpl ?? fetch;
    this.baseUrl = config.mcpSocrataBaseUrl;
  }

  listSeries(args: Record<string, unknown>): McpToolResult {
    const ambito = typeof args['ambito'] === 'string' ? args['ambito'] : undefined;
    const series = summarizeCuratedSeries(ambito);
    return wrapResult(`Catálogo curado Zero-PII: ${series.length} series disponibles.`, {
      total: series.length,
      series,
      zeroPiiGuarantee: ZERO_PII_GUARANTEE,
      disclaimer: MCP_DISCLAIMER_TEXT
    });
  }

  async inspectSeries(args: Record<string, unknown>): Promise<McpToolResult> {
    const serieId = typeof args['serie_id'] === 'string' ? args['serie_id'] : '';
    const series = getCuratedSeries(serieId);
    if (!series) {
      return explorerError(`Serie no incluida en la allowlist curada: "${serieId}".`);
    }

    const headers = { 'User-Agent': USER_AGENT, Accept: 'application/json' };
    const sampleParams = new URLSearchParams({
      $select: series.defaultColumns.join(', '),
      $limit: '3'
    });

    try {
      const [metaRes, sampleRes] = await Promise.all([
        this.fetchFn(`${this.baseUrl}/api/views/${series.datasetId}.json`, {
          headers,
          signal: AbortSignal.timeout(this.config.mcpTimeoutMs)
        }),
        this.fetchFn(`${this.baseUrl}/resource/${series.datasetId}.json?${sampleParams.toString()}`, {
          headers,
          signal: AbortSignal.timeout(this.config.mcpTimeoutMs)
        })
      ]);

      if (!sampleRes.ok) {
        this.logger.warn('socrata_inspect_http_error', { serieId, status: sampleRes.status });
        return handleUpstreamStatus(sampleRes.status, sampleRes.headers.get('retry-after'));
      }

      const liveUpdatedAt = metaRes.ok ? parseUpdatedAt(await metaRes.json().catch(() => null)) : null;
      const sampleRows = (await sampleRes.json()) as unknown[];

      return wrapResult(`Esquema de "${series.id}" (${series.columns.length} columnas permitidas).`, {
        serieId: series.id,
        domain: series.domain,
        defaultColumns: series.defaultColumns,
        columns: series.columns,
        ...(series.sampleNote ? { note: series.sampleNote } : {}),
        sampleRows: Array.isArray(sampleRows) ? sampleRows.slice(0, 3) : [],
        attribution: buildSeriesAttribution(series, liveUpdatedAt),
        zeroPiiGuarantee: ZERO_PII_GUARANTEE,
        disclaimer: MCP_DISCLAIMER_TEXT
      });
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.name : 'unknown_error';
      this.logger.warn('socrata_inspect_failed', { serieId, detail });
      return upstreamUnavailableResult(
        SOCRATA_SOURCE_LABEL,
        'No se pudo inspeccionar la serie oficial en este momento.'
      );
    }
  }

  async querySeries(args: Record<string, unknown>): Promise<McpToolResult> {
    const serieId = typeof args['serie_id'] === 'string' ? args['serie_id'] : '';
    const series = getCuratedSeries(serieId);
    if (!series) {
      return explorerError(`Serie no incluida en la allowlist curada: "${serieId}".`);
    }

    const built = buildSafeSoqlQuery(series, args);
    if (!built.ok) {
      return explorerError(built.message);
    }

    const params = new URLSearchParams({
      $select: built.query.select,
      $limit: String(built.query.limit)
    });
    if (built.query.where) params.set('$where', built.query.where);
    if (built.query.group) params.set('$group', built.query.group);
    if (built.query.order) params.set('$order', built.query.order);

    try {
      const response = await this.fetchFn(
        `${this.baseUrl}/resource/${series.datasetId}.json?${params.toString()}`,
        {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(this.config.mcpTimeoutMs)
        }
      );

      if (!response.ok) {
        this.logger.warn('socrata_query_http_error', { serieId, status: response.status });
        return handleUpstreamStatus(response.status, response.headers.get('retry-after'));
      }

      const rawRows = (await response.json()) as unknown;
      const rows = Array.isArray(rawRows) ? rawRows.slice(0, built.query.limit) : [];
      const attribution = buildSeriesAttribution(series);

      return wrapResult(
        `Consulta curada sobre "${series.id}": ${rows.length} fila(s) devuelta(s).`,
        {
          serieId: series.id,
          datasetId: series.datasetId,
          rowCount: rows.length,
          rows,
          query: built.query,
          attribution,
          zeroPiiGuarantee: ZERO_PII_GUARANTEE,
          disclaimer: MCP_DISCLAIMER_TEXT
        }
      );
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.name : 'unknown_error';
      this.logger.warn('socrata_query_failed', { serieId, detail });
      return upstreamUnavailableResult(
        SOCRATA_SOURCE_LABEL,
        'No se pudo ejecutar la consulta estadística en este momento.'
      );
    }
  }
}
