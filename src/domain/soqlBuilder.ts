import type { CuratedSeriesDef, SeriesColumnDef } from './curatedSeries.js';

export type FilterOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains';
export type MetricFn = 'count' | 'sum' | 'avg' | 'min' | 'max';
export type SortDirection = 'asc' | 'desc';

export interface BuiltSoqlQuery {
  readonly select: string;
  readonly where?: string;
  readonly group?: string;
  readonly order?: string;
  readonly limit: number;
}

export type SoqlBuildResult =
  | { readonly ok: true; readonly query: BuiltSoqlQuery }
  | { readonly ok: false; readonly message: string };

const MAX_FILTERS = 6;
const MAX_GROUP_BY = 4;
const MAX_METRICS = 5;
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 25;
const MAX_FILTER_STR_LEN = 120;
const ALIAS_REGEX = /^[a-z][a-z0-9_]{0,31}$/;

const COMPARISON_SQL: Readonly<Record<Exclude<FilterOperator, 'contains'>, string>> = {
  eq: '=',
  neq: '!=',
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<='
};

const METRIC_FNS: ReadonlySet<string> = new Set(['count', 'sum', 'avg', 'min', 'max']);

function escapeSoqlString(raw: string): string {
  return raw.replace(/'/g, "''");
}

function escapeSoqlLike(raw: string): string {
  return raw.toLowerCase().replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_').replace(/'/g, "''");
}

function buildColumnMap(series: CuratedSeriesDef): Map<string, SeriesColumnDef> {
  return new Map(series.columns.map((col) => [col.name, col]));
}

function isStringArray(raw: unknown): raw is string[] {
  return Array.isArray(raw) && raw.every((item) => typeof item === 'string');
}

function compileSingleFilter(
  entry: unknown,
  colMap: Map<string, SeriesColumnDef>
): { ok: true; clause: string } | { ok: false; message: string } {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    return { ok: false, message: 'Cada filtro debe ser un objeto { campo, operador, valor }.' };
  }
  const rec = entry as Record<string, unknown>;
  const campo = rec['campo'];
  const operador = rec['operador'];
  const valor = rec['valor'];

  if (typeof campo !== 'string' || !colMap.has(campo)) {
    return { ok: false, message: `Columna de filtro no permitida: ${String(campo ?? '')}.` };
  }
  const col = colMap.get(campo)!;

  if (operador === 'contains') {
    if (col.type !== 'text' || typeof valor !== 'string' || valor.length === 0 || valor.length > MAX_FILTER_STR_LEN) {
      return { ok: false, message: `Operador "contains" exige columna de texto y valor válido en "${campo}".` };
    }
    return { ok: true, clause: `lower(${campo}) like '%${escapeSoqlLike(valor)}%'` };
  }

  if (typeof operador !== 'string' || !(operador in COMPARISON_SQL)) {
    return { ok: false, message: `Operador no permitido: ${String(operador ?? '')}.` };
  }
  const sqlOp = COMPARISON_SQL[operador as Exclude<FilterOperator, 'contains'>];

  if (col.type === 'number') {
    if (typeof valor !== 'number' || !Number.isFinite(valor)) {
      return { ok: false, message: `El valor del filtro "${campo}" debe ser numérico.` };
    }
    return { ok: true, clause: `${campo} ${sqlOp} ${valor}` };
  }

  if (typeof valor !== 'string' || valor.length === 0 || valor.length > MAX_FILTER_STR_LEN) {
    return { ok: false, message: `El valor del filtro "${campo}" debe ser texto (1–${MAX_FILTER_STR_LEN}).` };
  }
  return { ok: true, clause: `${campo} ${sqlOp} '${escapeSoqlString(valor)}'` };
}

function compileFilters(
  raw: unknown,
  colMap: Map<string, SeriesColumnDef>
): { ok: true; where?: string } | { ok: false; message: string } {
  if (raw === undefined) return { ok: true };
  if (!Array.isArray(raw)) return { ok: false, message: '"filtros" debe ser un array.' };
  if (raw.length > MAX_FILTERS) return { ok: false, message: `Máximo ${MAX_FILTERS} filtros por consulta.` };
  if (raw.length === 0) return { ok: true };

  const clauses: string[] = [];
  for (const item of raw) {
    const res = compileSingleFilter(item, colMap);
    if (!res.ok) return res;
    clauses.push(res.clause);
  }
  return { ok: true, where: clauses.join(' AND ') };
}

