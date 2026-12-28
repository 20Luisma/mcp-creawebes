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

  beforeAll(async () => {
    server = http.createServer((req, res) => {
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

  it('calls a real local node:http server without fetchImpl for 200 JSON, 502, and timeout', async () => {
    const config = {
      ...loadConfig({
        LOG_DIR: '/tmp/mcp-node-http-test-logs',
        MCP_UPSTREAM_SALUT_URL: baseUrl
      }),
      mcpTimeoutMs: 120
    };
    const logger = new ErrorLogger(config.logDir, '');
    const client = new HttpMcpUpstreamClient(config, logger);

    const ok = await client.callMcpTool('salut', 'get_health_radiografia', {
      lat: 41.3597,
      lng: 2.0997
    });
    expect(ok.isError).toBe(false);
    expect(ok.content[0]?.text).toBe('loopback ok');
    expect(ok.structuredContent).toEqual({ ok: true });

    const err502 = await client.callMcpTool('salut', 'fail_502', {});
    expect(err502.isError).toBe(true);
    expect(err502.content[0]?.text).toContain('502');
    expect(err502.content[0]?.text).not.toContain('127.0.0.1');

    const timedOut = await client.callMcpTool('salut', 'slow_timeout', {});
    expect(timedOut.isError).toBe(true);
    expect(timedOut.content[0]?.text).not.toContain('127.0.0.1');
  });

  it('rejects invalid URLs and unsupported protocols', async () => {
    await expect(postJsonViaNodeHttp('not-a-url', '{}', 100)).rejects.toThrow();
    await expect(postJsonViaNodeHttp('ftp://127.0.0.1:21/mcp', '{}', 100)).rejects.toThrow(
      'unsupported_protocol:ftp:'
    );
  });
});
