import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  HUB_CATALOG,
  UNIFIED_GATEWAY_ID,
  UNIFIED_GATEWAY_URL,
  buildMcpConfigJson,
  buildUnifiedMcpConfigJson,
  renderLlmsTxt,
  validateCatalog,
  type HubEntry
} from '../../src/domain/catalog.js';
import { GATEWAY_SERVER_VERSION } from '../../src/domain/mcpTypes.js';

describe('HUB_CATALOG and generators', () => {
  it('passes catalog integrity validation', () => {
    const result = validateCatalog(HUB_CATALOG);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(HUB_CATALOG).toHaveLength(6);
  });

  it('detects invalid URLs, duplicate IDs, and missing transport fields', () => {
    const badEntries: HubEntry[] = [
      {
        id: 'dup',
        name: 'A',
        version: '1.0.0',
        category: 'poker',
        transport: 'streamable-http',
        webUrl: 'http://insecure.example.com',
        repoUrl: 'https://github.com/20Luisma/a',
        healthSlug: 'same',
        tools: [],
        sources: []
      },
      {
        id: 'dup',
        name: 'B',
        version: '1.0.0',
        category: 'engineering',
        transport: 'stdio',
        webUrl: 'https://example.com',
        repoUrl: 'https://github.com/20Luisma/b',
        healthSlug: 'same',
        tools: [],
        sources: []
      }
    ];
    const result = validateCatalog(badEntries);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('Duplicate id'))).toBe(true);
    expect(result.errors.some((e) => e.includes('Duplicate healthSlug'))).toBe(true);
    expect(result.errors.some((e) => e.includes('must use https://'))).toBe(true);
    expect(result.errors.some((e) => e.includes('requires mcpUrl'))).toBe(true);
    expect(result.errors.some((e) => e.includes('requires stdioCommand'))).toBe(true);
  });

  it('keeps public/data/catalog.json and public/llms.txt in exact sync', async () => {
    const catalogJson = await readFile(path.resolve(process.cwd(), 'public/data/catalog.json'), 'utf8');
    expect(JSON.parse(catalogJson)).toEqual(HUB_CATALOG);

    const llmsTxt = await readFile(path.resolve(process.cwd(), 'public/llms.txt'), 'utf8');
    expect(llmsTxt).toBe(renderLlmsTxt(HUB_CATALOG));
  });

  it('builds valid MCP configuration JSON for standard and vscode formats', () => {
    const standard = JSON.parse(
      buildMcpConfigJson(['radar-vivienda-bcn', 'radar-escola-cat', 'itv-calidad'], 'standard')
    ) as { mcpServers: Record<string, Record<string, unknown>> };
    expect(standard.mcpServers['radar-vivienda-bcn']).toEqual({
      url: 'https://viviendabcn.creawebes.com/mcp'
    });
    expect(standard.mcpServers['radar-escola-cat']).toEqual({
      url: 'https://escola.creawebes.com/mcp'
    });
    expect(standard.mcpServers['itv-calidad']).toEqual({
      command: 'npx',
      args: ['-y', 'itv-calidad', '--mcp']
    });

    const vscode = JSON.parse(
      buildMcpConfigJson(['radar-salut-cat', 'itv-calidad'], 'vscode')
    ) as { servers: Record<string, Record<string, unknown>> };
    expect(vscode.servers['radar-salut-cat']).toEqual({
      type: 'http',
      url: 'https://salut.creawebes.com/mcp'
    });
    expect(vscode.servers['itv-calidad']).toEqual({
      type: 'stdio',
      command: 'npx',
      args: ['-y', 'itv-calidad', '--mcp']
    });
  });

  it('builds valid unified gateway config JSON with optional itv-calidad stdio', () => {
    const standard = JSON.parse(buildUnifiedMcpConfigJson('standard', false)) as {
      mcpServers: Record<string, Record<string, unknown>>;
    };
    expect(standard.mcpServers[UNIFIED_GATEWAY_ID]).toEqual({ url: UNIFIED_GATEWAY_URL });
    expect(standard.mcpServers['itv-calidad']).toBeUndefined();

    const vscode = JSON.parse(buildUnifiedMcpConfigJson('vscode', true)) as {
      servers: Record<string, Record<string, unknown>>;
    };
    expect(vscode.servers[UNIFIED_GATEWAY_ID]).toEqual({ type: 'http', url: UNIFIED_GATEWAY_URL });
    expect(vscode.servers['itv-calidad']).toEqual({
      type: 'stdio',
      command: 'npx',
      args: ['-y', 'itv-calidad', '--mcp']
    });
  });

  it('keeps package.json, server.json, and GATEWAY_SERVER_VERSION aligned', async () => {
    const rawPkg = await readFile(path.resolve(process.cwd(), 'package.json'), 'utf8');
    const pkg = JSON.parse(rawPkg) as { version: string };
    const raw = await readFile(path.resolve(process.cwd(), 'server.json'), 'utf8');
    const manifest = JSON.parse(raw) as {
      name: string;
      version: string;
      description: string;
      remotes: Array<{ type: string; url: string }>;
    };
    expect(pkg.version).toBe(GATEWAY_SERVER_VERSION);
    expect(manifest.name).toBe('io.github.20Luisma/mcp-creawebes');
    expect(manifest.version).toBe(GATEWAY_SERVER_VERSION);
    expect(manifest.description.length).toBeLessThanOrEqual(100);
    expect(manifest.remotes[0]).toEqual({
      type: 'streamable-http',
      url: UNIFIED_GATEWAY_URL
    });
  });
});