function compileMetrics(
  raw: unknown,
  colMap: Map<string, SeriesColumnDef>
): { ok: true; exprs: string[]; aliases: string[] } | { ok: false; message: string } {
  if (raw === undefined) return { ok: true, exprs: [], aliases: [] };
  if (!Array.isArray(raw)) return { ok: false, message: '"metricas" debe ser un array.' };
  if (raw.length > MAX_METRICS) return { ok: false, message: `Máximo ${MAX_METRICS} métricas por consulta.` };

  const exprs: string[] = [];
  const aliases: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      return { ok: false, message: 'Cada métrica debe ser un objeto { fn, campo, alias }.' };
    }
    const rec = item as Record<string, unknown>;
    const fn = rec['fn'];
    const campo = rec['campo'];
    const alias = rec['alias'];
    if (typeof fn !== 'string' || !METRIC_FNS.has(fn)) {
      return { ok: false, message: `Función de agregación no permitida: ${String(fn ?? '')}.` };
    }
    if (typeof alias !== 'string' || !ALIAS_REGEX.test(alias)) {
      return { ok: false, message: `Alias inválido: "${String(alias ?? '')}". Use snake_case ASCII.` };
    }
    if (typeof campo !== 'string' || !colMap.has(campo)) {
      return { ok: false, message: `Columna no permitida en métrica: ${String(campo ?? '')}.` };
    }
    const col = colMap.get(campo)!;
    if (fn !== 'count' && col.type !== 'number') {
      return { ok: false, message: `La función "${fn}" requiere una columna numérica ("${campo}").` };
    }
    exprs.push(`${fn}(${campo}) as ${alias}`);
    aliases.push(alias);
  }
  return { ok: true, exprs, aliases };
}

function validateColumnList(
  raw: unknown,
  label: string,
  colMap: Map<string, SeriesColumnDef>,
  maxItems?: number
): { ok: true; cols: string[] } | { ok: false; message: string } {
  if (raw === undefined) return { ok: true, cols: [] };
  if (!isStringArray(raw)) return { ok: false, message: `"${label}" debe ser un array de nombres de columna.` };
  if (maxItems !== undefined && raw.length > maxItems) {
    return { ok: false, message: `Máximo ${maxItems} columnas en "${label}".` };
  }
  for (const name of raw) {
    if (!colMap.has(name)) return { ok: false, message: `Columna no permitida en "${label}": ${name}.` };
  }
  return { ok: true, cols: raw };
}

function resolveLimit(raw: unknown): { ok: true; limit: number } | { ok: false; message: string } {
  if (raw === undefined) return { ok: true, limit: DEFAULT_LIMIT };
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1 || raw > MAX_LIMIT) {
    return { ok: false, message: `El parámetro "limit" debe ser un entero entre 1 y ${MAX_LIMIT}.` };
  }
  return { ok: true, limit: raw };
}

/** Builds a strictly allowlisted SoQL query without accepting raw SQL/SoQL fragments. */
export function buildSafeSoqlQuery(series: CuratedSeriesDef, args: Record<string, unknown>): SoqlBuildResult {
  const colMap = buildColumnMap(series);
  const colsRes = validateColumnList(args['columnas'], 'columnas', colMap);
  if (!colsRes.ok) return colsRes;

  const groupRes = validateColumnList(args['agrupar_por'], 'agrupar_por', colMap, MAX_GROUP_BY);
  if (!groupRes.ok) return groupRes;

  const metricsRes = compileMetrics(args['metricas'], colMap);
  if (!metricsRes.ok) return metricsRes;

  const filtersRes = compileFilters(args['filtros'], colMap);
  if (!filtersRes.ok) return filtersRes;

  const limitRes = resolveLimit(args['limit']);
  if (!limitRes.ok) return limitRes;

  const isAggregated = groupRes.cols.length > 0 || metricsRes.exprs.length > 0;
  let selectParts: string[];
  if (isAggregated) {
    const invalidSelect = colsRes.cols.find((name) => !groupRes.cols.includes(name));
    if (invalidSelect) {
      return { ok: false, message: `En consultas agregadas "${invalidSelect}" debe estar en "agrupar_por".` };
    }
    const baseDims = colsRes.cols.length > 0 ? colsRes.cols : groupRes.cols;
    selectParts = [...baseDims, ...metricsRes.exprs];
  } else {
    selectParts = colsRes.cols.length > 0 ? colsRes.cols : [...series.defaultColumns];
  }

  let orderClause: string | undefined;
  const orderCol = args['ordenar_por'];
  if (orderCol !== undefined) {
    const validSort = typeof orderCol === 'string' && (colMap.has(orderCol) || metricsRes.aliases.includes(orderCol));
    if (!validSort) {
      return { ok: false, message: `Columna o alias de ordenación no permitido: ${String(orderCol)}.` };
    }
    const rawDir = args['direccion'];
    const dir: SortDirection = rawDir === 'asc' ? 'asc' : 'desc';
    orderClause = `${orderCol} ${dir.toUpperCase()}`;
  }

  return {
    ok: true,
    query: {
      select: selectParts.join(', '),
      ...(filtersRes.where ? { where: filtersRes.where } : {}),
      ...(groupRes.cols.length > 0 ? { group: groupRes.cols.join(', ') } : {}),
      ...(orderClause ? { order: orderClause } : {}),
      limit: limitRes.limit
    }
  };
}
