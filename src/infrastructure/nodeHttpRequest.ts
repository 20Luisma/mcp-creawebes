import http from 'node:http';
import https from 'node:https';

export interface NodeHttpResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly contentType: string;
  readonly text: string;
}

/**
 * Executes a JSON POST request using native node:http/node:https so local
 * loopback ports on the WHATWG Fetch bad-port list (such as 4190) remain reachable.
 */
export function postJsonViaNodeHttp(
  url: string,
  body: string,
  timeoutMs: number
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
    const req = transport.request(
      target,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'Content-Length': String(Buffer.byteLength(body))
        }
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer | string) => {
          chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
        });
        res.on('end', () => {
          const status = res.statusCode ?? 0;
          const rawHeader = res.headers['content-type'];
          const contentType = Array.isArray(rawHeader) ? rawHeader.join(', ') : (rawHeader ?? '');
          resolve({
            ok: status >= 200 && status < 300,
            status,
            contentType,
            text: Buffer.concat(chunks).toString('utf8')
          });
        });
        res.on('error', reject);
      }
    );

    req.setTimeout(timeoutMs, () => {
      const timeoutErr = new Error('timeout');
      timeoutErr.name = 'TimeoutError';
      req.destroy(timeoutErr);
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}
