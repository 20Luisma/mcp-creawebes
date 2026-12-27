export interface AppConfig {
  readonly port: number;
  readonly host: string;
  readonly offlineFixtures: boolean;
  readonly trustProxy: boolean;
  readonly logDir: string;
  readonly sentryDsn: string;
  readonly feedbackRepo: string;
  readonly feedbackToken: string;
  readonly feedbackLogPath: string;
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) return fallback;
  return parsed;
}

function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: parsePort(env['PORT'], 4194),
    host: env['HOST']?.trim() || '127.0.0.1',
    offlineFixtures: parseBoolean(env['OFFLINE_FIXTURES'], true),
    trustProxy: parseBoolean(env['TRUST_PROXY'], false),
    logDir: env['LOG_DIR']?.trim() || 'storage/logs',
    sentryDsn: env['SENTRY_DSN']?.trim() || '',
    feedbackRepo: env['GITHUB_FEEDBACK_REPO']?.trim() || '20Luisma/creawebes-feedback',
    feedbackToken: env['GITHUB_FEEDBACK_TOKEN']?.trim() || '',
    feedbackLogPath: env['FEEDBACK_LOG_PATH']?.trim() || 'storage/feedback-inbox.jsonl'
  };
}
