import http from 'node:http';
import https from 'node:https';

export const DEFAULT_MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

export interface NodeHttpResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly contentType: string;
  readonly text: string;
}

function buildRequestHeaders(
  bodyLength: number,
  extraHeaders?: Readonly<Record<string, string>>
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      const lower = key.toLowerCase();
      if (lower === 'content-type' || lower === 'accept' || lower === 'content-length') continue;
      if (value.trim().length > 0) headers[key] = value.trim();
    }
  }
  headers['Content-Type'] = 'application/json';
  headers['Accept'] = 'application/json, text/event-stream';
  headers['Content-Length'] = String(bodyLength);
  return headers;
}

/**
 * Executes a JSON POST request using native node:http/node:https so local
 * loopback ports on the WHATWG Fetch bad-port list (such as 4190) remain reachable.
 * Enforces both total elapsed timeout and maximum response byte size.
 */
export function postJsonViaNodeHttp(
  url: string,
  body: string,
  timeoutMs: number,
  extraHeaders?: Readonly<Record<string, string>>,
  maxBytes = DEFAULT_MAX_RESPONSE_BYTES
): Promise<NodeHttpResponse> {
  return new Promise((resolve, reject) => {
    let target: URL;
    try {
      target = new URL(url);
    } catch (err: unknown) {
      reject(err instanceof Error ? err : new Error('invalid_url'));
      return;
    }

    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      reject(new Error(`unsupported_protocol:${target.protocol}`));
      return;
    }

    const transport = target.protocol === 'https:' ? https : http;
    let settled = false;
    let activeRes: http.IncomingMessage | null = null;
    let req: http.ClientRequest | null = null;

    const totalTimer = setTimeout(() => {
      const timeoutErr = new Error('timeout');
      timeoutErr.name = 'TimeoutError';
      fail(timeoutErr);
      activeRes?.destroy(timeoutErr);
      req?.destroy(timeoutErr);
    }, timeoutMs);

    const finish = (response: NodeHttpResponse): void => {
      if (settled) return;
      settled = true;
      clearTimeout(totalTimer);
      resolve(response);
    };

    const fail = (err: Error): void => {
      if (settled) return;
      settled = true;
      clearTimeout(totalTimer);
      reject(err);
    };

    const bodyBuffer = Buffer.from(body, 'utf8');
    req = transport.request(
      target,
      {
        method: 'POST',
        headers: buildRequestHeaders(bodyBuffer.length, extraHeaders)
      },
      (res) => {
        activeRes = res;
        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on('data', (chunk: Buffer | string) => {
          if (settled) return;
          const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
          totalBytes += buf.length;
          if (totalBytes > maxBytes) {
            const sizeErr = new Error('response_too_large');
            fail(sizeErr);
            res.destroy(sizeErr);
            req?.destroy(sizeErr);
            return;
          }
          chunks.push(buf);
        });
        res.on('end', () => {
          if (settled) return;
          const status = res.statusCode ?? 0;
          const rawHeader = res.headers['content-type'];
          const contentType = Array.isArray(rawHeader) ? rawHeader.join(', ') : (rawHeader ?? '');
          finish({
            ok: status >= 200 && status < 300,
            status,
            contentType,
            text: Buffer.concat(chunks).toString('utf8')
          });
        });
        res.on('error', (err) => fail(err instanceof Error ? err : new Error(String(err))));
      }
    );

    req.on('error', (err) => fail(err instanceof Error ? err : new Error(String(err))));
    req.write(bodyBuffer);
    req.end();
  });
}
