export const UNIFIED_GATEWAY_ID = 'creawebes';
export const UNIFIED_GATEWAY_URL = 'https://mcp.creawebes.com/mcp';

export function buildClientConfig(entries, selectedIds, format) {
  const selected = new Set(selectedIds);
  const map = {};

  for (const entry of entries) {
    if (!selected.has(entry.id)) continue;
    if (entry.transport === 'streamable-http' && entry.mcpUrl) {
      map[entry.id] = format === 'vscode' ? { type: 'http', url: entry.mcpUrl } : { url: entry.mcpUrl };
    } else if (entry.transport === 'stdio' && entry.stdioCommand && Array.isArray(entry.stdioArgs)) {
      map[entry.id] =
        format === 'vscode'
          ? { type: 'stdio', command: entry.stdioCommand, args: [...entry.stdioArgs] }
          : { command: entry.stdioCommand, args: [...entry.stdioArgs] };
    }
  }

  const rootKey = format === 'vscode' ? 'servers' : 'mcpServers';
  return JSON.stringify({ [rootKey]: map }, null, 2);
}

export function buildUnifiedClientConfig(entries, format, includeItvStdio) {
  const map = {
    [UNIFIED_GATEWAY_ID]:
      format === 'vscode'
        ? { type: 'http', url: UNIFIED_GATEWAY_URL }
        : { url: UNIFIED_GATEWAY_URL }
  };

  if (includeItvStdio) {
    const itv = entries.find((entry) => entry.id === 'itv-calidad');
    if (itv && itv.stdioCommand && Array.isArray(itv.stdioArgs)) {
      map[itv.id] =
        format === 'vscode'
          ? { type: 'stdio', command: itv.stdioCommand, args: [...itv.stdioArgs] }
          : { command: itv.stdioCommand, args: [...itv.stdioArgs] };
    }
  }

  const rootKey = format === 'vscode' ? 'servers' : 'mcpServers';
  return JSON.stringify({ [rootKey]: map }, null, 2);
}

export async function copyText(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', 'true');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  return ok;
}
