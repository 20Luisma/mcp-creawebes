import { DEFAULT_MAX_RESPONSE_BYTES } from './nodeHttpRequest.js';

export interface McpRequestContext {
  readonly clientIp?: string;
}

/** Builds reverse-proxy forwarding headers so loopback upstreams rate-limit per end-user IP. */
export function buildForwardHeaders(context?: McpRequestContext): Record<string, string> {
  const ip = context?.clientIp?.trim();
  if (!ip || ip === 'unknown') return {};
  return { 'X-Real-IP': ip, 'X-Forwarded-For': ip };
}

/** Reads a Fetch `Response` body as UTF-8 while enforcing an upper byte limit. */
export async function readBoundedText(
  response: Response,
  maxBytes = DEFAULT_MAX_RESPONSE_BYTES
): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error('response_too_large');
    return text;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new Error('response_too_large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}
