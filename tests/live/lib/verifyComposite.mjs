import { sleep } from './clients.mjs';
import { extractRccoor } from './verifyVivienda.mjs';

const SECTION_KEYS = ['vivienda', 'salut', 'escola', 'ine'];

async function verifyZona(target, mcp, checks) {
  await sleep(6500);
  let resp = await mcp.callTool('analizar_zona_catalunya', target.args);
  let sc = resp.raw?.result?.structuredContent;
  const expectIneOk = target.expect.sections.ine === 'ok';
  const ineData = sc?.sections?.ine?.data;
  if (expectIneOk && sc?.sections?.ine?.status === 'ok' && ineData?.aviso && !(ineData.indicadores ?? []).some((x) => x.id === 'adrh-renta-persona')) {
    await sleep(7000);
    resp = await mcp.callTool('analizar_zona_catalunya', target.args);
    sc = resp.raw?.result?.structuredContent;
  }
  if (resp.status !== 200 || resp.raw?.result?.isError || !sc) return resp;

  checks.push({
    field: 'query.municipio',
    resultado: sc.query?.municipio === target.expect.municipio ? 'coincide' : 'no_coincide'
  });

  for (const key of SECTION_KEYS) {
    const sec = sc.sections?.[key];
    const expStatus = target.expect.sections[key];
    checks.push({ field: `sections.${key}.status`, resultado: sec?.status === expStatus ? 'coincide' : 'no_coincide' });
    const expReason = target.expect.reasons?.[key];
    if (expReason) {
      checks.push({ field: `sections.${key}.reason`, resultado: sec?.reason === expReason ? 'coincide' : 'no_coincide' });
    }
  }

  if (target.expect.codigoIne && sc.sections?.ine?.status === 'ok') {
    checks.push({
      field: 'ine.codigoIne',
      resultado: sc.sections.ine.data?.territorio?.codigoIne === target.expect.codigoIne ? 'coincide' : 'no_coincide'
    });
  }
  if (sc.sections?.salut?.status === 'ok') {
    checks.push({
      field: 'salut.geometry_omitted',
      resultado: sc.sections.salut.data?.abs?.geometry === undefined ? 'coincide' : 'no_coincide'
    });
  }
  if (sc.sections?.escola?.status === 'ok') {
    checks.push({
      field: 'escola.totalCentres',
      resultado: (sc.sections.escola.data?.radiografia?.totalCentres ?? 0) > 0 ? 'coincide' : 'no_coincide'
    });
  }
  return resp;
}

async function verifySideRef(label, side, fetchJson, checks) {
  const pt = side?.radiografia?.query;
  const rc = side?.radiografia?.catastro?.cadastralRef;
  if (!pt?.lat || !pt?.lng || !rc) {
    checks.push({ field: `${label}.cadastralRef`, resultado: 'no_verificado' });
    return;
  }
  const url = `https://ovc.catastro.meh.es/OVCServWeb/OVCWcfCallejero/COVCCoordenadas.svc/json/Consulta_RCCOOR_Distancia?CoorX=${encodeURIComponent(String(pt.lng))}&CoorY=${encodeURIComponent(String(pt.lat))}&SRS=EPSG:4326`;
  const offRc = extractRccoor((await fetchJson(url)).json);
  checks.push({
    field: `${label}.cadastralRef`,
    resultado: !offRc ? 'no_verificado' : rc === offRc ? 'coincide' : 'no_coincide'
  });
}

async function verifyComparar(target, mcp, fetchJson, checks) {
  await sleep(2500);
  const args = { direccion_a: target.direccionA, direccion_b: target.direccionB };
  let resp = await mcp.callTool('comparar_viviendas_barcelona', args);
  let sc = resp.raw?.result?.structuredContent;
  const stale = sc?.a?.radiografia?.catastro?.status === 'stale' || sc?.b?.radiografia?.catastro?.status === 'stale';
  if (!resp.raw?.result?.isError && stale) {
    await sleep(8000);
    resp = await mcp.callTool('comparar_viviendas_barcelona', args);
    sc = resp.raw?.result?.structuredContent;
  }
  if (resp.status !== 200 || resp.raw?.result?.isError || !sc?.a || !sc?.b) return resp;

  const refA = sc.a.radiografia?.catastro?.cadastralRef;
  const refB = sc.b.radiografia?.catastro?.cadastralRef;
  checks.push({ field: 'distinct_refs', resultado: refA && refB && refA !== refB ? 'coincide' : 'no_coincide' });
  await verifySideRef('a', sc.a, fetchJson, checks);
  await verifySideRef('b', sc.b, fetchJson, checks);
  return resp;
}

export async function verifyCompositeList(targets, mcp, fetchJson) {
  const results = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const checks = [];
    const resp = t.kind === 'zona'
      ? await verifyZona(t, mcp, checks)
      : await verifyComparar(t, mcp, fetchJson, checks);

    const diff = checks.some((c) => c.resultado === 'no_coincide');
    const okCount = checks.filter((c) => c.resultado === 'coincide').length;
    const verdict = resp.status !== 200 || resp.raw?.result?.isError || diff
      ? 'FALLO'
      : okCount >= 2 ? 'ACIERTO' : 'PARCIAL';
    console.log(`C${String(i + 1).padStart(2, '0')} [${verdict}] "${t.label}" (${resp.elapsedMs} ms) -> ${okCount}/${checks.length} OK`);
    results.push({ domain: 'Composite', query: t.label, status: resp.status, elapsedMs: resp.elapsedMs, verdict, checks });
  }
  return results;
}
