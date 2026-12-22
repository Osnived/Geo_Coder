import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NavigationProvider } from '@/app/navigation'
import { setRepository, useAppStore } from '@/app/store'
import type { ImportBatch } from '@/domain/models/batch'
import type { EstablishmentRecord } from '@/domain/models/record'
import { createInMemoryRepository } from '@/infrastructure/storage'
import { FIXED_NOW, makeRecord } from '@/test/factories'

import { DataPanel } from './DataPanel'

const INITIAL = useAppStore.getState()

function record(id: string, status: EstablishmentRecord['status'], batchId: string) {
  return { ...makeRecord({ location_name: id, city: 'Barranquilla' }), id, status, batchId }
}

const BATCHES: ImportBatch[] = [
  {
    id: 'b1',
    label: 'Locales norte.xlsx',
    source: 'excel',
    sheetName: 'Hoja1',
    importedCount: 2,
    createdAt: FIXED_NOW,
  },
  {
    id: 'b-2',
    label: 'Manual — 01/01/2026 10:00',
    source: 'manual',
    sheetName: null,
    importedCount: 1,
    createdAt: FIXED_NOW,
  },
]

function renderPanel(go = vi.fn()) {
  const result = render(
    <NavigationProvider value={{ current: 'data', go }}>
      <DataPanel />
    </NavigationProvider>,
  )
  return { go, ...result }
}

beforeEach(() => {
  setRepository(createInMemoryRepository())
  useAppStore.setState({
    ...INITIAL,
    records: [],
    batches: [],
    activeManualBatchId: null,
    filters: { text: '', source: 'all', status: 'all', onlyWithIssues: false, batchId: 'all' },
    importError: null,
    fileName: null,
    sheets: [],
    selectedSheet: null,
    preview: null,
    mapping: [],
    displacedColumns: {},
    importDefaults: {},
    retry: { minimumSuccessPercentage: 40, maxRetries: 3 },
  })
})

