export type SeriesDomain = 'salut' | 'vivienda' | 'educacio' | 'medi_ambient';
export type SeriesColumnType = 'text' | 'number' | 'date';

export interface SeriesColumnDef {
  readonly name: string;
  readonly type: SeriesColumnType;
  readonly description: string;
}

export interface CuratedSeriesDef {
  readonly id: string;
  readonly datasetId: string;
  readonly domain: SeriesDomain;
  readonly title: string;
  readonly description: string;
  readonly publisher: string;
  readonly license: string;
  readonly sourceUrl: string;
  readonly verifiedUpdatedAt: string;
  readonly defaultColumns: readonly string[];
  readonly columns: readonly SeriesColumnDef[];
  readonly sampleNote?: string;
}

export interface SeriesAttribution {
  readonly datasetId: string;
  readonly title: string;
  readonly publisher: string;
  readonly license: string;
  readonly sourceUrl: string;
  readonly updatedAt: string;
}

const SOCRATA_PORTAL_URL = 'https://analisi.transparenciacatalunya.cat';
const CAT_LICENSE = "Llicència Oberta d'Ús d'Informació - Catalunya (compatible CC BY 4.0)";

/** Closed, Git-audited allowlist of aggregated public datasets (Zero-PII by Design). */
export const CURATED_SERIES: readonly CuratedSeriesDef[] = [
  {
    id: 'sivic_infeccions',
    datasetId: '44sy-txnv',
    domain: 'salut',
    title: 'Vigilància sindròmica d’infeccions a Atenció Primària (SIVIC)',
    description:
      'Casos semanales y población atendida por diagnóstico respiratorio, franja de edad, sexo, índice socioeconómico y ABS.',
    publisher: 'Departament de Salut — Generalitat de Catalunya',
    license: CAT_LICENSE,
    sourceUrl: `${SOCRATA_PORTAL_URL}/d/44sy-txnv`,
    verifiedUpdatedAt: '2026-12-22',
    defaultColumns: ['any', 'setmana_epidemiologica', 'nom_regio', 'diagnostic', 'grup_edat', 'casos', 'poblacio'],
    columns: [
      { name: 'setmana_epidemiologica', type: 'text', description: 'Semana epidemiológica.' },
      { name: 'any', type: 'text', description: 'Año (texto, ej.: "2026").' },
      { name: 'data_inici', type: 'date', description: 'Fecha de inicio de la semana.' },
      { name: 'data_final', type: 'date', description: 'Fecha final de la semana.' },
      { name: 'codi_regio', type: 'text', description: 'Código de región sanitaria.' },
      { name: 'nom_regio', type: 'text', description: 'Nombre de región sanitaria.' },
      { name: 'codi_ambit', type: 'text', description: 'Código de ámbito territorial.' },
      { name: 'nom_ambit', type: 'text', description: 'Nombre de ámbito territorial.' },
      { name: 'codi_abs', type: 'text', description: 'Código ABS.' },
      { name: 'nom_abs', type: 'text', description: 'Nombre ABS.' },
      { name: 'diagnostic', type: 'text', description: 'Diagnóstico (ej.: Grip, COVID-19, Bronquiolitis).' },
      { name: 'sexe', type: 'text', description: 'Sexo agregado.' },
      { name: 'grup_edat', type: 'text', description: 'Franja de edad.' },
      { name: 'index_socioeconomic', type: 'text', description: 'Índice socioeconómico agregado.' },
      { name: 'casos', type: 'number', description: 'Número agregado de casos.' },
      { name: 'poblacio', type: 'number', description: 'Población de referencia.' }
    ]
  },
  {
    id: 'sivic_vacunacio',
    datasetId: 'hxw8-ertk',
    domain: 'salut',
    title: 'Vacunació enfront la grip i la COVID-19 (SIVIC)',
    description:
      'Recuento agregado de personas vacunadas y población de referencia por campaña, ABS, sexo y grupo de edad.',
    publisher: 'Departament de Salut — Generalitat de Catalunya',
    license: CAT_LICENSE,
    sourceUrl: `${SOCRATA_PORTAL_URL}/d/hxw8-ertk`,
    verifiedUpdatedAt: '2026-12-28',
    defaultColumns: ['campanya', 'nom_regio', 'nom_abs', 'grup_edat', 'sexe', 'recompte', 'poblacio'],
    columns: [
      { name: 'campanya', type: 'text', description: 'Campaña de vacunación.' },
      { name: 'codi_regio', type: 'text', description: 'Código de región sanitaria.' },
      { name: 'nom_regio', type: 'text', description: 'Nombre de región sanitaria.' },
      { name: 'codi_ambit', type: 'text', description: 'Código de ámbito territorial.' },
      { name: 'nom_ambit', type: 'text', description: 'Nombre de ámbito territorial.' },
      { name: 'codi_abs', type: 'text', description: 'Código ABS.' },
      { name: 'nom_abs', type: 'text', description: 'Nombre ABS.' },
      { name: 'sexe', type: 'text', description: 'Sexo agregado.' },
      { name: 'grup_edat', type: 'text', description: 'Franja de edad.' },
      { name: 'index_socioeconomic', type: 'text', description: 'Índice socioeconómico agregado.' },
      { name: 'recompte', type: 'number', description: 'Personas vacunadas (agregado).' },
      { name: 'poblacio', type: 'number', description: 'Población diana.' }
    ]
  },
  {
    id: 'catsalut_poblacio_abs',
    datasetId: 'ftq4-h9vk',
    domain: 'salut',
    title: 'Registre central de població per ABS (CatSalut)',
    description: 'Población oficial registrada por año, región sanitaria, ABS, género y edad.',
    publisher: 'Servei Català de la Salut (SCS)',
    license: CAT_LICENSE,
    sourceUrl: `${SOCRATA_PORTAL_URL}/d/ftq4-h9vk`,
    verifiedUpdatedAt: '2026-03-09',
    defaultColumns: ['any', 'rs_nom', 'abs_codi', 'abs_nom', 'genere', 'edat', 'poblacio_oficial'],
    columns: [
      { name: 'any', type: 'number', description: 'Año de referencia.' },
      { name: 'rs_codi', type: 'text', description: 'Código región sanitaria.' },
      { name: 'rs_nom', type: 'text', description: 'Nombre región sanitaria.' },
      { name: 'abs_codi', type: 'text', description: 'Código ABS.' },
      { name: 'abs_nom', type: 'text', description: 'Nombre ABS.' },
      { name: 'genere', type: 'text', description: 'Género agregado.' },
      { name: 'edat', type: 'number', description: 'Edad en años.' },
      { name: 'poblacio_oficial', type: 'number', description: 'Población oficial.' }
    ]
  },
  {
    id: 'incasol_lloguer_municipis',
    datasetId: 'qww9-bvhh',
    domain: 'vivienda',
    title: 'Preu mitjà del lloguer d’habitatges per municipi (INCASÒL)',
    description:
      'Serie histórica de alquiler medio mensual (€) y número de fianzas/contratos por ámbito territorial, año y periodo.',
    publisher: 'Departament de Territori, Habitatge i Transició Ecològica (INCASÒL)',
    license: CAT_LICENSE,
    sourceUrl: `${SOCRATA_PORTAL_URL}/d/qww9-bvhh`,
    verifiedUpdatedAt: '2026-11-02',
    defaultColumns: ['ambit_territorial', 'codi_territorial', 'nom_territori', 'any', 'periode', 'habitatges', 'renda'],
    columns: [
      { name: 'ambit_territorial', type: 'text', description: 'Ámbito territorial (Municipi, Comarca, etc.).' },
      { name: 'codi_territorial', type: 'text', description: 'Código territorial oficial.' },
      { name: 'nom_territori', type: 'text', description: 'Nombre del municipio o territorio.' },
      { name: 'any', type: 'number', description: 'Año de la estadística.' },
      { name: 'periode', type: 'text', description: 'Periodo o trimestre.' },
      { name: 'habitatges', type: 'number', description: 'Número agregado de contratos/viviendas.' },
      { name: 'renda', type: 'number', description: 'Alquiler medio mensual (€).' },
      { name: 'tram_preus', type: 'text', description: 'Tramo de precios.' }
    ]
  },
  {
    id: 'icaen_energia_edificis',
    datasetId: 'j6ii-t3w2',
    domain: 'vivienda',
    title: 'Certificats d’eficiència energètica agregats (ICAEN)',
    description:
      'Indicadores energéticos y calificación A–G de edificios agregables por código postal, municipio o comarca.',
    publisher: "Institut Català d'Energia (ICAEN)",
    license: CAT_LICENSE,
    sourceUrl: `${SOCRATA_PORTAL_URL}/d/j6ii-t3w2`,
    verifiedUpdatedAt: '2026-12-17',
    defaultColumns: [
      'nom_provincia',
      'comarca',
      'poblacio',
      'qualificaci_de_consum_d',
      'energia_prim_ria_no_renovable',
      'emissions_de_co2',
      'any_construccio'
    ],
    sampleNote: 'Excluye expresamente dirección exacta, piso, puerta y referencia catastral (Zero-PII).',
    columns: [
      { name: 'codi_postal', type: 'text', description: 'Código postal.' },
      { name: 'poblacio', type: 'text', description: 'Municipio/población.' },
      { name: 'comarca', type: 'text', description: 'Comarca.' },
      { name: 'nom_provincia', type: 'text', description: 'Provincia.' },
      { name: 'zona_climatica', type: 'text', description: 'Zona climática CTE.' },
      { name: 'any_construccio', type: 'text', description: 'Año de construcción.' },
      { name: 'us_edifici', type: 'text', description: 'Uso del edificio.' },
      { name: 'qualificaci_de_consum_d', type: 'text', description: 'Letra energética de consumo (A–G).' },
      { name: 'energia_prim_ria_no_renovable', type: 'number', description: 'Energía primaria no renovable.' },
      { name: 'qualificacio_d_emissions', type: 'text', description: 'Letra de emisiones (A–G).' },
      { name: 'emissions_de_co2', type: 'number', description: 'Emisiones de CO₂.' },
      { name: 'consum_d_energia_final', type: 'number', description: 'Consumo de energía final.' },
      { name: 'cost_anual_aproximat_d_energia', type: 'number', description: 'Coste energético anual estimado (€).' },
      { name: 'solar_termica', type: 'text', description: 'Presencia de solar térmica.' },
      { name: 'solar_fotovoltaica', type: 'text', description: 'Presencia de solar fotovoltaica.' },
      { name: 'data_entrada', type: 'date', description: 'Fecha de entrada del certificado.' }
    ]
  },
  {
    id: 'educacio_preinscripcio_obligatoria',
    datasetId: '99md-r3rq',
    domain: 'educacio',
    title: 'Preinscripció escolar obligatòria i Infantil 2n cicle',
    description:
      'Oferta inicial de plazas y asignaciones en primera opción por centro, municipio, distrito, titularidad y etapa.',
    publisher: "Departament d'Educació i Formació Professional",
    license: CAT_LICENSE,
    sourceUrl: `${SOCRATA_PORTAL_URL}/d/99md-r3rq`,
    verifiedUpdatedAt: '2026-10-27',
    defaultColumns: [
      'curs',
      'nom_municipi',
      'nom_dm',
      'nom_naturalesa',
      'nom_ensenyament',
      'places_ofertades_a_la',
      'assignacions_1a_peticio'
    ],
    columns: [
      { name: 'curs', type: 'text', description: 'Curso académico.' },
      { name: 'codi_centre', type: 'text', description: 'Código oficial del centro.' },
      { name: 'denominaci_completa', type: 'text', description: 'Nombre oficial del centro.' },
      { name: 'nom_naturalesa', type: 'text', description: 'Titularidad (Públic / Privat).' },
      { name: 'nom_titularitat', type: 'text', description: 'Detalle de titularidad.' },
      { name: 'nom_comarca', type: 'text', description: 'Comarca.' },
      { name: 'codi_municipi_5', type: 'text', description: 'Código municipio 5 dígitos.' },
      { name: 'nom_municipi', type: 'text', description: 'Municipio.' },
      { name: 'nom_dm', type: 'text', description: 'Distrito municipal.' },
      { name: 'nom_ensenyament', type: 'text', description: 'Enseñanza/etapa.' },
      { name: 'nivell', type: 'number', description: 'Nivel dentro de la etapa.' },
      { name: 'oferta_inicial_grups', type: 'number', description: 'Grupos ofertados inicialmente.' },
      { name: 'oferta_inicial_places', type: 'number', description: 'Plazas ofertadas inicialmente.' },
      { name: 'places_ofertades_a_la', type: 'number', description: 'Plazas ofertadas en la preinscripción.' },
      { name: 'assignacions', type: 'number', description: 'Total de asignaciones.' },
      { name: 'assignacions_1a_peticio', type: 'number', description: 'Asignaciones en primera petición.' },
      { name: 'assignacions_altres_peticions', type: 'number', description: 'Asignaciones en otras peticiones.' }
    ]
  },
  {
    id: 'educacio_preinscripcio_postobligatoria',
    datasetId: 'wjaf-jxmt',
    domain: 'educacio',
    title: 'Preinscripció escolar post-obligatòria (Batxillerat i FP)',
    description:
      'Oferta de plazas y asignaciones en primera opción para Bachillerato y Formación Profesional en Catalunya.',
    publisher: "Departament d'Educació i Formació Professional",
    license: CAT_LICENSE,
    sourceUrl: `${SOCRATA_PORTAL_URL}/d/wjaf-jxmt`,
    verifiedUpdatedAt: '2026-12-18',
    defaultColumns: [
      'curs',
      'nom_municipi',
      'nom_naturalesa',
      'nom_ensenyament',
      'places_ofertades_a_la',
      'assignacions',
      'assginacions_1a_peticio'
    ],
    sampleNote: 'En el dataset oficial la columna de 1.ª opción se denomina literalmente "assginacions_1a_peticio".',
    columns: [
      { name: 'curs', type: 'text', description: 'Curso académico.' },
      { name: 'any', type: 'text', description: 'Año.' },
      { name: 'codi_centre', type: 'text', description: 'Código oficial del centro.' },
      { name: 'denominaci_completa', type: 'text', description: 'Nombre oficial del centro.' },
      { name: 'nom_naturalesa', type: 'text', description: 'Titularidad (Públic / Privat).' },
      { name: 'nom_titularitat', type: 'text', description: 'Detalle de titularidad.' },
      { name: 'nom_comarca', type: 'text', description: 'Comarca.' },
      { name: 'codi_municipi_5', type: 'text', description: 'Código municipio 5 dígitos.' },
      { name: 'nom_municipi', type: 'text', description: 'Municipio.' },
      { name: 'convocatoria', type: 'text', description: 'Convocatoria.' },
      { name: 'nom_ensenyament', type: 'text', description: 'Enseñanza/ciclo.' },
      { name: 'r_gim', type: 'text', description: 'Régimen.' },
      { name: 'torn', type: 'text', description: 'Turno.' },
      { name: 'nivell', type: 'number', description: 'Nivel.' },
      { name: 'nombre_grups', type: 'number', description: 'Número de grupos.' },
      { name: 'nombre_places', type: 'number', description: 'Número de plazas.' },
      { name: 'places_ofertades_a_la', type: 'number', description: 'Plazas ofertadas en la preinscripción.' },
      { name: 'assignacions', type: 'number', description: 'Total de asignaciones.' },
      { name: 'assginacions_1a_peticio', type: 'number', description: 'Asignaciones en primera petición (nombre oficial).' },
      { name: 'assignacions_altres_peticions', type: 'number', description: 'Asignaciones en otras peticiones.' }
    ]
  },
  {
    id: 'qualitat_aire_catalunya',
    datasetId: 'tasf-thgu',
    domain: 'medi_ambient',
    title: 'Qualitat de l’aire — Xarxa de Vigilància (XVPCA)',
    description:
      'Mediciones diarias por estación automática, municipio y contaminante (NO₂, PM10, PM2.5, O₃, SO₂, etc.).',
    publisher: 'Departament de Territori, Habitatge i Transició Ecològica',
    license: CAT_LICENSE,
    sourceUrl: `${SOCRATA_PORTAL_URL}/d/tasf-thgu`,
    verifiedUpdatedAt: '2026-12-24',
    defaultColumns: ['data', 'municipi', 'nom_estacio', 'contaminant', 'unitats', 'h08', 'h12', 'h18', 'h22'],
    columns: [
      { name: 'codi_eoi', type: 'text', description: 'Código EOI de la estación.' },
      { name: 'nom_estacio', type: 'text', description: 'Nombre de la estación.' },
      { name: 'data', type: 'date', description: 'Fecha de la medición.' },
      { name: 'magnitud', type: 'number', description: 'Código numérico de contaminante.' },
      { name: 'contaminant', type: 'text', description: 'Contaminante (NO2, PM10, O3, etc.).' },
      { name: 'unitats', type: 'text', description: 'Unidades (µg/m³, etc.).' },
      { name: 'tipus_estacio', type: 'text', description: 'Tipo de estación.' },
      { name: 'area_urbana', type: 'text', description: 'Área urbana/rural.' },
      { name: 'codi_ine', type: 'text', description: 'Código INE municipal.' },
      { name: 'municipi', type: 'text', description: 'Municipio.' },
      { name: 'nom_comarca', type: 'text', description: 'Comarca.' },
      { name: 'h08', type: 'number', description: 'Valor horario 08:00.' },
      { name: 'h12', type: 'number', description: 'Valor horario 12:00.' },
      { name: 'h18', type: 'number', description: 'Valor horario 18:00.' },
      { name: 'h22', type: 'number', description: 'Valor horario 22:00.' },
      { name: 'altitud', type: 'number', description: 'Altitud de la estación (m).' }
    ]
  }
];

