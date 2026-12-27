export const ALLOWED_FEEDBACK_APPS = new Set<string>([
  'escola',
  'salut',
  'vivienda',
  'pulso',
  'mcp-hub'
]);

export const ALLOWED_FEEDBACK_TYPES = new Set<string>([
  'sugerencia',
  'error-datos',
  'bug-ui'
]);

export type FeedbackApp = 'escola' | 'salut' | 'vivienda' | 'pulso' | 'mcp-hub';
export type FeedbackType = 'sugerencia' | 'error-datos' | 'bug-ui';
export type FeedbackLang = 'ca' | 'es' | 'en';

export interface ValidatedFeedback {
  readonly app: FeedbackApp;
  readonly type: FeedbackType;
  readonly message: string;
  readonly pageUrl: string;
  readonly lang: FeedbackLang;
}

export type FeedbackValidationResult =
  | { readonly ok: true; readonly honeypot: true }
  | { readonly ok: true; readonly honeypot: false; readonly data: ValidatedFeedback }
  | { readonly ok: false; readonly field: string; readonly error: string };

const MIN_MESSAGE_LEN = 10;
const MAX_MESSAGE_LEN = 600;
const MAX_URL_LEN = 300;
const ALLOWED_LANGS = new Set<string>(['ca', 'es', 'en']);

function sanitizeMessage(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

function sanitizePageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_URL_LEN) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

/** Validates an anonymous feedback payload without collecting personal data. */
export function validateFeedbackPayload(raw: unknown): FeedbackValidationResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, field: 'body', error: 'expected_json_object' };
  }

  const record = raw as Record<string, unknown>;
  const honeypot = record['website'];
  if (typeof honeypot === 'string' && honeypot.trim().length > 0) {
    return { ok: true, honeypot: true };
  }

  const appRaw = typeof record['app'] === 'string' ? record['app'].trim().toLowerCase() : '';
  if (!ALLOWED_FEEDBACK_APPS.has(appRaw)) {
    return { ok: false, field: 'app', error: 'invalid_app' };
  }

  const typeRaw = typeof record['type'] === 'string' ? record['type'].trim().toLowerCase() : '';
  if (!ALLOWED_FEEDBACK_TYPES.has(typeRaw)) {
    return { ok: false, field: 'type', error: 'invalid_type' };
  }

  const msgRaw = typeof record['message'] === 'string' ? sanitizeMessage(record['message']) : '';
  if (msgRaw.length < MIN_MESSAGE_LEN || msgRaw.length > MAX_MESSAGE_LEN) {
    return { ok: false, field: 'message', error: 'message_length_10_600' };
  }

  const langRaw = typeof record['lang'] === 'string' ? record['lang'].trim().toLowerCase() : 'es';
  const lang: FeedbackLang = ALLOWED_LANGS.has(langRaw) ? (langRaw as FeedbackLang) : 'es';
  const pageUrl = sanitizePageUrl(record['pageUrl']);

  return {
    ok: true,
    honeypot: false,
    data: {
      app: appRaw as FeedbackApp,
      type: typeRaw as FeedbackType,
      message: msgRaw,
      pageUrl,
      lang
    }
  };
}

/** Builds a private triage issue payload in neutral Spanish for `creawebes-feedback`. */
export function buildPrivateIssuePayload(
  feedback: ValidatedFeedback,
  id: string,
  timestampIso = new Date().toISOString()
): { title: string; body: string; labels: string[] } {
  const firstLine = feedback.message.split('\n')[0] ?? feedback.message;
  const rawTitle = `[${feedback.app}/${feedback.type}] ${firstLine.replace(/\s+/g, ' ').trim()}`;
  const title = rawTitle.length > 110 ? `${rawTitle.slice(0, 107)}...` : rawTitle;
  const urlLine = feedback.pageUrl || 'No especificada';

  const body = [
    '> Reporte anónimo recibido desde el buzón de triaje. Verificar antes de trasladar a un repositorio público.',
    '',
    `- **ID:** \`${id}\``,
    `- **Fecha (UTC):** ${timestampIso}`,
    `- **Aplicación:** \`${feedback.app}\``,
    `- **Tipo:** \`${feedback.type}\``,
    `- **Idioma UI:** \`${feedback.lang}\``,
    `- **URL:** ${urlLine}`,
    '',
    '### Mensaje',
    '',
    feedback.message
  ].join('\n');

  return {
    title,
    body,
    labels: ['triage', feedback.app, feedback.type]
  };
}
