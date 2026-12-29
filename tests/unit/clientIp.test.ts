import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { resolveClientIp } from '../../src/interfaces/http/clientIp.js';

function fakeReq(headers: Record<string, string | string[]>, remoteAddress = '127.0.0.1'): IncomingMessage {
  return { headers, socket: { remoteAddress } } as unknown as IncomingMessage;
}

describe('resolveClientIp', () => {
  it('uses socket remoteAddress when trustProxy is disabled', () => {
    const req = fakeReq({ 'x-real-ip': '203.0.113.5', 'x-forwarded-for': '198.51.100.1, 203.0.113.5' });
    expect(resolveClientIp(req, false)).toBe('127.0.0.1');
  });

  it('prefers X-Real-IP over spoofable X-Forwarded-For entries', () => {
    const req = fakeReq({
      'x-real-ip': '203.0.113.9',
      'x-forwarded-for': '192.0.2.10, 192.0.2.20, 203.0.113.9'
    });
    expect(resolveClientIp(req, true)).toBe('203.0.113.9');
  });

  it('uses the last hop of X-Forwarded-For when X-Real-IP is missing', () => {
    const req = fakeReq({ 'x-forwarded-for': '192.0.2.10, 198.51.100.77' });
    expect(resolveClientIp(req, true)).toBe('198.51.100.77');

    const arrReq = fakeReq({ 'x-forwarded-for': ['192.0.2.30', '198.51.100.88'] });
    expect(resolveClientIp(arrReq, true)).toBe('198.51.100.88');
  });

  it('falls back to socket remoteAddress or unknown when proxy headers are absent', () => {
    expect(resolveClientIp(fakeReq({}, '10.0.0.2'), true)).toBe('10.0.0.2');
    const noAddr = { headers: {}, socket: {} } as unknown as IncomingMessage;
    expect(resolveClientIp(noAddr, true)).toBe('unknown');
  });
});
