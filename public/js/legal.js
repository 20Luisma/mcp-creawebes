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

const LEGAL_SOURCES = [
  {
    label: 'Transparència Catalunya — Llicència Oberta d’Ús d’Informació (compatible CC BY 4.0)',
    url: 'https://web.gencat.cat/es/generalitat/dades-indicadors/dades-obertes/llicencies'
  },
  {
    label: 'Open Data BCN — Ajuntament de Barcelona (CC BY 4.0)',
    url: 'https://opendata-ajuntament.barcelona.cat/es/condiciones-de-uso'
  },
  {
    label: 'INEbase / es-ine/mcp — Instituto Nacional de Estadística',
    url: 'https://www.ine.es/dyngs/DataLab/es/index.htm'
  },
  {
    label: 'Sede Electrónica del Catastro — Ministerio de Hacienda',
    url: 'https://www.sedecatastro.gob.es/'
  },
  {
    label: 'ICGC — Institut Cartogràfic i Geològic de Catalunya (CC BY 4.0)',
    url: 'https://www.icgc.cat/'
  },
  {
    label: 'Ley 37/2007 sobre reutilización de la información del sector público (BOE)',
    url: 'https://www.boe.es/eli/es/l/2007/11/16/37'
  }
];

const LEGAL_LINKS = {
  es: [
    { prefix: 'Repositorio y licencia MIT: ', label: 'github.com/20Luisma/mcp-creawebes', url: 'https://github.com/20Luisma/mcp-creawebes' },
    { prefix: 'Política de seguridad: ', label: 'SECURITY.md', url: 'https://github.com/20Luisma/mcp-creawebes/blob/main/SECURITY.md' },
    { prefix: 'Incidencias o retirada de contenido: ', label: 'Abrir issue en GitHub', url: 'https://github.com/20Luisma/mcp-creawebes/issues/new' }
  ],
  en: [
    { prefix: 'Repository and MIT license: ', label: 'github.com/20Luisma/mcp-creawebes', url: 'https://github.com/20Luisma/mcp-creawebes' },
    { prefix: 'Security policy: ', label: 'SECURITY.md', url: 'https://github.com/20Luisma/mcp-creawebes/blob/main/SECURITY.md' },
    { prefix: 'Issues or takedown requests: ', label: 'Open a GitHub issue', url: 'https://github.com/20Luisma/mcp-creawebes/issues/new' }
  ],
  ca: [
    { prefix: 'Repositori i llicència MIT: ', label: 'github.com/20Luisma/mcp-creawebes', url: 'https://github.com/20Luisma/mcp-creawebes' },
    { prefix: 'Política de seguretat: ', label: 'SECURITY.md', url: 'https://github.com/20Luisma/mcp-creawebes/blob/main/SECURITY.md' },
    { prefix: 'Incidències o retirada de contingut: ', label: 'Obre una issue a GitHub', url: 'https://github.com/20Luisma/mcp-creawebes/issues/new' }
  ]
};

