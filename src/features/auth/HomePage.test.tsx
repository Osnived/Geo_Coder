import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { HomePage } from './HomePage'

describe('HomePage', () => {
  it('explica la herramienta y los cuatro pasos', () => {
    render(<HomePage onSignIn={vi.fn()} />)

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Ubica tus locales en el mapa, sin complicaciones',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Sube tu listado desde Excel, encuentra las coordenadas exactas con OpenStreetMap, revisa los casos dudosos y exporta el archivo listo para usar.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Acceso exclusivo para equipo autorizado. Las cuentas son creadas por un administrador.',
      ),
    ).toBeInTheDocument()

    expect(screen.getByRole('heading', { level: 2, name: 'Cómo funciona' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Tema' })).toBeInTheDocument()
    for (const option of ['Claro', 'Oscuro', 'Sistema']) {
      expect(screen.getByRole('button', { name: option })).toBeInTheDocument()
    }
    expect(
      screen.getByRole('heading', { level: 3, name: '1. Carga tus datos' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Sube un archivo Excel o CSV, o añade locales a mano.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '2. Procesa' })).toBeInTheDocument()
    expect(
      screen.getByText('Buscamos la ubicación de cada local automáticamente.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '3. Revisa' })).toBeInTheDocument()
    expect(
      screen.getByText('Confirma en el mapa los pocos casos que generen dudas.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '4. Exporta' })).toBeInTheDocument()
    expect(
      screen.getByText('Descarga tu Excel con latitud y longitud verificadas.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Geocoder · Herramienta interna de geolocalización'),
    ).toBeInTheDocument()
  })

  it('lleva al inicio de sesión desde sus dos botones', async () => {
    const user = userEvent.setup()
    const onSignIn = vi.fn()
    render(<HomePage onSignIn={onSignIn} />)

    const buttons = screen.getAllByRole('button', { name: 'Iniciar sesión' })
    expect(buttons).toHaveLength(2)

    await user.click(buttons[0] as HTMLElement)
    await user.click(buttons[1] as HTMLElement)
    expect(onSignIn).toHaveBeenCalledTimes(2)
  })
})
