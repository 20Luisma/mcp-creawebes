import {
  buildClientConfig,
  buildUnifiedClientConfig,
  copyText,
  UNIFIED_GATEWAY_URL
} from './configBuilder.js';
import { I18N } from './i18n.js';

const STORAGE_LANG_KEY = 'mcp-creawebes-lang';
const STORAGE_THEME_KEY = 'mcp-creawebes-theme';

function safeGetStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be blocked in private contexts or restricted iframes
  }
}

const state = {
  lang: 'es',
  theme: 'light',
  configMode: 'unified',
  entries: [],
  health: {}
};

function t(key) {
  const dict = I18N[state.lang] ?? I18N.es;
  return dict[key] ?? I18N.es[key] ?? key;
}

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function createExternalLink(href, label, className) {
  const link = createEl('a', className, label);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function getBadgeInfo(entry) {
  if (!entry.healthSlug) {
    return { text: t('badgeLocal'), cls: 'card-badge' };
  }
  const status = state.health[entry.healthSlug];
  if (status === 'live') {
    return { text: t('badgeLive'), cls: 'card-badge is-live' };
  }
  if (status === 'offline') {
    return { text: t('badgeOffline'), cls: 'card-badge is-offline' };
  }
  return { text: t('badgeChecking'), cls: 'card-badge' };
}

function buildCopyButton(labelKey, value) {
  const copyBtn = createEl('button', 'btn btn-sm', t(labelKey));
  copyBtn.type = 'button';
  copyBtn.addEventListener('click', async () => {
    try {
      await copyText(value);
      copyBtn.textContent = t('copied');
    } catch {
      copyBtn.textContent = t('copyFailed');
    }
    window.setTimeout(() => {
      copyBtn.textContent = t(labelKey);
    }, 1800);
  });
  return copyBtn;
}

function buildCardActions(entry) {
  const actions = createEl('div', 'card-actions');
  actions.appendChild(createExternalLink(entry.webUrl, t('btnOpenWeb'), 'btn btn-primary btn-sm'));

  if (entry.transport === 'streamable-http' && entry.mcpUrl) {
    actions.appendChild(buildCopyButton('btnCopyMcp', entry.mcpUrl));
  } else if (entry.transport === 'stdio' && entry.stdioCommand && entry.stdioArgs) {
    const cmd = `${entry.stdioCommand} ${entry.stdioArgs.join(' ')}`;
    actions.appendChild(buildCopyButton('btnCopyStdio', cmd));
  }

  if (entry.registryUrl) {
    actions.appendChild(createExternalLink(entry.registryUrl, t('btnRegistry'), 'action-link'));
  }
  if (entry.glamaUrl) {
    actions.appendChild(createExternalLink(entry.glamaUrl, t('btnGlama'), 'action-link'));
  }
  if (entry.upstreamMcpUrl) {
    actions.appendChild(createExternalLink(entry.upstreamMcpUrl, t('btnUpstream'), 'action-link'));
  }
  actions.appendChild(createExternalLink(entry.repoUrl, t('btnGithub'), 'action-link'));
  return actions;
}

function renderCard(entry, indexNumber) {
  const card = createEl('article', 'hub-card');
  card.dataset.entryId = entry.id;

  const indexCol = createEl('div', 'card-index', String(indexNumber).padStart(2, '0'));
  const body = createEl('div', 'card-body');

  const top = createEl('div', 'card-top');
  const titleGroup = createEl('div', 'card-title-group');
  titleGroup.appendChild(createEl('h3', '', entry.name));
  titleGroup.appendChild(createEl('p', 'card-meta', `v${entry.version} · ${entry.transport}`));
  const badgeInfo = getBadgeInfo(entry);
  const badge = createEl('span', badgeInfo.cls, badgeInfo.text);
  badge.dataset.badgeFor = entry.healthSlug ?? entry.id;
  top.append(titleGroup, badge);
  body.appendChild(top);

  const dict = I18N[state.lang] ?? I18N.es;
  body.appendChild(createEl('p', 'card-desc', dict.descriptions[entry.id] ?? ''));

  const exampleText = dict.examples?.[entry.id];
  if (exampleText) {
    body.appendChild(createEl('p', 'card-example', exampleText));
  }

  if (entry.sources.length > 0) {
    const sourceLine = createEl('p', 'card-detail-line');
    sourceLine.appendChild(createEl('span', 'card-detail-label', t('sourcesLabel')));
    sourceLine.appendChild(document.createTextNode(entry.sources.join(' · ')));
    body.appendChild(sourceLine);
  }

  if (entry.tools.length > 0) {
    const toolsLine = createEl('div', 'card-detail-line tool-row');
    toolsLine.appendChild(createEl('span', 'card-detail-label', t('toolsLabel')));
    for (const tool of entry.tools) {
      toolsLine.appendChild(createEl('code', 'tool-chip', tool));
    }
    body.appendChild(toolsLine);
  }

  body.appendChild(buildCardActions(entry));
  card.append(indexCol, body);
  return card;
}

function renderCatalog() {
  const pokerGrid = document.getElementById('poker-grid');
  const engineeringGrid = document.getElementById('engineering-grid');
  if (!pokerGrid || !engineeringGrid) return;

  pokerGrid.replaceChildren();
  engineeringGrid.replaceChildren();

  let indexNumber = 1;
  for (const entry of state.entries) {
    const target = entry.category === 'poker' ? pokerGrid : engineeringGrid;
    target.appendChild(renderCard(entry, indexNumber));
    indexNumber += 1;
  }
}

function updateStatusPill() {
  const pill = document.getElementById('ecosystem-status');
  if (!pill) return;
  const slugs = state.entries.map((entry) => entry.healthSlug).filter(Boolean);
  const checked = slugs.filter((slug) => state.health[slug] !== undefined);
  if (checked.length === 0) {
    pill.textContent = t('statusChecking');
    pill.className = 'status-pill';
    return;
  }
  const okCount = slugs.filter((slug) => state.health[slug] === 'live').length;
  pill.textContent = t('statusSummary')
    .replace('{ok}', String(okCount))
    .replace('{total}', String(slugs.length));
  pill.className = okCount === slugs.length ? 'status-pill is-ok' : 'status-pill is-warn';
}

function applyTranslations() {
  document.documentElement.lang = state.lang;
  document.title = t('pageTitle');

  const elements = document.querySelectorAll('[data-i18n]');
  for (const el of elements) {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  }

  for (const code of ['es', 'en', 'ca']) {
    const btn = document.getElementById(`btn-lang-${code}`);
    if (btn) btn.setAttribute('aria-pressed', String(state.lang === code));
  }

  const themeBtn = document.getElementById('btn-theme');
  if (themeBtn) {
    themeBtn.textContent = state.theme === 'dark' ? t('themeLight') : t('themeDark');
    themeBtn.setAttribute('aria-pressed', String(state.theme === 'dark'));
  }

  renderCatalog();
  updateStatusPill();
  updateConfigModeUI();
}

function updateConfigModeUI() {
  const isUnified = state.configMode === 'unified';
  const unifiedBtn = document.getElementById('btn-mode-unified');
  const individualBtn = document.getElementById('btn-mode-individual');
  const hint = document.getElementById('config-mode-hint');

  unifiedBtn?.setAttribute('aria-pressed', String(isUnified));
  individualBtn?.setAttribute('aria-pressed', String(!isUnified));
  if (hint) {
    hint.textContent = isUnified ? t('modeHintUnified') : t('modeHintIndividual');
  }

  const individualItems = document.querySelectorAll('.individual-only');
  for (const item of individualItems) {
    if (item instanceof HTMLElement) {
      item.hidden = isUnified;
    }
  }
}

function updateConfigPreview() {
  const output = document.getElementById('mcp-config-output');
  const formatSelect = document.getElementById('client-format');
  if (!output || !(formatSelect instanceof HTMLSelectElement)) return;

  const format = formatSelect.value === 'vscode' ? 'vscode' : 'standard';
  if (state.configMode === 'unified') {
    const itvBox = document.getElementById('chk-itv-calidad');
    const includeItv = itvBox instanceof HTMLInputElement && itvBox.checked;
    output.textContent = buildUnifiedClientConfig(state.entries, format, includeItv);
    return;
  }

  const checkboxes = document.querySelectorAll('.checkbox-group input[type="checkbox"]');
  const selectedIds = [];
  for (const box of checkboxes) {
    if (box instanceof HTMLInputElement && box.checked) selectedIds.push(box.value);
  }
  output.textContent = buildClientConfig(state.entries, selectedIds, format);
}

async function checkAllServices() {
  const slugs = state.entries.map((entry) => entry.healthSlug).filter(Boolean);
  await Promise.allSettled(
    slugs.map(async (slug) => {
      try {
        const res = await fetch(`/status/${encodeURIComponent(slug)}`);
        state.health[slug] = res.ok ? 'live' : 'offline';
      } catch {
        state.health[slug] = 'offline';
      }
    })
  );
  renderCatalog();
  updateStatusPill();
}

function bindEvents() {
  for (const code of ['es', 'en', 'ca']) {
    const btn = document.getElementById(`btn-lang-${code}`);
    btn?.addEventListener('click', () => {
      state.lang = code;
      safeSetStorage(STORAGE_LANG_KEY, code);
      applyTranslations();
    });
  }

  const themeBtn = document.getElementById('btn-theme');
  themeBtn?.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    safeSetStorage(STORAGE_THEME_KEY, state.theme);
    applyTranslations();
  });

  const setMode = (mode) => {
    state.configMode = mode;
    updateConfigModeUI();
    updateConfigPreview();
  };
  document.getElementById('btn-mode-unified')?.addEventListener('click', () => setMode('unified'));
  document.getElementById('btn-mode-individual')?.addEventListener('click', () => setMode('individual'));

  const copyUnifiedBtn = document.getElementById('btn-copy-unified-url');
  copyUnifiedBtn?.addEventListener('click', async () => {
    try {
      await copyText(UNIFIED_GATEWAY_URL);
      copyUnifiedBtn.textContent = t('copied');
    } catch {
      copyUnifiedBtn.textContent = t('copyFailed');
    }
    window.setTimeout(() => {
      copyUnifiedBtn.textContent = t('btnCopyUnifiedUrl');
    }, 1800);
  });

  const checkboxes = document.querySelectorAll('.checkbox-group input[type="checkbox"]');
  for (const box of checkboxes) {
    box.addEventListener('change', updateConfigPreview);
  }

  document.getElementById('client-format')?.addEventListener('change', updateConfigPreview);

  const copyBtn = document.getElementById('btn-copy-config');
  const feedback = document.getElementById('copy-feedback');
  copyBtn?.addEventListener('click', async () => {
    const output = document.getElementById('mcp-config-output');
    if (!output || !output.textContent) return;
    try {
      await copyText(output.textContent);
      if (feedback) feedback.textContent = t('copied');
    } catch {
      if (feedback) feedback.textContent = t('copyFailed');
    }
    window.setTimeout(() => {
      if (feedback) feedback.textContent = '';
    }, 2000);
  });
}

async function init() {
  const savedLang = safeGetStorage(STORAGE_LANG_KEY);
  if (savedLang && Object.prototype.hasOwnProperty.call(I18N, savedLang)) {
    state.lang = savedLang;
  }
  const savedTheme = safeGetStorage(STORAGE_THEME_KEY);
  if (savedTheme === 'light' || savedTheme === 'dark') {
    state.theme = savedTheme;
  }
  document.documentElement.setAttribute('data-theme', state.theme);

  bindEvents();
  try {
    const res = await fetch('/data/catalog.json');
    if (res.ok) state.entries = await res.json();
  } catch {
    state.entries = [];
  }

  applyTranslations();
  updateConfigPreview();
  await checkAllServices();
}

void init();
