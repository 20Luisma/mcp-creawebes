export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function norm(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normAbsCode(code) {
  return String(code ?? '').trim().replace(/^0+/, '') || '0';
}

export function computeVarPct(latest, prev) {
  if (typeof latest !== 'number' || typeof prev !== 'number' || prev === 0) return null;
  return Math.round(((latest - prev) / Math.abs(prev)) * 1000) / 10;
}

export function formatInePeriod(point) {
  if (!point || point.Anyo === undefined) return 'N/A';
  const fk = Number(point.FK_Periodo);
  if (fk === 28 || point.T3_Periodo === 'A') return `${point.Anyo}`;
  if (fk >= 1 && fk <= 12) return `M${String(fk).padStart(2, '0')} ${point.Anyo}`;
  if (fk >= 19 && fk <= 22) return `T${fk - 18} ${point.Anyo}`;
  return point.T3_Periodo ? `${point.T3_Periodo} ${point.Anyo}` : `${point.Anyo}`;
}

export function findPrevSamePeriod(pts, latest) {
  if (!latest || latest.Anyo === undefined) return undefined;
  return pts.find(
    (p) => p.Anyo === latest.Anyo - 1 && p.FK_Periodo === latest.FK_Periodo && typeof p.Valor === 'number',
  );
}

export function createMcpClient(url, timeoutMs = 45_000) {
  let rpcId = 1;

  async function post(body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const start = Date.now();
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      const text = await res.text();
      let raw = null;
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('text/event-stream')) {
        const lines = text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).filter(Boolean);
        raw = lines.length > 0 ? JSON.parse(lines[lines.length - 1]) : null;
      } else if (text.trim()) {
        raw = JSON.parse(text);
      }
      return { status: res.status, elapsedMs: Date.now() - start, bytes: Buffer.byteLength(text), raw, error: null };
    } catch (err) {
      return { status: 0, elapsedMs: Date.now() - start, bytes: 0, raw: null, error: String(err) };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async init() {
      const res = await post({
        jsonrpc: '2.0',
        id: rpcId++,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'mcp-creawebes-live-suite', version: '1.0.0' },
        },
      });
      if (res.status !== 200) {
        throw new Error(`MCP init failed: HTTP ${res.status} ${res.error ?? ''}`);
      }
      await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
      return res;
    },
    callTool(name, args) {
      return post({
        jsonrpc: '2.0',
        id: rpcId++,
        method: 'tools/call',
        params: { name, arguments: args },
      });
    },
  };
}

export function createOfficialFetcher() {
  const cache = new Map();
  return async function fetchJson(url, timeoutMs = 20_000) {
    if (cache.has(url)) return cache.get(url);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      await sleep(220);
      const res = await fetch(url, { headers: { accept: 'application/json' }, signal: ctrl.signal });
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      const entry = { url, httpStatus: res.status, ok: res.ok, json };
      cache.set(url, entry);
      return entry;
    } catch (err) {
      const entry = { url, httpStatus: 0, ok: false, json: null, error: String(err) };
      cache.set(url, entry);
      return entry;
    } finally {
      clearTimeout(timer);
    }
  };
}
