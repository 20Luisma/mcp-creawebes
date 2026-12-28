import type { IncomingMessage } from 'node:http';

function readHeaderValue(req: IncomingMessage, name: string): string {
  const raw = req.headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Resolves the client IP safely behind a trusted reverse proxy.
 * Prefers `X-Real-IP` (overwritten by Nginx with `$remote_addr`) and falls back
 * to the LAST entry of `X-Forwarded-For` (appended by the trusted proxy),
 * never the first client-spoofable entry.
 */
export function resolveClientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const realIp = readHeaderValue(req, 'x-real-ip');
    if (realIp.length > 0) return realIp;

    const forwarded = req.headers['x-forwarded-for'];
    const rawList = Array.isArray(forwarded) ? forwarded.join(',') : forwarded;
    if (typeof rawList === 'string' && rawList.length > 0) {
      const hops = rawList
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part.length > 0);
      const lastHop = hops[hops.length - 1];
      if (lastHop) return lastHop;
    }
  }
  return req.socket.remoteAddress ?? 'unknown';
}
