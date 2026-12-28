export type McpTransport = 'streamable-http' | 'stdio' | 'upstream-client' | 'web-only';
export type HubCategory = 'poker' | 'engineering';
export type McpClientFormat = 'standard' | 'vscode';
export type McpConfigMode = 'unified' | 'individual';

export const UNIFIED_GATEWAY_ID = 'creawebes';
export const UNIFIED_GATEWAY_URL = 'https://mcp.creawebes.com/mcp';

export interface HubEntry {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly category: HubCategory;
  readonly transport: McpTransport;
  readonly webUrl: string;
  readonly repoUrl: string;
  readonly mcpUrl?: string;
  readonly registryId?: string;
  readonly registryUrl?: string;
  readonly glamaUrl?: string;
  readonly upstreamMcpUrl?: string;
  readonly stdioCommand?: string;
  readonly stdioArgs?: readonly string[];
  readonly healthSlug?: string;
  readonly defaultSelected?: boolean;
  readonly tools: readonly string[];
  readonly sources: readonly string[];
}

export interface CatalogValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export const HUB_CATALOG: readonly HubEntry[] = [
  {
    id: 'radar-vivienda-bcn',
    name: 'Radar Vivienda BCN',
    version: '1.1.0',
    category: 'poker',
    transport: 'streamable-http',
    webUrl: 'https://viviendabcn.creawebes.com',
    repoUrl: 'https://github.com/20Luisma/radar-vivienda-bcn',
    mcpUrl: 'https://viviendabcn.creawebes.com/mcp',
    registryId: 'io.github.20Luisma/radar-vivienda-bcn',
    registryUrl: 'https://registry.modelcontextprotocol.io/v0/servers?search=radar-vivienda-bcn',
    glamaUrl: 'https://glama.ai/mcp/connectors/io.github.20Luisma/radar-vivienda-bcn',
    healthSlug: 'viviendabcn',
    defaultSelected: true,
    tools: [
      'buscar_direcciones_barcelona',
      'analizar_coordenadas_barcelona',
      'analizar_direccion_barcelona',
      'comparar_viviendas_barcelona'
    ],
    sources: ['Open Data BCN', 'Catastro', 'ICAEN', 'INCASÒL', 'Bicing GBFS', 'ICGC']
  },
  {
    id: 'radar-salut-cat',
    name: 'Radar Salut CAT',
    version: '0.2.0',
    category: 'poker',
    transport: 'streamable-http',
    webUrl: 'https://salut.creawebes.com',
    repoUrl: 'https://github.com/20Luisma/radar-salut-cat',
    mcpUrl: 'https://salut.creawebes.com/mcp',
    registryId: 'io.github.20Luisma/radar-salut-cat',
    registryUrl: 'https://registry.modelcontextprotocol.io/v0/servers?search=radar-salut-cat',
    healthSlug: 'salut',
    defaultSelected: true,
    tools: [
      'search_catalunya_health_location',
      'get_health_radiografia',
      'list_catalunya_abs'
    ],
    sources: ['Transparència Catalunya', 'SIVIC 2026', 'RCA 2026', 'CatSalut', 'DEA']
  },
  {
    id: 'radar-escola-cat',
    name: 'Radar Escola CAT',
    version: '0.1.0',
    category: 'poker',
    transport: 'streamable-http',
    webUrl: 'https://escola.creawebes.com',
    repoUrl: 'https://github.com/20Luisma/radar-escola-cat',
    mcpUrl: 'https://escola.creawebes.com/mcp',
    registryId: 'io.github.20Luisma/radar-escola-cat',
    registryUrl: 'https://registry.modelcontextprotocol.io/v0/servers?search=radar-escola-cat',
    healthSlug: 'escola',
    defaultSelected: true,
    tools: [
      'list_locations',
      'search_centres',
      'get_centre_detail',
      'get_territory_radiografia'
    ],
    sources: ['Transparència Catalunya 2026/2027', 'kvmv-ahh4', '99md-r3rq', 'wjaf-jxmt']
  },
  {
    id: 'pulso-ine-mcp',
    name: 'Pulso Inmobiliario INE',
    version: '1.0.0',
    category: 'poker',
    transport: 'upstream-client',
    webUrl: 'https://pulso.creawebes.com',
    repoUrl: 'https://github.com/20Luisma/pulso-ine-mcp',
    upstreamMcpUrl: 'https://github.com/es-ine/mcp',
    healthSlug: 'pulso',
    tools: [
      'ine_select_operation',
      'ine_select_multiple_tables',
      'ine_select_multiple_table_groups',
      'ine_select_multiple_values',
      'ine_select_multiple_table_data'
    ],
    sources: ['INEbase (es-ine/mcp)', 'ADRH 30824', 'Padrón 29005', 'IPV 80270', 'ETDP 6150', 'HPT 76317']
  },
  {
    id: 'itv-calidad',
    name: 'ITV de Código',
    version: '1.12.0',
    category: 'engineering',
    transport: 'stdio',
    webUrl: 'https://github.com/20Luisma/itv-calidad',
    repoUrl: 'https://github.com/20Luisma/itv-calidad',
    glamaUrl: 'https://glama.ai/mcp/servers/20Luisma/itv-calidad',
    stdioCommand: 'npx',
    stdioArgs: ['-y', 'itv-calidad', '--mcp'],
    defaultSelected: false,
    tools: [
      'run_itv',
      'list_itv_stations',
      'get_security_checklist',
      'prepare_domain_invariant_audit'
    ],
    sources: ['CLI npx', 'VS Code / Open VSX', 'GitHub Action', 'Docker GHCR', 'Agent Skill']
  },
  {
    id: 'margen-ia',
    name: 'Simulador de Margen IA',
    version: '1.0.0',
    category: 'engineering',
    transport: 'web-only',
    webUrl: 'https://margen.creawebes.com',
    repoUrl: 'https://github.com/20Luisma/margen-ia',
    healthSlug: 'margen',
    tools: [],
    sources: ['Tarifario determinista 8 LLMs', 'Coste esquemas MCP', 'Prompt Caching']
  }
];

