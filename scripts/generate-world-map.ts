import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

// topojson-client no publica tipos propios.
// @ts-expect-error modulo sin declaraciones de tipos
import { feature } from 'topojson-client'

/**
 * Genera los contornos del mapa del mundo que usa la pantalla de carga.
 *
 *   npx vite-node scripts/generate-world-map.ts
 *
 * La fuente es `world-atlas/land-110m.json`; la aplicacion nunca importa
 * `world-atlas`, solo el SVG versionado que escribe este script. La salida es
 * determinista: misma fuente, mismos bytes.
 */

const WIDTH = 720
const HEIGHT = 360

/** Anillos mas pequenos que esto (en unidades del viewBox) se descartan. */
const MIN_OUTER_AREA = 2.5
const MIN_HOLE_AREA = 1.2

/** Tolerancia de simplificacion (distancia maxima al segmento, en unidades). */
const SIMPLIFY_TOLERANCE = 0.18

const SOURCE = resolve(import.meta.dirname, '../node_modules/world-atlas/land-110m.json')
const OUTPUT = resolve(import.meta.dirname, '../src/features/loading/world-map.svg')

type Position = [number, number]
type Ring = Position[]

interface Geometry {
  type: 'Polygon' | 'MultiPolygon' | string
  coordinates: unknown
}

interface Topology {
  objects: Record<string, unknown>
}

function isRingList(value: unknown): value is Ring[] {
  return Array.isArray(value)
}

/** Devuelve los poligonos (anillo exterior + agujeros) de la geometria. */
function extractPolygons(geometry: Geometry): Ring[][] {
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    return isRingList(geometry.coordinates[0]) ? [geometry.coordinates as Ring[]] : []
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as unknown[]).filter(
      (polygon): polygon is Ring[] => Array.isArray(polygon) && isRingList(polygon[0]),
    )
  }
  return []
}

/**
 * Equirectangular simple: el mundo entero ocupa el viewBox.
 * x = (lon + 180) / 360 * 720, y = (90 - lat) / 180 * 360.
 */
function project([lon, lat]: Position): Position {
  return [((lon + 180) / 360) * WIDTH, ((90 - lat) / 180) * HEIGHT]
}

/** Redondea a un decimal sin dejar `-0`. */
function round1(value: number): number {
  const rounded = Math.round(value * 10) / 10
  return rounded === 0 ? 0 : rounded
}

function area(ring: Position[]): number {
  let sum = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[j] as Position
    const [x2, y2] = ring[i] as Position
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum) / 2
}

/** Distancia perpendicular del punto al segmento a-b. */
function distanceToSegment(p: Position, a: Position, b: Position): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const lengthSq = dx * dx + dy * dy
  if (lengthSq === 0) return Math.hypot(p[0] - a[0], p[1] - a[1])
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

/** Douglas-Peucker iterativo sobre una polilinea abierta. */
function simplifyOpen(points: Position[], tolerance: number): Position[] {
  if (points.length <= 2) return points

  const keep = new Array<boolean>(points.length).fill(false)
  keep[0] = true
  keep[points.length - 1] = true
  const stack: [number, number][] = [[0, points.length - 1]]

  while (stack.length > 0) {
    const [first, last] = stack.pop() as [number, number]
    let maxDistance = 0
    let index = -1
    for (let i = first + 1; i < last; i++) {
      const distance = distanceToSegment(
        points[i] as Position,
        points[first] as Position,
        points[last] as Position,
      )
      if (distance > maxDistance) {
        maxDistance = distance
        index = i
      }
    }
    if (index !== -1 && maxDistance > tolerance) {
      keep[index] = true
      stack.push([first, index], [index, last])
    }
  }

  return points.filter((_, i) => keep[i])
}

interface PreparedRing {
  points: Position[]
  minX: number
  maxX: number
  area: number
}

/**
 * Desenrolla un anillo en longitud para que ningun tramo salte el
 * antimeridiano. Si el anillo rodea el globo (Antartida), lo cierra por el
 * polo en vez de cruzar todo el mapa.
 */
function unwrapRing(ring: Ring): Position[] | null {
  // El ultimo punto repite el primero: se quita para tratar el anillo como ciclo.
  const closed =
    ring.length > 1 &&
    ring[0]![0] === ring[ring.length - 1]![0] &&
    ring[0]![1] === ring[ring.length - 1]![1]
  const source = closed ? ring.slice(0, -1) : ring
  if (source.length < 3) return null

  let previousLon = source[0]![0]
  let lon = previousLon
  const points: Position[] = [[lon, source[0]![1]]]

  for (let i = 1; i < source.length; i++) {
    const [rawLon, lat] = source[i] as Position
    let delta = rawLon - previousLon
    if (delta > 180) delta -= 360
    else if (delta < -180) delta += 360
    lon += delta
    previousLon = rawLon
    points.push([lon, lat])
  }

  let closing = source[0]![0] - previousLon
  if (closing > 180) closing -= 360
  else if (closing < -180) closing += 360
  const wrap = lon + closing - points[0]![0]
  if (Math.abs(wrap) > 180) {
    const poleLat = wrap > 0 ? -90 : 90
    points.push([lon, poleLat], [points[0]![0], poleLat])
  }
  return points
}

