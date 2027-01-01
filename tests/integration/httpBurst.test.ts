import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { FeedbackRateLimiter } from '../../src/infrastructure/rateLimiter.js';
import { createHttpServer } from '../../src/interfaces/http/server.js';

const servers: Array<{ close: (cb: () => void) => void }> = [];

async function startBurstServer(maxPerWindow: number) {
  const config = loadConfig({
    OFFLINE_FIXTURES: 'true',
    TRUST_PROXY: 'true',
    LOG_DIR: '/tmp/mcp-creawebes-burst-test-logs'
  });
  const logger = new ErrorLogger(config.logDir);
  const server = createHttpServer({
    config,
    logger,
    publicDir: path.resolve(process.cwd(), 'public'),
    mcpRateLimiter: new FeedbackRateLimiter(maxPerWindow, 60_000),
    mcpExplorerRateLimiter: new FeedbackRateLimiter(maxPerWindow, 60_000)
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

describe('HTTP burst, memory stability, and 429 enforcement', () => {
  it('handles 200 sequential-batch MCP requests with bounded heap growth', async () => {
    const baseUrl = await startBurstServer(250);
    const beforeHeap = process.memoryUsage().heapUsed;
    let okCount = 0;

    for (let batch = 0; batch < 10; batch += 1) {
      const promises = Array.from({ length: 20 }, (_, idx) => {
        const useTool = idx % 2 === 1;
        const body = useTool
          ? {
              jsonrpc: '2.0',
              id: batch * 20 + idx,
              method: 'tools/call',
              params: { name: 'listar_series_catalunya', arguments: { ambito: 'salut' } }
            }
          : { jsonrpc: '2.0', id: batch * 20 + idx, method: 'ping' };
        return fetch(`${baseUrl}/mcp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Real-IP': '198.51.100.50' },
          body: JSON.stringify(body)
        });
      });
      const responses = await Promise.all(promises);
      for (const res of responses) {
        if (res.status === 200) okCount += 1;
        await res.arrayBuffer();
      }
    }

    const heapDeltaBytes = process.memoryUsage().heapUsed - beforeHeap;
    expect(okCount).toBe(200);
    expect(heapDeltaBytes).toBeLessThan(64 * 1024 * 1024);
  });

  it('enforces exact 429 + Retry-After cut under concurrent burst from a single IP', async () => {
    const baseUrl = await startBurstServer(5);
    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        fetch(`${baseUrl}/mcp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Real-IP': '198.51.100.77' },
          body: JSON.stringify({ jsonrpc: '2.0', id: idx + 1, method: 'ping' })
        })
      )
    );

    const ok = responses.filter((r) => r.status === 200);
    const limited = responses.filter((r) => r.status === 429);
    expect(ok).toHaveLength(5);
    expect(limited).toHaveLength(5);
    for (const res of limited) {
      expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    }
  });
});
