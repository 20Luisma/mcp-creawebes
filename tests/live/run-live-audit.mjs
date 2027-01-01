import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMcpClient, createOfficialFetcher } from './lib/clients.mjs';
import { verifyCompositeList } from './lib/verifyComposite.mjs';
import { verifyDirectToolList } from './lib/verifyDirectTools.mjs';
import { verifyDirtyList } from './lib/verifyDirty.mjs';
import { verifyEscolaList } from './lib/verifyEscola.mjs';
import { verifyExplorerList } from './lib/verifyExplorer.mjs';
import { verifyIneList } from './lib/verifyIne.mjs';
import { verifyProtocolList } from './lib/verifyProtocol.mjs';
import { verifySalutList } from './lib/verifySalut.mjs';
import { verifyViviendaList } from './lib/verifyVivienda.mjs';

const VALID_BATCH_REGEX = /^[a-z0-9-]+$/;
const BASE_DIR = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  let batch = 'regression';
  let url = process.env.MCP_LIVE_URL || 'https://mcp.creawebes.com/mcp';
  let saveReport = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--batch' && argv[i + 1]) batch = argv[++i];
    else if (argv[i] === '--url' && argv[i + 1]) url = argv[++i];
    else if (argv[i] === '--save-report') saveReport = true;
  }
  return { batch, url, saveReport };
}

const { batch, url, saveReport } = parseArgs(process.argv.slice(2));
if (!VALID_BATCH_REGEX.test(batch)) {
  console.error(`Nombre de lote inválido: "${batch}" (solo a-z, 0-9 y guiones).`);
  process.exit(1);
}

const batchPath = path.join(BASE_DIR, 'batches', `${batch}.json`);
const manifest = JSON.parse(readFileSync(batchPath, 'utf8'));
const mcp = createMcpClient(url);
const fetchJson = createOfficialFetcher();

console.log(`=== LIVE AUDIT: ${manifest.name} (${url}) ===`);
await mcp.init();

const bicingById = new Map();
if ((manifest.vivienda?.length ?? 0) > 0) {
  const gbfs = await fetchJson('https://barcelona.publicbikesystem.net/customer/ube/gbfs/v1/en/station_information');
  for (const s of gbfs.json?.data?.stations ?? []) {
    bicingById.set(String(s.station_id), s);
  }
}

const vivienda = await verifyViviendaList(manifest.vivienda ?? [], mcp, fetchJson, bicingById);
const salut = await verifySalutList(manifest.salut ?? [], mcp, fetchJson);
const ine = await verifyIneList(manifest.ine ?? [], mcp, fetchJson);
const escola = await verifyEscolaList(manifest.escola ?? [], mcp, fetchJson);
const composite = await verifyCompositeList(manifest.composite ?? [], mcp, fetchJson);
const explorer = await verifyExplorerList(manifest.explorer ?? [], mcp, fetchJson);
const dirty = await verifyDirtyList(manifest.dirty ?? [], mcp);
const directTools = await verifyDirectToolList(manifest.directTools ?? [], mcp, fetchJson);
const protocol = await verifyProtocolList(manifest.protocol ?? [], mcp, new URL(url).origin);

const all = [...vivienda, ...salut, ...ine, ...escola, ...composite, ...explorer, ...dirty, ...directTools, ...protocol];
const aciertos = all.filter((r) => r.verdict === 'ACIERTO').length;
const fallos = all.filter((r) => r.verdict === 'FALLO').length;
const parciales = all.filter((r) => r.verdict === 'PARCIAL').length;
console.log(`\nRESUMEN (${manifest.name}): ${aciertos}/${all.length} exactas | ${fallos} fallos | ${parciales} parciales`);

if (saveReport) {
  const reportsDir = path.join(BASE_DIR, 'reports');
  mkdirSync(reportsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = path.join(reportsDir, `${batch}-${stamp}.json`);
  writeFileSync(outPath, JSON.stringify({ batch: manifest.name, url, aciertos, fallos, parciales, results: all }, null, 2), 'utf8');
  console.log(`Informe guardado en: ${outPath}`);
}

process.exit(fallos === 0 && parciales === 0 ? 0 : 1);
