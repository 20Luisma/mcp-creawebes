import { access, readFile } from 'node:fs/promises';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { ALLOWED_HEALTH_SLUGS } from '../../domain/catalog.js';
import type { AppConfig } from '../../infrastructure/config.js';
import type { ErrorLogger } from '../../infrastructure/logger.js';
import { HttpMcpUpstreamClient, type McpUpstreamClient } from '../../infrastructure/mcpUpstreams.js';
import { FeedbackRateLimiter } from '../../infrastructure/rateLimiter.js';
import { HttpSocrataExplorerClient, type SocrataExplorerClient } from '../../infrastructure/socrataExplorer.js';
import { handleFeedbackPost } from './feedbackHandler.js';
import { handleMcpHttpRequest } from './mcpHandler.js';

export interface HttpServerDeps {
  readonly config: AppConfig;
  readonly logger: ErrorLogger;
  readonly publicDir: string;
  readonly fetchImpl?: typeof fetch;
  readonly rateLimiter?: FeedbackRateLimiter;
  readonly mcpRateLimiter?: FeedbackRateLimiter;
  readonly mcpIneRateLimiter?: FeedbackRateLimiter;
  readonly mcpExplorerRateLimiter?: FeedbackRateLimiter;
  readonly mcpUpstreamClient?: McpUpstreamClient;
  readonly socrataExplorerClient?: SocrataExplorerClient;
}

const HEALTH_TIMEOUT_MS = 3_500;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function applySecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'"
  );
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: unknown,
  headOnly = false
): void {
  applySecurityHeaders(res);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(headOnly ? undefined : JSON.stringify(payload));
}

function resolveSafeStaticPath(publicDir: string, pathname: string): string | null {
  const normalized = pathname === '/' ? '/index.html' : pathname;
  let decoded: string;
  try {
    decoded = decodeURIComponent(normalized);
  } catch {
    return null;
  }
  const base = path.resolve(publicDir);
  const candidate = path.resolve(base, `.${decoded}`);
  if (!candidate.startsWith(`${base}${path.sep}`)) return null;
  return candidate;
}

async function handleStatusProxy(
  slug: string,
  res: ServerResponse,
  headOnly: boolean,
  deps: HttpServerDeps
): Promise<void> {
  if (!ALLOWED_HEALTH_SLUGS.has(slug)) {
    sendJson(res, 404, { error: 'unknown_service', slug }, headOnly);
    return;
  }
  if (deps.config.offlineFixtures) {
    sendJson(res, 200, { status: 'ok', service: slug, mode: 'fixtures' }, headOnly);
    return;
  }
  const fetchFn = deps.fetchImpl ?? fetch;
  try {
    const upstream = await fetchFn(`https://${slug}.creawebes.com/api/health`, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS)
    });
    if (!upstream.ok) {
      sendJson(res, 502, { status: 'degraded', service: slug, upstreamStatus: upstream.status }, headOnly);
      return;
    }
    sendJson(res, 200, { status: 'ok', service: slug, mode: 'live' }, headOnly);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    deps.logger.warn('status_proxy_failed', { slug, error: message });
    sendJson(res, 502, { status: 'offline', service: slug }, headOnly);
  }
}

