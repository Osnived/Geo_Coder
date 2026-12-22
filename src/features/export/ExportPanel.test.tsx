import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { setRepository, useAppStore } from '@/app/store'
import type { ImportBatch } from '@/domain/models/batch'
import type { EstablishmentRecord } from '@/domain/models/record'
import { createInMemoryRepository } from '@/infrastructure/storage'
import { makeRecord, makeResult } from '@/test/factories'

import { ExportPanel } from './ExportPanel'

const INITIAL = useAppStore.getState()

const BATCH: ImportBatch = {
  id: 'g-1',
  label: 'clientes.xlsx',
  source: 'excel',
  sheetName: 'Hoja1',
  importedCount: 2,
  createdAt: '2026-03-01T15:00:00.000Z',
}

const LOCATED: EstablishmentRecord = {
  ...makeRecord({ location_name: 'Tienda Uno' }),
  id: 'r-1',
  batchId: 'g-1',
  status: 'FOUND',
  result: makeResult(),
}

const MISSING: EstablishmentRecord = {
  ...makeRecord({ location_name: 'Tienda Dos' }),
  id: 'r-2',
  batchId: 'g-1',
  status: 'NOT_FOUND',
  result: null,
}

beforeEach(() => {
  setRepository(createInMemoryRepository())
  useAppStore.setState({ ...INITIAL, records: [], batches: [] })
})

describe('ExportPanel', () => {
  it('sin registros muestra un estado vacío con salida a Datos', () => {
    render(<ExportPanel />)

    expect(screen.getByRole('heading', { level: 1, name: 'Exportar' })).toBeInTheDocument()
    expect(screen.getByText('No hay nada que exportar todavía')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ir a Datos' })).toBeInTheDocument()
  })

  it('muestra grupos, filtros, bloques reales y resumen de exportación', async () => {
    const user = userEvent.setup()
    useAppStore.setState({ records: [LOCATED, MISSING], batches: [BATCH] })

    render(<ExportPanel />)

    expect(screen.getByText('1. Selecciona los grupos')).toBeInTheDocument()
    expect(screen.getByText('clientes.xlsx · Hoja1')).toBeInTheDocument()
    expect(screen.getByText('2 registros · 50% con coordenadas')).toBeInTheDocument()
    expect(screen.getByText('50% con coordenadas')).toBeInTheDocument()
    expect(screen.queryByText(/ubicados/i)).not.toBeInTheDocument()
    expect(document.body.textContent ?? '').not.toMatch(/ubicados|geocodificados/i)
    expect(screen.getByText('2. Filtra qué registros incluir')).toBeInTheDocument()
    expect(screen.getByText('3. Columnas a exportar')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Datos originales/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Información geográfica/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Resultado de la búsqueda/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Grupo de origen/ })).toBeChecked()

    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === 'P' &&
          element.textContent?.replace(/\s+/g, ' ').trim() ===
            'Se exportarán 2 registros de 1 grupo en formato Excel (.xlsx).',
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: /Solo los que tienen coordenadas/ }))

    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === 'P' &&
          element.textContent?.replace(/\s+/g, ' ').trim() ===
            'Se exportará 1 registro de 1 grupo en formato Excel (.xlsx).',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Descargar Excel (.xlsx)' })).toBeEnabled()
  })
})
