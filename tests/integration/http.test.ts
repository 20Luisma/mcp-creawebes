import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import type { McpUpstreamClient } from '../../src/infrastructure/mcpUpstreams.js';
import { FeedbackRateLimiter } from '../../src/infrastructure/rateLimiter.js';
import { createHttpServer } from '../../src/interfaces/http/server.js';

const servers: Array<{ close: (cb: () => void) => void }> = [];

async function startServer(options?: {
  offlineFixtures?: boolean;
  feedbackLogPath?: string;
  fetchImpl?: typeof fetch;
  rateLimiter?: FeedbackRateLimiter;
  mcpRateLimiter?: FeedbackRateLimiter;
  mcpIneRateLimiter?: FeedbackRateLimiter;
  mcpExplorerRateLimiter?: FeedbackRateLimiter;
  upstreamClient?: McpUpstreamClient;
  trustProxy?: boolean;
}) {
  const config = loadConfig({
    OFFLINE_FIXTURES: options?.offlineFixtures === false ? 'false' : 'true',
    TRUST_PROXY: options?.trustProxy ? 'true' : 'false',
    ...(options?.feedbackLogPath ? { FEEDBACK_LOG_PATH: options.feedbackLogPath } : {}),
    LOG_DIR: '/tmp/mcp-creawebes-http-test-logs'
  });
  const logger = new ErrorLogger(config.logDir);
  const server = createHttpServer({
    config,
    logger,
    publicDir: path.resolve(process.cwd(), 'public'),
    ...(options?.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(options?.rateLimiter ? { rateLimiter: options.rateLimiter } : {}),
    ...(options?.mcpRateLimiter ? { mcpRateLimiter: options.mcpRateLimiter } : {}),
    ...(options?.mcpIneRateLimiter ? { mcpIneRateLimiter: options.mcpIneRateLimiter } : {}),
    ...(options?.mcpExplorerRateLimiter ? { mcpExplorerRateLimiter: options.mcpExplorerRateLimiter } : {}),
    ...(options?.upstreamClient ? { mcpUpstreamClient: options.upstreamClient } : {})
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  servers.push(server);
  const addr = server.address() as AddressInfo;
  return `http://127.0.0.1:${addr.port}`;
}

afterEach(async () => {
  while (servers.length > 0) {
    const server = servers.pop();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }
});

describe('HTTP server integration', () => {
  it('serves static assets, health, llms.txt, catalog.json, and security headers', async () => {
    const baseUrl = await startServer();

    const homeRes = await fetch(`${baseUrl}/`);
    expect(homeRes.status).toBe(200);
    expect(homeRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(homeRes.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(homeRes.headers.get('content-security-policy')).toContain("default-src 'self'");
    const html = await homeRes.text();
    expect(html).toContain('mcp-creawebes');

    const llmsRes = await fetch(`${baseUrl}/llms.txt`);
    expect(llmsRes.status).toBe(200);
    expect(llmsRes.headers.get('content-type')).toContain('text/plain');
    expect(await llmsRes.text()).toContain('Radar Escola CAT');

    const catalogRes = await fetch(`${baseUrl}/data/catalog.json`);
    expect(catalogRes.status).toBe(200);
    expect(((await catalogRes.json()) as unknown[]).length).toBe(6);

    const legalRes = await fetch(`${baseUrl}/legal.html`);
    expect(legalRes.status).toBe(200);
    expect(legalRes.headers.get('content-type')).toContain('text/html');
    expect(legalRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await legalRes.text()).toContain('Aviso legal, fuentes oficiales y privacidad');

    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(((await healthRes.json()) as { status: string }).status).toBe('ok');

    const headRes = await fetch(`${baseUrl}/api/health`, { method: 'HEAD' });
    expect(headRes.status).toBe(200);

    const missingRes = await fetch(`${baseUrl}/nope.html`);
    expect(missingRes.status).toBe(404);

    const traversalRes = await fetch(`${baseUrl}/%2e%2e/package.json`);
    expect([400, 404]).toContain(traversalRes.status);

    const badMethodRes = await fetch(`${baseUrl}/`, { method: 'POST' });
    expect(badMethodRes.status).toBe(405);
  });

  it('handles /status/:slug in fixture and live modes', async () => {
    const fixtureUrl = await startServer({ offlineFixtures: true });
    expect((await fetch(`${fixtureUrl}/status/escola`)).status).toBe(200);
    expect((await fetch(`${fixtureUrl}/status/desconocido`)).status).toBe(404);

    const okFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"status":"ok"}', { status: 200 }));
    const liveOkUrl = await startServer({ offlineFixtures: false, fetchImpl: okFetch });
    const okRes = await fetch(`${liveOkUrl}/status/salut`);
    expect(okRes.status).toBe(200);
    expect(okFetch).toHaveBeenCalledWith('https://salut.creawebes.com/api/health', expect.any(Object));

    const degradedFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response('err', { status: 503 }));
    const degradedUrl = await startServer({ offlineFixtures: false, fetchImpl: degradedFetch });
    expect((await fetch(`${degradedUrl}/status/pulso`)).status).toBe(502);

    const failingFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('timeout'));
    const failUrl = await startServer({ offlineFixtures: false, fetchImpl: failingFetch });
    expect((await fetch(`${failUrl}/status/margen`)).status).toBe(502);
  });

  it('handles POST /api/feedback validation, honeypot, size cap, rate limit, and method guard', async () => {
    const baseUrl = await startServer({
      offlineFixtures: true,
      trustProxy: true,
      rateLimiter: new FeedbackRateLimiter(3, 60_000)
    });

    expect((await fetch(`${baseUrl}/api/feedback`, { method: 'GET' })).status).toBe(405);

    const badType = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', 'X-Forwarded-For': '10.0.0.1' },
      body: 'hello'
    });
    expect(badType.status).toBe(415);

    const badJson = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.2' },
      body: '{invalid'
    });
    expect(badJson.status).toBe(400);

    const invalid = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.3' },
      body: JSON.stringify({ app: 'escola', type: 'sugerencia', message: 'corto' })
    });
    expect(invalid.status).toBe(400);

    const oversized = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.4' },
      body: JSON.stringify({ app: 'escola', type: 'sugerencia', message: 'x'.repeat(5000) })
    });
    expect(oversized.status).toBe(413);

    const honeypot = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.5' },
      body: JSON.stringify({
        app: 'escola',
        type: 'sugerencia',
        message: 'spam spam spam spam',
        website: 'http://bot.example'
      })
    });
    expect(honeypot.status).toBe(202);

    for (let i = 0; i < 3; i += 1) {
      const ok = await fetch(`${baseUrl}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.9' },
        body: JSON.stringify({
          app: 'escola',
          type: 'sugerencia',
          message: 'Sería ideal poder comparar dos centros a la vez.'
        })
      });
      expect(ok.status).toBe(201);
    }

    const limited = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.9' },
      body: JSON.stringify({
        app: 'escola',
        type: 'sugerencia',
        message: 'Cuarto mensaje seguido que debe limitarse.'
      })
    });
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('handles OPTIONS/POST /mcp JSON-RPC 2.0, CORS, size cap, and dual-tier rate limits', async () => {
    const baseUrl = await startServer({
      offlineFixtures: true,
      trustProxy: true,
      mcpRateLimiter: new FeedbackRateLimiter(8, 60_000),
      mcpIneRateLimiter: new FeedbackRateLimiter(1, 60_000),
      mcpExplorerRateLimiter: new FeedbackRateLimiter(1, 60_000)
    });

    const preflight = await fetch(`${baseUrl}/mcp`, { method: 'OPTIONS' });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('*');

    expect((await fetch(`${baseUrl}/mcp`, { method: 'GET' })).status).toBe(405);

    const badType = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', 'X-Forwarded-For': '10.0.1.1' },
      body: '{}'
    });
    expect(badType.status).toBe(415);

    const badJson = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.2' },
      body: '{bad'
    });
    expect(badJson.status).toBe(400);
    expect(((await badJson.json()) as { error: { code: number } }).error.code).toBe(-32700);

    const oversized = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.3' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', pad: 'x'.repeat(17_000) })
    });
    expect(oversized.status).toBe(413);

    const init = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.4' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
    });
    expect(init.status).toBe(200);
    expect(init.headers.get('access-control-allow-origin')).toBe('*');

    const notify = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.4' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })
    });
    expect(notify.status).toBe(202);

    const list = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.4' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    });
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as { result: { tools: unknown[] } };
    expect(listBody.result.tools).toHaveLength(17);

    const explorerOk = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.4' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 21,
        method: 'tools/call',
        params: { name: 'listar_series_catalunya', arguments: { ambito: 'salut' } }
      })
    });
    expect(explorerOk.status).toBe(200);

    const explorerLimited = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.4' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 22,
        method: 'tools/call',
        params: { name: 'inspeccionar_serie_catalunya', arguments: { serie_id: 'sivic_infeccions' } }
      })
    });
    expect(explorerLimited.status).toBe(429);

    const ineOk = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.4' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'obtener_ficha_ine_municipio', arguments: { municipio: '08019' } }
      })
    });
    expect(ineOk.status).toBe(200);

    const ineLimited = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.4' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'analizar_zona_catalunya', arguments: { municipio: 'Barcelona' } }
      })
    });
    expect(ineLimited.status).toBe(429);

    const globalLimited = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.4' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'ping' })
    });
    expect(globalLimited.status).toBe(200);

    const globalBlocked = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.1.4' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 6, method: 'ping' })
    });
    expect(globalBlocked.status).toBe(429);
  });

  it('prevents rate-limit bypass via spoofed first X-Forwarded-For hop', async () => {
    const baseUrl = await startServer({
      offlineFixtures: true,
      trustProxy: true,
      mcpRateLimiter: new FeedbackRateLimiter(1, 60_000),
      rateLimiter: new FeedbackRateLimiter(1, 60_000)
    });

    const firstMcp = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Real-IP': '198.51.100.10',
        'X-Forwarded-For': '192.0.2.1, 198.51.100.10'
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })
    });
    expect(firstMcp.status).toBe(200);

    const spoofedMcp = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Real-IP': '198.51.100.10',
        'X-Forwarded-For': '192.0.2.2, 198.51.100.10'
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' })
    });
    expect(spoofedMcp.status).toBe(429);

    const firstFb = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '192.0.2.3, 198.51.100.20'
      },
      body: JSON.stringify({
        app: 'escola',
        type: 'sugerencia',
        message: 'Primer mensaje válido para probar anti-spoofing.'
      })
    });
    expect(firstFb.status).toBe(201);

    const spoofedFb = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '192.0.2.4, 198.51.100.20'
      },
      body: JSON.stringify({
        app: 'escola',
        type: 'sugerencia',
        message: 'Segundo mensaje con primer hop falsificado.'
      })
    });
    expect(spoofedFb.status).toBe(429);
  });

  it('returns HTTP 400 on malformed request URL ("//[") and forwards X-Real-IP to MCP upstream', async () => {
    const callMcpTool = vi.fn().mockResolvedValue({
      content: [{ type: 'text', text: 'upstream ok' }],
      isError: false
    });
    const upstreamClient: McpUpstreamClient = {
      callMcpTool,
      callPulsoTool: vi.fn()
    };
    const baseUrl = await startServer({
      offlineFixtures: false,
      trustProxy: true,
      upstreamClient
    });

    const malformed = await new Promise<{ status: number; body: string }>((resolve, reject) => {
      const target = new URL(baseUrl);
      const req = http.request(
        { hostname: target.hostname, port: target.port, path: '//[', method: 'GET' },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () =>
            resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') })
          );
        }
      );
      req.on('error', reject);
      req.end();
    });
    expect(malformed.status).toBe(400);
    expect(malformed.body).toContain('invalid_url');

    const forwarded = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Real-IP': '203.0.113.55',
        'X-Forwarded-For': '192.0.2.9, 203.0.113.55'
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'list_locations', arguments: {} }
      })
    });
    expect(forwarded.status).toBe(200);
    expect(callMcpTool).toHaveBeenCalledWith(
      'escola',
      'list_locations',
      {},
      { clientIp: '203.0.113.55' }
    );
  });

  it('returns HTTP 503 when feedback cannot be persisted locally or to GitHub', async () => {
    const baseUrl = await startServer({
      offlineFixtures: false,
      feedbackLogPath: '/dev/null/impossible-dir/inbox.jsonl'
    });
    const res = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app: 'escola',
        type: 'sugerencia',
        message: 'Mensaje que no debe responder 201 si falla disco.'
      })
    });
    expect(res.status).toBe(503);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toBe('storage_unavailable');
  });
});
