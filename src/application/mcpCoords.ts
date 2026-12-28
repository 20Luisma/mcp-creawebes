import type { McpToolResult } from '../domain/mcpTypes.js';

export interface Coords {
  readonly lat: number;
  readonly lng: number;
}

const BCN_LAT_MIN = 41.315;
const BCN_LAT_MAX = 41.475;
const BCN_LNG_MIN = 2.05;
const BCN_LNG_MAX = 2.235;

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

export function extractCoordsFromResult(result: McpToolResult): Coords | null {
  if (result.structuredContent) {
    const found = findCoordsDeep(result.structuredContent);
    if (found) return found;
  }
  const text = result.content[0]?.text;
  const jsonStart = text ? text.indexOf('{') : -1;
  if (!text || jsonStart < 0) return null;
  try {
    return findCoordsDeep(JSON.parse(text.slice(jsonStart)));
  } catch {
    return null;
  }
}
