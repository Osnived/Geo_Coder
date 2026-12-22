import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NavigationProvider } from '@/app/navigation'
import { useAppStore } from '@/app/store'
import type { EstablishmentRecord } from '@/domain/models/record'
import { DEFAULT_SERVICE_LIMITS } from '@/domain/services/serviceAvailability'
import { getServiceUsageTracker } from '@/infrastructure/services/serviceUsageTracker'
import { makeRecord, makeResult } from '@/test/factories'

import { SearchPanel } from './SearchPanel'

const INITIAL = useAppStore.getState()

function renderPanel(go = vi.fn()) {
  render(
    <NavigationProvider value={{ current: 'search', go }}>
      <SearchPanel />
    </NavigationProvider>,
  )
  return { go }
}

beforeEach(() => {
  useAppStore.setState({
    ...INITIAL,
    records: [],
    batches: [],
    country: { name: 'Colombia', code: 'CO' },
    geocoding: {
      ...INITIAL.geocoding,
      isRunning: false,
      phase: 'idle',
      processed: 0,
      total: 0,
      currentRecordId: null,
      attempt: 0,
      maxRetries: 3,
      rounds: [],
      percentage: 0,
      stopReason: null,
      lastError: null,
      startedAt: null,
      roundStartedAt: null,
      currentRecordStartedAt: null,
      finishedAt: null,
    },
    retry: { minimumSuccessPercentage: 40, maxRetries: 3 },
  })
})

describe('SearchPanel vacio', () => {
  it('muestra el estado vacio con una unica accion principal que lleva a Datos', async () => {
    const user = userEvent.setup()
    const { go } = renderPanel()

    expect(screen.getByRole('heading', { name: 'Procesamiento' })).toBeInTheDocument()
    expect(screen.getByText('Todavía no hay registros')).toBeInTheDocument()
    expect(
      screen.getByText('Carga un Excel o escribe uno a mano en la sección Datos.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Busca coordenadas en OpenStreetMap de tus registros y reintenta lo que falle',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/para registros/)).not.toBeInTheDocument()
    expect(screen.queryByText(/para tus registros/)).not.toBeInTheDocument()

    const buttons = screen.getAllByRole('button', { name: 'Ir a Datos' })
    expect(buttons).toHaveLength(1)
    expect(buttons[0]!.className).toContain('bg-accent-solid')

    await user.click(buttons[0]!)
    expect(go).toHaveBeenCalledWith('data')
  })
})

