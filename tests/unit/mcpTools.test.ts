import { describe, expect, it } from 'vitest';
import {
  INE_SENSITIVE_TOOLS,
  MCP_TOOL_ROUTES,
  MCP_TOOLS,
  validateToolArguments
} from '../../src/domain/mcpTools.js';

describe('MCP_TOOLS definition and validation', () => {
  it('defines 17 unique read-only tools routed across the 4 services, composite, and explorer', () => {
    expect(MCP_TOOLS).toHaveLength(17);
    const names = MCP_TOOLS.map((tool) => tool.name);
    expect(new Set(names).size).toBe(17);

    for (const tool of MCP_TOOLS) {
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.destructiveHint).toBe(false);
      expect(MCP_TOOL_ROUTES[tool.name]).toBeDefined();
    }

    expect(INE_SENSITIVE_TOOLS.has('obtener_ficha_ine_municipio')).toBe(true);
    expect(INE_SENSITIVE_TOOLS.has('analizar_zona_catalunya')).toBe(true);
    expect(INE_SENSITIVE_TOOLS.has('list_locations')).toBe(false);
  });

  it('validates required keys, types, ranges, enums, and additionalProperties', () => {
    expect(validateToolArguments('unknown_tool', {}).ok).toBe(false);
    expect(validateToolArguments('list_locations', ['bad']).ok).toBe(false);
    expect(validateToolArguments('list_locations', undefined).ok).toBe(true);
    expect(validateToolArguments('list_locations', { extra: 1 }).ok).toBe(false);

    expect(validateToolArguments('analizar_coordenadas_barcelona', { lat: 41.39 }).ok).toBe(false);
    expect(validateToolArguments('analizar_coordenadas_barcelona', { lat: 40.0, lng: 2.16 }).ok).toBe(false);
    expect(validateToolArguments('analizar_coordenadas_barcelona', { lat: 41.39, lng: 2.9 }).ok).toBe(false);
    expect(validateToolArguments('analizar_coordenadas_barcelona', { lat: '41.39', lng: 2.16 }).ok).toBe(false);
    expect(validateToolArguments('analizar_coordenadas_barcelona', { lat: 41.39, lng: 2.16 }).ok).toBe(true);

    expect(validateToolArguments('search_catalunya_health_location', { query: 'B', limit: 5 }).ok).toBe(false);
    expect(validateToolArguments('search_catalunya_health_location', { query: 'Barcelona', limit: 2.5 }).ok).toBe(false);
    expect(validateToolArguments('search_catalunya_health_location', { query: 'x'.repeat(121) }).ok).toBe(false);

    expect(validateToolArguments('search_centres', { naturalesa: 'concertat' }).ok).toBe(false);
    expect(validateToolArguments('search_centres', { onlyWithOffer: 'yes' }).ok).toBe(false);
    expect(validateToolArguments('search_centres', { naturalesa: 'public', onlyWithOffer: true }).ok).toBe(true);

    expect(validateToolArguments('buscar_municipios_ine', { q: 'Bar', limit: 50 }).ok).toBe(true);
    expect(validateToolArguments('buscar_municipios_ine', { q: 123 }).ok).toBe(false);

    expect(validateToolArguments('listar_series_catalunya', { ambito: 'salut' }).ok).toBe(true);
    expect(validateToolArguments('listar_series_catalunya', { ambito: 'otros' }).ok).toBe(false);
    expect(
      validateToolArguments('consultar_serie_catalunya', {
        serie_id: 'incasol_lloguer_municipis',
        columnas: ['nom_territori'],
        limit: 10
      }).ok
    ).toBe(true);
    expect(
      validateToolArguments('consultar_serie_catalunya', {
        serie_id: 'incasol_lloguer_municipis',
        columnas: 'not-array'
      }).ok
    ).toBe(false);
  });
});
