import { norm, sleep } from './clients.mjs';

export function extractRccoor(json) {
  const coord = json?.Consulta_RCCOOR_DistanciaResult?.coordenadas_distancias?.coordd;
  const item = Array.isArray(coord) ? coord[0] : coord;
  const first = Array.isArray(item?.lpcd) ? item.lpcd[0] : item?.lpcd?.pcd;
  const pc = Array.isArray(first) ? first[0]?.pc : first?.pc;
  const rc = pc ? `${pc.pc1 ?? ''}${pc.pc2 ?? ''}`.trim() : '';
  return rc || null;
}

function extractDnprc(json) {
  const root = json?.consulta_dnprcResult;
  if (root?.bico?.bi) {
    const bi = root.bico.bi;
    const year = bi.debi?.ant ? Number(bi.debi.ant) : null;
    return { mode: 'bico', year, luso: bi.debi?.luso ?? null, totalUnits: 1 };
  }
  const list = root?.lrcdnp?.rcdnp;
  if (Array.isArray(list) && list.length > 0) {
    const u = list[0]?.rc;
    const firstRc = u ? `${u.pc1 ?? ''}${u.pc2 ?? ''}${u.car ?? ''}${u.cc1 ?? ''}${u.cc2 ?? ''}` : '';
    return { mode: 'lrcdnp', totalUnits: list.length, firstRc };
  }
  return null;
}

function checkResultado(ok, hasOfficial) {
  if (!hasOfficial) return 'no_verificado';
  return ok ? 'coincide' : 'no_coincide';
}

export async function verifyViviendaList(addresses, mcp, fetchJson, bicingById) {
  const results = [];
  for (let i = 0; i < addresses.length; i++) {
    if (i > 0) await sleep(2200);
    const query = addresses[i];
    let att = 1;
    let resp = await mcp.callTool('analizar_direccion_barcelona', { direccion: query });
    let rad = resp.raw?.result?.structuredContent?.radiografia;
    if (!resp.raw?.result?.isError && rad?.catastro?.status === 'stale') {
      await sleep(8000);
      att = 2;
      resp = await mcp.callTool('analizar_direccion_barcelona', { direccion: query });
      rad = resp.raw?.result?.structuredContent?.radiografia;
    }

    const checks = [];
    if (resp.status === 200 && !resp.raw?.result?.isError && rad) {
      await collectViviendaChecks(rad, fetchJson, bicingById, checks);
    }

    const diff = checks.some((c) => c.resultado === 'no_coincide');
    const okCount = checks.filter((c) => c.resultado === 'coincide').length;
    const staleCat = rad?.catastro?.status && rad.catastro.status !== 'ok';
    const verdict = resp.status !== 200 || resp.raw?.result?.isError || diff
      ? 'FALLO'
      : staleCat || okCount < 2 ? 'PARCIAL' : 'ACIERTO';

    console.log(`V${String(i + 1).padStart(2, '0')} [${verdict}] "${query}" (att=${att}, ${resp.elapsedMs} ms) -> ${okCount}/${checks.length} OK`);
    results.push({ domain: 'Vivienda', query, status: resp.status, elapsedMs: resp.elapsedMs, verdict, checks });
  }
  return results;
}

async function collectViviendaChecks(rad, fetchJson, bicingById, checks) {
  const { catastro: cat, energy: ene, bicing: bic, query: pt } = rad;
  if (pt?.lat && pt?.lng) {
    const rccUrl = `https://ovc.catastro.meh.es/OVCServWeb/OVCWcfCallejero/COVCCoordenadas.svc/json/Consulta_RCCOOR_Distancia?CoorX=${encodeURIComponent(String(pt.lng))}&CoorY=${encodeURIComponent(String(pt.lat))}&SRS=EPSG:4326`;
    const offRc = extractRccoor((await fetchJson(rccUrl)).json);
    checks.push({ field: 'catastro.cadastralRef', resultado: checkResultado(cat?.cadastralRef === offRc, Boolean(cat?.cadastralRef && offRc)) });
  }
  if (cat?.cadastralRef) {
    const dUrl = `https://ovc.catastro.meh.es/OVCServWeb/OVCWcfCallejero/COVCCallejero.svc/json/Consulta_DNPRC?RefCat=${encodeURIComponent(cat.cadastralRef)}`;
    const sum = extractDnprc((await fetchJson(dUrl)).json);
    if (sum?.mode === 'bico' && sum.year !== null) {
      checks.push({ field: 'catastro.yearBuilt', resultado: checkResultado(cat.yearBuilt === sum.year, true) });
    } else if (sum?.mode === 'bico' && sum.luso) {
      checks.push({ field: 'catastro.luso', resultado: checkResultado(cat.primaryUse === sum.luso && cat.yearBuilt === null, true) });
    } else if (sum?.mode === 'lrcdnp') {
      checks.push({ field: 'catastro.totalUnits', resultado: checkResultado(cat.totalUnits === sum.totalUnits, true) });
      if (sum.firstRc) {
        const uUrl = `https://ovc.catastro.meh.es/OVCServWeb/OVCWcfCallejero/COVCCallejero.svc/json/Consulta_DNPRC?RefCat=${encodeURIComponent(sum.firstRc)}`;
        const uSum = extractDnprc((await fetchJson(uUrl)).json);
        checks.push({ field: 'catastro.yearBuiltFirst', resultado: checkResultado(cat.yearBuilt === uSum?.year, uSum?.year !== null && uSum?.year !== undefined) });
      }
    }
  }
  if (ene?.status === 'ok' && ene?.scope === 'building' && ene?.cadastralRef) {
    const url = `https://analisi.transparenciacatalunya.cat/resource/j6ii-t3w2.json?$where=${encodeURIComponent(`starts_with(referencia_cadastral,'${ene.cadastralRef}')`)}&$limit=200`;
    const rows = (await fetchJson(url)).json;
    if (Array.isArray(rows)) {
      const resCount = rows.filter((r) => !String(r.us_edifici || '').toLowerCase().includes('terciari')).length;
      checks.push({ field: 'energy.certificatesCount', resultado: checkResultado(ene.certificatesCount === resCount, true) });
    }
  }
  if (bic?.nearestStation?.id) {
    const offS = bicingById.get(String(bic.nearestStation.id));
    checks.push({ field: 'bicing.nearestStation', resultado: checkResultado(norm(offS?.name) === norm(bic.nearestStation.name), Boolean(offS)) });
  }
}
