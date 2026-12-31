import { norm, sleep } from './clients.mjs';

const SOCRATA_BASE = 'https://analisi.transparenciacatalunya.cat/resource';

function buildRadiografiaQuery(target) {
  const m = target.codiMunicipi;
  if (target.etapa === 'batxillerat') {
    const where = `curs='2026/2027' AND codi_municipi_5='${m}' AND lower(nom_ensenyament) like '%batxillerat%'`;
    return {
      dataset: 'wjaf-jxmt',
      select: 'count(codi_centre),sum(places_ofertades_a_la),sum(assginacions_1a_peticio),sum(assignacions)',
      firstCol: 'sum_assginacions_1a_peticio',
      where
    };
  }
  const stageMap = {
    i3: "nom_ensenyament='Educació infantil: Parvulari' AND nivell=1",
    primaria: "nom_ensenyament='Educació primària'",
    eso: "nom_ensenyament='Educació secundària obligatòria'"
  };
  const where = `curs='2026-2027' AND codi_municipi_5='${m}' AND ${stageMap[target.etapa]}`;
  return {
    dataset: '99md-r3rq',
    select: 'count(codi_centre),sum(places_ofertades_a_la),sum(assignacions_1a_peticio),sum(assignacions)',
    firstCol: 'sum_assignacions_1a_peticio',
    where
  };
}

async function verifyRadiografia(target, mcp, fetchJson, checks) {
  const resp = await mcp.callTool('get_territory_radiografia', { municipi: target.municipi, etapa: target.etapa });
  const sum = resp.raw?.result?.structuredContent?.radiografia?.summary;
  if (resp.status !== 200 || resp.raw?.result?.isError || !sum) return resp;

  const q = buildRadiografiaQuery(target);
  const url = `${SOCRATA_BASE}/${q.dataset}.json?$select=${encodeURIComponent(q.select)}&$where=${encodeURIComponent(q.where)}`;
  const row = (await fetchJson(url)).json?.[0];
  if (!row) {
    checks.push({ field: 'socrata.aggregate', resultado: 'no_verificado' });
    return resp;
  }
  checks.push({ field: 'registres', resultado: sum.registres === Number(row.count_codi_centre) ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'placesOfertades', resultado: sum.placesOfertades === Number(row.sum_places_ofertades_a_la) ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'assignacions1aOpcio', resultado: sum.assignacions1aOpcio === Number(row[q.firstCol]) ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'assignacionsTotal', resultado: sum.assignacionsTotal === Number(row.sum_assignacions) ? 'coincide' : 'no_coincide' });
  return resp;
}

async function verifyCentre(target, mcp, fetchJson, checks) {
  const resp = await mcp.callTool('get_centre_detail', { codi_centre: target.codiCentre });
  const item = resp.raw?.result?.structuredContent?.item;
  if (resp.status !== 200 || resp.raw?.result?.isError || !item?.centre) return resp;

  checks.push({ field: 'centre.codiCentre', resultado: item.centre.codiCentre === target.codiCentre ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'centre.codiMunicipi', resultado: item.centre.codiMunicipi === target.codiMunicipi ? 'coincide' : 'no_coincide' });

  const url = `${SOCRATA_BASE}/99md-r3rq.json?curs=2026-2027&codi_centre=${encodeURIComponent(target.codiCentre)}&$limit=20`;
  const rows = (await fetchJson(url)).json;
  const offI3 = Array.isArray(rows)
    ? rows.find((r) => r.nom_ensenyament === 'Educació infantil: Parvulari' && String(r.nivell) === '1')
    : null;
  const mcpI3 = (item.assignacions ?? []).find((a) => a.etapa === 'i3');
  if (!offI3 || !mcpI3) {
    checks.push({ field: 'i3.row', resultado: 'no_verificado' });
    return resp;
  }
  checks.push({ field: 'i3.placesOfertades', resultado: mcpI3.placesOfertades === Number(offI3.places_ofertades_a_la) ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'i3.assignacions1aOpcio', resultado: mcpI3.assignacions1aOpcio === Number(offI3.assignacions_1a_peticio) ? 'coincide' : 'no_coincide' });
  return resp;
}

async function verifySearch(target, mcp, fetchJson, checks) {
  const args = { municipi: target.municipi, etapa: target.etapa, limit: target.limit };
  if (target.onlyWithOffer) args.onlyWithOffer = true;
  const resp = await mcp.callTool('search_centres', args);
  const sc = resp.raw?.result?.structuredContent;
  const items = sc?.items ?? [];
  if (resp.status !== 200 || resp.raw?.result?.isError || !sc) return resp;

  const allSameMun = items.length > 0 && items.every((x) => x.centre?.codiMunicipi === target.codiMunicipi);
  const names = items.map((x) => norm(x.centre?.denominacioCompleta));
  const noRankingFields = items.every((x) => x.score === undefined && x.ranking === undefined);
  const alphaOrder = names.every((n, idx) => idx === 0 || names[idx - 1].localeCompare(n, 'ca') <= 0);
  checks.push({ field: 'items.municipi', resultado: allSameMun ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'items.no_ranking', resultado: noRankingFields && alphaOrder ? 'coincide' : 'no_coincide' });

  const stageWhere = target.etapa === 'i3'
    ? "nom_ensenyament='Educació infantil: Parvulari' AND nivell=1"
    : "nom_ensenyament='Educació secundària obligatòria'";
  const offerWhere = target.onlyWithOffer ? ' AND places_ofertades_a_la > 0' : '';
  const where = `curs='2026-2027' AND codi_municipi_5='${target.codiMunicipi}' AND ${stageWhere}${offerWhere}`;
  const url = `${SOCRATA_BASE}/99md-r3rq.json?$select=codi_centre&$where=${encodeURIComponent(where)}&$group=codi_centre&$limit=500`;
  const rows = (await fetchJson(url)).json;
  checks.push({
    field: 'search.total',
    resultado: !Array.isArray(rows) ? 'no_verificado' : sc.total === rows.length ? 'coincide' : 'no_coincide'
  });
  return resp;
}

export async function verifyEscolaList(targets, mcp, fetchJson) {
  const results = [];
  for (let i = 0; i < targets.length; i++) {
    await sleep(2200);
    const t = targets[i];
    const checks = [];
    let resp;
    if (t.kind === 'radiografia') resp = await verifyRadiografia(t, mcp, fetchJson, checks);
    else if (t.kind === 'centre') resp = await verifyCentre(t, mcp, fetchJson, checks);
    else resp = await verifySearch(t, mcp, fetchJson, checks);

    const diff = checks.some((c) => c.resultado === 'no_coincide');
    const okCount = checks.filter((c) => c.resultado === 'coincide').length;
    const verdict = resp.status !== 200 || resp.raw?.result?.isError || diff
      ? 'FALLO'
      : okCount >= 2 ? 'ACIERTO' : 'PARCIAL';
    console.log(`E${String(i + 1).padStart(2, '0')} [${verdict}] "${t.label}" (${resp.elapsedMs} ms) -> ${okCount}/${checks.length} OK`);
    results.push({ domain: 'Escola', query: t.label, status: resp.status, elapsedMs: resp.elapsedMs, verdict, checks });
  }
  return results;
}
