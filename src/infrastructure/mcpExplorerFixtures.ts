import {
  buildSeriesAttribution,
  getCuratedSeries,
  summarizeCuratedSeries,
  type CuratedSeriesDef
} from '../domain/curatedSeries.js';
import {
  MCP_DISCLAIMER_TEXT,
  ZERO_PII_GUARANTEE,
  type McpToolResult
} from '../domain/mcpTypes.js';
import { buildSafeSoqlQuery } from '../domain/soqlBuilder.js';

function buildFixtureRows(series: CuratedSeriesDef): readonly Record<string, unknown>[] {
  const baseRow = (idx: number): Record<string, unknown> => {
    const row: Record<string, unknown> = {};
    for (const col of series.defaultColumns) {
      const def = series.columns.find((c) => c.name === col);
      if (def?.type === 'number') row[col] = 100 * idx + 25;
      else if (def?.type === 'date') row[col] = `2026-12-0${idx}`;
      else row[col] = `${col}_demo_${idx}`;
    }
    return row;
  };
  return [baseRow(1), baseRow(2), baseRow(3)];
}

function wrapFixture(summary: string, structured: Readonly<Record<string, unknown>>): McpToolResult {
  return {
    content: [{ type: 'text', text: `${summary}\n\n${JSON.stringify(structured, null, 2)}` }],
    structuredContent: structured,
    isError: false
  };
}

/** Deterministic offline fixture handler for the curated statistical explorer tools. */
export function callExplorerFixtureTool(toolName: string, args: Record<string, unknown>): McpToolResult {
  if (toolName === 'listar_series_catalunya') {
    const ambito = typeof args['ambito'] === 'string' ? args['ambito'] : undefined;
    const series = summarizeCuratedSeries(ambito);
    return wrapFixture(`Catálogo curado Zero-PII: ${series.length} series disponibles (fixture).`, {
      mode: 'fixtures',
      total: series.length,
      series,
      zeroPiiGuarantee: ZERO_PII_GUARANTEE,
      disclaimer: MCP_DISCLAIMER_TEXT
    });
  }

  const serieId = typeof args['serie_id'] === 'string' ? args['serie_id'] : '';
  const series = getCuratedSeries(serieId);
  if (!series) {
    return {
      content: [{ type: 'text', text: `Serie no incluida en la allowlist curada: "${serieId}".` }],
      isError: true
    };
  }

  if (toolName === 'inspeccionar_serie_catalunya') {
    const attribution = buildSeriesAttribution(series);
    return wrapFixture(`Esquema de "${series.id}" (${series.columns.length} columnas permitidas, fixture).`, {
      mode: 'fixtures',
      serieId: series.id,
      domain: series.domain,
      defaultColumns: series.defaultColumns,
      columns: series.columns,
      ...(series.sampleNote ? { note: series.sampleNote } : {}),
      sampleRows: buildFixtureRows(series),
      attribution,
      zeroPiiGuarantee: ZERO_PII_GUARANTEE,
      disclaimer: MCP_DISCLAIMER_TEXT
    });
  }

  if (toolName === 'consultar_serie_catalunya') {
    const built = buildSafeSoqlQuery(series, args);
    if (!built.ok) {
      return { content: [{ type: 'text', text: built.message }], isError: true };
    }
    const rows = buildFixtureRows(series).slice(0, built.query.limit);
    return wrapFixture(`Consulta curada sobre "${series.id}" (${rows.length} filas, fixture).`, {
      mode: 'fixtures',
      serieId: series.id,
      datasetId: series.datasetId,
      rowCount: rows.length,
      rows,
      query: built.query,
      attribution: buildSeriesAttribution(series),
      zeroPiiGuarantee: ZERO_PII_GUARANTEE,
      disclaimer: MCP_DISCLAIMER_TEXT
    });
  }

  return {
    content: [{ type: 'text', text: `Herramienta exploratoria desconocida: "${toolName}".` }],
    isError: true
  };
}
