import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { useAppStore } from '@/app/store'

import { CountrySelector } from './CountrySelector'

const INITIAL = useAppStore.getState()

beforeEach(() => {
  useAppStore.setState({ ...INITIAL })
})

describe('CountrySelector', () => {
  it('en inline alinea select y checkbox en la misma fila y deja la ayuda debajo', () => {
    render(<CountrySelector layout="inline" />)

    const select = screen.getByLabelText('País por defecto')
    const checkbox = screen.getByRole('checkbox', { name: 'Exigir país' })
    const hint = screen.getByText(/Se aplica a los registros que no traen país propio/)
    const checkboxLabel = checkbox.closest('label')
    const selectLabel = screen.getByText('País por defecto').closest('label')

    const row = select.closest('div.items-end')
    expect(row).not.toBeNull()
    expect(row).toContainElement(select)
    expect(row).toContainElement(checkboxLabel)
    expect(row).toContainElement(selectLabel)
    // La ayuda queda fuera de la fila, debajo, sin desplazar el checkbox.
    expect(row).not.toContainElement(hint)
    expect(
      (row?.compareDocumentPosition(hint) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    expect(select.className).toContain('h-10')
    expect(checkboxLabel?.className).toContain('h-10')
    expect(select).toHaveAttribute('aria-describedby', hint.id)
  })

  it('en inline conserva el comportamiento del select y del checkbox', async () => {
    const user = userEvent.setup()
    render(<CountrySelector layout="inline" />)

    await user.selectOptions(screen.getByLabelText('País por defecto'), 'CO')
    expect(useAppStore.getState().country?.code).toBe('CO')

    const checkbox = screen.getByRole('checkbox', { name: 'Exigir país' })
    const before = useAppStore.getState().requireCountry
    await user.click(checkbox)
    expect(useAppStore.getState().requireCountry).toBe(!before)
  })

  it('en stacked (Ajustes) mantiene select, ayuda y checkbox sin fila items-end', () => {
    render(<CountrySelector layout="stacked" />)

    const select = screen.getByLabelText('País por defecto')
    const checkbox = screen.getByRole('checkbox', { name: 'Exigir país' })
    const hint = screen.getByText(/Se aplica a los registros que no traen país propio/)

    expect(select.className).toContain('h-10')
    expect(select.className).toContain('w-full')
    expect(screen.queryByRole('checkbox')).toBe(checkbox)
    expect(select.closest('div.items-end')).toBeNull()
    expect(hint).toBeInTheDocument()
  })
})
