import { norm, normAbsCode, sleep } from './clients.mjs';

const MAX_MCP_SALUT_BYTES = 150_000;

export async function verifySalutList(targets, mcp, fetchJson) {
  const results = [];
  for (let i = 0; i < targets.length; i++) {
    await sleep(2200);
    const t = targets[i];
    const resp = await mcp.callTool('get_health_radiografia', { lat: t.lat, lng: t.lng });
    const sc = resp.raw?.result?.structuredContent;
    const isError = Boolean(resp.raw?.result?.isError);
    const checks = [];

    if (resp.status === 200 && !isError && sc?.abs) {
      checks.push({
        field: 'abs.geometry_omitted',
        resultado: sc.abs.geometry === undefined && resp.bytes < MAX_MCP_SALUT_BYTES ? 'coincide' : 'no_coincide',
      });

      const whereGeom = `intersects(geometry,'POINT(${t.lng} ${t.lat})')`;
      const absUrl = `https://analisi.transparenciacatalunya.cat/resource/tqzv-uu8e.json?$select=codi,nom&$where=${encodeURIComponent(whereGeom)}`;
      const offAbs = (await fetchJson(absUrl)).json?.[0];
      checks.push({
        field: 'abs.code',
        resultado: !offAbs ? 'no_verificado' : normAbsCode(sc.abs.code) === normAbsCode(offAbs.codi) ? 'coincide' : 'no_coincide',
      });

      if (sc.population?.year && sc.abs?.code) {
        const cNorm = normAbsCode(sc.abs.code);
        const popWhere = `any=${sc.population.year} AND (abs_codi='${sc.abs.code}' OR abs_codi='${cNorm}' OR abs_codi='${String(sc.abs.code).padStart(3, '0')}')`;
        const popUrl = `https://analisi.transparenciacatalunya.cat/resource/ftq4-h9vk.json?$select=sum(poblacio_oficial)&$where=${encodeURIComponent(popWhere)}`;
        const rawSum = (await fetchJson(popUrl)).json?.[0]?.sum_poblacio_oficial;
        const offSum = rawSum !== undefined && rawSum !== null ? Number(rawSum) : null;
        checks.push({
          field: 'population.totalPopulation',
          resultado: offSum === null ? 'no_verificado' : sc.population.totalPopulation === offSum ? 'coincide' : 'no_coincide',
        });
      }

      const dea0 = sc.dea?.items?.[0];
      if (dea0?.registrationId) {
        const deaUrl = `https://analisi.transparenciacatalunya.cat/resource/wpud-ukyg.json?numero_inscripcio=${encodeURIComponent(String(dea0.registrationId))}`;
        const offDea = (await fetchJson(deaUrl)).json?.[0];
        checks.push({
          field: 'dea.nearest',
          resultado: !offDea ? 'no_verificado' : norm(offDea.nom_centre) === norm(dea0.centerName) ? 'coincide' : 'no_coincide',
        });
      }
    }

    const diff = checks.some((c) => c.resultado === 'no_coincide');
    const okCount = checks.filter((c) => c.resultado === 'coincide').length;
    const verdict = resp.status !== 200 || isError || diff ? 'FALLO' : okCount >= 2 ? 'ACIERTO' : 'PARCIAL';
    console.log(`S${String(i + 1).padStart(2, '0')} [${verdict}] "${t.label}" (abs=${sc?.abs?.code ?? 'null'}, ${resp.elapsedMs} ms, ${resp.bytes} B) -> ${okCount}/${checks.length} OK`);
    results.push({ domain: 'Salut', query: t.label, status: resp.status, elapsedMs: resp.elapsedMs, bytes: resp.bytes, verdict, checks });
  }
  return results;
}
