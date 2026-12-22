/**
 * Secciones de la aplicacion, en el orden en que aparecen en la barra lateral.
 *
 * La navegacion sigue el flujo de trabajo real —metricas, datos, procesamiento,
 * revision, exportacion— y no la estructura interna del codigo.
 */

export type Tab =
  | 'metrics'
  | 'quick'
  | 'data'
  | 'search'
  | 'review'
  | 'mapa'
  | 'export'
  | 'settings'
  | 'records'

export interface TabEntry {
  readonly id: Tab
  readonly label: string
  /** Agrupa las secciones por etapa del trabajo. */
  readonly group: string
  /** Una frase que dice para que sirve la seccion. */
  readonly hint: string
}

export const TABS: readonly TabEntry[] = [
  {
    id: 'metrics',
    label: 'Métricas',
    group: 'Flujo',
    hint: 'Resumen general de los locales cargados',
  },
  {
    id: 'quick',
    label: 'Buscar',
    group: 'Flujo',
    hint: 'Buscar una cadena o un local sin cargar archivos',
  },
  { id: 'data', label: 'Datos', group: 'Flujo', hint: 'Cargar un Excel o escribir registros' },
  {
    id: 'search',
    label: 'Procesamiento',
    group: 'Flujo',
    hint: 'Geocodificar y reintentar lo que falle',
  },
  { id: 'review', label: 'Revisión', group: 'Flujo', hint: 'Comprobar y corregir resultados' },
  { id: 'export', label: 'Exportar', group: 'Flujo', hint: 'Generar el Excel final' },
  { id: 'mapa', label: 'Mapa', group: 'Herramientas', hint: 'Todos los puntos localizados' },
  { id: 'settings', label: 'Ajustes', group: 'Herramientas', hint: 'País, reintentos y asistente de IA' },
]

/**
 * Secciones que existen pero no se ofrecen en la navegacion.
 *
 * `records` es la tabla completa de registros. Se llega a ella desde una tarjeta
 * de grupo en Datos ("Ver registros"), no como destino independiente.
 */
export const HIDDEN_TABS: ReadonlySet<Tab> = new Set<Tab>(['records'])

/** Seccion a la que se vuelve al salir de una vista sin entrada propia. */
export const PARENT_TAB: Partial<Record<Tab, Tab>> = { records: 'data' }

/** Secciones agrupadas, conservando el orden de `TABS`. */
export const TAB_GROUPS = TABS.reduce<{ name: string; tabs: TabEntry[] }[]>((groups, entry) => {
  const last = groups[groups.length - 1]
  if (last && last.name === entry.group) last.tabs.push(entry)
  else groups.push({ name: entry.group, tabs: [entry] })
  return groups
}, [])

/** Etiqueta visible de una seccion, incluidas las que no estan en la barra. */
export const TAB_LABELS: Record<Tab, string> = {
  metrics: 'Métricas',
  quick: 'Buscar',
  data: 'Datos',
  search: 'Procesamiento',
  review: 'Revisión',
  mapa: 'Mapa',
  export: 'Exportar',
  settings: 'Ajustes',
  records: 'Registros',
}

/**
 * Vistas que ocupan exactamente la pantalla y gestionan su propio
 * desplazamiento por dentro.
 *
 * Solo se aplica desde `lg`. Por debajo, estas vistas apilan sus columnas en
 * una sola y la pagina se desplaza con normalidad.
 */
export const FULL_HEIGHT_TABS: ReadonlySet<Tab> = new Set<Tab>([
  'data',
  'records',
  'search',
  'review',
  'mapa',
  'export',
])
