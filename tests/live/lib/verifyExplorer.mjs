import { sleep } from './clients.mjs';

const SOCRATA_PORTAL = 'https://analisi.transparenciacatalunya.cat';

function valuesEqual(a, b) {
  if (a === b) return true;
  if (a === undefined || a === null || b === undefined || b === null) return false;
  const numA = Number(a);
  const numB = Number(b);
  if (Number.isFinite(numA) && Number.isFinite(numB) && String(a).trim() !== '' && String(b).trim() !== '') {
    return Math.abs(numA - numB) <= 0.001;
  }
  return String(a).trim() === String(b).trim();
}

async function verifyList(target, mcp, checks) {
  const resp = await mcp.callTool('listar_series_catalunya', target.args);
  const sc = resp.raw?.result?.structuredContent;
  if (resp.status !== 200 || resp.raw?.result?.isError || !sc) return resp;
  checks.push({ field: 'total', resultado: sc.total === target.expectedTotal ? 'coincide' : 'no_coincide' });
  const list = sc.series ?? [];
  const validMeta = list.length === target.expectedTotal && list.every((s) => Boolean(s.datasetId && s.license && s.sourceUrl));
  checks.push({ field: 'series.metadata', resultado: validMeta ? 'coincide' : 'no_coincide' });
  return resp;
}

async function verifyInspect(target, mcp, fetchJson, checks) {
  const resp = await mcp.callTool('inspeccionar_serie_catalunya', { serie_id: target.serieId });
  const sc = resp.raw?.result?.structuredContent;
  if (resp.status !== 200 || resp.raw?.result?.isError || !sc) return resp;
  checks.push({ field: 'attribution.datasetId', resultado: sc.attribution?.datasetId === target.expectedDatasetId ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'sampleRows.non_empty', resultado: (sc.sampleRows?.length ?? 0) > 0 && Boolean(sc.zeroPiiGuarantee) ? 'coincide' : 'no_coincide' });
  const meta = await fetchJson(`${SOCRATA_PORTAL}/api/views/${target.expectedDatasetId}.json`);
  checks.push({ field: 'socrata.view_200', resultado: meta.httpStatus === 200 ? 'coincide' : meta.httpStatus === 0 ? 'no_verificado' : 'no_coincide' });
  return resp;
}

async function verifyQuery(target, mcp, fetchJson, checks) {
  const resp = await mcp.callTool('consultar_serie_catalunya', target.args);
  const sc = resp.raw?.result?.structuredContent;
  if (resp.status !== 200 || resp.raw?.result?.isError || !sc) return resp;

  const limit = target.args.limit ?? 25;
  checks.push({ field: 'datasetId', resultado: sc.datasetId === target.expectedDatasetId ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'rowCount.bounds', resultado: sc.rowCount > 0 && sc.rowCount <= limit ? 'coincide' : 'no_coincide' });

  const rows = sc.rows ?? [];
  if (target.forbidKeys?.length) {
    const leaked = rows.some((row) => target.forbidKeys.some((k) => k in row));
    checks.push({ field: 'zero_pii.forbidKeys', resultado: leaked ? 'no_coincide' : 'coincide' });
  }

  const q = sc.query;
  const params = new URLSearchParams({ $select: q.select, $limit: String(q.limit) });
  if (q.where) params.set('$where', q.where);
  if (q.group) params.set('$group', q.group);
  if (q.order) params.set('$order', q.order);
  const offRows = (await fetchJson(`${SOCRATA_PORTAL}/resource/${target.expectedDatasetId}.json?${params.toString()}`)).json;
  if (!Array.isArray(offRows) || offRows.length === 0 || rows.length === 0) {
    checks.push({ field: 'row0.match_official', resultado: 'no_verificado' });
    return resp;
  }
  const keys = Object.keys(rows[0]);
  const allMatch = keys.every((k) => valuesEqual(rows[0][k], offRows[0][k]));
  checks.push({ field: 'row0.match_official', resultado: allMatch ? 'coincide' : 'no_coincide' });
  return resp;
}

export async function verifyExplorerList(targets, mcp, fetchJson) {
  const results = [];
  for (let i = 0; i < targets.length; i++) {
    await sleep(4500);
    const t = targets[i];
    const checks = [];
    let resp;
    if (t.kind === 'list') resp = await verifyList(t, mcp, checks);
    else if (t.kind === 'inspect') resp = await verifyInspect(t, mcp, fetchJson, checks);
    else resp = await verifyQuery(t, mcp, fetchJson, checks);

    const diff = checks.some((c) => c.resultado === 'no_coincide');
    const okCount = checks.filter((c) => c.resultado === 'coincide').length;
    const verdict = resp.status !== 200 || resp.raw?.result?.isError || diff
      ? 'FALLO'
      : okCount >= 2 ? 'ACIERTO' : 'PARCIAL';
    console.log(`X${String(i + 1).padStart(2, '0')} [${verdict}] "${t.label}" (${resp.elapsedMs} ms) -> ${okCount}/${checks.length} OK`);
    results.push({ domain: 'Explorer', query: t.label, status: resp.status, elapsedMs: resp.elapsedMs, verdict, checks });
  }
  return results;
}
