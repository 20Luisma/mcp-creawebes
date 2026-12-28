import {
  MCP_ATTRIBUTION_TEXT,
  MCP_DISCLAIMER_TEXT,
  type McpToolResult
} from '../domain/mcpTypes.js';
import {
  asFiniteNumber,
  extractCoordsFromResult,
  extractHealthTerritory,
  isBarcelonaName,
  isInsideBarcelona,
  readInitialCoords,
  type Coords
} from './mcpCoords.js';

export type ToolInvoker = (name: string, args: Record<string, unknown>) => Promise<McpToolResult>;

interface SectionOutcome {
  readonly status: 'ok' | 'error' | 'skipped';
  readonly reason?: string;
  readonly data?: unknown;
  readonly summary?: string;
}

interface ResolvedTargetContext {
  readonly direccion?: string;
  readonly municipio?: string;
  readonly coords: Coords | null;
  readonly allowBarcelonaHousing: boolean;
  readonly preloadedVivienda: PromiseSettledResult<McpToolResult> | null;
  readonly preloadedSalut: PromiseSettledResult<McpToolResult> | null;
}

const SKIPPED_PROMISE = Promise.reject(new Error('skipped'));
SKIPPED_PROMISE.catch(() => undefined);

function toSectionOutcome(
  active: boolean,
  skipReason: string,
  settled: PromiseSettledResult<McpToolResult>
): SectionOutcome {
  if (!active) return { status: 'skipped', reason: skipReason };
  if (settled.status === 'rejected') {
    const message = settled.reason instanceof Error ? settled.reason.message : 'Error inesperado';
    return { status: 'error', reason: message };
  }
  const result = settled.value;
  if (result.isError) {
    return { status: 'error', reason: result.content[0]?.text ?? 'Error en la fuente oficial.' };
  }
  return {
    status: 'ok',
    summary: result.content[0]?.text.split('\n')[0]?.trim() ?? '',
    data: result.structuredContent ?? result.content[0]?.text
  };
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function formatSummaryLine(label: string, section: SectionOutcome): string {
  if (section.status === 'ok') return `- ${label}: OK (${section.summary || 'datos obtenidos'})`;
  if (section.status === 'skipped') return `- ${label}: omitido (${section.reason ?? 'no aplica'})`;
  return `- ${label}: error (${section.reason ?? 'sin respuesta'})`;
}

async function resolveTargetContext(
  args: Record<string, unknown>,
  radiusMeters: number,
  invokeTool: ToolInvoker
): Promise<ResolvedTargetContext> {
  const direccion = readOptionalString(args['direccion']);
  let municipio = readOptionalString(args['municipio']);
  let coords = readInitialCoords(args);
  let allowBarcelonaHousing = Boolean(municipio && isBarcelonaName(municipio));
  let preloadedVivienda: PromiseSettledResult<McpToolResult> | null = null;
  let preloadedSalut: PromiseSettledResult<McpToolResult> | null = null;

  if (direccion && !coords) {
    const viviendaResult = await invokeTool('analizar_direccion_barcelona', { direccion });
    preloadedVivienda = { status: 'fulfilled', value: viviendaResult };
    coords = extractCoordsFromResult(viviendaResult);
    municipio = municipio ?? 'Barcelona';
    allowBarcelonaHousing = true;
  } else if (municipio && !coords) {
    const healthSearch = await invokeTool('search_catalunya_health_location', {
      query: municipio,
      limit: 1
    });
    if (!healthSearch.isError) coords = extractCoordsFromResult(healthSearch);
  } else if (!direccion && !municipio && coords) {
    const salutResult = await invokeTool('get_health_radiografia', {
      lat: coords.lat,
      lng: coords.lng,
      radiusMeters
    });
    preloadedSalut = { status: 'fulfilled', value: salutResult };
    const territory = extractHealthTerritory(salutResult);
    allowBarcelonaHousing = territory.isBarcelonaCity;
    if (territory.municipality) {
      municipio = territory.municipality;
    }
  }

  return {
    ...(direccion ? { direccion } : {}),
    ...(municipio ? { municipio } : {}),
    coords,
    allowBarcelonaHousing,
    preloadedVivienda,
    preloadedSalut
  };
}

function buildPendingTasks(
  ctx: ResolvedTargetContext,
  etapa: string | undefined,
  radiusMeters: number,
  invokeTool: ToolInvoker
) {
  const viviendaTask =
    !ctx.preloadedVivienda && ctx.allowBarcelonaHousing && ctx.coords && isInsideBarcelona(ctx.coords)
      ? invokeTool('analizar_coordenadas_barcelona', { lat: ctx.coords.lat, lng: ctx.coords.lng })
      : null;

  const salutTask = ctx.preloadedSalut
    ? null
    : ctx.coords
      ? invokeTool('get_health_radiografia', {
          lat: ctx.coords.lat,
          lng: ctx.coords.lng,
          radiusMeters
        })
      : ctx.municipio
        ? invokeTool('search_catalunya_health_location', { query: ctx.municipio, limit: 5 })
        : null;

  const escolaTask = ctx.municipio
    ? invokeTool('get_territory_radiografia', {
        municipi: ctx.municipio,
        ...(etapa ? { etapa } : {})
      })
    : null;

  const ineTask = ctx.municipio
    ? invokeTool('obtener_ficha_ine_municipio', { municipio: ctx.municipio })
    : null;

  return { viviendaTask, salutTask, escolaTask, ineTask };
}

/** Runs a cross-domain Catalonia snapshot combining housing, health, schooling, and INE data. */
export async function executeAnalizarZonaCatalunya(
  args: Record<string, unknown>,
  invokeTool: ToolInvoker
): Promise<McpToolResult> {
  const etapa = readOptionalString(args['etapa']);
  const radiusMeters = asFiniteNumber(args['radiusMeters']) ?? 1000;
  const hasInput =
    Boolean(readOptionalString(args['direccion'])) ||
    Boolean(readOptionalString(args['municipio'])) ||
    readInitialCoords(args) !== null;

  if (!hasInput) {
    return {
      content: [
        {
          type: 'text',
          text: 'Debe proporcionar al menos "direccion", "municipio" o el par ("lat", "lng").'
        }
      ],
      isError: true
    };
  }

  const ctx = await resolveTargetContext(args, radiusMeters, invokeTool);
  const tasks = buildPendingTasks(ctx, etapa, radiusMeters, invokeTool);

  const [viviendaSet, salutSet, escolaSet, ineSet] = await Promise.allSettled([
    tasks.viviendaTask ?? SKIPPED_PROMISE,
    tasks.salutTask ?? SKIPPED_PROMISE,
    tasks.escolaTask ?? SKIPPED_PROMISE,
    tasks.ineTask ?? SKIPPED_PROMISE
  ]);

  const missingMunicipalityReason = ctx.coords ? 'municipality_required_for_coords' : 'missing_municipality';
  const vivienda = ctx.preloadedVivienda
    ? toSectionOutcome(true, '', ctx.preloadedVivienda)
    : toSectionOutcome(tasks.viviendaTask !== null, 'outside_barcelona', viviendaSet);
  const salut = ctx.preloadedSalut
    ? toSectionOutcome(true, '', ctx.preloadedSalut)
    : toSectionOutcome(tasks.salutTask !== null, 'missing_location', salutSet);
  const escola = toSectionOutcome(tasks.escolaTask !== null, missingMunicipalityReason, escolaSet);
  const ine = toSectionOutcome(tasks.ineTask !== null, missingMunicipalityReason, ineSet);

  const sections = { vivienda, salut, escola, ine };
  const active = Object.values(sections).filter((s) => s.status !== 'skipped');
  const isError = active.length > 0 && active.every((s) => s.status === 'error');

  const structured: Readonly<Record<string, unknown>> = {
    query: {
      direccion: ctx.direccion ?? null,
      municipio: ctx.municipio ?? null,
      coords: ctx.coords,
      etapa: etapa ?? null
    },
    sections,
    attribution: MCP_ATTRIBUTION_TEXT,
    disclaimer: MCP_DISCLAIMER_TEXT
  };

  const summary = [
    'Análisis territorial compuesto de Catalunya (CREAWEBES Meta-MCP):',
    formatSummaryLine('Vivienda BCN', vivienda),
    formatSummaryLine('Salud CAT', salut),
    formatSummaryLine('Educación CAT', escola),
    formatSummaryLine('Indicadores INE', ine),
    '',
    MCP_ATTRIBUTION_TEXT,
    MCP_DISCLAIMER_TEXT
  ].join('\n');

  return {
    content: [{ type: 'text', text: `${summary}\n\n${JSON.stringify(structured, null, 2)}` }],
    structuredContent: structured,
    isError
  };
}