const SERIES_MAP = new Map<string, CuratedSeriesDef>(CURATED_SERIES.map((s) => [s.id, s]));

export const CURATED_SERIES_IDS: readonly string[] = CURATED_SERIES.map((s) => s.id);

export function getCuratedSeries(serieId: string): CuratedSeriesDef | undefined {
  return SERIES_MAP.get(serieId);
}

export function listCuratedSeries(ambito?: string): readonly CuratedSeriesDef[] {
  if (!ambito) return CURATED_SERIES;
  return CURATED_SERIES.filter((series) => series.domain === ambito);
}

export function summarizeCuratedSeries(ambito?: string) {
  return listCuratedSeries(ambito).map((entry) => ({
    id: entry.id,
    datasetId: entry.datasetId,
    domain: entry.domain,
    title: entry.title,
    description: entry.description,
    license: entry.license,
    sourceUrl: entry.sourceUrl,
    updatedAt: entry.verifiedUpdatedAt,
    columnCount: entry.columns.length,
    ...(entry.sampleNote ? { note: entry.sampleNote } : {})
  }));
}

export function buildSeriesAttribution(
  series: CuratedSeriesDef,
  liveUpdatedAt?: string | null
): SeriesAttribution {
  return {
    datasetId: series.datasetId,
    title: series.title,
    publisher: series.publisher,
    license: series.license,
    sourceUrl: series.sourceUrl,
    updatedAt: liveUpdatedAt ?? series.verifiedUpdatedAt
  };
}
