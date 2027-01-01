import { sleep } from './clients.mjs';
import { extractRccoor } from './verifyVivienda.mjs';

async function verifyBuscarDirecciones(t, mcp, checks) {
  const resp = await mcp.callTool('buscar_direcciones_barcelona', t.args);
  const sc = resp.raw?.result?.structuredContent;
  const first = sc?.suggestions?.[0];
  const inBcn = first?.lat >= 41.315 && first?.lat <= 41.475 && first?.lng >= 2.05 && first?.lng <= 2.235;
  checks.push({ field: 'suggestions_non_empty', resultado: (sc?.suggestions?.length ?? 0) > 0 ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'first_in_bcn', resultado: inBcn ? 'coincide' : 'no_coincide' });
  return resp;
}

async function verifyAnalizarCoords(t, mcp, fetchJson, checks) {
  let resp = await mcp.callTool('analizar_coordenadas_barcelona', t.args);
  let rad = resp.raw?.result?.structuredContent?.radiografia;
  if (!resp.raw?.result?.isError && rad?.catastro?.status === 'stale') {
    await sleep(8000);
    resp = await mcp.callTool('analizar_coordenadas_barcelona', t.args);
    rad = resp.raw?.result?.structuredContent?.radiografia;
  }
  const rc = rad?.catastro?.cadastralRef;
  const url = `https://ovc.catastro.meh.es/OVCServWeb/OVCWcfCallejero/COVCCoordenadas.svc/json/Consulta_RCCOOR_Distancia?CoorX=${encodeURIComponent(String(t.args.lng))}&CoorY=${encodeURIComponent(String(t.args.lat))}&SRS=EPSG:4326`;
  const offRc = extractRccoor((await fetchJson(url)).json);
  checks.push({ field: 'catastro_ok', resultado: Boolean(rc) ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'cadastralRef_official', resultado: !offRc ? 'no_verificado' : rc === offRc ? 'coincide' : 'no_coincide' });
  return resp;
}

async function verifySearchHealth(t, mcp, checks) {
  const resp = await mcp.callTool('search_catalunya_health_location', t.args);
  const sc = resp.raw?.result?.structuredContent;
  const first = sc?.results?.[0];
  const validLoc = Number.isFinite(first?.location?.lat) && Number.isFinite(first?.location?.lng);
  checks.push({ field: 'count_bounded', resultado: sc?.count > 0 && sc.count <= t.args.limit ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'first_location', resultado: validLoc ? 'coincide' : 'no_coincide' });
  return resp;
}

async function verifyListAbs(t, mcp, checks) {
  const resp = await mcp.callTool('list_catalunya_abs', t.args);
  const sc = resp.raw?.result?.structuredContent;
  const items = sc?.items ?? [];
  const noGeom = items.every((item) => item.geometry === undefined);
  checks.push({ field: 'count_min', resultado: (sc?.count ?? 0) >= t.minCount && items.length === sc.count ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'no_geometry', resultado: noGeom ? 'coincide' : 'no_coincide' });
  if (t.expectedRegion) {
    checks.push({ field: 'region_match', resultado: items.every((item) => item.healthRegionName === t.expectedRegion) ? 'coincide' : 'no_coincide' });
  }
  return resp;
}

async function verifyListLocations(t, mcp, checks) {
  const resp = await mcp.callTool('list_locations', t.args);
  const sc = resp.raw?.result?.structuredContent;
  checks.push({ field: 'course', resultado: sc?.course === '2026/2027' ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'totals', resultado: (sc?.catalog?.totalCentres ?? 0) > 5000 && (sc?.catalog?.comarques?.length ?? 0) >= 42 ? 'coincide' : 'no_coincide' });
  return resp;
}

async function verifyBuscarIne(t, mcp, checks) {
  const resp = await mcp.callTool('buscar_municipios_ine', t.args);
  const sc = resp.raw?.result?.structuredContent;
  const list = sc?.territorios ?? [];
  const limit = t.args.limit ?? 25;
  checks.push({ field: 'total_catalog', resultado: (sc?.total ?? 0) >= 8100 && sc.returned <= limit && list.length === sc.returned ? 'coincide' : 'no_coincide' });
  if (t.expectedProvincia) {
    checks.push({ field: 'provincia_match', resultado: list.every((x) => x.provincia === t.expectedProvincia) ? 'coincide' : 'no_coincide' });
  }
  return resp;
}

export async function verifyDirectToolList(targets, mcp, fetchJson) {
  const results = [];
  for (let i = 0; i < targets.length; i++) {
    await sleep(2000);
    const t = targets[i];
    const checks = [];
    let resp;
    if (t.kind === 'buscar_direcciones') resp = await verifyBuscarDirecciones(t, mcp, checks);
    else if (t.kind === 'analizar_coords') resp = await verifyAnalizarCoords(t, mcp, fetchJson, checks);
    else if (t.kind === 'search_health') resp = await verifySearchHealth(t, mcp, checks);
    else if (t.kind === 'list_abs') resp = await verifyListAbs(t, mcp, checks);
    else if (t.kind === 'list_locations') resp = await verifyListLocations(t, mcp, checks);
    else resp = await verifyBuscarIne(t, mcp, checks);

    const diff = checks.some((c) => c.resultado === 'no_coincide');
    const okCount = checks.filter((c) => c.resultado === 'coincide').length;
    const verdict = resp.status !== 200 || resp.raw?.result?.isError || diff ? 'FALLO' : 'ACIERTO';
    console.log(`T${String(i + 1).padStart(2, '0')} [${verdict}] "${t.label}" (${resp.elapsedMs} ms) -> ${okCount}/${checks.length} OK`);
    results.push({ domain: 'DirectTool', query: t.label, status: resp.status, elapsedMs: resp.elapsedMs, verdict, checks });
  }
  return results;
}