interface RuntimeLimiters {
  readonly feedback: FeedbackRateLimiter;
  readonly mcp: FeedbackRateLimiter;
  readonly mcpIne: FeedbackRateLimiter;
  readonly mcpExplorer: FeedbackRateLimiter;
  readonly mcpUpstream: McpUpstreamClient;
  readonly socrataExplorer: SocrataExplorerClient;
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: HttpServerDeps,
  limiters: RuntimeLimiters
): Promise<void> {
  const method = req.method ?? 'GET';
  let url: URL;
  try {
    url = new URL(req.url ?? '/', 'http://127.0.0.1');
  } catch {
    sendJson(res, 400, { error: 'invalid_url' }, method === 'HEAD');
    return;
  }

  if (url.pathname === '/mcp') {
    await handleMcpHttpRequest(req, res, {
      config: deps.config,
      logger: deps.logger,
      upstreamClient: limiters.mcpUpstream,
      explorerClient: limiters.socrataExplorer,
      rateLimiter: limiters.mcp,
      ineRateLimiter: limiters.mcpIne,
      explorerRateLimiter: limiters.mcpExplorer,
      applySecurityHeaders
    });
    return;
  }

  if (url.pathname === '/api/feedback') {
    if (method !== 'POST') {
      res.setHeader('Allow', 'POST');
      sendJson(res, 405, { error: 'method_not_allowed' });
      return;
    }
    await handleFeedbackPost(req, res, {
      config: deps.config,
      logger: deps.logger,
      rateLimiter: limiters.feedback,
      ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      sendJson: (response, status, payload) => sendJson(response, status, payload)
    });
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    sendJson(res, 405, { error: 'method_not_allowed' });
    return;
  }

  const headOnly = method === 'HEAD';

  if (url.pathname === '/api/health') {
    const uptimeSeconds = Math.round(process.uptime());
    try {
      await access(path.join(deps.publicDir, 'index.html'));
      sendJson(
        res,
        200,
        {
          status: 'ok',
          service: 'mcp-creawebes',
          mode: deps.config.offlineFixtures ? 'fixtures' : 'live',
          uptimeSeconds,
          timestamp: new Date().toISOString()
        },
        headOnly
      );
    } catch {
      sendJson(
        res,
        503,
        {
          status: 'degraded',
          service: 'mcp-creawebes',
          error: 'public_assets_unavailable',
          uptimeSeconds,
          timestamp: new Date().toISOString()
        },
        headOnly
      );
    }
    return;
  }

  if (url.pathname.startsWith('/status/')) {
    const slug = url.pathname.slice('/status/'.length);
    await handleStatusProxy(slug, res, headOnly, deps);
    return;
  }

  const staticPath = resolveSafeStaticPath(deps.publicDir, url.pathname);
  if (!staticPath) {
    sendJson(res, 400, { error: 'invalid_path' }, headOnly);
    return;
  }

  try {
    const content = await readFile(staticPath);
    const ext = path.extname(staticPath).toLowerCase();
    applySecurityHeaders(res);
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
    res.end(headOnly ? undefined : content);
  } catch {
    sendJson(res, 404, { error: 'not_found' }, headOnly);
  }
}

/** Creates the hardened native `node:http` server for local dev, `/mcp` gateway, and E2E testing. */
export function createHttpServer(deps: HttpServerDeps): http.Server {
  const limiters: RuntimeLimiters = {
    feedback: deps.rateLimiter ?? new FeedbackRateLimiter(),
    mcp:
      deps.mcpRateLimiter ??
      new FeedbackRateLimiter(deps.config.mcpRateLimitMax, deps.config.mcpRateLimitWindowMs),
    mcpIne:
      deps.mcpIneRateLimiter ??
      new FeedbackRateLimiter(deps.config.mcpIneRateLimitMax, deps.config.mcpRateLimitWindowMs),
    mcpExplorer:
      deps.mcpExplorerRateLimiter ??
      new FeedbackRateLimiter(deps.config.mcpExplorerRateLimitMax, deps.config.mcpRateLimitWindowMs),
    mcpUpstream:
      deps.mcpUpstreamClient ??
      new HttpMcpUpstreamClient(deps.config, deps.logger, deps.fetchImpl),
    socrataExplorer:
      deps.socrataExplorerClient ??
      new HttpSocrataExplorerClient(deps.config, deps.logger, deps.fetchImpl)
  };
  return http.createServer((req, res) => {
    void handleRequest(req, res, deps, limiters).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      deps.logger.error('unhandled_request_error', { error: message });
      if (res.headersSent) return;
      sendJson(res, 500, { error: 'internal_server_error' });
    });
  });
}