const COPY = {
  es: {
    pageTitle: 'Aviso legal, fuentes y privacidad — mcp.creawebes.com',
    skipToContent: 'Saltar al contenido',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    backLink: '← Volver al índice',
    kicker: 'Transparencia · Licencia MIT · Reutilización CC BY 4.0',
    title: 'Aviso legal, fuentes oficiales y privacidad',
    lead: 'Información clara sobre el carácter independiente del ecosistema CREAWEBES, las fuentes públicas utilizadas, la ausencia de rastreo y el alcance real de los datos mostrados.',
    updated: 'Última actualización: 2 de enero de 2027',
    sec1Title: '1. Naturaleza independiente del proyecto',
    sec1Body:
      'mcp.creawebes.com y sus visores asociados (Radar Vivienda BCN, Radar Salut CAT, Radar Escola CAT, Pulso Inmobiliario INE, Simulador de Margen IA e ITV de Código) son una iniciativa personal, gratuita y de código abierto (licencia MIT) de Martín Pallante (CREAWEBES), sin publicidad ni actividad económica asociada. No representan, no están afiliados ni sustituyen a ningún organismo público.',
    sec2Title: '2. Limitación de responsabilidad',
    sec2Body:
      'Los datos se consultan directamente en portales y APIs públicas oficiales ajenas a CREAWEBES, por lo que pueden sufrir caídas, cortes temporales, retrasos, omisiones o errores propios del origen sin garantía de continuidad (software ofrecido «tal cual» bajo licencia MIT). Los visores ordenan los resultados de forma alfabética y objetiva sin elaborar rankings arbitrarios. La información mostrada —en la web o mediante el gateway MCP— tiene carácter exclusivamente informativo y no constituye asesoramiento médico, legal, financiero ni inmobiliario, ni sustituye la verificación ante el organismo competente.',
    sec3Title: '3. Privacidad, RGPD y cookies',
    privacyItems: [
      'Sin cuentas de usuario, sin perfiles y sin recopilación de datos personales de alumnos, familias ni pacientes.',
      'Sin cookies de rastreo ni analítica de terceros. El navegador únicamente guarda en localStorage las preferencias técnicas de idioma y tema (claro u oscuro).',
      'El explorador estadístico del gateway MCP opera sobre una allowlist cerrada de 8 series estadísticas agregadas (sin columnas nominales), sin persistencia propia ni logs de filas.',
      'El buzón de sugerencias es anónimo y de triaje privado: no introduzca nombres reales, correos, teléfonos, direcciones privadas ni datos de salud.'
    ],
    sec4Title: '4. Fuentes oficiales y licencias',
    sec4Intro:
      'La reutilización de información pública se ampara en la Ley 37/2007 (y la Directiva UE 2019/1024), respetando la atribución, licencia y fecha de actualización de cada origen:',
    sec5Title: '5. Código abierto, seguridad y contacto',
    sec5Note:
      'Esta página ofrece transparencia técnica y preventiva; no constituye asesoramiento jurídico formal.',
    footerDisclaimer:
      'Proyecto independiente de Martín (CREAWEBES). No representa ni sustituye a ningún organismo público.'
  },
  en: {
    pageTitle: 'Legal notice, sources & privacy — mcp.creawebes.com',
    skipToContent: 'Skip to content',
    themeLight: 'Light',
    themeDark: 'Dark',
    backLink: '← Back to index',
    kicker: 'Transparency · MIT License · CC BY 4.0 reuse',
    title: 'Legal notice, official sources, and privacy',
    lead: 'Clear information about the independent nature of the CREAWEBES ecosystem, public sources used, zero tracking, and the real scope of the displayed data.',
    updated: 'Last updated: January 2, 2027',
    sec1Title: '1. Independent project nature',
    sec1Body:
      'mcp.creawebes.com and its companion viewers (Radar Vivienda BCN, Radar Salut CAT, Radar Escola CAT, Pulso Inmobiliario INE, Simulador de Margen IA, and ITV de Código) are a personal, free, open-source (MIT) initiative by Martín Pallante (CREAWEBES), with no ads or commercial activity. They do not represent, belong to, or replace any public agency.',
    sec2Title: '2. Disclaimer and limitation of liability',
    sec2Body:
      'Figures are queried directly from official public portals and APIs outside CREAWEBES’s control, and may therefore experience temporary outages, downtime, delays, omissions, or upstream errors with no guarantee of continuity (software provided “as is” under the MIT License). Viewers sort results alphabetically and objectively without arbitrary rankings. Information shown on the web or via the MCP gateway is for informational purposes only and does not constitute medical, legal, financial, or real-estate advice, nor does it replace verification with the competent authority.',
    sec3Title: '3. Privacy, GDPR, and cookies',
    privacyItems: [
      'No user accounts, no profiling, and no collection of personal data about students, families, or patients.',
      'No tracking cookies and no third-party analytics. The browser stores only technical language and light/dark theme preferences in localStorage.',
      'The MCP statistical explorer is locked to a closed allowlist of 8 aggregated public series (no nominal columns), with zero local persistence and zero row logging.',
      'The feedback box is anonymous and triaged privately: do not submit real names, emails, phone numbers, private addresses, or health data.'
    ],
    sec4Title: '4. Official sources and licenses',
    sec4Intro:
      'Public-sector information reuse follows Spain’s Law 37/2007 and EU Directive 2019/1024, preserving source attribution, license, and update date:',
    sec5Title: '5. Open source, security, and contact',
    sec5Note:
      'This page provides technical and preventive transparency; it does not constitute formal legal advice.',
    footerDisclaimer:
      'Independent project by Martín (CREAWEBES). Not affiliated with or replacing any public agency.'
  },
  ca: {
    pageTitle: 'Avís legal, fonts i privacitat — mcp.creawebes.com',
    skipToContent: 'Salta al contingut',
    themeLight: 'Clar',
    themeDark: 'Fosc',
    backLink: '← Torna a l’índex',
    kicker: 'Transparència · Llicència MIT · Reutilització CC BY 4.0',
    title: 'Avís legal, fonts oficials i privacitat',
    lead: 'Informació clara sobre el caràcter independent de l’ecosistema CREAWEBES, les fonts públiques utilitzades, l’absència de rastreig i l’abast real de les dades mostrades.',
    updated: 'Última actualització: 2 de gener de 2027',
    sec1Title: '1. Naturalesa independent del projecte',
    sec1Body:
      'mcp.creawebes.com i els seus visors associats (Radar Vivienda BCN, Radar Salut CAT, Radar Escola CAT, Pulso Inmobiliario INE, Simulador de Margen IA i ITV de Código) són una iniciativa personal, gratuïta i de codi obert (llicència MIT) de Martín Pallante (CREAWEBES), sense publicitat ni activitat econòmica associada. No representen, no estan afiliats ni substitueixen cap organisme públic.',
    sec2Title: '2. Limitació de responsabilitat',
    sec2Body:
      'Les dades es consulten directament en portals i APIs públiques oficials alienes a CREAWEBES, per la qual cosa poden patir caigudes, talls temporals, retards, omissions o errors propis de l’origen sense garantia de continuïtat (programari ofert «tal qual» sota llicència MIT). Els visors ordenen els resultats alfabèticament i objectivament sense elaborar rànquings arbitraris. La informació mostrada —al web o mitjançant el gateway MCP— té caràcter exclusivament informatiu i no constitueix assessorament mèdic, legal, financer ni immobiliari, ni substitueix la verificació davant l’organisme competent.',
    sec3Title: '3. Privacitat, RGPD i galetes',
    privacyItems: [
      'Sense comptes d’usuari, sense perfils i sense recollida de dades personals d’alumnes, famílies ni pacients.',
      'Sense galetes de rastreig ni analítica de tercers. El navegador només desa a localStorage les preferències tècniques d’idioma i tema (clar o fosc).',
      'L’explorador estadístic del gateway MCP opera sobre una allowlist tancada de 8 sèries estadístiques agregades (sense columnes nominals), sense persistència pròpia ni registres de files.',
      'La bústia de suggeriments és anònima i de triatge privat: no hi introduïu noms reals, correus, telèfons, adreces privades ni dades de salut.'
    ],
    sec4Title: '4. Fonts oficials i llicències',
    sec4Intro:
      'La reutilització d’informació pública s’empara en la Llei 37/2007 (i la Directiva UE 2019/1024), respectant l’atribució, la llicència i la data d’actualització de cada origen:',
    sec5Title: '5. Codi obert, seguretat i contacte',
    sec5Note:
      'Aquesta pàgina ofereix transparència tècnica i preventiva; no constitueix assessorament jurídic formal.',
    footerDisclaimer:
      'Projecte independent de Martín (CREAWEBES). No representa ni substitueix cap organisme públic.'
  }
};

