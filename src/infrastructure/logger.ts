import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const REDACTED_KEYS = new Set(['authorization', 'token', 'password', 'secret', 'apikey', 'api_key', 'dsn']);

function sanitizeMeta(meta: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!meta) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      clean[key] = '[REDACTED]';
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

/** Fail-safe structured JSONL logger that never crashes the host process. */
export class ErrorLogger {
  constructor(
    private readonly logDir: string,
    private readonly sentryDsn: string
  ) {}

  private async write(level: 'info' | 'warn' | 'error', event: string, meta?: Record<string, unknown>): Promise<void> {
    const entry = {
      ts: new Date().toISOString(),
      level,
      event,
      sentryConfigured: this.sentryDsn.length > 0,
      meta: sanitizeMeta(meta)
    };
    try {
      await mkdir(this.logDir, { recursive: true });
      await appendFile(path.join(this.logDir, 'app.jsonl'), `${JSON.stringify(entry)}\n`, 'utf8');
    } catch {
      // Fail-safe by design: logging failures must never break request handling.
    }
  }

  info(event: string, meta?: Record<string, unknown>): void {
    void this.write('info', event, meta);
  }

  warn(event: string, meta?: Record<string, unknown>): void {
    void this.write('warn', event, meta);
  }

  error(event: string, meta?: Record<string, unknown>): void {
    void this.write('error', event, meta);
  }
}