describe('SearchPanel con registros', () => {
  const pending: EstablishmentRecord = {
    ...makeRecord({ location_name: 'Toks Plaza', address: 'Av. Juárez 100', city: 'CDMX' }),
    id: 'r-pending',
    status: 'PENDING',
  }
  const found: EstablishmentRecord = {
    ...makeRecord({ location_name: 'Soriana Centro', address: 'Calle 5', city: 'CDMX' }),
    id: 'r-found',
    status: 'FOUND',
    result: makeResult({
      latitude: 19.4326,
      longitude: -99.1332,
      notes: ['La consulta no incluyó dirección.'],
      candidates: [
        {
          latitude: 19.4326,
          longitude: -99.1332,
          matchedName: 'Soriana Centro',
          matchedAddress: 'Soriana Centro, Calle 5, CDMX',
          provider: 'nominatim',
          confidence: 0.83,
          signals: { location_name: 1, city: 0.8 },
        },
      ],
    }),
  }
  const notFound: EstablishmentRecord = {
    ...makeRecord({ location_name: 'Sin resultado', city: 'CDMX' }),
    id: 'r-not-found',
    status: 'NOT_FOUND',
  }

  it('en espera muestra iniciar procesamiento, progreso real y consultas recientes', () => {
    useAppStore.setState({ records: [pending], batches: [] })
    renderPanel()

    expect(screen.getByRole('heading', { name: 'Procesamiento' })).toBeInTheDocument()
    expect(
      screen.getByText(
        'Buscando coordenadas en OpenStreetMap de 1 registro · 0 confirmados (0 %)',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/para registros/)).not.toBeInTheDocument()
    expect(screen.queryByText(/para tus registros/)).not.toBeInTheDocument()
    expect(screen.queryByText(/geocodificado/)).not.toBeInTheDocument()
    expect(screen.getByText('En espera')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Iniciar procesamiento' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Detener proceso' })).not.toBeInTheDocument()

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByText('Progreso')).toBeInTheDocument()
    expect(screen.getByText('Porcentaje de éxito')).toBeInTheDocument()
    expect(screen.getByText('Tiempo transcurrido')).toBeInTheDocument()
    expect(screen.getByText('Tiempo restante est.')).toBeInTheDocument()
    expect(screen.getByText(/Geocodificar 1 pendiente/)).toBeInTheDocument()

    expect(
      screen.getAllByText(/Consultando OpenStreetMap|Se usa Nominatim/).length,
    ).toBeGreaterThan(0)
    expect(screen.getByText(/1 consulta por segundo/)).toBeInTheDocument()
    expect(screen.getByText('Usar Photon como respaldo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vaciar caché' })).toBeInTheDocument()

    const card = screen
      .getByRole('heading', { name: 'Consultas recientes' })
      .closest('div')!.parentElement!
    expect(within(card).getByText('Toks Plaza')).toBeInTheDocument()
    expect(within(card).getByText('Av. Juárez 100 · CDMX')).toBeInTheDocument()
    expect(within(card).getByText('Sin procesar todavía')).toBeInTheDocument()
    expect(within(card).getByText('Plan de consultas')).toBeInTheDocument()
    expect(
      within(card).getByRole('button', { name: 'Volver a buscar este registro' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/No cabrán todos hoy/)).not.toBeInTheDocument()
  })

  it('avisa antes de procesar si los pendientes no caben en lo que queda hoy en Nominatim', () => {
    const tracker = getServiceUsageTracker()
    tracker.setLimits({ ...DEFAULT_SERVICE_LIMITS, nominatim: 2 })
    const records: EstablishmentRecord[] = [
      { ...pending, id: 'r-1' },
      { ...pending, id: 'r-2' },
    ]
    useAppStore.setState({ records, batches: [] })

    renderPanel()

    expect(screen.queryByText(/No cabrán todos hoy/)).not.toBeInTheDocument()

    act(() => {
      tracker.beginRequest('nominatim')
    })

    expect(
      screen.getByText(
        'Tienes 2 registros pendientes y solo queda 1 consulta hoy a Nominatim (límite de referencia de la app). No cabrán todos hoy; el resto quedará para mañana.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Iniciar procesamiento' })).toBeEnabled()
  })

  it('no avisa cuando no hay pendientes aunque el cupo de Nominatim esté agotado', () => {
    const tracker = getServiceUsageTracker()
    tracker.setLimits({ ...DEFAULT_SERVICE_LIMITS, nominatim: 1 })
    tracker.beginRequest('nominatim')
    useAppStore.setState({ records: [found, notFound], batches: [] })

    renderPanel()

    expect(screen.queryByText(/No cabrán todos hoy/)).not.toBeInTheDocument()
  })

  it('con un unico grupo existente el subtitulo lo nombra', () => {
    useAppStore.setState({
      records: [found, notFound],
      batches: [
        {
          id: 'lote-test',
          label: 'tiendas.xlsx',
          source: 'excel',
          sheetName: 'Hoja1',
          importedCount: 2,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    })
    renderPanel()

    expect(
      screen.getByText(
        'Buscando coordenadas en OpenStreetMap del grupo «tiendas.xlsx · Hoja1» · 2 registros · 1 confirmado (50 %)',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/para registros/)).not.toBeInTheDocument()
    expect(screen.queryByText(/geocodificado/)).not.toBeInTheDocument()
  })

  it('con varios grupos no nombra grupo y redacta las cifras sin "para registros"', () => {
    useAppStore.setState({
      records: [found, { ...notFound, batchId: 'otro-lote' }],
      batches: [
        {
          id: 'lote-test',
          label: 'tiendas.xlsx',
          source: 'excel',
          sheetName: 'Hoja1',
          importedCount: 1,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'otro-lote',
          label: 'sucursales.xlsx',
          source: 'excel',
          sheetName: null,
          importedCount: 1,
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      ],
    })
    renderPanel()

    expect(
      screen.getByText(
        'Buscando coordenadas en OpenStreetMap de 2 registros · 1 confirmado (50 %)',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/del grupo/)).not.toBeInTheDocument()
    expect(screen.queryByText(/para registros/)).not.toBeInTheDocument()
    expect(screen.queryByText(/para tus registros/)).not.toBeInTheDocument()
    expect(screen.queryByText(/geocodificado/)).not.toBeInTheDocument()
  })

  it('si los registros comparten grupo pero el grupo no esta guardado no inventa su nombre', () => {
    useAppStore.setState({ records: [found, notFound], batches: [] })
    renderPanel()

    expect(
      screen.getByText(
        'Buscando coordenadas en OpenStreetMap de 2 registros · 1 confirmado (50 %)',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/del grupo/)).not.toBeInTheDocument()
  })

  it('muestra el resultado real del registro encontrado y su motivo', () => {
    useAppStore.setState({ records: [found, notFound], batches: [] })
    renderPanel()

    expect(screen.getByText('Encontrado')).toBeInTheDocument()
    expect(screen.getByText('19.43260, -99.13320')).toBeInTheDocument()
    expect(screen.getAllByText('nominatim').length).toBeGreaterThan(0)
    expect(screen.getAllByText('83%').length).toBeGreaterThan(0)
    expect(screen.getByText('La consulta no incluyó dirección.')).toBeInTheDocument()
    expect(screen.getByText('Por qué este score')).toBeInTheDocument()
    expect(screen.getByText('Sin coincidencias')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar 1 sin resultado' })).toBeInTheDocument()
  })

  it('en curso muestra el estado, detener proceso y el intento de reintento', () => {
    const now = Date.now()
    useAppStore.setState({
      records: [pending, found],
      batches: [],
      geocoding: {
        ...INITIAL.geocoding,
        isRunning: true,
        phase: 'retrying',
        processed: 1,
        total: 2,
        currentRecordId: pending.id,
        attempt: 1,
        maxRetries: 3,
        rounds: [
          { attempt: 0, processed: 2, success: 1, total: 2, percentage: 50, durationMs: 4000 },
        ],
        percentage: 50,
        stopReason: null,
        lastError: null,
        startedAt: now - 10_000,
        roundStartedAt: now - 3000,
        currentRecordStartedAt: now - 1000,
        finishedAt: null,
      },
    })
    renderPanel()

    expect(screen.getByText('En curso')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Detener proceso' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Iniciar procesamiento' })).not.toBeInTheDocument()
    expect(screen.getByText('Reintentando… intento 1 de 3')).toBeInTheDocument()
    expect(screen.getAllByText('Toks Plaza').length).toBeGreaterThan(0)
    expect(screen.getByText('Historial de vueltas (1)')).toBeInTheDocument()
  })
})
