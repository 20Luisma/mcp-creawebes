import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { callExplorerFixtureTool } from '../../src/infrastructure/mcpExplorerFixtures.js';
import { HttpSocrataExplorerClient } from '../../src/infrastructure/socrataExplorer.js';

describe('HttpSocrataExplorerClient', () => {
  const config = loadConfig({ LOG_DIR: '/tmp/mcp-socrata-test-logs' });
  const logger = new ErrorLogger(config.logDir);

  it('lists curated series filtered by domain without network calls', () => {
    const client = new HttpSocrataExplorerClient(config, logger, vi.fn<typeof fetch>());
    const all = client.listSeries({});
    expect(all.isError).toBe(false);
    expect((all.structuredContent?.['series'] as unknown[]).length).toBe(8);

    const salut = client.listSeries({ ambito: 'salut' });
    expect(salut.isError).toBe(false);
    expect((salut.structuredContent?.['series'] as unknown[]).length).toBe(3);
  });

  it('inspects series with User-Agent, live rowsUpdatedAt, and 3 sample rows', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ rowsUpdatedAt: 1793610041 }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ nom_territori: 'Barcelona', renda: 1139 }]), { status: 200 })
      );

    const client = new HttpSocrataExplorerClient(config, logger, fetchMock);
    const res = await client.inspectSeries({ serie_id: 'incasol_lloguer_municipis' });
    expect(res.isError).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['User-Agent']).toContain('mcp-creawebes/0.3.0');
    const attribution = res.structuredContent?.['attribution'] as { updatedAt: string; sourceUrl: string };
    expect(attribution.sourceUrl).toContain('qww9-bvhh');
    expect(attribution.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('queries Socrata with safe SoQL, handles 429 without retries, and rejects unknown series', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ nom_territori: 'Barcelona', renda_mitjana: '1139.1' }]), {
          status: 200
        })
      )
      .mockResolvedValueOnce(
        new Response('rate limited', { status: 429, headers: { 'Retry-After': '30' } })
      )
      .mockRejectedValueOnce(new Error('network error'));

    const client = new HttpSocrataExplorerClient(config, logger, fetchMock);

    const unknown = await client.querySeries({ serie_id: 'dataset_inventado' });
    expect(unknown.isError).toBe(true);

    const ok = await client.querySeries({
      serie_id: 'incasol_lloguer_municipis',
      agrupar_por: ['nom_territori'],
      metricas: [{ fn: 'avg', campo: 'renda', alias: 'renda_mitjana' }],
      filtros: [{ campo: 'nom_territori', operador: 'eq', valor: 'Barcelona' }],
      limit: 5
    });
    expect(ok.isError).toBe(false);
    expect(ok.structuredContent?.['rowCount']).toBe(1);
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).toContain('qww9-bvhh.json');
    expect(calledUrl).toContain('%24limit=5');

    const limited = await client.querySeries({ serie_id: 'incasol_lloguer_municipis', limit: 5 });
    expect(limited.isError).toBe(true);
    expect(limited.content[0]?.text).toContain('429');
    expect(limited.content[0]?.text).toContain('30');
    expect(limited.structuredContent?.['upstreamUnavailable']).toBe(true);
    expect(typeof limited.structuredContent?.['disclaimer']).toBe('string');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const failed = await client.querySeries({ serie_id: 'incasol_lloguer_municipis', limit: 5 });
    expect(failed.isError).toBe(true);
    expect(failed.content[0]?.text).not.toContain('analisi.transparenciacatalunya.cat');
    expect(failed.structuredContent?.['upstreamUnavailable']).toBe(true);
    expect(typeof failed.structuredContent?.['disclaimer']).toBe('string');
  });

  it('provides deterministic offline fixture responses for all 3 explorer tools', () => {
    expect(callExplorerFixtureTool('listar_series_catalunya', {}).isError).toBe(false);
    expect(
      callExplorerFixtureTool('inspeccionar_serie_catalunya', { serie_id: 'sivic_infeccions' }).isError
    ).toBe(false);
    expect(
      callExplorerFixtureTool('consultar_serie_catalunya', { serie_id: 'sivic_infeccions', limit: 2 }).isError
    ).toBe(false);
    expect(
      callExplorerFixtureTool('consultar_serie_catalunya', { serie_id: 'unknown' }).isError
    ).toBe(true);
    expect(
      callExplorerFixtureTool('consultar_serie_catalunya', {
        serie_id: 'sivic_infeccions',
        columnas: ['forbidden_col']
      }).isError
    ).toBe(true);
  });
});
