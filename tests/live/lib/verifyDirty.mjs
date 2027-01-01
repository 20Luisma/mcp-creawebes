import { sleep } from './clients.mjs';

const INE_TOOLS = new Set(['obtener_ficha_ine_municipio', 'analizar_zona_catalunya']);
const EXPLORER_TOOLS = new Set(['consultar_serie_catalunya', 'inspeccionar_serie_catalunya']);

function pacingMs(target) {
  if (target.kind === 'ine_ambiguous' || target.kind === 'ine_dirty_match') return 6500;
  if (INE_TOOLS.has(target.tool)) return 6500;
  if (EXPLORER_TOOLS.has(target.tool)) return 4500;
  return 1500;
}

function addBaseChecks(resp, checks) {
  checks.push({ field: 'http_200', resultado: resp.status === 200 ? 'coincide' : 'no_coincide' });
  const serialized = JSON.stringify(resp.raw ?? '');
  checks.push({ field: 'no_internal_leak', resultado: serialized.includes('127.0.0.1') ? 'no_coincide' : 'coincide' });
}

async function runIneAmbiguous(t, mcp, checks) {
  const resp = await mcp.callTool('obtener_ficha_ine_municipio', { municipio: t.municipio });
  addBaseChecks(resp, checks);
  const sc = resp.raw?.result?.structuredContent;
  const codes = (sc?.candidates ?? []).map((c) => c.codigoIne);
  const minCount = t.minCandidates ?? (t.expectedCodes?.length ?? 2);
  const hasAllExpected = (t.expectedCodes ?? []).every((code) => codes.includes(code));
  checks.push({ field: 'isError', resultado: resp.raw?.result?.isError === true ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'ambiguous', resultado: sc?.ambiguous === true && codes.length >= minCount ? 'coincide' : 'no_coincide' });
  if (t.expectedCodes?.length) {
    checks.push({ field: 'expected_codes', resultado: hasAllExpected ? 'coincide' : 'no_coincide' });
  }
  return resp;
}

async function runIneDirtyMatch(t, mcp, checks) {
  let resp = await mcp.callTool('obtener_ficha_ine_municipio', { municipio: t.municipio });
  let sc = resp.raw?.result?.structuredContent;
  if (sc?.aviso && !(sc.indicadores ?? []).some((x) => x.id === 'adrh-renta-persona')) {
    await sleep(7000);
    resp = await mcp.callTool('obtener_ficha_ine_municipio', { municipio: t.municipio });
    sc = resp.raw?.result?.structuredContent;
  }
  addBaseChecks(resp, checks);
  checks.push({ field: 'isError_false', resultado: resp.raw?.result?.isError === false ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'codigoIne', resultado: sc?.territorio?.codigoIne === t.expectedCodigoIne ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'indicadores', resultado: (sc?.indicadores?.length ?? 0) >= 2 ? 'coincide' : 'no_coincide' });
  return resp;
}

function evalDirtyOkInvariant(check, sc) {
  if (check === 'vivienda_street') {
    const pt = sc?.radiografia?.query;
    const inBcn = pt?.lat >= 41.315 && pt?.lat <= 41.475 && pt?.lng >= 2.05 && pt?.lng <= 2.235;
    return Boolean(sc?.matchedAddress) && inBcn;
  }
  if (check === 'salut_sea') return sc?.abs === null && sc?.population === null;
  if (check === 'escola_positive') return (sc?.radiografia?.totalCentres ?? 0) > 0;
  return sc?.radiografia?.totalCentres === 0;
}

async function runDirtyOk(t, mcp, checks) {
  const resp = await mcp.callTool(t.tool, t.args);
  addBaseChecks(resp, checks);
  checks.push({ field: 'isError_false', resultado: resp.raw?.result?.isError === false ? 'coincide' : 'no_coincide' });
  checks.push({ field: t.check, resultado: evalDirtyOkInvariant(t.check, resp.raw?.result?.structuredContent) ? 'coincide' : 'no_coincide' });
  return resp;
}

async function runGracefulError(t, mcp, checks) {
  const resp = await mcp.callTool(t.tool, t.args);
  addBaseChecks(resp, checks);
  if (t.expectKind === 'rpc_error') {
    checks.push({ field: 'rpc_error_code', resultado: resp.raw?.error?.code === (t.expectedCode ?? -32602) ? 'coincide' : 'no_coincide' });
  } else {
    const txt = resp.raw?.result?.content?.[0]?.text ?? '';
    checks.push({ field: 'tool_error', resultado: resp.raw?.result?.isError === true && txt.trim().length > 0 ? 'coincide' : 'no_coincide' });
  }
  return resp;
}

export async function verifyDirtyList(targets, mcp) {
  const results = [];
  for (let i = 0; i < targets.length; i++) {
    await sleep(pacingMs(targets[i]));
    const t = targets[i];
    const checks = [];
    let resp;
    if (t.kind === 'ine_ambiguous') resp = await runIneAmbiguous(t, mcp, checks);
    else if (t.kind === 'ine_dirty_match') resp = await runIneDirtyMatch(t, mcp, checks);
    else if (t.kind === 'dirty_ok') resp = await runDirtyOk(t, mcp, checks);
    else resp = await runGracefulError(t, mcp, checks);

    const diff = checks.some((c) => c.resultado === 'no_coincide');
    const okCount = checks.filter((c) => c.resultado === 'coincide').length;
    const verdict = resp.status !== 200 || diff ? 'FALLO' : 'ACIERTO';
    console.log(`D${String(i + 1).padStart(2, '0')} [${verdict}] "${t.label}" (${resp.elapsedMs} ms) -> ${okCount}/${checks.length} OK`);
    results.push({ domain: 'Dirty', query: t.label, status: resp.status, elapsedMs: resp.elapsedMs, verdict, checks });
  }
  return results;
}
