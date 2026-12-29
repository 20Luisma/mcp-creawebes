import type { IncomingMessage } from 'node:http';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { extractCoordsFromResult, extractHealthTerritory, readInitialCoords } from '../../src/application/mcpCoords.js';
import { CURATED_SERIES } from '../../src/domain/curatedSeries.js';
import { ALLOWED_FEEDBACK_APPS, ALLOWED_FEEDBACK_TYPES, validateFeedbackPayload } from '../../src/domain/feedback.js';
import { buildSafeSoqlQuery } from '../../src/domain/soqlBuilder.js';
import {
  extractTerritorios,
  normalizeUpstreamToolResult,
  parseSseOrJson,
  resolveTerritorioMatch
} from '../../src/infrastructure/mcpUpstreamParsing.js';
import { resolveClientIp } from '../../src/interfaces/http/clientIp.js';

const FUZZ_PARAMS = { seed: 20261229, numRuns: 150 } as const;
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function fakeReq(headers: Record<string, string | string[] | undefined>, remoteAddress?: string): IncomingMessage {
  return {
    headers,
    socket: remoteAddress === undefined ? {} : { remoteAddress }
  } as unknown as IncomingMessage;
}

describe('Property-based security fuzzing (unit)', () => {
  it('resolveClientIp never throws and honors X-Real-IP / last XFF hop', () => {
    const headerValArb = fc.oneof(
      fc.constant(undefined),
      fc.string({ maxLength: 120 }),
      fc.array(fc.string({ maxLength: 40 }), { maxLength: 5 })
    );

    fc.assert(
      fc.property(headerValArb, headerValArb, fc.option(fc.string({ maxLength: 40 }), { nil: undefined }), fc.boolean(), (realIp, xff, remote, trust) => {
        const ip = resolveClientIp(fakeReq({ 'x-real-ip': realIp, 'x-forwarded-for': xff }, remote), trust);
        expect(typeof ip).toBe('string');
        if (!trust) {
          expect(ip).toBe(remote ?? 'unknown');
        }
      }),
      FUZZ_PARAMS
    );

    const tokenArb = fc.stringMatching(/^[a-zA-Z0-9.:_-]{1,32}$/);
    fc.assert(
      fc.property(tokenArb, fc.string({ maxLength: 40 }), (realIp, spoofed) => {
        expect(resolveClientIp(fakeReq({ 'x-real-ip': `  ${realIp}  `, 'x-forwarded-for': spoofed }, '127.0.0.1'), true)).toBe(realIp);
      }),
      FUZZ_PARAMS
    );

    fc.assert(
      fc.property(fc.array(tokenArb, { minLength: 1, maxLength: 6 }), tokenArb, (spoofedHops, lastHop) => {
        const xff = [...spoofedHops, ` ${lastHop} `].join(', ');
        expect(resolveClientIp(fakeReq({ 'x-forwarded-for': xff }, '127.0.0.1'), true)).toBe(lastHop);
      }),
      FUZZ_PARAMS
    );
  });

  it('validateFeedbackPayload never throws and enforces invariants on accepted payloads', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const result = validateFeedbackPayload(raw);
        expect(typeof result.ok).toBe('boolean');
        if (result.ok && !result.honeypot) {
          expect(ALLOWED_FEEDBACK_APPS.has(result.data.app)).toBe(true);
          expect(ALLOWED_FEEDBACK_TYPES.has(result.data.type)).toBe(true);
          expect(['ca', 'es', 'en']).toContain(result.data.lang);
          expect(result.data.message.length).toBeGreaterThanOrEqual(10);
          expect(result.data.message.length).toBeLessThanOrEqual(600);
          expect(CONTROL_CHARS_REGEX.test(result.data.message)).toBe(false);
          if (result.data.pageUrl !== '') {
            expect(result.data.pageUrl.startsWith('http://') || result.data.pageUrl.startsWith('https://')).toBe(true);
          }
        }
      }),
      FUZZ_PARAMS
    );
  });

  it('buildSafeSoqlQuery enforces allowlist, limit bounds, and escapes hostile quotes', () => {
    const series = CURATED_SERIES[0]!;
    const allowedCols = new Set(series.columns.map((c) => c.name));
    const textCol = series.columns.find((c) => c.type === 'text')!;

    fc.assert(
      fc.property(
        fc.record({
          columnas: fc.anything(),
          agrupar_por: fc.anything(),
          metricas: fc.anything(),
          filtros: fc.anything(),
          ordenar_por: fc.anything(),
          direccion: fc.anything(),
          limit: fc.anything()
        }),
        (args) => {
          const res = buildSafeSoqlQuery(series, args);
          if (res.ok) {
            expect(res.query.limit).toBeGreaterThanOrEqual(1);
            expect(res.query.limit).toBeLessThanOrEqual(50);
            for (const expr of res.query.select.split(',').map((s) => s.trim())) {
              const isCol = allowedCols.has(expr);
              const isAgg = /^(count|sum|avg|min|max)\((\*|[a-z0-9_]+)\)\s+as\s+[a-z][a-z0-9_]{0,31}$/i.test(expr);
              expect(isCol || isAgg).toBe(true);
            }
          }
        }
      ),
      FUZZ_PARAMS
    );

    const hostileTextArb = fc.string({ minLength: 1, maxLength: 60 }).map((s) => `${s}'; DROP TABLE x; -- %_\\`);
    fc.assert(
      fc.property(hostileTextArb, fc.constantFrom('eq', 'contains'), (value, operator) => {
        const res = buildSafeSoqlQuery(series, {
          filtros: [{ campo: textCol.name, operador: operator, valor: value }]
        });
        if (res.ok && res.query.where) {
          const firstQuote = res.query.where.indexOf("'");
          const lastQuote = res.query.where.lastIndexOf("'");
          expect(firstQuote).toBeGreaterThanOrEqual(0);
          expect(lastQuote).toBeGreaterThan(firstQuote);
          const inner = res.query.where.slice(firstQuote + 1, lastQuote);
          // Every single quote inside the SoQL string literal must be doubled ('')
          expect(inner.replace(/''/g, '')).not.toContain("'");
        }
      }),
      FUZZ_PARAMS
    );
  });

  it('mcpUpstreamParsing handles arbitrary payloads safely without unexpected crashes', () => {
    fc.assert(
      fc.property(fc.anything(), fc.constantFrom('vivienda', 'salut', 'escola') as fc.Arbitrary<'vivienda' | 'salut' | 'escola'>, (payload, backend) => {
        const normalized = normalizeUpstreamToolResult(payload, backend);
        expect(normalized.content.length).toBeGreaterThanOrEqual(1);
        for (const entry of normalized.content) {
          expect(entry.type).toBe('text');
          expect(typeof entry.text).toBe('string');
        }

        const territorios = extractTerritorios(payload);
        for (const item of territorios) {
          expect(typeof item.codigoIne).toBe('string');
          expect(typeof item.municipio).toBe('string');
        }

        const match = resolveTerritorioMatch(territorios, 'Barcelona');
        expect(['found', 'not_found', 'ambiguous']).toContain(match.kind);
      }),
      FUZZ_PARAMS
    );

    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), fc.constantFrom('application/json', 'text/event-stream', ''), (raw, ct) => {
        try {
          parseSseOrJson(raw, ct);
        } catch (err) {
          expect(err).toBeInstanceOf(Error);
        }
      }),
      FUZZ_PARAMS
    );
  });

  it('mcpCoords rejects non-finite coordinates and never infers Barcelona from ABS names', () => {
    fc.assert(
      fc.property(fc.anything(), (val) => {
        const res = readInitialCoords({ lat: val, lng: val });
        if (res !== null) {
          expect(Number.isFinite(res.lat)).toBe(true);
          expect(Number.isFinite(res.lng)).toBe(true);
        }
      }),
      FUZZ_PARAMS
    );

    expect(readInitialCoords({ lat: Number.NaN, lng: 2.1 })).toBeNull();
    expect(readInitialCoords({ lat: Number.POSITIVE_INFINITY, lng: 2.1 })).toBeNull();
    expect(readInitialCoords({ lat: 41.3, lng: Number.NEGATIVE_INFINITY })).toBeNull();

    fc.assert(
      fc.property(
        fc.string({ maxLength: 40 }),
        fc.string({ maxLength: 40 }).filter((s) => s.trim().toLowerCase() !== 'barcelona ciutat'),
        (absSuffix, region) => {
          const info = extractHealthTerritory({
            content: [{ type: 'text', text: 'ok' }],
            structuredContent: {
              abs: {
                name: `Barcelona Eixample ${absSuffix}`,
                healthRegionName: region
              }
            },
            isError: false
          });
          expect(info.isBarcelonaCity).toBe(false);
        }
      ),
      FUZZ_PARAMS
    );

    fc.assert(
      fc.property(fc.jsonValue(), (nested) => {
        const coords = extractCoordsFromResult({
          content: [{ type: 'text', text: typeof nested === 'string' ? nested : '' }],
          ...(typeof nested === 'object' && nested !== null && !Array.isArray(nested)
            ? { structuredContent: nested as Record<string, unknown> }
            : {}),
          isError: false
        });
        if (coords !== null) {
          expect(Number.isFinite(coords.lat)).toBe(true);
          expect(Number.isFinite(coords.lng)).toBe(true);
        }
      }),
      FUZZ_PARAMS
    );
  });
});
