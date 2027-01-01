import http from 'node:http';
import https from 'node:https';
import { sleep } from './clients.mjs';

const OWASP_HEADERS = [
  'content-security-policy',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy'
];

function rawPathRequest(baseUrl, path, method = 'GET') {
  const parsed = new URL(baseUrl);
  const transport = parsed.protocol === 'https:' ? https : http;
  const start = Date.now();
  return new Promise((resolve) => {
    const req = transport.request(
      { hostname: parsed.hostname, port: parsed.port || undefined, path, method },
      (res) => {
        res.resume();
        res.on('end', () => resolve({ status: res.statusCode ?? 0, elapsedMs: Date.now() - start, headers: res.headers, text: '' }));
      }
    );
    req.setTimeout(10_000, () => req.destroy(new Error('timeout')));
    req.on('error', () => resolve({ status: 0, elapsedMs: Date.now() - start, headers: {}, text: '' }));
    req.end();
  });
}

async function runHttp(t, baseUrl, checks) {
  await sleep(600);
  if (t.rawPath) {
    const res = await rawPathRequest(baseUrl, t.path, t.method);
    const ok = (t.expectStatuses ?? [t.expectStatus]).includes(res.status);
    checks.push({ field: 'status_no_500', resultado: ok && res.status !== 500 ? 'coincide' : 'no_coincide' });
    return { status: res.status, elapsedMs: res.elapsedMs };
  }
  const start = Date.now();
  const headers = {};
  let body;
  if (t.bodySize) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'a'.repeat(t.bodySize) } });
  } else if (t.rawBody !== undefined) {
    headers['content-type'] = 'application/json';
    body = t.rawBody;
  }
  const res = await fetch(`${baseUrl}${t.path}`, { method: t.method, headers, body });
  const text = await res.text();
  const expected = t.expectStatuses ?? [t.expectStatus];
  checks.push({ field: 'status', resultado: expected.includes(res.status) ? 'coincide' : 'no_coincide' });
  if (t.checkOwasp) {
    const allPresent = OWASP_HEADERS.every((h) => Boolean(res.headers.get(h)));
    checks.push({ field: 'owasp_headers', resultado: allPresent ? 'coincide' : 'no_coincide' });
  }
  if (t.checkCors) {
    checks.push({ field: 'cors_wildcard', resultado: res.headers.get('access-control-allow-origin') === '*' ? 'coincide' : 'no_coincide' });
  }
  if (t.expectText) {
    checks.push({ field: 'body_text', resultado: text.includes(t.expectText) ? 'coincide' : 'no_coincide' });
  }
  if (t.expectCatalogCount !== undefined) {
    const parsed = JSON.parse(text);
    const count = Array.isArray(parsed) ? parsed.length : 0;
    checks.push({ field: 'catalog_count', resultado: count === t.expectCatalogCount ? 'coincide' : 'no_coincide' });
  }
  return { status: res.status, elapsedMs: Date.now() - start };
}

async function runRpc(t, baseUrl, checks) {
  await sleep(600);
  const start = Date.now();
  const res = await fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify(t.payload)
  });
  const json = await res.json();
  checks.push({ field: 'http_200', resultado: res.status === 200 ? 'coincide' : 'no_coincide' });
  if (t.check === 'initialize_2025_06_18') {
    const r = json.result ?? {};
    checks.push({ field: 'protocol_version', resultado: r.protocolVersion === '2025-06-18' && r.serverInfo?.version === '0.3.0' ? 'coincide' : 'no_coincide' });
    checks.push({ field: 'instructions', resultado: String(r.instructions ?? '').includes('analizar_zona_catalunya') && String(r.instructions ?? '').includes('CC BY 4.0') ? 'coincide' : 'no_coincide' });
  } else if (t.check === 'tools_list_17') {
    const tools = json.result?.tools ?? [];
    const allRo = tools.length === 17 && tools.every((x) => x.annotations?.readOnlyHint === true && x.annotations?.destructiveHint === false);
    checks.push({ field: 'tools_17_readonly', resultado: allRo ? 'coincide' : 'no_coincide' });
  } else if (t.check === 'rpc_error') {
    checks.push({ field: 'rpc_error_code', resultado: json.error?.code === t.expectedCode ? 'coincide' : 'no_coincide' });
  }
  return { status: res.status, elapsedMs: Date.now() - start };
}

async function runParallel(t, mcp, checks) {
  await sleep(2500);
  const start = Date.now();
  const responses = await Promise.all(t.calls.map((c) => mcp.callTool(c.tool, c.args)));
  for (let i = 0; i < t.calls.length; i++) {
    const c = t.calls[i];
    const r = responses[i];
    const hasKey = r.raw?.result?.structuredContent && (c.expectKey in r.raw.result.structuredContent);
    checks.push({ field: c.tool, resultado: r.status === 200 && r.raw?.result?.isError === false && hasKey ? 'coincide' : 'no_coincide' });
  }
  return { status: 200, elapsedMs: Date.now() - start };
}

async function runCacheHit(t, mcp, checks) {
  const isIne = t.tool === 'obtener_ficha_ine_municipio';
  await sleep(isIne ? 6500 : 2000);
  const first = await mcp.callTool(t.tool, t.args);
  await sleep(isIne ? 6500 : 500);
  const second = await mcp.callTool(t.tool, t.args);
  const sc1 = first.raw?.result?.structuredContent;
  const sc2 = second.raw?.result?.structuredContent;
  const okBoth = first.status === 200 && second.status === 200 && first.raw?.result?.isError === false && second.raw?.result?.isError === false;
  checks.push({ field: 'both_ok', resultado: okBoth ? 'coincide' : 'no_coincide' });
  checks.push({ field: 'second_fast', resultado: second.elapsedMs <= t.maxSecondMs ? 'coincide' : 'no_coincide' });
  const consistent = t.check === 'ine'
    ? sc1?.territorio?.codigoIne && sc1.territorio.codigoIne === sc2?.territorio?.codigoIne
    : sc1?.radiografia?.catastro?.cadastralRef && sc1.radiografia.catastro.cadastralRef === sc2?.radiografia?.catastro?.cadastralRef;
  checks.push({ field: 'consistent', resultado: consistent ? 'coincide' : 'no_coincide' });
  return { status: second.status, elapsedMs: second.elapsedMs };
}

export async function verifyProtocolList(targets, mcp, baseUrl) {
  const results = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const checks = [];
    let meta;
    if (t.kind === 'http') meta = await runHttp(t, baseUrl, checks);
    else if (t.kind === 'rpc') meta = await runRpc(t, baseUrl, checks);
    else if (t.kind === 'parallel') meta = await runParallel(t, mcp, checks);
    else meta = await runCacheHit(t, mcp, checks);

    const diff = checks.some((c) => c.resultado === 'no_coincide');
    const okCount = checks.filter((c) => c.resultado === 'coincide').length;
    const verdict = diff ? 'FALLO' : 'ACIERTO';
    console.log(`P${String(i + 1).padStart(2, '0')} [${verdict}] "${t.label}" (${meta.elapsedMs} ms) -> ${okCount}/${checks.length} OK`);
    results.push({ domain: 'Protocol', query: t.label, status: meta.status, elapsedMs: meta.elapsedMs, verdict, checks });
  }
  return results;
}
