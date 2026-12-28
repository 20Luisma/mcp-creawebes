import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleMcpJsonRpc } from '../../application/mcpGateway.js';
import { EXPLORER_TOOL_NAMES } from '../../domain/mcpExplorerTools.js';
import { INE_SENSITIVE_TOOLS } from '../../domain/mcpTools.js';
import type { AppConfig } from '../../infrastructure/config.js';
import type { ErrorLogger } from '../../infrastructure/logger.js';
import type { McpUpstreamClient } from '../../infrastructure/mcpUpstreams.js';
import type { FeedbackRateLimiter } from '../../infrastructure/rateLimiter.js';
import type { SocrataExplorerClient } from '../../infrastructure/socrataExplorer.js';

export interface McpHandlerDeps {
  readonly config: AppConfig;
  readonly logger: ErrorLogger;
  readonly upstreamClient: McpUpstreamClient;
  readonly explorerClient: SocrataExplorerClient;
  readonly rateLimiter: FeedbackRateLimiter;
  readonly ineRateLimiter: FeedbackRateLimiter;
  readonly explorerRateLimiter: FeedbackRateLimiter;
  readonly applySecurityHeaders: (res: ServerResponse) => void;
}

const MAX_MCP_BODY_BYTES = 16_384;

function applyCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version'
  );
  res.setHeader('Access-Control-Max-Age', '86400');
}

function sendMcpJson(
  res: ServerResponse,
  statusCode: number,
  payload: unknown,
  applySecurityHeaders: (res: ServerResponse) => void
): void {
  applySecurityHeaders(res);
  applyCorsHeaders(res);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function resolveClientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    const first = raw?.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

async function readBody(req: IncomingMessage): Promise<{ ok: true; text: string } | { ok: false }> {
  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_MCP_BODY_BYTES) {
      return { ok: false };
    }
    chunks.push(buf);
  }
  return { ok: true, text: Buffer.concat(chunks).toString('utf8') };
}

/** Handles Streamable HTTP JSON-RPC 2.0 requests on `/mcp` with CORS and dual-tier rate limiting. */
export async function handleMcpHttpRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: McpHandlerDeps
): Promise<void> {
  const method = req.method ?? 'GET';

  if (method === 'OPTIONS') {
    deps.applySecurityHeaders(res);
    applyCorsHeaders(res);
    res.statusCode = 204;
    res.end();
    return;
  }

  if (method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    sendMcpJson(
      res,
      405,
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Método HTTP no permitido.' } },
      deps.applySecurityHeaders
    );
    return;
  }

  const contentType = req.headers['content-type'] ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    sendMcpJson(
      res,
      415,
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Content-Type debe ser application/json.' }
      },
      deps.applySecurityHeaders
    );
    return;
  }

  const clientIp = resolveClientIp(req, deps.config.trustProxy);
  const globalLimit = deps.rateLimiter.check(clientIp);
  if (!globalLimit.allowed) {
    res.setHeader('Retry-After', String(globalLimit.retryAfterSeconds));
    sendMcpJson(
      res,
      429,
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32029, message: 'Límite de solicitudes MCP excedido.' }
      },
      deps.applySecurityHeaders
    );
    return;
  }

  const body = await readBody(req);
  if (!body.ok) {
    sendMcpJson(
      res,
      413,
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32013, message: 'El cuerpo JSON supera el límite permitido (16 KiB).' }
      },
      deps.applySecurityHeaders
    );
    return;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    sendMcpJson(
      res,
      400,
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido.' } },
      deps.applySecurityHeaders
    );
    return;
  }

  const outcome = await handleMcpJsonRpc(parsed, {
    offlineFixtures: deps.config.offlineFixtures,
    upstreamClient: deps.upstreamClient,
    explorerClient: deps.explorerClient,
    checkToolRateLimit: (toolName) => {
      if (INE_SENSITIVE_TOOLS.has(toolName)) {
        return deps.ineRateLimiter.check(clientIp);
      }
      if (EXPLORER_TOOL_NAMES.has(toolName)) {
        return deps.explorerRateLimiter.check(clientIp);
      }
      return { allowed: true, retryAfterSeconds: 0 };
    }
  });

  if (outcome.kind === 'accepted') {
    deps.applySecurityHeaders(res);
    applyCorsHeaders(res);
    res.statusCode = 202;
    res.end();
    return;
  }

  if (outcome.kind === 'rate_limited') {
    res.setHeader('Retry-After', String(outcome.retryAfterSeconds));
    sendMcpJson(res, 429, outcome.body, deps.applySecurityHeaders);
    return;
  }

  sendMcpJson(res, outcome.httpStatus, outcome.body, deps.applySecurityHeaders);
}
