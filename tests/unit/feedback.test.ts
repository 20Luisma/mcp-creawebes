import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  buildPrivateIssuePayload,
  validateFeedbackPayload
} from '../../src/domain/feedback.js';
import { submitFeedback } from '../../src/infrastructure/feedbackStore.js';
import { ErrorLogger } from '../../src/infrastructure/logger.js';
import { FeedbackRateLimiter } from '../../src/infrastructure/rateLimiter.js';

describe('feedback domain validation', () => {
  it('validates clean feedback and strips control chars', () => {
    const res = validateFeedbackPayload({
      app: 'escola',
      type: 'sugerencia',
      message: '  Falta filtro de 5.º\u0007 de Primaria  ',
      pageUrl: 'https://escola.creawebes.com/?etapa=primaria',
      lang: 'es',
      website: ''
    });
    expect(res).toEqual({
      ok: true,
      honeypot: false,
      data: {
        app: 'escola',
        type: 'sugerencia',
        message: 'Falta filtro de 5.º de Primaria',
        pageUrl: 'https://escola.creawebes.com/?etapa=primaria',
        lang: 'es'
      }
    });
  });

  it('flags honeypot submissions silently and rejects invalid payloads', () => {
    expect(
      validateFeedbackPayload({
        app: 'escola',
        type: 'sugerencia',
        message: 'spam spam spam',
        website: 'https://spam.example'
      })
    ).toEqual({ ok: true, honeypot: true });

    expect(validateFeedbackPayload(null).ok).toBe(false);
    expect(validateFeedbackPayload({ app: 'bad', type: 'sugerencia', message: 'valid message' }).ok).toBe(false);
    expect(validateFeedbackPayload({ app: 'salut', type: 'bad', message: 'valid message' }).ok).toBe(false);
    expect(validateFeedbackPayload({ app: 'salut', type: 'bug-ui', message: 'short' }).ok).toBe(false);
  });

  it('builds private triage issue payloads in neutral Spanish', () => {
    const issue = buildPrivateIssuePayload(
      {
        app: 'vivienda',
        type: 'error-datos',
        message: 'Línea uno muy larga '.repeat(10),
        pageUrl: 'javascript:alert(1)',
        lang: 'ca'
      },
      'fb-test-1',
      '2026-12-27T16:00:00.000Z'
    );
    expect(issue.title.length).toBeLessThanOrEqual(110);
    expect(issue.labels).toEqual(['triage', 'vivienda', 'error-datos']);
    expect(issue.body).toContain('fb-test-1');
    expect(issue.body).toContain('Reporte anónimo');
  });

  it('drops non-http pageUrls', () => {
    const res = validateFeedbackPayload({
      app: 'pulso',
      type: 'bug-ui',
      message: 'Un mensaje de prueba válido',
      pageUrl: 'javascript:alert(1)',
      lang: 'fr'
    });
    expect(res.ok && !res.honeypot && res.data.pageUrl).toBe('');
    expect(res.ok && !res.honeypot && res.data.lang).toBe('es');
  });
});

describe('FeedbackRateLimiter', () => {
  it('enforces max requests per window and resets after expiry', () => {
    let now = 1_000;
    const limiter = new FeedbackRateLimiter(2, 10_000, () => now);
    expect(limiter.check('192.0.2.40').allowed).toBe(true);
    expect(limiter.check('192.0.2.40').allowed).toBe(true);
    const blocked = limiter.check('192.0.2.40');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(10);

    now += 10_001;
    expect(limiter.check('192.0.2.40').allowed).toBe(true);
  });
});

describe('submitFeedback store', () => {
  const sample = {
    app: 'escola' as const,
    type: 'sugerencia' as const,
    message: 'Sería útil añadir un filtro directo por edad.',
    pageUrl: 'https://escola.creawebes.com/',
    lang: 'es' as const
  };

  it('returns fixtures mode without touching disk or network', async () => {
    const logger = new ErrorLogger('/tmp/mcp-creawebes-fb-test', '');
    const res = await submitFeedback(sample, {
      offlineFixtures: true,
      logPath: '/tmp/never-created.jsonl',
      githubRepo: '20Luisma/creawebes-feedback',
      githubToken: 'fake-token',
      logger
    });
    expect(res.delivered).toBe('fixtures');
  });

  it('persists locally when token missing or GitHub fails, and reports github on HTTP 201', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'cw-fb-'));
    const logPath = path.join(tmpDir, 'inbox.jsonl');
    const logger = new ErrorLogger(tmpDir, '');

    try {
      const localOnly = await submitFeedback(sample, {
        offlineFixtures: false,
        logPath,
        githubRepo: '20Luisma/creawebes-feedback',
        githubToken: '',
        logger
      });
      expect(localOnly.delivered).toBe('local_queue');

      const okFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(JSON.stringify({ number: 12 }), { status: 201 }));
      const ghOk = await submitFeedback(sample, {
        offlineFixtures: false,
        logPath,
        githubRepo: '20Luisma/creawebes-feedback',
        githubToken: 'fake-token',
        logger,
        fetchImpl: okFetch
      });
      expect(ghOk.delivered).toBe('github');
      expect(ghOk.issueNumber).toBe(12);

      const failFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response('bad gateway', { status: 502 }));
      const ghFail = await submitFeedback(sample, {
        offlineFixtures: false,
        logPath,
        githubRepo: '20Luisma/creawebes-feedback',
        githubToken: 'fake-token',
        logger,
        fetchImpl: failFetch
      });
      expect(ghFail.delivered).toBe('local_queue');

      const netFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('network down'));
      const ghNetFail = await submitFeedback(sample, {
        offlineFixtures: false,
        logPath,
        githubRepo: '20Luisma/creawebes-feedback',
        githubToken: 'fake-token',
        logger,
        fetchImpl: netFetch
      });
      expect(ghNetFail.delivered).toBe('local_queue');

      const lines = (await readFile(logPath, 'utf8')).trim().split('\n');
      expect(lines).toHaveLength(4);

      const lost = await submitFeedback(sample, {
        offlineFixtures: false,
        logPath: '/dev/null/impossible-dir/inbox.jsonl',
        githubRepo: '20Luisma/creawebes-feedback',
        githubToken: '',
        logger
      });
      expect(lost.delivered).toBe('failed');
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
