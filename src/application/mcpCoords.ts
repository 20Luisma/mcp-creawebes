import type { McpToolResult } from '../domain/mcpTypes.js';

export interface Coords {
  readonly lat: number;
  readonly lng: number;
}

export interface HealthTerritoryInfo {
  readonly isBarcelonaCity: boolean;
  readonly municipality?: string;
}

const BCN_LAT_MIN = 41.315;
const BCN_LAT_MAX = 41.475;
const BCN_LNG_MIN = 2.05;
const BCN_LNG_MAX = 2.235;

export function normalizePlaceName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function isBarcelonaName(raw: string): boolean {
  const norm = normalizePlaceName(raw);
  return norm === 'barcelona' || norm === '08019';
}

export function isInsideBarcelona(coords: Coords): boolean {
  return (
    coords.lat >= BCN_LAT_MIN &&
    coords.lat <= BCN_LAT_MAX &&
    coords.lng >= BCN_LNG_MIN &&
    coords.lng <= BCN_LNG_MAX
  );
}

export function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function readInitialCoords(args: Record<string, unknown>): Coords | null {
  const lat = asFiniteNumber(args['lat']);
  const lng = asFiniteNumber(args['lng']);
  return lat !== null && lng !== null ? { lat, lng } : null;
}

function findCoordsInArray(items: readonly unknown[], depth: number): Coords | null {
  for (const item of items) {
    const found = findCoordsDeep(item, depth + 1);
    if (found) return found;
  }
  return null;
}

function findCoordsDeep(input: unknown, depth = 0): Coords | null {
  if (depth > 4 || typeof input !== 'object' || input === null) return null;
  if (Array.isArray(input)) return findCoordsInArray(input, depth);
  const rec = input as Record<string, unknown>;
  const lat = asFiniteNumber(rec['lat'] ?? rec['latitude']);
  const lng = asFiniteNumber(rec['lng'] ?? rec['lon'] ?? rec['longitude']);
  if (lat !== null && lng !== null) return { lat, lng };
  return findCoordsInArray(Object.values(rec), depth);
}

function parseResultPayload(result: McpToolResult): Record<string, unknown> | null {
  if (result.structuredContent) {
    return result.structuredContent as Record<string, unknown>;
  }
  const text = result.content[0]?.text;
  const jsonStart = text ? text.indexOf('{') : -1;
  if (!text || jsonStart < 0) return null;
  try {
    const parsed = JSON.parse(text.slice(jsonStart)) as unknown;
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function extractCoordsFromResult(result: McpToolResult): Coords | null {
  const payload = parseResultPayload(result);
  return payload ? findCoordsDeep(payload) : null;
}

function extractAbsPrefix(absName: string): string | undefined {
  const parts = absName.split(/\s+[—–-]\s+/);
  const prefix = parts[0]?.trim();
  return prefix && prefix.length >= 2 ? prefix : undefined;
}

/** Extracts the verified municipality/city from a `get_health_radiografia` ABS record. */
export function extractHealthTerritory(result: McpToolResult): HealthTerritoryInfo {
  if (result.isError) return { isBarcelonaCity: false };
  const payload = parseResultPayload(result);
  if (!payload) return { isBarcelonaCity: false };

  const absRaw = payload['abs'];
  if (typeof absRaw === 'string') {
    const norm = normalizePlaceName(absRaw);
    if (norm.includes('barcelona') || norm.includes('eixample')) {
      return { isBarcelonaCity: true, municipality: 'Barcelona' };
    }
    const prefix = extractAbsPrefix(absRaw);
    return prefix ? { isBarcelonaCity: false, municipality: prefix } : { isBarcelonaCity: false };
  }

  if (typeof absRaw !== 'object' || absRaw === null) {
    return { isBarcelonaCity: false };
  }

  const abs = absRaw as Record<string, unknown>;
  const regionName = typeof abs['healthRegionName'] === 'string' ? abs['healthRegionName'] : '';
  const absName = typeof abs['name'] === 'string' ? abs['name'] : '';

  if (normalizePlaceName(regionName) === 'barcelona ciutat') {
    return { isBarcelonaCity: true, municipality: 'Barcelona' };
  }

  const prefix = extractAbsPrefix(absName);
  if (!prefix) return { isBarcelonaCity: false };
  if (normalizePlaceName(prefix) === 'barcelona') {
    return { isBarcelonaCity: true, municipality: 'Barcelona' };
  }
  return { isBarcelonaCity: false, municipality: prefix };
}
