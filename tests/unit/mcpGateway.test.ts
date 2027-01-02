import { describe, expect, it, vi } from 'vitest';
import { executeAnalizarZonaCatalunya } from '../../src/application/mcpComposite.js';
import { handleMcpJsonRpc } from '../../src/application/mcpGateway.js';
import { MCP_TOOLS } from '../../src/domain/mcpTools.js';
import type { McpToolResult } from '../../src/domain/mcpTypes.js';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { HttpMcpUpstreamClient, type McpUpstreamClient } from '../../src/infrastructure/mcpUpstreams.js';

function createStubClient(): McpUpstreamClient {
  return {
    callMcpTool: vi.fn(),
    callPulsoTool: vi.fn()
  };
}

describe('handleMcpJsonRpc', () => {
  it('handles initialize, notifications/initialized, ping, tools/list, and invalid methods', async () => {
    const deps = { offlineFixtures: true, upstreamClient: createStubClient() };

    const badEnvelope = await handleMcpJsonRpc('not-an-object', deps);
    expect(badEnvelope.kind).toBe('response');
    if (badEnvelope.kind === 'response') expect(badEnvelope.httpStatus).toBe(400);

    const badVersion = await handleMcpJsonRpc({ jsonrpc: '1.0', id: 1, method: 'ping' }, deps);
    expect(badVersion.kind).toBe('response');
    if (badVersion.kind === 'response') expect(badVersion.httpStatus).toBe(400);

    const init = await handleMcpJsonRpc(
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      deps
    );
    expect(init.kind).toBe('response');
    if (init.kind === 'response' && 'result' in init.body) {
      const result = init.body.result as {
        protocolVersion: string;
        serverInfo: { name: string };
        instructions: string;
      };
      expect(result.protocolVersion).toBe('2025-06-18');
      expect(result.serverInfo.name).toBe('mcp-creawebes');
      expect(result.instructions).toContain('analizar_zona_catalunya');
      expect(result.instructions).toContain('listar_series_catalunya');
      expect(result.instructions).toContain('inspeccionar_serie_catalunya');
      expect(result.instructions).toContain('consultar_serie_catalunya');
      expect(result.instructions).toContain('CC BY 4.0');
      expect(result.instructions).toContain('upstreamUnavailable');
      expect(result.instructions).toContain('Disponibilidad');
    }

    const initFallback = await handleMcpJsonRpc(
      { jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } },
      deps
    );
    if (initFallback.kind === 'response' && 'result' in initFallback.body) {
      expect((initFallback.body.result as { protocolVersion: string }).protocolVersion).toBe('2025-03-26');
    }

    const notify = await handleMcpJsonRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, deps);
    expect(notify.kind).toBe('accepted');

    const ping = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 'p1', method: 'ping' }, deps);
    expect(ping.kind).toBe('response');
    if (ping.kind === 'response' && 'result' in ping.body) expect(ping.body.result).toEqual({});

    const list = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, deps);
    if (list.kind === 'response' && 'result' in list.body) {
      expect((list.body.result as { tools: unknown[] }).tools).toHaveLength(17);
    }

    const unknownMethod = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 4, method: 'resources/list' }, deps);
    if (unknownMethod.kind === 'response' && 'error' in unknownMethod.body) {
      expect(unknownMethod.body.error.code).toBe(-32601);
    }

    const unknownTool = await handleMcpJsonRpc(
      { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'no_existe', arguments: {} } },
      deps
    );
    if (unknownTool.kind === 'response' && 'error' in unknownTool.body) {
      expect(unknownTool.body.error.code).toBe(-32602);
    }
  });

  it('executes every tool in offline fixture mode including composite', async () => {
    const deps = { offlineFixtures: true, upstreamClient: createStubClient() };
    const sampleArgs: Record<string, Record<string, unknown>> = {
      buscar_direcciones_barcelona: { query: 'Balmes 100' },
      analizar_coordenadas_barcelona: { lat: 41.3917, lng: 2.1649 },
      analizar_direccion_barcelona: { direccion: 'Carrer de Balmes 100' },
      comparar_viviendas_barcelona: { direccion_a: 'Balmes 100', direccion_b: 'Diagonal 400' },
      search_catalunya_health_location: { query: 'Barcelona', limit: 2 },
      get_health_radiografia: { lat: 41.3917, lng: 2.1649, radiusMeters: 800 },
      list_catalunya_abs: { region: 'Barcelona Ciutat' },
      list_locations: {},
      search_centres: { municipi: 'Barcelona', etapa: 'i3' },
      get_centre_detail: { codi_centre: '08005771' },
      get_territory_radiografia: { municipi: 'Barcelona' },
      buscar_municipios_ine: { q: 'Barcelona', limit: 10 },
      obtener_ficha_ine_municipio: { municipio: '08019' },
      analizar_zona_catalunya: { direccion: 'Carrer de Balmes 100', etapa: 'i3' },
      listar_series_catalunya: { ambito: 'salut' },
      inspeccionar_serie_catalunya: { serie_id: 'sivic_infeccions' },
      consultar_serie_catalunya: { serie_id: 'incasol_lloguer_municipis', limit: 2 }
    };

    for (const tool of MCP_TOOLS) {
      const outcome = await handleMcpJsonRpc(
        {
          jsonrpc: '2.0',
          id: tool.name,
          method: 'tools/call',
          params: { name: tool.name, arguments: sampleArgs[tool.name] }
        },
        deps
      );
      expect(outcome.kind).toBe('response');
      if (outcome.kind === 'response' && 'result' in outcome.body) {
        const res = outcome.body.result as McpToolResult;
        expect(res.isError).toBe(false);
      }
    }
  });

  it('routes live calls and enforces tool-level rate limiting', async () => {
    const upstream = createStubClient();
    vi.mocked(upstream.callMcpTool).mockResolvedValue({
      content: [{ type: 'text', text: 'live ok' }],
      isError: false
    });
    vi.mocked(upstream.callPulsoTool).mockResolvedValue({
      content: [{ type: 'text', text: 'pulso ok' }],
      isError: false
    });

    const live = await handleMcpJsonRpc(
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_locations', arguments: {} } },
      { offlineFixtures: false, upstreamClient: upstream }
    );
    expect(upstream.callMcpTool).toHaveBeenCalledWith('escola', 'list_locations', {});
    expect(live.kind).toBe('response');

    const pulso = await handleMcpJsonRpc(
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'obtener_ficha_ine_municipio', arguments: { municipio: '08019' } }
      },
      { offlineFixtures: false, upstreamClient: upstream }
    );
    expect(upstream.callPulsoTool).toHaveBeenCalledWith('obtener_ficha_ine_municipio', { municipio: '08019' });
    expect(pulso.kind).toBe('response');

    const limited = await handleMcpJsonRpc(
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'obtener_ficha_ine_municipio', arguments: { municipio: '08019' } }
      },
      {
        offlineFixtures: false,
        upstreamClient: upstream,
        checkToolRateLimit: () => ({ allowed: false, retryAfterSeconds: 42 })
      }
    );
    expect(limited.kind).toBe('rate_limited');
  });
});

