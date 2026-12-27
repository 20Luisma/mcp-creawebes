import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { FeedbackRateLimiter } from '../../src/infrastructure/rateLimiter.js';
import { createHttpServer } from '../../src/interfaces/http/server.js';

const servers: Array<{ close: (cb: () => void) => void }> = [];

async function startServer(options?: {
  offlineFixtures?: boolean;
  fetchImpl?: typeof fetch;
  rateLimiter?: FeedbackRateLimiter;
  trustProxy?: boolean;
}) {
  const config = loadConfig({
    OFFLINE_FIXTURES: options?.offlineFixtures === false ? 'false' : 'true',
    TRUST_PROXY: options?.trustProxy ? 'true' : 'false',
    LOG_DIR: '/tmp/mcp-creawebes-http-test-logs'
  });
  const logger = new ErrorLogger(config.logDir, '');
  const server = createHttpServer({
    config,
    logger,
    publicDir: path.resolve(process.cwd(), 'public'),
    ...(options?.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    ...(options?.rateLimiter ? { rateLimiter: options.rateLimiter } : {})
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
});