export const ALLOWED_HEALTH_SLUGS: ReadonlySet<string> = new Set(
  HUB_CATALOG.map((entry) => entry.healthSlug).filter((slug): slug is string => typeof slug === 'string')
);

function isHttpsUrl(url: string): boolean {
  return url.startsWith('https://');
}

function validateEntryUrls(entry: HubEntry, errors: string[]): void {
  const urlFields: ReadonlyArray<readonly [string, string | undefined]> = [
    ['webUrl', entry.webUrl],
    ['repoUrl', entry.repoUrl],
    ['mcpUrl', entry.mcpUrl],
    ['registryUrl', entry.registryUrl],
    ['glamaUrl', entry.glamaUrl],
    ['upstreamMcpUrl', entry.upstreamMcpUrl]
  ];
  for (const [field, value] of urlFields) {
    if (value !== undefined && !isHttpsUrl(value)) {
      errors.push(`${entry.id}: '${field}' must use https://`);
    }
  }
}

export function validateCatalog(entries: readonly HubEntry[]): CatalogValidationResult {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();

  for (const entry of entries) {
    if (seenIds.has(entry.id)) {
      errors.push(`Duplicate id: ${entry.id}`);
    }
    seenIds.add(entry.id);

    if (entry.healthSlug !== undefined) {
      if (seenSlugs.has(entry.healthSlug)) {
        errors.push(`Duplicate healthSlug: ${entry.healthSlug}`);
      }
      seenSlugs.add(entry.healthSlug);
    }

    validateEntryUrls(entry, errors);

    if (entry.transport === 'streamable-http' && !entry.mcpUrl) {
      errors.push(`${entry.id}: streamable-http entry requires mcpUrl`);
    }
    if (entry.transport === 'stdio' && (!entry.stdioCommand || !entry.stdioArgs?.length)) {
      errors.push(`${entry.id}: stdio entry requires stdioCommand and stdioArgs`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function buildMcpConfigJson(
  selectedIds: readonly string[],
  format: McpClientFormat = 'standard',
  entries: readonly HubEntry[] = HUB_CATALOG
): string {
  const selected = new Set(selectedIds);
  const map: Record<string, Record<string, unknown>> = {};

  for (const entry of entries) {
    if (!selected.has(entry.id)) continue;
    if (entry.transport === 'streamable-http' && entry.mcpUrl) {
      map[entry.id] =
        format === 'vscode'
          ? { type: 'http', url: entry.mcpUrl }
          : { url: entry.mcpUrl };
    } else if (entry.transport === 'stdio' && entry.stdioCommand && entry.stdioArgs) {
      map[entry.id] =
        format === 'vscode'
          ? { type: 'stdio', command: entry.stdioCommand, args: [...entry.stdioArgs] }
          : { command: entry.stdioCommand, args: [...entry.stdioArgs] };
    }
  }

  const rootKey = format === 'vscode' ? 'servers' : 'mcpServers';
  return JSON.stringify({ [rootKey]: map }, null, 2);
}

export function buildUnifiedMcpConfigJson(
  format: McpClientFormat = 'standard',
  includeItvStdio = false,
  entries: readonly HubEntry[] = HUB_CATALOG
): string {
  const map: Record<string, Record<string, unknown>> = {
    [UNIFIED_GATEWAY_ID]:
      format === 'vscode'
        ? { type: 'http', url: UNIFIED_GATEWAY_URL }
        : { url: UNIFIED_GATEWAY_URL }
  };

  if (includeItvStdio) {
    const itv = entries.find((entry) => entry.id === 'itv-calidad');
    if (itv?.stdioCommand && itv.stdioArgs?.length) {
      map[itv.id] =
        format === 'vscode'
          ? { type: 'stdio', command: itv.stdioCommand, args: [...itv.stdioArgs] }
          : { command: itv.stdioCommand, args: [...itv.stdioArgs] };
    }
  }

  const rootKey = format === 'vscode' ? 'servers' : 'mcpServers';
  return JSON.stringify({ [rootKey]: map }, null, 2);
}

export function renderLlmsTxt(entries: readonly HubEntry[] = HUB_CATALOG): string {
  const poker = entries.filter((entry) => entry.category === 'poker');
  const engineering = entries.filter((entry) => entry.category === 'engineering');

  const lines: string[] = [
    '# CREAWEBES MCP Hub (mcp.creawebes.com)',
    '',
    '> Public index of open-data web applications and Model Context Protocol (MCP) servers maintained by CREAWEBES (MIT License, official CC BY 4.0 sources, zero paid API keys, zero user tracking).',
    '',
    '- Hub URL: https://mcp.creawebes.com',
    `- Unified Meta-MCP Gateway: POST ${UNIFIED_GATEWAY_URL} (Streamable HTTP JSON-RPC 2.0, 17 read-only tools: 14 domain tools across Vivienda BCN, Salut CAT, Escola CAT, Pulso INE + analizar_zona_catalunya, plus 3 curated Zero-PII statistical explorer tools over 8 verified CC BY 4.0 datasets)`,
    '- Source Code (MIT): https://github.com/20Luisma/mcp-creawebes',
    '- Catalog JSON: https://mcp.creawebes.com/data/catalog.json',
    '- Legal & Sources: https://mcp.creawebes.com/legal.html',
    '- Official MCP Registry namespace: `io.github.20Luisma/*`',
    '',
    '## Open-Data & MCP Poker',
    ''
  ];

  for (const entry of poker) {
    const endpoint = entry.mcpUrl ? ` | MCP: ${entry.mcpUrl}` : entry.upstreamMcpUrl ? ` | Upstream MCP: ${entry.upstreamMcpUrl}` : '';
    const toolsText = entry.tools.length > 0 ? ` | Tools: ${entry.tools.join(', ')}` : '';
    lines.push(`- **${entry.name}** (v${entry.version}) — Web: ${entry.webUrl}${endpoint} | Repo: ${entry.repoUrl}${toolsText}`);
  }

  lines.push('', '## Engineering & Quality Tools', '');

  for (const entry of engineering) {
    const cmd = entry.stdioCommand && entry.stdioArgs ? ` | stdio: \`${entry.stdioCommand} ${entry.stdioArgs.join(' ')}\`` : '';
    const toolsText = entry.tools.length > 0 ? ` | Tools: ${entry.tools.join(', ')}` : '';
    lines.push(`- **${entry.name}** (v${entry.version}) — Web: ${entry.webUrl}${cmd} | Repo: ${entry.repoUrl}${toolsText}`);
  }

  lines.push(
    '',
    '## Disclaimer',
    '',
    'All projects listed here are independent, unofficial open-source tools by CREAWEBES (MIT License). Official data is fetched from public authorities (CC BY 4.0) without personal user tracking, paid keys, or arbitrary rankings.'
  );

  return `${lines.join('\n')}\n`;
}
