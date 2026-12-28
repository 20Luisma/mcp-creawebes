import { describe, expect, it } from 'vitest';
import { CURATED_SERIES, getCuratedSeries } from '../../src/domain/curatedSeries.js';
import { buildSafeSoqlQuery } from '../../src/domain/soqlBuilder.js';

describe('CURATED_SERIES Zero-PII allowlist', () => {
  it('defines 8 unique verified datasets without exact residential PII columns in ICAEN', () => {
    expect(CURATED_SERIES).toHaveLength(8);
    expect(new Set(CURATED_SERIES.map((s) => s.id)).size).toBe(8);
    expect(new Set(CURATED_SERIES.map((s) => s.datasetId)).size).toBe(8);

    const icaen = getCuratedSeries('icaen_energia_edificis');
    expect(icaen).toBeDefined();
    const icaenCols = new Set(icaen!.columns.map((c) => c.name));
    for (const forbidden of ['adre_a', 'numero', 'escala', 'pis', 'porta', 'referencia_cadastral']) {
      expect(icaenCols.has(forbidden)).toBe(false);
    }

    const post = getCuratedSeries('educacio_preinscripcio_postobligatoria');
    expect(post?.columns.some((c) => c.name === 'assginacions_1a_peticio')).toBe(true);
  });
});

describe('buildSafeSoqlQuery', () => {
  const incasol = getCuratedSeries('incasol_lloguer_municipis')!;
  const sivic = getCuratedSeries('sivic_infeccions')!;

  it('builds safe default projection without SELECT * and bounds limit 1..50', () => {
    const res = buildSafeSoqlQuery(incasol, {});
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.query.select).not.toContain('*');
      expect(res.query.limit).toBe(25);
      expect(res.query.where).toBeUndefined();
    }

    expect(buildSafeSoqlQuery(incasol, { limit: 0 }).ok).toBe(false);
    expect(buildSafeSoqlQuery(incasol, { limit: 51 }).ok).toBe(false);
    expect(buildSafeSoqlQuery(incasol, { limit: 2.5 }).ok).toBe(false);
  });

  it('compiles escaped filters across text, number, and contains operators', () => {
    const res = buildSafeSoqlQuery(sivic, {
      columnas: ['nom_regio', 'diagnostic', 'casos'],
      filtros: [
        { campo: 'nom_regio', operador: 'eq', valor: "L'Hospitalet" },
        { campo: 'diagnostic', operador: 'contains', valor: '100%_grip' },
        { campo: 'casos', operador: 'gte', valor: 10 }
      ],
      ordenar_por: 'casos',
      direccion: 'asc',
      limit: 10
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.query.where).toContain("nom_regio = 'L''Hospitalet'");
      expect(res.query.where).toContain("lower(diagnostic) like '%100\\%\\_grip%'");
      expect(res.query.where).toContain('casos >= 10');
      expect(res.query.order).toBe('casos ASC');
      expect(res.query.limit).toBe(10);
    }
  });

  it('builds valid aggregated queries and rejects invalid columns, aliases, or non-numeric math', () => {
    const agg = buildSafeSoqlQuery(incasol, {
      agrupar_por: ['nom_territori', 'any'],
      metricas: [
        { fn: 'avg', campo: 'renda', alias: 'renda_mitjana' },
        { fn: 'sum', campo: 'habitatges', alias: 'total_habitatges' },
        { fn: 'count', campo: 'periode', alias: 'n_periodos' }
      ],
      ordenar_por: 'renda_mitjana',
      direccion: 'desc',
      limit: 5
    });
    expect(agg.ok).toBe(true);
    if (agg.ok) {
      expect(agg.query.select).toBe(
        'nom_territori, any, avg(renda) as renda_mitjana, sum(habitatges) as total_habitatges, count(periode) as n_periodos'
      );
      expect(agg.query.group).toBe('nom_territori, any');
      expect(agg.query.order).toBe('renda_mitjana DESC');
    }

    expect(buildSafeSoqlQuery(incasol, { columnas: ['*'] }).ok).toBe(false);
    expect(buildSafeSoqlQuery(incasol, { columnas: ['renda'], agrupar_por: ['any'] }).ok).toBe(false);
    expect(
      buildSafeSoqlQuery(incasol, {
        metricas: [{ fn: 'avg', campo: 'nom_territori', alias: 'bad_avg' }]
      }).ok
    ).toBe(false);
    expect(
      buildSafeSoqlQuery(incasol, {
        metricas: [{ fn: 'count', campo: 'any', alias: 'bad;drop' }]
      }).ok
    ).toBe(false);
    expect(
      buildSafeSoqlQuery(incasol, {
        filtros: [{ campo: 'any', operador: 'like', valor: 2026 }]
      }).ok
    ).toBe(false);
    expect(
      buildSafeSoqlQuery(incasol, {
        filtros: [{ campo: 'any', operador: 'eq', valor: '2026' }]
      }).ok
    ).toBe(false);
    expect(
      buildSafeSoqlQuery(incasol, {
        filtros: [{ campo: 'any', operador: 'contains', valor: '20' }]
      }).ok
    ).toBe(false);
    expect(buildSafeSoqlQuery(incasol, { ordenar_por: 'renda; DROP TABLE x' }).ok).toBe(false);
  });
});
