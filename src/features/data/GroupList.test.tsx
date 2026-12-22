import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NavigationProvider } from '@/app/navigation'
import { setRepository, useAppStore } from '@/app/store'
import type { ImportBatch } from '@/domain/models/batch'
import type { EstablishmentRecord } from '@/domain/models/record'
import { createInMemoryRepository } from '@/infrastructure/storage'
import { FIXED_NOW, makeRecord } from '@/test/factories'

import { GroupList } from './GroupList'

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

function renderList() {
  return render(
    <NavigationProvider value={{ current: 'data', go: vi.fn() }}>
      <GroupList />
    </NavigationProvider>,
  )
}

beforeEach(() => {
  setRepository(createInMemoryRepository())
  useAppStore.setState({
    ...INITIAL,
    records: [
      record('r1', 'FOUND', 'b1'),
      record('r2', 'PENDING', 'b1'),
      record('r3', 'FOUND', 'b-2'),
    ],
    batches: BATCHES,
    activeManualBatchId: null,
  })
})

describe('GroupList', () => {
  it('muestra la tabla accesible de grupos cargados con columnas fijas y scroll horizontal', () => {
    renderList()

    const table = screen.getByRole('table', { name: 'Grupos cargados' })
    expect(table).toHaveClass('table-fixed')
    expect(table.parentElement).toHaveClass('overflow-x-auto')
    expect(table.querySelectorAll('colgroup col')).toHaveLength(6)
  })

  it('los botones de accion existen y no parten sus palabras', () => {
    renderList()

    const table = screen.getByRole('table', { name: 'Grupos cargados' })
    const openButtons = within(table).getAllByRole('button', { name: 'Ver registros' })
    const processButtons = within(table).getAllByRole('button', { name: 'Procesar' })
    const deleteButtons = within(table).getAllByRole('button', { name: 'Borrar grupo' })

    expect(openButtons).toHaveLength(2)
    expect(processButtons).toHaveLength(1)
    expect(deleteButtons).toHaveLength(2)

    for (const button of [...openButtons, ...processButtons, ...deleteButtons]) {
      expect(button.className).toContain('whitespace-nowrap')
      expect(button.className).toContain('shrink-0')
    }

    const actionCell = openButtons[0]!.closest('td')!
    expect(actionCell.firstElementChild).toHaveClass('flex-col', 'min-[1350px]:flex-row')
  })
})