/** Proyecta, redondea, simplifica y mide un anillo. */
function prepareRing(ring: Ring): PreparedRing | null {
  const unwrapped = unwrapRing(ring)
  if (!unwrapped) return null

  const projected: Position[] = []
  for (const point of unwrapped) {
    const [x, y] = project(point)
    const rounded: Position = [round1(x), round1(y)]
    const previous = projected[projected.length - 1]
    if (!previous || previous[0] !== rounded[0] || previous[1] !== rounded[1]) {
      projected.push(rounded)
    }
  }
  if (projected.length < 3) return null

  // Se simplifica como ciclo abierto en el punto mas lejano al primero.
  let far = 0
  let farDistance = -1
  for (let i = 1; i < projected.length; i++) {
    const distance = Math.hypot(
      projected[i]![0] - projected[0]![0],
      projected[i]![1] - projected[0]![1],
    )
    if (distance > farDistance) {
      farDistance = distance
      far = i
    }
  }
  const firstHalf = simplifyOpen(projected.slice(0, far + 1), SIMPLIFY_TOLERANCE)
  const secondHalf = simplifyOpen([...projected.slice(far), projected[0]!], SIMPLIFY_TOLERANCE)
  const simplified = [...firstHalf.slice(0, -1), ...secondHalf.slice(0, -1)]
  if (simplified.length < 3) return null

  let minX = Infinity
  let maxX = -Infinity
  for (const [x] of simplified) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
  }
  return { points: simplified, minX, maxX, area: area(simplified) }
}

/** Desplaza un anillo en horizontal (copias a ambos lados del antimeridiano). */
function shiftRing(ring: Position[], shift: number): Position[] {
  if (shift === 0) return ring
  return ring.map(([x, y]): Position => [round1(x + shift), y])
}

/** Numero compacto con un decimal como maximo, sin `-0` ni `.0` final. */
function formatNumber(value: number): string {
  const rounded = round1(value)
  const text = rounded.toFixed(1)
  return text.endsWith('.0') ? text.slice(0, -2) : text
}

/** Convierte un anillo en subruta SVG relativa (`M` + `l` + `Z`). */
function ringToPath(ring: Position[]): string {
  const [startX, startY] = ring[0] as Position
  const path = `M${formatNumber(startX)} ${formatNumber(startY)}`
  let previousX = startX
  let previousY = startY
  let segment = ''

  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i] as Position
    const dx = round1(x - previousX)
    const dy = round1(y - previousY)
    if (dx === 0 && dy === 0) continue
    const xText = formatNumber(dx)
    const yText = formatNumber(dy)
    // El signo menos separa numeros en SVG; si no, hace falta un espacio.
    segment += `${xText.startsWith('-') ? '' : ' '}${xText}${yText.startsWith('-') ? '' : ' '}${yText}`
    previousX = round1(previousX + dx)
    previousY = round1(previousY + dy)
  }
  return `${path}l${segment}Z`
}

function buildPath(topology: Topology): string {
  const collection = feature(topology, topology.objects.land) as
    { features?: { geometry: Geometry }[]; geometry?: Geometry } | Geometry

  const geometries: Geometry[] = []
  if ('features' in collection && Array.isArray(collection.features)) {
    for (const item of collection.features) {
      if (item.geometry) geometries.push(item.geometry)
    }
  } else if ('geometry' in collection && collection.geometry) {
    geometries.push(collection.geometry)
  } else if ('type' in collection) {
    geometries.push(collection)
  }

  const subpaths: string[] = []
  for (const geometry of geometries) {
    for (const polygon of extractPolygons(geometry)) {
      const outerSource = polygon[0]
      if (!outerSource || outerSource.length < 4) continue

      const outer = prepareRing(outerSource)
      if (!outer || outer.area < MIN_OUTER_AREA) continue

      const holes: PreparedRing[] = []
      for (const holeSource of polygon.slice(1)) {
        if (holeSource.length < 4) continue
        const hole = prepareRing(holeSource)
        if (hole && hole.area >= MIN_HOLE_AREA) holes.push(hole)
      }

      // Copias desplazadas 360 grados: completan lo que corta el antimeridiano.
      for (let shift = -WIDTH; shift <= WIDTH; shift += WIDTH) {
        if (outer.maxX + shift < 0 || outer.minX + shift > WIDTH) continue
        subpaths.push(ringToPath(shiftRing(outer.points, shift)))
        for (const hole of holes) {
          subpaths.push(ringToPath(shiftRing(hole.points, shift)))
        }
      }
    }
  }
  return subpaths.join('')
}

async function main(): Promise<void> {
  const raw = await readFile(SOURCE, 'utf8')
  const topology = JSON.parse(raw) as Topology
  const path = buildPath(topology)

  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 360" aria-hidden="true">',
    '<!-- Generado por scripts/generate-world-map.ts desde world-atlas/land-110m. No editar a mano. -->',
    `<path fill="#CBD5E1" fill-rule="evenodd" d="${path}"/>`,
    '</svg>',
    '',
  ].join('\n')

  await mkdir(dirname(OUTPUT), { recursive: true })
  await writeFile(OUTPUT, svg, 'utf8')
  console.log(`Mapa escrito en ${OUTPUT} (${svg.length} bytes)`)
}

await main()
