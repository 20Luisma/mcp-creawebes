import { computeVarPct, findPrevSamePeriod, formatInePeriod, norm, sleep } from './clients.mjs';

const ADRH_SPECS = [
  { id: 'adrh-renta-persona', match: 'renta neta media por persona' },
  { id: 'adrh-mediana-uc', match: 'mediana de la renta por unidad de consumo' },
  { id: 'adrh-renta-hogar', match: 'renta neta media por hogar' },
];

export async function verifyIneList(targets, mcp, fetchJson) {
  const results = [];
  for (let i = 0; i < targets.length; i++) {
    await sleep(6500);
    const t = targets[i];
    let att = 1;
    let resp = await mcp.callTool('obtener_ficha_ine_municipio', { municipio: t.label });
    let sc = resp.raw?.result?.structuredContent;
    let inds = sc?.indicadores ?? [];
    if (!inds.some((x) => x.id === 'adrh-renta-persona') && sc?.aviso) {
      await sleep(7000);
      att = 2;
      resp = await mcp.callTool('obtener_ficha_ine_municipio', { municipio: t.label });
      sc = resp.raw?.result?.structuredContent;
      inds = sc?.indicadores ?? [];
    }

    const checks = [];
    if (resp.status === 200 && !resp.raw?.result?.isError && sc) {
      checks.push({ field: 'territorio.codigoIne', resultado: sc.territorio?.codigoIne === t.codigoIne ? 'coincide' : 'no_coincide' });
      await checkDpopAndAdrh(t, sc, inds, fetchJson, checks);
      await checkMacroTables(inds, fetchJson, checks);
    }

    const diff = checks.some((c) => c.resultado === 'no_coincide');
    const okCount = checks.filter((c) => c.resultado === 'coincide').length;
    const verdict = resp.status !== 200 || resp.raw?.result?.isError || diff
      ? 'FALLO'
      : sc?.aviso || okCount < 2 ? 'PARCIAL' : 'ACIERTO';

    console.log(`I${String(i + 1).padStart(2, '0')} [${verdict}] "${t.label}" (att=${att}, ${resp.elapsedMs} ms, inds=${inds.length}, aviso=${sc?.aviso ? 'YES' : 'none'}) -> ${okCount}/${checks.length} OK`);
    results.push({ domain: 'INE', query: t.label, status: resp.status, elapsedMs: resp.elapsedMs, verdict, checks });
  }
  return results;
}

async function checkDpopAndAdrh(target, sc, inds, fetchJson, checks) {
  const dpop = inds.find((x) => x.id === 'dpop-poblacion');
  const filters = dpop?.fuente?.appliedFilters ?? [];
  if (!dpop || filters.length === 0) return;

  const dpopUrl = `https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/29005?${filters.map((f) => `tv=${encodeURIComponent(f)}`).join('&')}&nult=2`;
  const series = (await fetchJson(dpopUrl)).json?.[0];
  const expectedToken = norm(sc.territorio?.municipio ?? target.label).split(/[\/,]/)[0].trim();
  checks.push({ field: 'dpop.series_name', resultado: series?.Nombre ? (norm(series.Nombre).includes(expectedToken) ? 'coincide' : 'no_coincide') : 'no_verificado' });

  const pts = (series?.Data ?? []).filter((p) => typeof p.Valor === 'number');
  const latest = pts[0];
  const offVar = computeVarPct(latest?.Valor, pts[1]?.Valor);
  const okDpop = latest && dpop.valor === latest.Valor && (dpop.variacionAnualPct === undefined || offVar === null || Math.abs(dpop.variacionAnualPct - offVar) <= 0.1);
  checks.push({ field: 'dpop-poblacion', resultado: !latest ? 'no_verificado' : okDpop ? 'coincide' : 'no_coincide' });

  const munFilter = filters.find((f) => f.startsWith('19:'));
  if (!munFilter) return;
  const adrhRes = await fetchJson(`https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/30824?tv=${encodeURIComponent(munFilter)}&nult=2`);
  if (!adrhRes.ok || !Array.isArray(adrhRes.json)) return;

  for (const spec of ADRH_SPECS) {
    const ind = inds.find((x) => x.id === spec.id);
    const adrhSeries = adrhRes.json.find((s) => norm(s.Nombre).includes(spec.match));
    const offPts = (adrhSeries?.Data ?? []).filter((p) => typeof p.Valor === 'number');
    const offVal = offPts[0]?.Valor ?? null;
    checks.push({
      field: spec.id,
      resultado: offVal === null ? 'no_verificado' : ind?.valor === offVal ? 'coincide' : ind ? 'no_coincide' : 'no_verificado',
    });
  }
}

async function checkMacroTables(inds, fetchJson, checks) {
  for (const ind of inds) {
    const tid = String(ind.fuente?.tableId ?? '');
    const filters = ind.fuente?.appliedFilters ?? [];
    if (tid === '80270') {
      const base = filters.filter((f) => !f.startsWith('3:'));
      const pIdx = (await fetchJson(`https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/80270?${[...base, '3:83'].map((f) => `tv=${encodeURIComponent(f)}`).join('&')}&nult=2`)).json?.[0]?.Data?.find((p) => typeof p.Valor === 'number');
      checks.push({ field: 'ipv-general', resultado: !pIdx ? 'no_verificado' : Math.abs(ind.valor - pIdx.Valor) <= 0.001 && ind.periodo === formatInePeriod(pIdx) ? 'coincide' : 'no_coincide' });
    } else if (tid === '6150' || tid === '76317') {
      const pts = ((await fetchJson(`https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/${tid}?${filters.map((f) => `tv=${encodeURIComponent(f)}`).join('&')}&nult=13`)).json?.[0]?.Data ?? []).filter((p) => typeof p.Valor === 'number');
      const latest = pts[0];
      const offVar = computeVarPct(latest?.Valor, findPrevSamePeriod(pts, latest)?.Valor);
      const ok = latest && ind.valor === latest.Valor && (ind.variacionAnualPct === undefined || offVar === null || Math.abs(ind.variacionAnualPct - offVar) <= 0.1);
      checks.push({ field: ind.id, resultado: !latest ? 'no_verificado' : ok ? 'coincide' : 'no_coincide' });
    }
  }
}
