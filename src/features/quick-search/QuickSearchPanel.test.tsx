import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NavigationProvider } from '@/app/navigation'
import { useAppStore } from '@/app/store'
import type { Tab } from '@/app/tabs'
import { emptyComponents } from '@/domain/models/geocode'
import type { QuickSearchOutcome, QuickSearchResult } from '@/domain/services/quickSearch'

import { QuickSearchPanel, type QuickSearchPanelProps } from './QuickSearchPanel'

vi.mock('@/features/map/LocationMap', () => ({
  LocationMap: (props: {
    points: readonly { id: string }[]
    fitToPoints?: boolean
    heightClass?: string
  }) => (
    <div
      data-testid="location-map"
      data-points={String(props.points.length)}
      data-fit={String(props.fitToPoints === true)}
      data-height={props.heightClass ?? ''}
    />
  ),
}))

const INITIAL = useAppStore.getState()
const NOW = '2026-12-22T10:00:00.000Z'

const RESULT: QuickSearchResult = {
  id: 'overpass:node/100',
  name: 'Starbucks Coffee Unicentro',
  address: 'Carrera 15 123, Bogotá, Colombia',
  city: 'Bogotá',
  region: 'Bogotá',
  postalCode: '110111',
  components: {
    ...emptyComponents(),
    street: 'Carrera 15',
    houseNumber: '123',
    city: 'Bogotá',
    region: 'Bogotá',
    postalCode: '110111',
    country: 'Colombia',
    countryCode: 'CO',
  },
  latitude: 4.717,
  longitude: -74.062,
  source: 'overpass',
  sourceLabel: 'Overpass · OpenStreetMap',
  businessType: 'Cafetería',
  tags: { brand: 'Starbucks Coffee' },
  osmId: 'node/100',
}

const SECOND_RESULT: QuickSearchResult = {
  ...RESULT,
  id: 'nominatim:node/200',
  name: 'Starbucks Coffee Chapinero',
  latitude: 4.72,
  longitude: -74.07,
  source: 'nominatim',
  sourceLabel: 'Nominatim · OpenStreetMap',
  osmId: 'node/200',
}

function outcome(
  results: QuickSearchResult[],
  overrides: Partial<QuickSearchOutcome> = {},
): QuickSearchOutcome {
  return {
    results,
    source: results[0]?.source ?? null,
    incomplete: false,
    warning: null,
    attempted: ['overpass'],
    errors: [],
    searchedAt: NOW,
    ...overrides,
  }
}

type SearchFn = NonNullable<QuickSearchPanelProps['search']>
type SaveFn = NonNullable<QuickSearchPanelProps['save']>

function renderPanel(
  options: {
    search?: ReturnType<typeof vi.fn<SearchFn>> | SearchFn
    save?: ReturnType<typeof vi.fn<SaveFn>> | SaveFn
    go?: (tab: Tab) => void
  } = {},
) {
  const search = options.search ?? vi.fn<SearchFn>(() => Promise.resolve(outcome([RESULT])))
  const save = options.save ?? vi.fn<SaveFn>(() => Promise.resolve(1))
  const go = options.go ?? vi.fn<(tab: Tab) => void>()
  const user = userEvent.setup()
  const view = render(
    <NavigationProvider value={{ current: 'quick', go }}>
      <QuickSearchPanel search={search} save={save} />
    </NavigationProvider>,
  )
  return { user, search, save, go, ...view }
}

beforeEach(() => {
  useAppStore.setState({
    ...INITIAL,
    country: null,
    records: [],
    batches: [],
    activeManualBatchId: null,
  })
})

afterEach(() => {
  delete (navigator as { clipboard?: unknown }).clipboard
})

