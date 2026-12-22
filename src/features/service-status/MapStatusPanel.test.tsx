import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_SERVICE_LIMITS } from '@/domain/services/serviceAvailability'
import { setOverpassStatusFetcherForTests } from '@/infrastructure/services/overpassStatus'
import { getServiceUsageTracker } from '@/infrastructure/services/serviceUsageTracker'

import { MapStatusPanel } from './MapStatusPanel'

function okStatusFetcher(text = '2 slots available now.') {
  return vi.fn((_input: RequestInfo | URL) => Promise.resolve(new Response(text, { status: 200 })))
}

describe('MapStatusPanel', () => {
  it('muestra los tres servicios con contador, barra y límite de referencia, y comprueba Overpass una vez al abrir', async () => {
    const fetcher = okStatusFetcher()
    setOverpassStatusFetcherForTests(fetcher)

    render(<MapStatusPanel />)

    expect(screen.getByRole('heading', { name: 'Estado de los mapas' })).toBeInTheDocument()
    const button = screen.getByRole('button', { name: 'Comprobar' })
    expect(button.className).not.toContain('bg-accent-solid')

    for (const service of ['Nominatim', 'Photon', 'Overpass']) {
      const card = screen.getByRole('article', { name: `${service}: Disponible` })
      expect(within(card).getByRole('heading', { name: service })).toBeInTheDocument()
      expect(within(card).getByText('✓ Disponible')).toBeInTheDocument()
      expect(
        within(card).getByText('Consultas hoy: 0 de 1.000 · te quedan 1.000'),
      ).toBeInTheDocument()
      expect(
        within(card).getByText('Consultas que esta app ha hecho hoy: 0 (contador local)'),
      ).toBeInTheDocument()
      expect(
        within(card).getByText(/Límite de referencia de la app, no un cupo del proveedor/),
      ).toBeInTheDocument()
      expect(within(card).getByText(/cuenta por red y no por esta app/)).toBeInTheDocument()
      expect(within(card).getByText(/Disponible ahora/)).toBeInTheDocument()
      expect(within(card).getByText(/Reinicio diario a las 00:00 hora local/)).toBeInTheDocument()

      const bar = within(card).getByRole('progressbar')
      expect(bar).toHaveAttribute('aria-valuemin', '0')
      expect(bar).toHaveAttribute('aria-valuemax', '1000')
      expect(bar).toHaveAttribute('aria-valuenow', '0')
      expect(bar).toHaveAttribute('aria-valuetext', '0 de 1.000 consultas hoy')
    }

    expect(await screen.findByText(/Última comprobación: \d{2}:\d{2}:\d{2}/)).toBeInTheDocument()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('con autoCheck=false no consulta al abrir y solo lo hace al pulsar Comprobar', async () => {
    const fetcher = okStatusFetcher('1 slot available now.')
    setOverpassStatusFetcherForTests(fetcher)
    const user = userEvent.setup()

    render(<MapStatusPanel autoCheck={false} />)

    expect(fetcher).not.toHaveBeenCalled()
    expect(screen.queryByText(/Última comprobación/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Comprobar' }))

    expect(await screen.findByText(/Última comprobación/)).toBeInTheDocument()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('muestra un aviso claro si la comprobación falla', async () => {
    setOverpassStatusFetcherForTests(() => Promise.reject(new TypeError('Failed to fetch')))

    render(<MapStatusPanel />)

    expect(await screen.findByRole('alert')).toHaveTextContent(/No se pudo comprobar/)
    expect(screen.getByRole('button', { name: 'Comprobar' })).toBeInTheDocument()
  })

  it('al alcanzar el límite diario muestra la hora local, la cuenta atrás y que se reinicia a medianoche', () => {
    const tracker = getServiceUsageTracker()
    tracker.setLimits({ ...DEFAULT_SERVICE_LIMITS, nominatim: 2 })
    tracker.beginRequest('nominatim')
    tracker.beginRequest('nominatim')

    render(<MapStatusPanel autoCheck={false} />)

    const card = screen.getByRole('article', { name: 'Nominatim: En espera' })
    expect(within(card).getByText('◔ En espera')).toBeInTheDocument()
    expect(within(card).getByText('Consultas hoy: 2 de 2 · te quedan 0')).toBeInTheDocument()
    expect(
      within(card).getByText(/Límite diario de referencia de la app alcanzado/),
    ).toBeInTheDocument()
    expect(
      within(card).getByText(
        /Vuelve a estar disponible a las \d{2}:\d{2} \(en (?:\d+:)?\d{2}:\d{2}\) hora local/,
      ),
    ).toBeInTheDocument()
    expect(within(card).getByText(/se reinicia a la medianoche local/)).toBeInTheDocument()
    expect(within(card).getByText(/no se le envían peticiones/)).toBeInTheDocument()
    expect(within(card).getByText(/si hay respaldo configurado/)).toBeInTheDocument()
  })

  it('distingue la espera estimada de la saturada y muestra el respaldo correspondiente', () => {
    const tracker = getServiceUsageTracker()
    tracker.recordRateLimit('photon', null)
    tracker.recordSaturated('overpass')

    render(<MapStatusPanel autoCheck={false} />)

    const photon = screen.getByRole('article', { name: 'Photon: En espera' })
    expect(within(photon).getByText(/Espera estimada/)).toBeInTheDocument()
    expect(within(photon).getByText(/bloqueo por abuso puede durar más/)).toBeInTheDocument()
    expect(within(photon).getByText(/si hay respaldo configurado/)).toBeInTheDocument()

    const overpass = screen.getByRole('article', { name: 'Overpass: Saturado' })
    expect(within(overpass).getByText('✕ Saturado')).toBeInTheDocument()
    expect(within(overpass).getByText(/Servidor saturado; sin hora conocida/)).toBeInTheDocument()
    expect(within(overpass).getByText(/Pulsa «Comprobar»/)).toBeInTheDocument()
    expect(
      within(overpass).getByText(/la búsqueda rápida puede usar Nominatim o Photon/),
    ).toBeInTheDocument()
  })

  it('usa la hora exacta de espera que devuelve el estado de Overpass', async () => {
    const now = Date.now()
    const iso = new Date(now + 90_000).toISOString()
    setOverpassStatusFetcherForTests(() =>
      Promise.resolve(
        new Response(`Slot available after: ${iso}, in 90 seconds.`, { status: 200 }),
      ),
    )

    render(<MapStatusPanel />)

    const card = await screen.findByRole('article', { name: 'Overpass: En espera' })
    expect(
      within(card).getByText(/Vuelve a estar disponible a las \d{2}:\d{2}/),
    ).toBeInTheDocument()
    expect(within(card).getByText(/según el estado de Overpass/)).toBeInTheDocument()
    expect(await screen.findByText(/Última comprobación/)).toBeInTheDocument()
  })

  it('en la variante compacta resalta solo el servicio del error', () => {
    render(<MapStatusPanel compact highlightService="photon" autoCheck={false} />)

    const photon = screen.getByRole('article', { name: /Photon/ })
    expect(within(photon).getByText('Servicio con límite')).toBeInTheDocument()
    expect(within(photon).getByText(/Límite de referencia de la app/)).toBeInTheDocument()
    expect(
      within(screen.getByRole('article', { name: /Nominatim/ })).queryByText('Servicio con límite'),
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('article', { name: /Overpass/ })).queryByText('Servicio con límite'),
    ).not.toBeInTheDocument()
  })

  it('sin highlightService la variante compacta muestra los tres servicios igual', () => {
    render(<MapStatusPanel compact highlightService={null} autoCheck={false} />)

    expect(screen.getAllByRole('article')).toHaveLength(3)
    expect(screen.queryByText('Servicio con límite')).not.toBeInTheDocument()
  })

  it('actualiza el contador cuando el tracker registra peticiones', () => {
    const tracker = getServiceUsageTracker()
    render(<MapStatusPanel autoCheck={false} />)

    act(() => {
      for (let index = 0; index < 120; index += 1) tracker.beginRequest('nominatim')
    })

    const card = screen.getByRole('article', { name: 'Nominatim: Disponible' })
    expect(
      within(card).getByText('Consultas hoy: 120 de 1.000 · te quedan 880'),
    ).toBeInTheDocument()
    expect(
      within(card).getByText('Consultas que esta app ha hecho hoy: 120 (contador local)'),
    ).toBeInTheDocument()
    expect(within(card).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '120')
  })

  it('mueve la cuenta atrás cada segundo sin volver a consultar la red', () => {
    vi.useFakeTimers()
    try {
      const start = new Date(2026, 5, 15, 14, 31, 30, 0).getTime()
      vi.setSystemTime(start)
      const fetcher = okStatusFetcher()
      setOverpassStatusFetcherForTests(fetcher)
      getServiceUsageTracker().recordRateLimit('nominatim', '30', start)

      const { unmount } = render(<MapStatusPanel autoCheck={false} />)
      const card = screen.getByRole('article', { name: 'Nominatim: En espera' })
      expect(
        within(card).getByText(/Vuelve a estar disponible a las 14:32 \(en 00:30\) hora local/),
      ).toBeInTheDocument()

      act(() => {
        vi.advanceTimersByTime(1000)
      })

      expect(
        within(card).getByText(/Vuelve a estar disponible a las 14:32 \(en 00:29\) hora local/),
      ).toBeInTheDocument()
      expect(fetcher).not.toHaveBeenCalled()
      unmount()
    } finally {
      vi.useRealTimers()
    }
  })
})
