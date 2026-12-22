import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { setRepository, useAppStore } from '@/app/store'
import { getServiceUsageTracker } from '@/infrastructure/services/serviceUsageTracker'
import { createInMemoryRepository } from '@/infrastructure/storage'

import { AiSettingsPanel } from './AiSettingsPanel'

const INITIAL = useAppStore.getState()
let repository: ReturnType<typeof createInMemoryRepository>

beforeEach(() => {
  repository = createInMemoryRepository()
  setRepository(repository)
  useAppStore.setState({ ...INITIAL })
})

describe('pantalla de Ajustes', () => {
  it('muestra país, procesamiento y asistente de IA', () => {
    render(<AiSettingsPanel />)

    expect(screen.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeInTheDocument()
    expect(screen.getByLabelText('País por defecto')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Exigir país' })).toBeInTheDocument()
    expect(screen.getByLabelText('Porcentaje mínimo de éxito')).toBeInTheDocument()
    expect(screen.getByLabelText('Máximo de reintentos')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Activar asistente/ })).toBeInTheDocument()
    expect(screen.getByLabelText('Endpoint')).toBeDisabled()
    expect(screen.getByLabelText('Modelo')).toBeDisabled()

    expect(
      screen.getByRole('heading', { name: 'Límites diarios de referencia de la app' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Nominatim')).toHaveValue(1000)
    expect(screen.getByLabelText('Photon')).toHaveValue(1000)
    expect(screen.getByLabelText('Overpass')).toHaveValue(1000)
    expect(screen.getByRole('button', { name: 'Guardar límites' })).toBeDisabled()
    expect(screen.getByRole('heading', { name: 'Estado de los mapas' })).toBeInTheDocument()
  })

  it('valida que los límites sean enteros dentro del rango', async () => {
    const user = userEvent.setup()
    render(<AiSettingsPanel />)

    const nominatim = screen.getByLabelText('Nominatim')
    await user.clear(nominatim)
    await user.type(nominatim, '0')
    expect(screen.getByText('Escribe un número entero entre 1 y 100000.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar límites' })).toBeDisabled()

    await user.clear(nominatim)
    await user.type(nominatim, '2.5')
    expect(screen.getByText('Escribe un número entero entre 1 y 100000.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar límites' })).toBeDisabled()

    await user.clear(nominatim)
    await user.type(nominatim, '100001')
    expect(screen.getByText('Escribe un número entero entre 1 y 100000.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar límites' })).toBeDisabled()

    await user.clear(nominatim)
    await user.type(nominatim, '2500')
    expect(screen.queryByText('Escribe un número entero entre 1 y 100000.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar límites' })).toBeEnabled()
  })

  it('guarda los límites en el store, en el tracker y en el repositorio', async () => {
    const user = userEvent.setup()
    render(<AiSettingsPanel />)

    const nominatim = screen.getByLabelText('Nominatim')
    await user.clear(nominatim)
    await user.type(nominatim, '2500')
    const photon = screen.getByLabelText('Photon')
    await user.clear(photon)
    await user.type(photon, '1500')
    const overpass = screen.getByLabelText('Overpass')
    await user.clear(overpass)
    await user.type(overpass, '500')

    const save = screen.getByRole('button', { name: 'Guardar límites' })
    expect(save).toBeEnabled()
    expect(save.className).not.toContain('bg-accent-solid')
    await user.click(save)

    expect(useAppStore.getState().serviceLimits).toEqual({
      nominatim: 2500,
      photon: 1500,
      overpass: 500,
    })
    expect(getServiceUsageTracker().getLimits()).toEqual({
      nominatim: 2500,
      photon: 1500,
      overpass: 500,
    })
    expect(screen.getByText('Límites guardados.')).toBeInTheDocument()
    expect(
      screen.getByText(/Actual: Nominatim 2\.500 · Photon 1\.500 · Overpass 500 consultas al día/),
    ).toBeInTheDocument()
    expect(save).toBeDisabled()

    const saved = await repository.loadSettings()
    expect(saved?.serviceLimits).toEqual({
      nominatim: 2500,
      photon: 1500,
      overpass: 500,
    })
  })

  it('sincroniza el borrador cuando los límites cambian por hidratación', () => {
    render(<AiSettingsPanel />)

    act(() => {
      useAppStore.setState({
        serviceLimits: { nominatim: 120, photon: 80, overpass: 40 },
      })
    })

    expect(screen.getByLabelText('Nominatim')).toHaveValue(120)
    expect(screen.getByLabelText('Photon')).toHaveValue(80)
    expect(screen.getByLabelText('Overpass')).toHaveValue(40)
  })

  it('guarda los reintentos tras validar el borrador', async () => {
    const user = userEvent.setup()
    render(<AiSettingsPanel />)

    const save = screen.getByRole('button', { name: 'Guardar configuración' })
    expect(save).toBeDisabled()

    const percentage = screen.getByLabelText('Porcentaje mínimo de éxito')
    await user.clear(percentage)
    await user.type(percentage, '90')
    const retries = screen.getByLabelText('Máximo de reintentos')
    await user.clear(retries)
    await user.type(retries, '2')
    await user.click(save)

    expect(useAppStore.getState().retry).toEqual({
      minimumSuccessPercentage: 90,
      maxRetries: 2,
    })
    expect(screen.getByText('Configuración guardada.')).toBeInTheDocument()
  })

  it('guarda el país y la opción de exigirlo', async () => {
    const user = userEvent.setup()
    render(<AiSettingsPanel />)

    await user.selectOptions(screen.getByLabelText('País por defecto'), 'CO')
    expect(useAppStore.getState().country?.code).toBe('CO')

    const require = screen.getByRole('checkbox', { name: 'Exigir país' })
    const before = useAppStore.getState().requireCountry
    await user.click(require)
    expect(useAppStore.getState().requireCountry).toBe(!before)
  })
})
