import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/infrastructure/config.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { HttpMcpUpstreamClient } from '../../src/infrastructure/mcpUpstreams.js';
import { postJsonViaNodeHttp } from '../../src/infrastructure/nodeHttpRequest.js';

describe('postJsonViaNodeHttp & HttpMcpUpstreamClient default loopback transport', () => {
  let server: http.Server;
  let baseUrl: string;
  let activeTimers: ReturnType<typeof setTimeout>[] = [];
  let lastForwardedRealIp: string | undefined;
  let lastForwardedFor: string | undefined;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      lastForwardedRealIp = typeof req.headers['x-real-ip'] === 'string' ? req.headers['x-real-ip'] : undefined;
      lastForwardedFor = typeof req.headers['x-forwarded-for'] === 'string' ? req.headers['x-forwarded-for'] : undefined;

      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
          params?: { name?: string };
        };
        const toolName = body.params?.name;

        if (toolName === 'fail_502') {
          res.writeHead(502, { 'Content-Type': 'text/plain' });
          res.end('bad gateway');
          return;
        }
        if (toolName === 'slow_timeout') {
          const timer = setTimeout(() => {
            if (!res.writableEnded) {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end('{}');
            }
          }, 400);
          activeTimers.push(timer);
          return;
        }
        if (toolName === 'slow_drip') {
          res.writeHead(200, { 'Content-Type': 'text/plain' });
          let ticks = 0;
          const drip = () => {
            if (res.writableEnded || res.destroyed) return;
            res.write('x');
            ticks += 1;
            if (ticks >= 8) {
              res.end();
              return;
            }
            const t = setTimeout(drip, 45);
            activeTimers.push(t);
          };
          drip();
          return;
        }
        if (toolName === 'huge_body') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('a'.repeat(1024));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              content: [{ type: 'text', text: 'loopback ok' }],
              structuredContent: { ok: true }
            }
          })
        );
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}/mcp`;
  });

  afterAll(async () => {
    for (const timer of activeTimers) clearTimeout(timer);
    activeTimers = [];
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('calls a real local node:http server forwarding client IP for 200 JSON, 502, and timeout', async () => {
    const config = {
      ...loadConfig({
        LOG_DIR: '/tmp/mcp-node-http-test-logs',
        MCP_UPSTREAM_SALUT_URL: baseUrl
      }),
      mcpTimeoutMs: 120
    };
    const logger = new ErrorLogger(config.logDir);
    const client = new HttpMcpUpstreamClient(config, logger);

    const ok = await client.callMcpTool(
      'salut',
      'get_health_radiografia',
      { lat: 41.3597, lng: 2.0997 },
      { clientIp: '198.51.100.42' }
    );
    expect(ok.isError).toBe(false);
    expect(ok.content[0]?.text).toBe('loopback ok');
    expect(ok.structuredContent).toEqual({ ok: true });
    expect(lastForwardedRealIp).toBe('198.51.100.42');
    expect(lastForwardedFor).toBe('198.51.100.42');

    const err502 = await client.callMcpTool('salut', 'fail_502', {});
    expect(err502.isError).toBe(true);
    expect(err502.content[0]?.text).toContain('502');
    expect(err502.content[0]?.text).not.toContain('127.0.0.1');

    const timedOut = await client.callMcpTool('salut', 'slow_timeout', {});
    expect(timedOut.isError).toBe(true);
    expect(timedOut.content[0]?.text).not.toContain('127.0.0.1');
  });

  it('enforces total elapsed duration timeout (slow drip) and max response byte size', async () => {
    await expect(
      postJsonViaNodeHttp(baseUrl, JSON.stringify({ params: { name: 'slow_drip' } }), 120)
    ).rejects.toThrow('timeout');

    await expect(
      postJsonViaNodeHttp(baseUrl, JSON.stringify({ params: { name: 'huge_body' } }), 500, undefined, 256)
    ).rejects.toThrow('response_too_large');
  });

  it('rejects invalid URLs and unsupported protocols', async () => {
    await expect(postJsonViaNodeHttp('not-a-url', '{}', 100)).rejects.toThrow();
    await expect(postJsonViaNodeHttp('ftp://127.0.0.1:21/mcp', '{}', 100)).rejects.toThrow(
      'unsupported_protocol:ftp:'
    );
  });
});