describe('QuickSearchPanel: formulario y búsqueda', () => {
  it('parte del país de la sesión si existe', () => {
    useAppStore.setState({ country: { name: 'México', code: 'MX' } })
    renderPanel()

    expect(screen.getByLabelText('País')).toHaveValue('MX')
  })

  it('no busca al escribir y solo consulta al enviar el formulario', async () => {
    let resolveSearch: (value: QuickSearchOutcome) => void = () => undefined
    const search = vi.fn<SearchFn>(
      () =>
        new Promise<QuickSearchOutcome>((resolve) => {
          resolveSearch = resolve
        }),
    )
    const save = vi.fn<SaveFn>(() => Promise.resolve(1))
    const { user } = renderPanel({ search, save })

    expect(screen.getByRole('heading', { name: 'Buscar' })).toBeInTheDocument()
    expect(screen.getByLabelText('País')).toHaveValue('CO')
    expect(screen.getByRole('radio', { name: 'Cadena' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Local concreto' })).not.toBeChecked()
    expect(screen.getByText('Busca una cadena o un local')).toBeInTheDocument()

    const initialSearchButton = screen.getByRole('button', { name: 'Buscar' })
    expect(initialSearchButton.className).toContain('bg-accent-solid')

    await user.selectOptions(screen.getByLabelText('País'), 'MX')
    await user.click(screen.getByRole('radio', { name: 'Local concreto' }))
    expect(screen.getByLabelText('Nombre del local')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Nombre del local'), 'Starbucks Prado')
    await user.type(screen.getByLabelText('Ciudad'), 'Bogotá')

    expect(search).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Cancelar/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    expect(search).toHaveBeenCalledTimes(1)
    const [input] = search.mock.calls[0]!
    expect(input).toMatchObject({
      text: 'Starbucks Prado',
      city: 'Bogotá',
      mode: 'place',
      country: { code: 'MX', name: 'México' },
    })

    const busyButton = screen.getByRole('button', { name: /Buscando/ })
    expect(busyButton).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Buscando resultados')

    resolveSearch(outcome([RESULT]))
    const resultName = await screen.findByText('Starbucks Coffee Unicentro')
    expect(resultName).toBeInTheDocument()
    expect(screen.getByText('4.717000, -74.062000')).toBeInTheDocument()
    expect(screen.getByText('Overpass · OpenStreetMap')).toBeInTheDocument()
    expect(screen.getByText('Carrera 15 123, Bogotá, Colombia')).toBeInTheDocument()
    expect(screen.getByText(/Ciudad: Bogotá/)).toBeInTheDocument()

    const map = screen.getByTestId('location-map')
    expect(map).toHaveAttribute('data-points', '1')
    expect(map).toHaveAttribute('data-fit', 'true')
    expect(map).toHaveAttribute('data-height', 'h-80')

    const saveButton = screen.getByRole('button', { name: 'Guardar 1 como grupo' })
    expect(saveButton.className).toContain('bg-accent-solid')
    expect(screen.getByRole('button', { name: 'Buscar' }).className).not.toContain(
      'bg-accent-solid',
    )
    expect(document.querySelectorAll('button.bg-accent-solid')).toHaveLength(1)
  })

  it('avisa de lista incompleta y muestra el fallo sin tapar los resultados', async () => {
    const search = vi.fn<SearchFn>(() =>
      Promise.resolve(
        outcome([RESULT], {
          source: 'nominatim',
          incomplete: true,
          warning:
            'La lista puede estar incompleta: Overpass no respondió y se buscó por nombre en Nominatim (Colombia).',
          attempted: ['overpass', 'nominatim'],
          errors: [
            { provider: 'overpass', message: 'Respuesta 504 del proveedor.', reference: 'OVP-504' },
          ],
        }),
      ),
    )
    const { user } = renderPanel({ search })

    await user.type(screen.getByLabelText('Marca o cadena'), 'Starbucks Coffee')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    expect(await screen.findByText(/La lista puede estar incompleta/)).toBeInTheDocument()
    expect(screen.getByText('Respuesta 504 del proveedor. (código OVP-504)')).toBeInTheDocument()
    expect(screen.getByText('Starbucks Coffee Unicentro')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar 1 como grupo' })).toBeEnabled()
    expect(screen.queryByText('Estado de los mapas')).not.toBeInTheDocument()
  })

  it('muestra el error de límite con su código y el panel de estado del servicio afectado', async () => {
    const search = vi.fn<SearchFn>(() =>
      Promise.resolve(
        outcome([], {
          source: null,
          incomplete: true,
          warning: 'No se encontraron resultados en los buscadores consultados.',
          attempted: ['overpass', 'nominatim'],
          errors: [
            { provider: 'overpass', message: 'Respuesta 504 del proveedor.', reference: 'OVP-504' },
            {
              provider: 'nominatim',
              message: 'El proveedor rechazo la peticion por exceso de solicitudes.',
              reference: 'NOM-429',
            },
          ],
        }),
      ),
    )
    const { user } = renderPanel({ search })

    await user.type(screen.getByLabelText('Marca o cadena'), 'Starbucks Coffee')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No se encontraron resultados.')
    expect(alert).toHaveTextContent('Respuesta 504 del proveedor. (código OVP-504)')
    expect(alert).toHaveTextContent(
      'El proveedor rechazo la peticion por exceso de solicitudes. (código NOM-429)',
    )

    expect(screen.getByText('Estado de los mapas')).toBeInTheDocument()
    const nominatimCard = screen.getByRole('article', { name: /Nominatim/ })
    expect(within(nominatimCard).getByText('Servicio con límite')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Guardar/ })).not.toBeInTheDocument()
  })

  it('muestra un aviso claro cuando no encuentra nada y no hubo errores', async () => {
    const search = vi.fn<SearchFn>(() =>
      Promise.resolve(
        outcome([], {
          source: null,
          warning:
            'No se encontró ningún local ni cadena que coincida con «Starbucks» en Colombia.',
        }),
      ),
    )
    const { user } = renderPanel({ search })

    await user.type(screen.getByLabelText('Marca o cadena'), 'Starbucks')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    const warning = await screen.findByText(
      'No se encontró ningún local ni cadena que coincida con «Starbucks» en Colombia.',
    )
    expect(warning).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText('Estado de los mapas')).not.toBeInTheDocument()
  })
})

describe('QuickSearchPanel: selección, copia y guardado', () => {
  it('permite elegir resultados, copiar coordenadas, guardar como grupo y verlo en Datos', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve())
    const search = vi.fn<SearchFn>(() => Promise.resolve(outcome([RESULT, SECOND_RESULT])))
    const save = vi.fn<SaveFn>(() => Promise.resolve(1))
    const { user, go } = renderPanel({ search, save })
    // Se define después de setup() para que user-event no pise el portapapeles.
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await user.type(screen.getByLabelText('Marca o cadena'), 'Starbucks Coffee')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    await screen.findByText('Starbucks Coffee Unicentro')

    const map = screen.getByTestId('location-map')
    expect(map).toHaveAttribute('data-points', '2')

    const firstCheckbox = screen.getByRole('checkbox', {
      name: 'Incluir Starbucks Coffee Unicentro',
    })
    const secondCheckbox = screen.getByRole('checkbox', {
      name: 'Incluir Starbucks Coffee Chapinero',
    })
    expect(firstCheckbox).toBeChecked()
    expect(secondCheckbox).toBeChecked()
    expect(screen.getByRole('button', { name: 'Guardar 2 como grupo' })).toBeEnabled()

    await user.click(
      screen.getByRole('button', {
        name: 'Copiar coordenadas de Starbucks Coffee Unicentro: 4.717000, -74.062000',
      }),
    )
    expect(writeText).toHaveBeenCalledWith('4.717000, -74.062000')
    expect(await screen.findByText('Copiado')).toBeInTheDocument()

    await user.click(secondCheckbox)
    expect(screen.getByRole('button', { name: 'Guardar 1 como grupo' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Seleccionar todos' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Seleccionar todos' }))
    expect(screen.getByRole('button', { name: 'Guardar 2 como grupo' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Quitar selección' }))
    expect(firstCheckbox).not.toBeChecked()
    expect(secondCheckbox).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Guardar 0 como grupo' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Seleccionar todos' }))
    expect(screen.getByRole('button', { name: 'Guardar 2 como grupo' })).toBeEnabled()

    await user.click(secondCheckbox)
    const saveButton = screen.getByRole('button', { name: 'Guardar 1 como grupo' })
    expect(saveButton.className).toContain('bg-accent-solid')
    await user.click(saveButton)

    expect(save).toHaveBeenCalledTimes(1)
    const [savedInput, savedResults] = save.mock.calls[0]!
    expect(savedInput).toMatchObject({
      text: 'Starbucks Coffee',
      mode: 'chain',
      country: { code: 'CO', name: 'Colombia' },
    })
    expect(savedResults.map((result) => result.id)).toEqual([RESULT.id])

    expect(
      await screen.findByText('Se guardó 1 resultado como grupo nuevo en Datos.'),
    ).toBeInTheDocument()
    // Los resultados siguen visibles hasta nueva búsqueda o limpiar.
    expect(screen.getByText('Starbucks Coffee Unicentro')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ver en Datos' }))
    expect(go).toHaveBeenCalledWith('data')
  })

  it('avisa cuando no se puede copiar la coordenada', async () => {
    const search = vi.fn<SearchFn>(() => Promise.resolve(outcome([RESULT])))
    const { user } = renderPanel({ search })
    const writeText = vi.fn<(text: string) => Promise<void>>(() =>
      Promise.reject(new Error('permiso denegado')),
    )
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await user.type(screen.getByLabelText('Marca o cadena'), 'Starbucks Coffee')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    await screen.findByText('Starbucks Coffee Unicentro')

    await user.click(
      screen.getByRole('button', {
        name: 'Copiar coordenadas de Starbucks Coffee Unicentro: 4.717000, -74.062000',
      }),
    )
    expect(await screen.findByText('No se pudo copiar')).toBeInTheDocument()
  })

  it('muestra el error real si falla el guardado del grupo', async () => {
    const search = vi.fn<SearchFn>(() => Promise.resolve(outcome([RESULT])))
    const save = vi.fn<SaveFn>(() => Promise.reject(new Error('sin espacio')))
    const { user } = renderPanel({ search, save })

    await user.type(screen.getByLabelText('Marca o cadena'), 'Starbucks Coffee')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    await screen.findByText('Starbucks Coffee Unicentro')

    await user.click(screen.getByRole('button', { name: 'Guardar 1 como grupo' }))

    expect(await screen.findByText('No se pudo guardar el grupo: sin espacio')).toBeInTheDocument()
    expect(screen.queryByText(/Se guardó/)).not.toBeInTheDocument()
  })

  it('al limpiar vuelve al estado inicial y deja Buscar como acción principal', async () => {
    const search = vi.fn<SearchFn>(() => Promise.resolve(outcome([RESULT])))
    const { user } = renderPanel({ search })

    await user.type(screen.getByLabelText('Marca o cadena'), 'Starbucks Coffee')
    await user.type(screen.getByLabelText('Ciudad'), 'Bogotá')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    await screen.findByText('Starbucks Coffee Unicentro')

    await user.click(screen.getByRole('button', { name: 'Limpiar' }))

    expect(screen.queryByText('Starbucks Coffee Unicentro')).not.toBeInTheDocument()
    expect(screen.getByText('Busca una cadena o un local')).toBeInTheDocument()
    expect(screen.getByLabelText('Marca o cadena')).toHaveValue('')
    expect(screen.getByLabelText('Ciudad')).toHaveValue('')
    const searchButton = screen.getByRole('button', { name: 'Buscar' })
    expect(searchButton.className).toContain('bg-accent-solid')
    expect(screen.queryByRole('button', { name: /Guardar/ })).not.toBeInTheDocument()
  })

  it('mantiene alineadas las filas del formulario y deja las ayudas debajo sin mover los botones', () => {
    renderPanel()

    const brand = screen.getByLabelText('Marca o cadena')
    const country = screen.getByLabelText('País')
    const city = screen.getByLabelText('Ciudad')
    const searchButton = screen.getByRole('button', { name: 'Buscar' })

    // Fila superior: Marca/Cadena + País, controles de la misma altura y sin desborde.
    const topRow = brand.closest('.grid')
    expect(topRow).not.toBeNull()
    expect(topRow).toContainElement(country)
    expect(topRow?.className).toContain('min-w-0')
    expect(brand.className).toContain('h-10')
    expect(country.className).toContain('h-10')
    expect(screen.getByText('Ejemplo: Starbucks Coffee.')).toBeInTheDocument()
    expect(screen.getByText('Obligatorio para acotar la búsqueda.')).toBeInTheDocument()

    // Fila de Ciudad + Buscar: el botón comparte fila con la caja de Ciudad.
    const cityRow = city.closest('[class*="sm:grid"]')
    expect(cityRow).not.toBeNull()
    expect(cityRow).toContainElement(searchButton)
    expect(cityRow?.className).toContain('sm:items-end')
    expect(cityRow?.className).toContain('min-w-0')
    expect(city.className).toContain('h-10')
    expect(searchButton.className).toContain('h-10')
    expect(searchButton.className).toContain('w-full')
    expect(searchButton.className).toContain('sm:w-auto')

    // La ayuda de Ciudad queda fuera de la fila (debajo), después de ella.
    const cityHint = screen.getByText('Opcional. Ayuda a acercar la búsqueda al lugar.')
    expect(cityRow).not.toContainElement(cityHint)
    expect(
      (cityRow?.compareDocumentPosition(cityHint) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('si se busca dos veces seguidas ignora la respuesta anterior', async () => {
    const resolutions: ((value: QuickSearchOutcome) => void)[] = []
    const search = vi.fn<SearchFn>(
      () =>
        new Promise<QuickSearchOutcome>((resolve) => {
          resolutions.push(resolve)
        }),
    )
    const { user } = renderPanel({ search })

    await user.type(screen.getByLabelText('Marca o cadena'), 'Starbucks')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    await user.clear(screen.getByLabelText('Marca o cadena'))
    await user.type(screen.getByLabelText('Marca o cadena'), 'Starbucks Prado')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    expect(search).toHaveBeenCalledTimes(2)
    const firstSignal = search.mock.calls[0]?.[1]?.signal
    expect(firstSignal?.aborted).toBe(true)

    // La primera respuesta llega tarde y debe ignorarse.
    resolutions[0]?.(outcome([SECOND_RESULT]))
    resolutions[1]?.(outcome([RESULT]))

    await waitFor(() => {
      expect(screen.getByText('Starbucks Coffee Unicentro')).toBeInTheDocument()
    })
    expect(screen.queryByText('Starbucks Coffee Chapinero')).not.toBeInTheDocument()
  })
})