describe('DataPanel', () => {
  it('abre en Subir archivo con la zona de carga y una sola accion principal', () => {
    renderPanel()

    expect(screen.getByRole('heading', { name: 'Datos' })).toBeInTheDocument()
    expect(
      screen.getByText('Añade nuevos establecimientos o gestiona los grupos cargados'),
    ).toBeInTheDocument()

    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      'Subir archivo',
      'Ingreso manual',
      'Descubrir locales de una marca',
    ])
    expect(screen.getByRole('tab', { name: 'Subir archivo' })).toHaveAttribute(
      'aria-selected',
      'true',
    )

    expect(screen.getByText('Arrastra tu archivo Excel o CSV aquí')).toBeInTheDocument()
    expect(
      screen.getByText('Columnas recomendadas: Nombre del local, Dirección, Ciudad, Código postal'),
    ).toBeInTheDocument()

    // El boton de carga es el unico primario de la pestana.
    const select = screen.getByRole('button', { name: 'Seleccionar archivo' })
    expect(select.className.split(/\s+/)).toContain('bg-accent-solid')
    expect(
      screen
        .getAllByRole('button')
        .filter((button) => button.className.split(/\s+/).includes('bg-accent-solid')),
    ).toHaveLength(1)

    // Enlaces rapidos a las otras dos pestanas.
    expect(
      screen.getByRole('button', { name: /¿Prefieres añadir uno a mano\?/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Buscar por marca/ })).toBeInTheDocument()
  })

  it('los enlaces rapidos y las pestanas cambian al ingreso manual y al descubrimiento', async () => {
    const user = userEvent.setup()
    renderPanel()

    await user.click(screen.getByRole('button', { name: /¿Prefieres añadir uno a mano\?/ }))
    expect(screen.getByRole('heading', { name: 'Nuevo registro manual' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agregar registro' })).toBeDisabled()

    await user.click(screen.getByRole('tab', { name: 'Descubrir locales de una marca' }))
    expect(screen.getByLabelText('Marca')).toBeInTheDocument()
    expect(screen.getByLabelText('País')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Buscar en OpenStreetMap/ })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Ingreso manual' }))
    expect(screen.getByLabelText('País')).toBeInTheDocument()
    expect(screen.getByLabelText('Dirección')).toBeInTheDocument()
    expect(screen.getByLabelText('Región / Estado / Departamento')).toBeInTheDocument()
  })

  it('muestra los grupos cargados en tabla con estado real y acciones', async () => {
    const user = userEvent.setup()
    useAppStore.setState({
      records: [
        record('r1', 'FOUND', 'b1'),
        record('r2', 'PENDING', 'b1'),
        record('r3', 'FOUND', 'b-2'),
      ],
      batches: BATCHES,
    })
    const { go } = renderPanel()

    const table = screen.getByRole('table', { name: 'Grupos cargados' })
    const rowHeaders = within(table).getAllByRole('rowheader')
    expect(rowHeaders.map((cell) => cell.textContent)).toEqual([
      expect.stringContaining('Manual — 01/01/2026 10:00'),
      expect.stringContaining('Locales norte.xlsx · Hoja1'),
    ])

    const manualRow = rowHeaders[0]!.closest('tr')!
    expect(within(manualRow).getByText('Encontrado')).toBeInTheDocument()
    expect(within(manualRow).queryByRole('button', { name: 'Procesar' })).not.toBeInTheDocument()

    const excelRow = rowHeaders[1]!.closest('tr')!
    expect(within(excelRow).getByText('Pendiente')).toBeInTheDocument()
    expect(within(excelRow).getByRole('button', { name: 'Procesar' })).toBeInTheDocument()

    await user.click(within(excelRow).getByRole('button', { name: 'Ver registros' }))
    expect(go).toHaveBeenCalledWith('records')
    expect(useAppStore.getState().filters.batchId).toBe('b1')

    await user.click(within(excelRow).getByRole('button', { name: 'Procesar' }))
    expect(go).toHaveBeenCalledWith('search')

    await user.click(within(manualRow).getByRole('button', { name: 'Borrar grupo' }))
    await waitFor(() => {
      expect(useAppStore.getState().records).toHaveLength(2)
    })
    expect(useAppStore.getState().batches.map((batch) => batch.id)).toEqual(['b1'])
  })

  it('sin registros muestra el estado vacio honesto', () => {
    renderPanel()
    expect(screen.getByText('Todavía no hay registros')).toBeInTheDocument()
    expect(
      screen.getByText('Sube un archivo o escribe uno a mano. Cada carga forma su propio grupo.'),
    ).toBeInTheDocument()
  })

  it('la configuracion de geocodificacion esta plegada y conserva ajustes y validacion', async () => {
    const user = userEvent.setup()
    renderPanel()

    expect(screen.getByText('Configuración de geocodificación')).toBeInTheDocument()
    expect(
      screen.getByText('Porcentaje mínimo de éxito y máximo de reintentos'),
    ).toBeInTheDocument()

    const percentage = screen.getByLabelText('Porcentaje mínimo de éxito')
    const retries = screen.getByLabelText('Máximo de reintentos')
    const save = screen.getByRole('button', { name: 'Guardar configuración' })

    expect(percentage).toHaveValue(40)
    expect(retries).toHaveValue(3)
    expect(save).toBeDisabled()

    await user.clear(percentage)
    await user.type(percentage, '150')
    expect(screen.getByText('Escribe un número entre 0 y 100.')).toBeInTheDocument()
    expect(save).toBeDisabled()

    await user.clear(percentage)
    await user.type(percentage, '60')
    expect(save).toBeEnabled()
    await user.click(save)

    expect(useAppStore.getState().retry.minimumSuccessPercentage).toBe(60)
    expect(screen.getByText('Configuración guardada.')).toBeInTheDocument()
    expect(save.className.split(/\s+/)).not.toContain('bg-accent-solid')
  })
})
