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
  readonly mcpViviendaUrl: string;
  readonly mcpSalutUrl: string;
  readonly mcpEscolaUrl: string;
  readonly mcpPulsoUrl: string;
  readonly mcpTimeoutMs: number;
  readonly mcpIneTimeoutMs: number;
  readonly mcpRateLimitMax: number;
  readonly mcpIneRateLimitMax: number;
  readonly mcpExplorerRateLimitMax: number;
  readonly mcpRateLimitWindowMs: number;
  readonly mcpSocrataBaseUrl: string;
}

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

function parsePort(raw: string | undefined, fallback: number): number {
  return parseBoundedInt(raw, fallback, 0, 65535);
}

function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) return fallback;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return fallback;
}

function parseUrl(raw: string | undefined, fallback: string): string {
  const value = raw?.trim();
  if (!value) return fallback;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return value.replace(/\/+$/, '');
    }
  } catch {
    // Fallback to configured default
  }
  return fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: parsePort(env['PORT'], 4194),
    host: env['HOST']?.trim() || '127.0.0.1',
    offlineFixtures: parseBoolean(env['OFFLINE_FIXTURES'], false),
    trustProxy: parseBoolean(env['TRUST_PROXY'], false),
    logDir: env['LOG_DIR']?.trim() || 'storage/logs',
    sentryDsn: env['SENTRY_DSN']?.trim() || '',
    feedbackRepo: env['GITHUB_FEEDBACK_REPO']?.trim() || '20Luisma/creawebes-feedback',
    feedbackToken: env['GITHUB_FEEDBACK_TOKEN']?.trim() || '',
    feedbackLogPath: env['FEEDBACK_LOG_PATH']?.trim() || 'storage/feedback-inbox.jsonl',
    mcpViviendaUrl: parseUrl(env['MCP_UPSTREAM_VIVIENDA_URL'], 'http://127.0.0.1:4182/mcp'),
    mcpSalutUrl: parseUrl(env['MCP_UPSTREAM_SALUT_URL'], 'http://127.0.0.1:4190/mcp'),
    mcpEscolaUrl: parseUrl(env['MCP_UPSTREAM_ESCOLA_URL'], 'http://127.0.0.1:4192/mcp'),
    mcpPulsoUrl: parseUrl(env['MCP_UPSTREAM_PULSO_URL'], 'http://127.0.0.1:4180'),
    mcpTimeoutMs: parseBoundedInt(env['MCP_TIMEOUT_MS'], 10_000, 500, 60_000),
    mcpIneTimeoutMs: parseBoundedInt(env['MCP_INE_TIMEOUT_MS'], 22_000, 500, 60_000),
    mcpRateLimitMax: parseBoundedInt(env['MCP_RATE_LIMIT_MAX'], 60, 1, 1_000),
    mcpIneRateLimitMax: parseBoundedInt(env['MCP_INE_RATE_LIMIT_MAX'], 12, 1, 200),
    mcpExplorerRateLimitMax: parseBoundedInt(env['MCP_EXPLORER_RATE_LIMIT_MAX'], 15, 1, 200),
    mcpRateLimitWindowMs: parseBoundedInt(env['MCP_RATE_LIMIT_WINDOW_MS'], 60_000, 1_000, 3_600_000),
    mcpSocrataBaseUrl: parseUrl(
      env['MCP_SOCRATA_BASE_URL'],
      'https://analisi.transparenciacatalunya.cat'
    )
  };
}
