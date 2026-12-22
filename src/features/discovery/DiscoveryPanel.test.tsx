import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { useAppStore } from '@/app/store'

import { DiscoveryPanel } from './DiscoveryPanel'

const INITIAL = useAppStore.getState()

beforeEach(() => {
  useAppStore.setState({
    ...INITIAL,
    discoveryStatus: 'idle',
    discoveryQuery: null,
    discoveredPlaces: [],
    discoveryError: null,
    discoveryErrorDetail: null,
    discoveryRetry: null,
    discoveryProgress: { done: 0, total: 0 },
  })
})

describe('DiscoveryPanel', () => {
  it('junto a un error de límite conserva el detalle técnico y muestra el panel con Overpass resaltado', async () => {
    useAppStore.setState({
      discoveryStatus: 'error',
      discoveryError: 'Demasiadas peticiones. (código OVP-429)',
      discoveryErrorDetail: 'HTTP 429',
    })

    render(<DiscoveryPanel />)

    expect(screen.getByText(/Demasiadas peticiones/)).toBeInTheDocument()
    expect(screen.getByText('Detalle técnico (cópialo al reportar)')).toBeInTheDocument()
    expect(screen.getByText('HTTP 429')).toBeInTheDocument()
    expect(screen.getByText('Estado de los mapas')).toBeInTheDocument()

    const card = screen.getByRole('article', { name: /Overpass/ })
    expect(within(card).getByText('Servicio con límite')).toBeInTheDocument()
    expect(await screen.findByText(/Última comprobación/)).toBeInTheDocument()
  })

  it('resalta el servicio que indica el código del error', () => {
    useAppStore.setState({
      discoveryStatus: 'error',
      discoveryError: 'Exceso de solicitudes. (código NOMR-429)',
    })

    render(<DiscoveryPanel />)

    const card = screen.getByRole('article', { name: /Nominatim/ })
    expect(within(card).getByText('Servicio con límite')).toBeInTheDocument()
  })

  it('no muestra el panel junto a un error que no es de límite', () => {
    useAppStore.setState({
      discoveryStatus: 'error',
      discoveryError: 'Sin conexión con el proveedor. (código OVP-RED)',
      discoveryErrorDetail: 'TypeError: Failed to fetch',
    })

    render(<DiscoveryPanel />)

    expect(screen.getByText(/Sin conexión con el proveedor/)).toBeInTheDocument()
    expect(screen.queryByText('Estado de los mapas')).not.toBeInTheDocument()
  })

  it('alinea Marca, País y el botón en una misma fila y deja la ayuda debajo', () => {
    render(<DiscoveryPanel />)

    const brand = screen.getByLabelText('Marca')
    const country = screen.getByLabelText('País')
    const button = screen.getByRole('button', { name: /Buscar en OpenStreetMap/ })
    const hint = screen.getByText(/Escrita igual que en OpenStreetMap/)

    const form = button.closest('form')
    expect(form).not.toBeNull()
    const row = brand.closest('.grid')
    expect(row).not.toBeNull()
    expect(row).toContainElement(country)
    expect(row).toContainElement(button)
    expect(row).toContainElement(screen.getByText('Marca'))
    expect(row).toContainElement(screen.getByText('País'))
    expect(row?.className).toContain('sm:items-end')
    expect(row?.className).toContain('min-w-0')

    // La ayuda queda fuera de la fila, después, sin empujar controles ni botón.
    expect(row).not.toContainElement(hint)
    expect(form).toContainElement(hint)
    expect(
      (row?.compareDocumentPosition(hint) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // Misma altura visible para los controles y el botón.
    expect(brand.className).toContain('h-10')
    expect(country.className).toContain('h-10')
    expect(button.className).toContain('h-10')

    // A 375 px el botón ocupa el ancho disponible sin desbordar.
    expect(button.className).toContain('w-full')
    expect(button.className).toContain('sm:w-auto')
  })
})