describe('HttpMcpUpstreamClient', () => {
  const config = loadConfig({ LOG_DIR: '/tmp/mcp-upstream-test-logs' });
  const logger = new ErrorLogger(config.logDir);

  it('handles JSON, SSE, HTTP errors, and network failures for MCP backends', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: { content: [{ type: 'text', text: 'ok-json' }], structuredContent: { x: 1 } }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"text","text":"ok-sse"}]}}\n\n',
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
        )
      )
      .mockResolvedValueOnce(new Response('boom', { status: 503 }))
      .mockRejectedValueOnce(new Error('network down'));

    const client = new HttpMcpUpstreamClient(config, logger, fetchMock);

    const r1 = await client.callMcpTool('vivienda', 'buscar_direcciones_barcelona', { query: 'Balmes' });
    expect(r1.isError).toBe(false);
    expect(r1.content[0]?.text).toBe('ok-json');

    const r2 = await client.callMcpTool('salut', 'list_catalunya_abs', {});
    expect(r2.isError).toBe(false);
    expect(r2.content[0]?.text).toBe('ok-sse');

    const r3 = await client.callMcpTool('escola', 'list_locations', {});
    expect(r3.isError).toBe(true);
    expect(r3.content[0]?.text).not.toContain('127.0.0.1');
    expect(r3.structuredContent?.['upstreamUnavailable']).toBe(true);
    expect(typeof r3.structuredContent?.['disclaimer']).toBe('string');

    const r4 = await client.callMcpTool('vivienda', 'buscar_direcciones_barcelona', { query: 'Balmes' });
    expect(r4.isError).toBe(true);
    expect(r4.content[0]?.text).not.toContain('127.0.0.1');
    expect(r4.structuredContent?.['upstreamUnavailable']).toBe(true);
    expect(typeof r4.structuredContent?.['disclaimer']).toBe('string');
  });

  it('handles Pulso INE search truncation, name-to-code resolution, and error statuses', async () => {
    const many = Array.from({ length: 60 }, (_, idx) => ({
      codigoIne: String(idx).padStart(5, '0'),
      municipio: idx === 19 ? 'Barcelona' : `Mun ${idx}`,
      provincia: 'Barcelona',
      comunidadAutonoma: 'Cataluña'
    }));

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ total: 8192, territorios: many }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ total: 8192, territorios: [many[19]] }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ territorio: many[19], resumenEjecutivo: 'Ficha Barcelona', indicadores: [] }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'No encontrado' }), { status: 404 }));

    const client = new HttpMcpUpstreamClient(config, logger, fetchMock);

    const search = await client.callPulsoTool('buscar_municipios_ine', { q: 'Mun', limit: 10 });
    expect(search.isError).toBe(false);
    expect((search.structuredContent?.['territorios'] as unknown[]).length).toBe(10);

    const byName = await client.callPulsoTool('obtener_ficha_ine_municipio', { municipio: 'Barcelona' });
    expect(byName.isError).toBe(false);
    expect(byName.content[0]?.text).toContain('Ficha Barcelona');

    const notFound = await client.callPulsoTool('obtener_ficha_ine_municipio', { municipio: '99999' });
    expect(notFound.isError).toBe(true);
    expect(notFound.content[0]?.text).toContain('No encontrado');
  });

  it('resolves inverted Catalan/Spanish INE articles via fallback query without ambiguity', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ total: 8192, territorios: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            total: 8192,
            territorios: [
              { codigoIne: '08101', municipio: "Hospitalet de Llobregat, L'", provincia: 'Barcelona' },
              {
                codigoIne: '43162',
                municipio: "Vandellòs i l'Hospitalet de l'Infant",
                provincia: 'Tarragona'
              }
            ]
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ resumenEjecutivo: "Ficha L'Hospitalet", indicadores: [] }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ total: 8192, territorios: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            total: 8192,
            territorios: [
              { codigoIne: '08169', municipio: 'Prat de Llobregat, El', provincia: 'Barcelona' }
            ]
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ resumenEjecutivo: 'Ficha El Prat', indicadores: [] }),
          { status: 200 }
        )
      );

    const client = new HttpMcpUpstreamClient(config, logger, fetchMock);

    const lh = await client.callPulsoTool('obtener_ficha_ine_municipio', {
      municipio: "L'Hospitalet de Llobregat"
    });
    expect(lh.isError).toBe(false);
    expect(lh.content[0]?.text).toContain("Ficha L'Hospitalet");
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain('municipio=08101');

    const prat = await client.callPulsoTool('obtener_ficha_ine_municipio', {
      municipio: 'El Prat de Llobregat'
    });
    expect(prat.isError).toBe(false);
    expect(prat.content[0]?.text).toContain('Ficha El Prat');
    expect(String(fetchMock.mock.calls[5]?.[0])).toContain('municipio=08169');
  });

  it('rejects ambiguous INE municipality names with candidates instead of picking the first match', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          total: 8192,
          territorios: [
            { codigoIne: '08205', municipio: 'Sant Cugat del Vallès', provincia: 'Barcelona' },
            { codigoIne: '43139', municipio: 'Santa Oliva', provincia: 'Tarragona' }
          ]
        }),
        { status: 200 }
      )
    );
    const client = new HttpMcpUpstreamClient(config, logger, fetchMock);
    const res = await client.callPulsoTool('obtener_ficha_ine_municipio', { municipio: 'Santa' });
    expect(res.isError).toBe(true);
    expect(res.content[0]?.text).toContain('08205');
    expect(res.content[0]?.text).toContain('43139');
    expect(res.structuredContent?.['ambiguous']).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('forwards client IP headers to Pulso INE and rejects oversized responses', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            total: 1,
            territorios: [{ codigoIne: '08019', municipio: 'Barcelona', provincia: 'Barcelona' }]
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response('z'.repeat(3 * 1024 * 1024), { status: 200 }));

    const client = new HttpMcpUpstreamClient(config, logger, fetchMock);
    const ok = await client.callPulsoTool(
      'buscar_municipios_ine',
      { q: 'Barcelona', limit: 5 },
      { clientIp: '203.0.113.77' }
    );
    expect(ok.isError).toBe(false);
    const sentHeaders = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(sentHeaders['X-Real-IP']).toBe('203.0.113.77');
    expect(sentHeaders['X-Forwarded-For']).toBe('203.0.113.77');

    const tooLarge = await client.callPulsoTool('buscar_municipios_ine', { q: 'Barcelona', limit: 5 });
    expect(tooLarge.isError).toBe(true);
  });
});

