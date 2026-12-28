import { randomBytes } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { buildPrivateIssuePayload, type ValidatedFeedback } from '../domain/feedback.js';
import type { ErrorLogger } from './logger.js';

export interface FeedbackStoreOptions {
  readonly offlineFixtures: boolean;
  readonly logPath: string;
  readonly githubRepo: string;
  readonly githubToken: string;
  readonly logger: ErrorLogger;
  readonly fetchImpl?: typeof fetch;
}

export interface FeedbackSubmitResult {
  readonly id: string;
  readonly delivered: 'fixtures' | 'github' | 'local_queue' | 'failed';
  readonly issueNumber?: number;
}

const GITHUB_TIMEOUT_MS = 6_000;

function generateFeedbackId(): string {
  return `fb-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
}

async function appendLocalQueue(
  logPath: string,
  entry: Record<string, unknown>,
  logger: ErrorLogger
): Promise<boolean> {
  try {
    await mkdir(path.dirname(logPath), { recursive: true, mode: 0o700 });
    await appendFile(logPath, `${JSON.stringify(entry)}\n`, { mode: 0o600 });
    return true;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error('feedback_local_write_failed', { error: message });
    return false;
  }
}

/**
 * Persists anonymous feedback durably to the local private inbox and, when
 * `githubToken` is configured, opens a triage issue in the private repo.
 * Returns `delivered: 'failed'` when neither local disk nor GitHub accepted it.
 */
export async function submitFeedback(
  feedback: ValidatedFeedback,
  options: FeedbackStoreOptions
): Promise<FeedbackSubmitResult> {
  const id = generateFeedbackId();
  if (options.offlineFixtures) {
    return { id, delivered: 'fixtures' };
  }

  const timestamp = new Date().toISOString();
  const localSaved = await appendLocalQueue(
    options.logPath,
    { id, timestamp, ...feedback },
    options.logger
  );

  if (!options.githubToken || !options.githubRepo) {
    return { id, delivered: localSaved ? 'local_queue' : 'failed' };
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const issue = buildPrivateIssuePayload(feedback, id, timestamp);
  try {
    const response = await fetchFn(`https://api.github.com/repos/${options.githubRepo}/issues`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.githubToken}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'mcp-creawebes-feedback/1.0'
      },
      body: JSON.stringify(issue),
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS)
    });

    if (!response.ok) {
      options.logger.warn('feedback_github_failed', { id, status: response.status });
      return { id, delivered: localSaved ? 'local_queue' : 'failed' };
    }

    const created = (await response.json()) as { number?: unknown };
    const issueNumber = typeof created.number === 'number' ? created.number : undefined;
    return issueNumber !== undefined
      ? { id, delivered: 'github', issueNumber }
      : { id, delivered: 'github' };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    options.logger.warn('feedback_github_failed', { id, error: message });
    return { id, delivered: localSaved ? 'local_queue' : 'failed' };
  }
}
