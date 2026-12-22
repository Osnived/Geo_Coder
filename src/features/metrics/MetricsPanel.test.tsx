import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NavigationProvider } from '@/app/navigation'
import { useAppStore } from '@/app/store'
import type { ImportBatch } from '@/domain/models/batch'
import type { EstablishmentRecord } from '@/domain/models/record'
import type { RecordStatus } from '@/domain/models/status'
import { FIXED_NOW, makeRecord, makeResult } from '@/test/factories'

import { MetricsPanel } from './MetricsPanel'

const INITIAL = useAppStore.getState()

function record(
  id: string,
  status: RecordStatus,
  batchId: string,
  withResult = true,
): EstablishmentRecord {
  return {
    ...makeRecord({ location_name: id }),
    id,
    status,
    batchId,
    result: withResult ? makeResult() : null,
  }
}

const BATCH: ImportBatch = {
  id: 'b1',
  label: 'Locales norte.xlsx',
  source: 'excel',
  sheetName: 'Hoja1',
  importedCount: 5,
  createdAt: FIXED_NOW,
}

function renderPanel(go = vi.fn()) {
  render(
    <NavigationProvider value={{ current: 'metrics', go }}>
      <MetricsPanel />
    </NavigationProvider>,
  )
  return { go }
}

beforeEach(() => {
  useAppStore.setState({
    ...INITIAL,
    records: [],
    batches: [],
    geocoding: { ...INITIAL.geocoding, lastError: null },
    discoveryError: null,
    discoveryStatus: 'idle',
  })
})

describe('MetricsPanel sin registros', () => {
  it('muestra el estado vacio con una unica accion principal que lleva a Datos', async () => {
    const user = userEvent.setup()
    const { go } = renderPanel()

    expect(screen.getByRole('heading', { name: 'Métricas' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Todavía no hay locales cargados' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Registros cargados')).not.toBeInTheDocument()
    expect(screen.queryByText('Distribución por estado')).not.toBeInTheDocument()

    const buttons = screen.getAllByRole('button', { name: 'Cargar datos' })
    expect(buttons).toHaveLength(1)

    await user.click(buttons[0]!)
    expect(go).toHaveBeenCalledWith('data')

    expect(screen.getByRole('heading', { name: 'Estado de los mapas' })).toBeInTheDocument()
    for (const service of ['Nominatim', 'Photon', 'Overpass']) {
      expect(screen.getByRole('heading', { name: service })).toBeInTheDocument()
    }
    expect(screen.getAllByText('Consultas hoy: 0 de 1.000 · te quedan 1.000')).toHaveLength(3)
    expect(
      screen.getAllByText(/Límite de referencia de la app, no un cupo del proveedor/),
    ).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Comprobar' }).className).not.toContain(
      'bg-accent-solid',
    )
    expect(await screen.findByText(/Última comprobación/)).toBeInTheDocument()
  })
})

