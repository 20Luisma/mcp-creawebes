import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import * as fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { FeedbackRateLimiter } from '../../src/infrastructure/rateLimiter.js';
import { createHttpServer } from '../../src/interfaces/http/server.js';

const servers: Array<{ close: (cb: () => void) => void }> = [];

async function startFuzzServer(): Promise<number> {
  const config = loadConfig({
    OFFLINE_FIXTURES: 'true',
    TRUST_PROXY: 'true',
    LOG_DIR: '/tmp/mcp-creawebes-fuzz-test-logs'
  });
  const logger = new ErrorLogger(config.logDir);
  const server = createHttpServer({
    config,
    logger,
    publicDir: path.resolve(process.cwd(), 'public'),
    rateLimiter: new FeedbackRateLimiter(10_000, 60_000),
    mcpRateLimiter: new FeedbackRateLimiter(10_000, 60_000),
    mcpIneRateLimiter: new FeedbackRateLimiter(10_000, 60_000),
    mcpExplorerRateLimiter: new FeedbackRateLimiter(10_000, 60_000)
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  servers.push(server);
  return (server.address() as AddressInfo).port;
}

function sendRawHttp(
  port: number,
  options: {
    method: string;
    path: string;
    headers?: Record<string, string>;
    body?: string;
  }
): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method: options.method,
        path: options.path,
        headers: options.headers ?? {},
        timeout: 4_000
      },
      (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      }
    );
    req.on('timeout', () => req.destroy(new Error('fuzz_request_timeout')));
    req.on('error', reject);
    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
}

afterEach(async () => {
  while (servers.length > 0) {
    const server = servers.pop();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }
});

describe('HTTP endpoint fuzzing (integration)', () => {
  it('never returns HTTP 500 on malformed or fuzzed raw URL paths', async () => {
    const port = await startFuzzServer();
    const explicitPaths = [
      '//[' ,
      '///..//etc/passwd',
      '/%2e%2e/package.json',
      '/%E0%A4%A',
      '/%c0%af',
      '/status/../../etc/passwd',
      `/${'a'.repeat(3000)}`
    ];

    for (const rawPath of explicitPaths) {
      const status = await sendRawHttp(port, { method: 'GET', path: rawPath });
      expect(status).toBeGreaterThanOrEqual(200);
      expect(status).toBeLessThan(500);
    }

    const visibleAscii = fc.array(fc.integer({ min: 0x21, max: 0x7e }).map((code) => String.fromCharCode(code)), {
      maxLength: 80
    });
    await fc.assert(
      fc.asyncProperty(visibleAscii, async (chars) => {
        const rawPath = `/${chars.join('')}`;
        const status = await sendRawHttp(port, { method: 'GET', path: rawPath });
        expect(status).toBeGreaterThanOrEqual(200);
        expect(status).toBeLessThan(500);
      }),
      { seed: 20261229, numRuns: 40 }
    );

    expect(await sendRawHttp(port, { method: 'GET', path: '/api/health' })).toBe(200);
  });

  it('never returns HTTP 500 on hostile POST /mcp payloads', async () => {
    const port = await startFuzzServer();

    expect(await sendRawHttp(port, { method: 'GET', path: '/mcp' })).toBe(405);
    expect(
      await sendRawHttp(port, {
        method: 'POST',
        path: '/mcp',
        headers: { 'Content-Type': 'text/plain' },
        body: 'invalid'
      })
    ).toBe(415);
    expect(
      await sendRawHttp(port, {
        method: 'POST',
        path: '/mcp',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pad: 'x'.repeat(18_000) })
      })
    ).toBe(413);
    expect(
      await sendRawHttp(port, {
        method: 'POST',
        path: '/mcp',
        headers: { 'Content-Type': 'application/json' },
        body: '{broken-json'
      })
    ).toBe(400);

    await fc.assert(
      fc.asyncProperty(fc.jsonValue(), async (payload) => {
        const status = await sendRawHttp(port, {
          method: 'POST',
          path: '/mcp',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        expect(status).toBeGreaterThanOrEqual(200);
        expect(status).toBeLessThan(500);
      }),
      { seed: 20261229, numRuns: 40 }
    );
  });

  it('never returns HTTP 500 on hostile POST /api/feedback payloads', async () => {
    const port = await startFuzzServer();

    expect(
      await sendRawHttp(port, {
        method: 'POST',
        path: '/api/feedback',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'x'.repeat(5_500) })
      })
    ).toBe(413);

    await fc.assert(
      fc.asyncProperty(fc.jsonValue(), async (payload) => {
        const status = await sendRawHttp(port, {
          method: 'POST',
          path: '/api/feedback',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        expect(status).toBeGreaterThanOrEqual(200);
        expect(status).toBeLessThan(500);
      }),
      { seed: 20261229, numRuns: 40 }
    );

    expect(await sendRawHttp(port, { method: 'GET', path: '/api/health' })).toBe(200);
  });
});