describe('executeAnalizarZonaCatalunya', () => {
  it('never infers Barcelona from "eixample" nor treats ABS name as municipality', async () => {
    const calls: Array<{ tool: string; args: Record<string, unknown> }> = [];
    const res = await executeAnalizarZonaCatalunya(
      { lat: 41.3597, lng: 2.0997 },
      async (tool, args) => {
        calls.push({ tool, args });
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                abs: {
                  name: "L'Hospitalet de Llobregat - 01 Centre",
                  healthRegionName: 'Barcelona Metropolitana Sud'
                }
              })
            }
          ],
          isError: false
        };
      }
    );
    expect(res.isError).toBe(false);
    const sections = res.structuredContent?.['sections'] as Record<string, { status: string; reason?: string }>;
    expect(sections['vivienda']?.status).toBe('skipped');
    expect(sections['vivienda']?.reason).toBe('outside_barcelona');
    expect(sections['salut']?.status).toBe('ok');
    expect(sections['escola']?.status).toBe('skipped');
    expect(sections['escola']?.reason).toBe('municipality_required_for_coords');
    expect(sections['ine']?.status).toBe('skipped');
    expect(sections['ine']?.reason).toBe('municipality_required_for_coords');
    expect(calls.some((c) => c.tool === 'analizar_coordenadas_barcelona')).toBe(false);

    const eixampleString = await executeAnalizarZonaCatalunya(
      { lat: 41.3917, lng: 2.1649 },
      async () => ({
        content: [{ type: 'text', text: JSON.stringify({ abs: 'ABS Eixample 01' }) }],
        isError: false
      })
    );
    const eixSections = eixampleString.structuredContent?.['sections'] as Record<string, { status: string }>;
    expect(eixSections['vivienda']?.status).toBe('skipped');
    expect(eixSections['escola']?.status).toBe('skipped');
    expect(eixSections['ine']?.status).toBe('skipped');
  });

  it('uses explicit official municipality and Barcelona Ciutat region when provided', async () => {
    const calls: Array<{ tool: string; args: Record<string, unknown> }> = [];
    const res = await executeAnalizarZonaCatalunya(
      { lat: 41.3597, lng: 2.0997 },
      async (tool, args) => {
        calls.push({ tool, args });
        if (tool === 'get_health_radiografia') {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  abs: {
                    name: "L'Hospitalet de Llobregat - 01 Centre",
                    municipality: "L'Hospitalet de Llobregat",
                    healthRegionName: 'Barcelona Metropolitana Sud'
                  }
                })
              }
            ],
            isError: false
          };
        }
        return {
          content: [{ type: 'text', text: `${tool} ok` }],
          structuredContent: { ok: true },
          isError: false
        };
      }
    );
    expect(res.isError).toBe(false);
    const sections = res.structuredContent?.['sections'] as Record<string, { status: string; reason?: string }>;
    expect(sections['vivienda']?.status).toBe('skipped');
    expect(sections['escola']?.status).toBe('ok');
    expect(sections['ine']?.status).toBe('ok');
    expect(calls.find((c) => c.tool === 'get_territory_radiografia')?.args['municipi']).toBe(
      "L'Hospitalet de Llobregat"
    );
    expect(calls.find((c) => c.tool === 'obtener_ficha_ine_municipio')?.args['municipio']).toBe(
      "L'Hospitalet de Llobregat"
    );

    const bcnRegion = await executeAnalizarZonaCatalunya(
      { lat: 41.3917, lng: 2.1649 },
      async (tool) => {
        if (tool === 'get_health_radiografia') {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  abs: { name: 'Eixample 01', healthRegionName: 'Barcelona Ciutat' }
                })
              }
            ],
            isError: false
          };
        }
        return { content: [{ type: 'text', text: 'ok' }], structuredContent: { ok: true }, isError: false };
      }
    );
    const bcnSections = bcnRegion.structuredContent?.['sections'] as Record<string, { status: string }>;
    expect(bcnSections['vivienda']?.status).toBe('ok');
    expect(bcnSections['escola']?.status).toBe('ok');
    expect(bcnSections['ine']?.status).toBe('ok');
  });

  it('skips housing, escola, and ine when coords-only health lookup cannot identify municipality', async () => {
    const res = await executeAnalizarZonaCatalunya({ lat: 41.3597, lng: 2.0997 }, async () => ({
      content: [{ type: 'text', text: 'health unavailable' }],
      isError: true
    }));
    const sections = res.structuredContent?.['sections'] as Record<string, { status: string; reason?: string }>;
    expect(sections['vivienda']?.status).toBe('skipped');
    expect(sections['escola']?.reason).toBe('municipality_required_for_coords');
    expect(sections['ine']?.reason).toBe('municipality_required_for_coords');
  });

  it('validates input and handles partial/total failures with Promise.allSettled', async () => {
    const empty = await executeAnalizarZonaCatalunya({}, async () => ({
      content: [{ type: 'text', text: '' }]
    }));
    expect(empty.isError).toBe(true);

    const partial = await executeAnalizarZonaCatalunya(
      { municipio: 'Girona' },
      async (toolName) => {
        if (toolName === 'search_catalunya_health_location') {
          return {
            content: [{ type: 'text', text: 'Girona\n{"lat":41.9794,"lng":2.8214}' }]
          };
        }
        if (toolName === 'obtener_ficha_ine_municipio') {
          throw new Error('INE timeout');
        }
        return {
          content: [{ type: 'text', text: `${toolName} ok` }],
          structuredContent: { ok: true },
          isError: false
        };
      }
    );
    expect(partial.isError).toBe(false);
    const sections = partial.structuredContent?.['sections'] as Record<string, { status: string }>;
    expect(sections['vivienda']?.status).toBe('skipped');
    expect(sections['salut']?.status).toBe('ok');
    expect(sections['escola']?.status).toBe('ok');
    expect(sections['ine']?.status).toBe('error');

    const allFail = await executeAnalizarZonaCatalunya(
      { municipio: 'Lleida' },
      async () => ({
        content: [{ type: 'text', text: 'down' }],
        isError: true
      })
    );
    expect(allFail.isError).toBe(true);
  });
});