const state = { lang: 'es', theme: 'light' };

function createLink(href, label) {
  const link = document.createElement('a');
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label;
  return link;
}

function renderLists(dict) {
  const privacyList = document.getElementById('legal-privacy-list');
  if (privacyList) {
    privacyList.replaceChildren();
    for (const text of dict.privacyItems) {
      const li = document.createElement('li');
      li.textContent = text;
      privacyList.appendChild(li);
    }
  }

  const sourcesList = document.getElementById('legal-sources-list');
  if (sourcesList) {
    sourcesList.replaceChildren();
    for (const src of LEGAL_SOURCES) {
      const li = document.createElement('li');
      li.appendChild(createLink(src.url, src.label));
      sourcesList.appendChild(li);
    }
  }

  const contactList = document.getElementById('legal-contact-list');
  if (contactList) {
    contactList.replaceChildren();
    for (const item of LEGAL_LINKS[state.lang] ?? LEGAL_LINKS.es) {
      const li = document.createElement('li');
      li.appendChild(document.createTextNode(item.prefix));
      li.appendChild(createLink(item.url, item.label));
      contactList.appendChild(li);
    }
  }
}

function applyCopy() {
  const dict = COPY[state.lang] ?? COPY.es;
  document.documentElement.lang = state.lang;
  document.title = dict.pageTitle;

  for (const el of document.querySelectorAll('[data-legal-i18n]')) {
    const key = el.getAttribute('data-legal-i18n');
    if (key && typeof dict[key] === 'string') {
      el.textContent = dict[key];
    }
  }

  for (const code of ['es', 'en', 'ca']) {
    document.getElementById(`btn-lang-${code}`)?.setAttribute('aria-pressed', String(state.lang === code));
  }

  const themeBtn = document.getElementById('btn-theme');
  if (themeBtn) {
    themeBtn.textContent = state.theme === 'dark' ? dict.themeLight : dict.themeDark;
    themeBtn.setAttribute('aria-pressed', String(state.theme === 'dark'));
  }

  renderLists(dict);
}

function init() {
  const savedLang = safeGetStorage(STORAGE_LANG_KEY);
  if (savedLang && Object.prototype.hasOwnProperty.call(COPY, savedLang)) state.lang = savedLang;
  const savedTheme = safeGetStorage(STORAGE_THEME_KEY);
  if (savedTheme === 'light' || savedTheme === 'dark') state.theme = savedTheme;
  document.documentElement.setAttribute('data-theme', state.theme);

  for (const code of ['es', 'en', 'ca']) {
    document.getElementById(`btn-lang-${code}`)?.addEventListener('click', () => {
      state.lang = code;
      safeSetStorage(STORAGE_LANG_KEY, code);
      applyCopy();
    });
  }

  document.getElementById('btn-theme')?.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    safeSetStorage(STORAGE_THEME_KEY, state.theme);
    applyCopy();
  });

  applyCopy();
}

init();
