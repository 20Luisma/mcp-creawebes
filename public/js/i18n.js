export const I18N = {
  es: {
    pageTitle: 'mcp.creawebes.com — Índice de datos abiertos y servidores MCP',
    skipToContent: 'Saltar al contenido',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    statusChecking: 'comprobando...',
    statusSummary: '{ok}/{total} en línea',
    heroKicker: 'Barcelona · Datos abiertos (CC BY 4.0) y Model Context Protocol',
    heroTitle: 'Datos públicos de España y Catalunya, listos para consultar o conectar a tu IA.',
    heroLead:
      'Estas cuatro aplicaciones y sus dos herramientas de soporte cruzan registros oficiales en vivo sin cuentas, sin rastreo y sin claves de pago. Cada servidor MCP se puede usar directo desde el navegador o desde Claude, Cursor, VS Code y Antigravity.',
    ctaConnect: 'Ir a la configuración JSON ↓',
    ctaLlms: 'llms.txt',
    pokerHeading: 'Servicios con datos oficiales',
    pokerSub: 'Vivienda en Barcelona, salud y educación en Catalunya, e indicadores municipales del INE.',
    configHeading: 'Configuración para clientes MCP',
    configSub: 'Elige una sola URL unificada o los servidores individuales y copia el bloque en tu configuración local.',
    modeUnified: '1 sola URL unificada',
    modeIndividual: 'Servidores individuales',
    modeHintUnified:
      'Conecta Vivienda BCN, Salut CAT, Escola CAT, Pulso INE y el explorador estadístico curado Zero-PII con una sola URL (17 herramientas de solo lectura). Cambia a servidores individuales si prefieres cargar menos esquemas por sesión.',
    modeHintIndividual:
      'Selecciona solo los servidores que necesites para reducir el consumo de tokens de esquema. Pulso INE se consulta mediante el gateway unificado o es-ine/mcp.',
    btnCopyUnifiedUrl: 'Copiar URL /mcp',
    configSelectLegend: 'Servidores',
    configFormatLabel: 'Formato',
    formatStandard: 'Estándar (mcpServers)',
    formatVscode: 'VS Code (servers)',
    copyConfigBtn: 'Copiar JSON',
    copied: 'Copiado',
    copyFailed: 'No se pudo copiar',
    engineeringHeading: 'Herramientas de soporte',
    engineeringSub: 'Utilidades independientes para revisar calidad técnica antes de publicar y estimar coste de tokens.',
    methodNote:
      'Todas las cifras provienen de portales públicos bajo licencia CC BY 4.0 (Open Data BCN, Transparència Catalunya, Catastro, INCASÒL e INEbase). Los visores ordenan los resultados alfabéticamente sin elaborar rankings, no utilizan cookies de rastreo ni exponen datos personales, y el código fuente está publicado bajo licencia MIT con comprobación automática ITV de Código.',
    footerDisclaimer:
      'Proyecto independiente de Martín (CREAWEBES). No representa ni sustituye a ningún organismo público.',
    footerLegal: 'Aviso legal y fuentes',
    sourcesLabel: 'Fuentes:',
    toolsLabel: 'MCP:',
    btnOpenWeb: 'Abrir web',
    btnCopyMcp: 'Copiar URL MCP',
    btnCopyStdio: 'Copiar comando',
    btnGithub: 'Código',
    btnRegistry: 'Registry',
    btnGlama: 'Glama',
    btnUpstream: 'es-ine/mcp',
    badgeLive: 'en línea',
    badgeOffline: 'sin conexión',
    badgeLocal: 'local stdio',
    badgeChecking: 'comprobando',
    descriptions: {
      'radar-vivienda-bcn':
        'Consulta por dirección en Barcelona antes de alquilar o comprar: edificio, energía ICAEN, alquiler medio INCASÒL, pisos turísticos, obras, aire, Bicing, ruido y terrazas.',
      'radar-salut-cat':
        'Seguimiento territorial de salud pública en Catalunya (2026): vigilancia semanal SIVIC, vacunación 60+, población por ABS, CAP/CUAP, hospitales y desfibriladores DEA.',
      'radar-escola-cat':
        'Centros educativos y preinscripción oficial 2026/2027 (I3–ESO, Bachillerato y FP) en Catalunya con oferta de plazas, asignaciones en primera opción y plazas libres.',
      'pulso-ine-mcp':
        'Ficha oficial para los 8.192 municipios de España conectada al servidor es-ine/mcp: renta neta, padrón, índice de precios de la vivienda, compraventas e hipotecas.',
      'itv-calidad':
        'Verificación local en 7 estaciones antes de subir código a Git (sintaxis, tipos, tests, CVEs, secretos, E2E, WCAG y tamaño de archivos). Funciona como CLI, extensión VS Code y MCP.',
      'margen-ia':
        'Calculadora determinista del gasto mensual de tokens y margen por cliente teniendo en cuenta tarifas de 8 modelos, caché de prompts y peso de los esquemas MCP.'
    },
    examples: {
      'radar-vivienda-bcn':
        '«Compara el ruido, los pisos turísticos y el alquiler medio del barrio entre dos direcciones de Gràcia y el Eixample.»',
      'radar-salut-cat':
        '«¿Cuál es la tasa semanal de gripe y la cobertura de vacunación 60+ en el ABS de mi barrio frente a Catalunya?»',
      'radar-escola-cat':
        '«Muéstrame los colegios públicos con plazas de I3 en el distrito de Horta-Guinardó y cuántas se asignaron en primera opción.»',
      'pulso-ine-mcp':
        '«Dame la renta mediana, la población y la variación interanual de compraventas e hipotecas en mi provincia.»',
      'itv-calidad':
        '«Ejecuta run_itv sobre este repositorio y dime si hay secretos, CVEs o errores de tipos antes del push.»',
      'margen-ia':
        '«Con 40 mensajes al día y 12 herramientas MCP, ¿en qué punto deja de ser rentable un plan de 19 €?»'
    }
  },
  en: {
    pageTitle: 'mcp.creawebes.com — Open data and MCP server index',
    skipToContent: 'Skip to content',
    themeLight: 'Light',
    themeDark: 'Dark',
    statusChecking: 'checking...',
    statusSummary: '{ok}/{total} online',
    heroKicker: 'Barcelona · Open data (CC BY 4.0) and Model Context Protocol',
    heroTitle: 'Public data from Spain and Catalonia, ready to browse or connect to your AI.',
    heroLead:
      'Four live public-data apps and two supporting tools built on official registries — no accounts, no tracking, no paid API keys. Use them in the browser or plug their MCP endpoints into Claude, Cursor, VS Code, or Antigravity.',
    ctaConnect: 'Go to JSON config ↓',
    ctaLlms: 'llms.txt',
    pokerHeading: 'Official data services',
    pokerSub: 'Housing in Barcelona, public health and schooling in Catalonia, and municipal INE indicators.',
    configHeading: 'MCP client configuration',
    configSub: 'Choose a single unified URL or individual servers and paste the snippet into your local MCP config.',
    modeUnified: 'Single unified URL',
    modeIndividual: 'Individual servers',
    modeHintUnified:
      'Connects Vivienda BCN, Salut CAT, Escola CAT, Pulso INE, and the curated Zero-PII statistical explorer through one URL (17 read-only tools). Switch to individual servers if you prefer fewer tool schemas per session.',
    modeHintIndividual:
      'Pick only the servers you need to lower schema token overhead. Pulso INE is available via the unified gateway or es-ine/mcp.',
    btnCopyUnifiedUrl: 'Copy /mcp URL',
    configSelectLegend: 'Servers',
    configFormatLabel: 'Format',
    formatStandard: 'Standard (mcpServers)',
    formatVscode: 'VS Code (servers)',
    copyConfigBtn: 'Copy JSON',
    copied: 'Copied',
    copyFailed: 'Copy failed',
    engineeringHeading: 'Supporting tools',
    engineeringSub: 'Standalone utilities to check code quality before pushing and estimate real token costs.',
    methodNote:
      'All figures come from public portals under CC BY 4.0 (Open Data BCN, Transparència Catalunya, Cadastre, INCASÒL, and INEbase). Viewers sort alphabetically without rankings, avoid tracking cookies and personal data, and ship under the MIT license with automated Code ITV checks.',
    footerDisclaimer:
      'Independent project by Martín (CREAWEBES). Not affiliated with or replacing any public agency.',
    footerLegal: 'Legal notice & sources',
    sourcesLabel: 'Sources:',
    toolsLabel: 'MCP:',
    btnOpenWeb: 'Open site',
    btnCopyMcp: 'Copy MCP URL',
    btnCopyStdio: 'Copy command',
    btnGithub: 'Source',
    btnRegistry: 'Registry',
    btnGlama: 'Glama',
    btnUpstream: 'es-ine/mcp',
    badgeLive: 'online',
    badgeOffline: 'offline',
    badgeLocal: 'local stdio',
    badgeChecking: 'checking',
    descriptions: {
      'radar-vivienda-bcn':
        'Street-level lookup in Barcelona before renting or buying: building record, ICAEN energy rating, INCASÒL rent, tourist flats, roadworks, air, Bicing, noise, and terraces.',
      'radar-salut-cat':
        'Territorial public-health data for Catalonia (2026): weekly SIVIC surveillance, 60+ vaccination, ABS population, CAP/CUAP centers, hospitals, and AEDs.',
      'radar-escola-cat':
        'Official 2026/2027 school directory and pre-enrollment (I3–ESO, Baccalaureate, FP) in Catalonia showing offered seats, first-choice assignments, and open slots.',
      'pulso-ine-mcp':
        'Official sheet for Spain’s 8,192 municipalities powered by es-ine/mcp: household income, population, house price index, sales, and mortgages.',
      'itv-calidad':
        'Local 7-station check before pushing to Git (syntax, types, tests, CVEs, secrets, E2E, WCAG, and file health). Available as CLI, VS Code extension, and MCP server.',
      'margen-ia':
        'Deterministic calculator for monthly token spend and customer margin across 8 models, prompt caching, and MCP schema overhead.'
    },
    examples: {
      'radar-vivienda-bcn':
        '“Compare street noise, licensed tourist flats, and average neighborhood rent between two addresses in Gràcia and Eixample.”',
      'radar-salut-cat':
        '“What are the weekly flu rate and 60+ vaccination coverage in my neighborhood ABS compared with Catalonia?”',
      'radar-escola-cat':
        '“List public schools with I3 seats in Horta-Guinardó and how many were assigned as a first choice.”',
      'pulso-ine-mcp':
        '“Show median income, population, and year-over-year housing sales and mortgage changes in my province.”',
      'itv-calidad':
        '“Run run_itv on this repository and report any leaked secrets, CVEs, or type errors before pushing.”',
      'margen-ia':
        '“With 40 messages per day and 12 MCP tools, when does a €19 plan turn unprofitable?”'
    }
  },
  ca: {
    pageTitle: 'mcp.creawebes.com — Índex de dades obertes i servidors MCP',
    skipToContent: 'Salta al contingut',
    themeLight: 'Clar',
    themeDark: 'Fosc',
    statusChecking: 'comprovant...',
    statusSummary: '{ok}/{total} en línia',
    heroKicker: 'Barcelona · Dades obertes (CC BY 4.0) i Model Context Protocol',
    heroTitle: 'Dades públiques d’Espanya i Catalunya, llestes per consultar o connectar a la teva IA.',
    heroLead:
      'Aquestes quatre aplicacions i les dues eines de suport creuen registres oficials en viu sense comptes, sense rastreig i sense claus de pagament. Cada servidor MCP es pot fer servir des del navegador o des de Claude, Cursor, VS Code i Antigravity.',
    ctaConnect: 'Ves a la configuració JSON ↓',
    ctaLlms: 'llms.txt',
    pokerHeading: 'Serveis amb dades oficials',
    pokerSub: 'Habitatge a Barcelona, salut i educació a Catalunya, i indicadors municipals de l’INE.',
    configHeading: 'Configuració per a clients MCP',
    configSub: 'Tria una sola URL unificada o els servidors individuals i copia el bloc a la teva configuració local.',
    modeUnified: '1 sola URL unificada',
    modeIndividual: 'Servidors individuals',
    modeHintUnified:
      'Connecta Vivienda BCN, Salut CAT, Escola CAT, Pulso INE i l’explorador estadístic curat Zero-PII amb una sola URL (17 eines de només lectura). Canvia a servidors individuals si prefereixes carregar menys esquemes per sessió.',
    modeHintIndividual:
      'Selecciona només els servidors que necessitis per reduir el consum de tokens d’esquema. Pulso INE es consulta mitjançant el gateway unificat o es-ine/mcp.',
    btnCopyUnifiedUrl: 'Copia URL /mcp',
    configSelectLegend: 'Servidors',
    configFormatLabel: 'Format',
    formatStandard: 'Estàndard (mcpServers)',
    formatVscode: 'VS Code (servers)',
    copyConfigBtn: 'Copia JSON',
    copied: 'Copiat',
    copyFailed: 'No s’ha pogut copiar',
    engineeringHeading: 'Eines de suport',
    engineeringSub: 'Utilitats independents per revisar qualitat tècnica abans de publicar i estimar el cost de tokens.',
    methodNote:
      'Totes les xifres provenen de portals públics sota llicència CC BY 4.0 (Open Data BCN, Transparència Catalunya, Cadastre, INCASÒL i INEbase). Els visors ordenen alfabèticament sense fer rànquings, no fan servir galetes de rastreig ni exposen dades personals, i el codi font és sota llicència MIT amb comprovació automàtica ITV de Código.',
    footerDisclaimer:
      'Projecte independent de Martín (CREAWEBES). No representa ni substitueix cap organisme públic.',
    footerLegal: 'Avís legal i fonts',
    sourcesLabel: 'Fonts:',
    toolsLabel: 'MCP:',
    btnOpenWeb: 'Obre web',
    btnCopyMcp: 'Copia URL MCP',
    btnCopyStdio: 'Copia ordre',
    btnGithub: 'Codi',
    btnRegistry: 'Registry',
    btnGlama: 'Glama',
    btnUpstream: 'es-ine/mcp',
    badgeLive: 'en línia',
    badgeOffline: 'sense connexió',
    badgeLocal: 'local stdio',
    badgeChecking: 'comprovant',
    descriptions: {
      'radar-vivienda-bcn':
        'Consulta per adreça a Barcelona abans de llogar o comprar: edifici, energia ICAEN, lloguer mitjà INCASÒL, pisos turístics, obres, aire, Bicing, soroll i terrasses.',
      'radar-salut-cat':
        'Seguiment territorial de salut pública a Catalunya (2026): vigilància setmanal SIVIC, vacunació 60+, població per ABS, CAP/CUAP, hospitals i desfibril·ladors DEA.',
      'radar-escola-cat':
        'Centres educatius i preinscripció oficial 2026/2027 (I3–ESO, Batxillerat i FP) a Catalunya amb oferta de places, assignacions en primera opció i places lliures.',
      'pulso-ine-mcp':
        'Fitxa oficial per als 8.192 municipis d’Espanya connectada al servidor es-ine/mcp: renda neta, padró, índex de preus de l’habitatge, compravendes i hipoteques.',
      'itv-calidad':
        'Verificació local en 7 estacions abans de pujar codi a Git (sintaxi, tipus, tests, CVEs, secrets, E2E, WCAG i mida de fitxers). Disponible com a CLI, extensió VS Code i MCP.',
      'margen-ia':
        'Calculadora determinista de la despesa mensual de tokens i marge per client amb tarifes de 8 models, memòria cau de prompts i pes dels esquemes MCP.'
    },
    examples: {
      'radar-vivienda-bcn':
        '«Compara el soroll, els pisos turístics i el lloguer mitjà del barri entre dues adreces de Gràcia i l’Eixample.»',
      'radar-salut-cat':
        '«Quina és la taxa setmanal de grip i la cobertura de vacunació 60+ a l’ABS del meu barri respecte a Catalunya?»',
      'radar-escola-cat':
        '«Mostra’m les escoles públiques amb places d’I3 a Horta-Guinardó i quantes es van assignar en primera opció.»',
      'pulso-ine-mcp':
        '«Dona’m la renda mediana, la població i la variació interanual de compravendes i hipoteques a la meva província.»',
      'itv-calidad':
        '«Executa run_itv sobre aquest repositori i digues si hi ha secrets, CVEs o errors de tipus abans del push.»',
      'margen-ia':
        '«Amb 40 missatges al dia i 12 eines MCP, en quin punt deixa de ser rendible un pla de 19 €?»'
    }
  }
};
