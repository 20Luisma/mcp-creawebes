import type { IncomingMessage, ServerResponse } from 'node:http';
import { validateFeedbackPayload } from '../../domain/feedback.js';
import type { AppConfig } from '../../infrastructure/config.js';
import { submitFeedback } from '../../infrastructure/feedbackStore.js';
import type { ErrorLogger } from '../../infrastructure/logger.js';
import type { FeedbackRateLimiter } from '../../infrastructure/rateLimiter.js';

export interface FeedbackHandlerDeps {
  readonly config: AppConfig;
  readonly logger: ErrorLogger;
  readonly rateLimiter: FeedbackRateLimiter;
  readonly fetchImpl?: typeof fetch;
  readonly sendJson: (res: ServerResponse, statusCode: number, payload: unknown) => void;
}

const MAX_BODY_BYTES = 4_096;

function resolveClientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    const first = raw?.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

async function readJsonBody(req: IncomingMessage): Promise<{ ok: true; text: string } | { ok: false }> {
  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      return { ok: false };
    }
    chunks.push(buf);
  }
  return { ok: true, text: Buffer.concat(chunks).toString('utf8') };
}

/** Handles `POST /api/feedback` for anonymous private triage submissions. */
export async function handleFeedbackPost(
  req: IncomingMessage,
  res: ServerResponse,
  deps: FeedbackHandlerDeps
): Promise<void> {
  const contentType = req.headers['content-type'] ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    deps.sendJson(res, 415, { error: 'unsupported_media_type' });
    return;
  }

  const clientIp = resolveClientIp(req, deps.config.trustProxy);
  const limit = deps.rateLimiter.check(clientIp);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    deps.sendJson(res, 429, {
      error: 'rate_limit_exceeded',
      retryAfterSeconds: limit.retryAfterSeconds
    });
    return;
  }

  const bodyResult = await readJsonBody(req);
  if (!bodyResult.ok) {
    deps.sendJson(res, 413, { error: 'payload_too_large' });
    return;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyResult.text);
  } catch {
    deps.sendJson(res, 400, { error: 'invalid_json' });
    return;
  }

  const validation = validateFeedbackPayload(parsed);
  if (!validation.ok) {
    deps.sendJson(res, 400, {
      error: 'invalid_feedback',
      field: validation.field,
      detail: validation.error
    });
    return;
  }

  if (validation.honeypot) {
    deps.sendJson(res, 202, { ok: true });
    return;
  }

  const result = await submitFeedback(validation.data, {
    offlineFixtures: deps.config.offlineFixtures,
    logPath: deps.config.feedbackLogPath,
    githubRepo: deps.config.feedbackRepo,
    githubToken: deps.config.feedbackToken,
    logger: deps.logger,
    ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {})
  });

  deps.sendJson(res, 201, {
    ok: true,
    id: result.id,
    delivered: result.delivered
  });
}