describe('MetricsPanel con registros', () => {
  it('muestra las cifras, la distribucion, los errores reales y el resultado por grupo', async () => {
    const user = userEvent.setup()
    const records: EstablishmentRecord[] = [
      record('r1', 'FOUND', 'b1'),
      record('r2', 'MANUALLY_VERIFIED', 'b1'),
      record('r3', 'LOW_CONFIDENCE', 'b1'),
      record('r4', 'NEEDS_REVIEW', 'b1'),
      record('r5', 'NOT_FOUND', 'b1', false),
    ]
    useAppStore.setState({
      records,
      batches: [BATCH],
      geocoding: {
        ...INITIAL.geocoding,
        lastError: 'El proveedor rechazo la peticion por exceso de solicitudes. (código NOM-429)',
      },
      discoveryError: null,
      discoveryStatus: 'idle',
    })

    const { go } = renderPanel()

    // KPIs: confirmados (2/5) y con coordenadas (4/5) son conceptos distintos.
    const kpiCard = (label: string) => screen.getByText(label, { selector: 'p' }).parentElement!
    const totalCard = kpiCard('Registros cargados')
    expect(within(totalCard).getByText('5')).toBeInTheDocument()
    const confirmedCard = kpiCard('Confirmados')
    expect(within(confirmedCard).getByText('2')).toBeInTheDocument()
    expect(within(confirmedCard).getByText('40,0 %')).toBeInTheDocument()
    const coordinatesCard = kpiCard('Con coordenadas')
    expect(within(coordinatesCard).getByText('4')).toBeInTheDocument()
    expect(within(coordinatesCard).getByText('80,0 %')).toBeInTheDocument()
    const reviewCard = kpiCard('Dudosos por revisar')
    expect(within(reviewCard).getByText('2')).toBeInTheDocument()
    const notFoundCard = kpiCard('No encontrados')
    expect(within(notFoundCard).getByText('1')).toBeInTheDocument()

    // No se mezclan las etiquetas de Metricas con las de Revision (por decidir).
    expect(screen.queryByText(/por decidir/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/pendientes de revisión/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/ubicados/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/geocodificados/i)).not.toBeInTheDocument()
    expect(document.body.textContent ?? '').not.toMatch(/ubicados|geocodificados/i)

    // Distribucion accesible y leyenda
    expect(
      screen.getByRole('img', { name: /Distribución por estado.*Confirmados: 2 \(40,0 %\)/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('Dudosos (revisión)')).toBeInTheDocument()

    // Errores agrupados desde el ultimo fallo de la sesion
    const errorsTable = screen.getByRole('table', {
      name: 'Errores recientes agrupados por código',
    })
    expect(within(errorsTable).getByText('NOM-429')).toBeInTheDocument()
    expect(
      within(errorsTable).getByText('Demasiadas peticiones al proveedor (Nominatim)'),
    ).toBeInTheDocument()

    // Resultado por grupo: ambos nombres y porcentajes.
    const groupsTable = screen.getByRole('table', { name: 'Resultado por grupo' })
    expect(
      within(groupsTable).getByRole('columnheader', { name: 'Confirmados' }),
    ).toBeInTheDocument()
    expect(
      within(groupsTable).getByRole('columnheader', { name: 'Con coordenadas' }),
    ).toBeInTheDocument()
    expect(within(groupsTable).queryByText(/ubicados/i)).not.toBeInTheDocument()
    const groupRow = within(groupsTable)
      .getByRole('rowheader', { name: 'Locales norte.xlsx · Hoja1' })
      .closest('tr')!
    const rowText = (groupRow.textContent ?? '').replace(/\s+/g, ' ')
    expect(rowText).toContain('2 (40,0 %)')
    expect(rowText).toContain('4 (80,0 %)')
    expect(within(groupsTable).getByText('Requiere revisión')).toBeInTheDocument()

    const cta = screen.getByRole('button', { name: 'Cargar datos' })
    await user.click(cta)
    expect(go).toHaveBeenCalledWith('data')

    expect(screen.getByRole('heading', { name: 'Estado de los mapas' })).toBeInTheDocument()
    for (const service of ['Nominatim', 'Photon', 'Overpass']) {
      expect(screen.getByRole('heading', { name: service })).toBeInTheDocument()
    }
    expect(
      screen.getAllByText(/Límite de referencia de la app, no un cupo del proveedor/),
    ).toHaveLength(3)
  })

  it('muestra el grupo listo y un mensaje claro cuando no hay errores', () => {
    useAppStore.setState({
      records: [record('r1', 'FOUND', 'b1')],
      batches: [BATCH],
      geocoding: { ...INITIAL.geocoding, lastError: null },
      discoveryError: null,
      discoveryStatus: 'idle',
    })

    renderPanel()

    expect(screen.getByText(/No hay errores recientes registrados/)).toBeInTheDocument()
    const groupsTable = screen.getByRole('table', { name: 'Resultado por grupo' })
    expect(within(groupsTable).getByText('Listo')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Estado de los mapas' })).toBeInTheDocument()
  })
})
