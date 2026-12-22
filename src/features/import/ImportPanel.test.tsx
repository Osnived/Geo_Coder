import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setRepository, useAppStore } from '@/app/store'
import type { SheetSummary } from '@/infrastructure/excel'
import type { SheetPreview } from '@/infrastructure/excel'
import { createInMemoryRepository } from '@/infrastructure/storage'

import { ImportPanel } from './ImportPanel'

const INITIAL = useAppStore.getState()

const SHEETS: SheetSummary[] = [{ name: 'Tienda', rowCount: 5, columnCount: 2, isEmpty: false }]

const PREVIEW: SheetPreview = {
  sheetName: 'Tienda',
  headerRowNumber: 1,
  headers: ['Nombre', 'Ciudad'],
  sampleRows: [['Local A', 'Bogotá']],
  totalDataRows: 1,
  nonBlankDataRows: 1,
  emptyColumnIndexes: [],
}

const SHEET_HELP = 'Elige la hoja y confirma cuál fila trae los encabezados.'

beforeEach(() => {
  // jsdom no implementa ResizeObserver y ScrollableTable lo usa al montar la vista previa.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  setRepository(createInMemoryRepository())
  useAppStore.setState({
    ...INITIAL,
    fileName: null,
    sheets: [],
    selectedSheet: null,
    preview: null,
    mapping: [],
    displacedColumns: {},
    importDefaults: {},
    importError: null,
    isLoadingFile: false,
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ImportPanel', () => {
  it('numera los pasos desde 1 y muestra la ayuda de Hoja una sola vez', () => {
    useAppStore.setState({
      fileName: 'datos.xlsx',
      sheets: SHEETS,
      selectedSheet: null,
      preview: null,
    })

    render(<ImportPanel />)

    expect(screen.getByText('1. Hoja')).toBeInTheDocument()
    expect(screen.queryByText('2. Hoja')).not.toBeInTheDocument()
    expect(screen.getAllByText(SHEET_HELP)).toHaveLength(1)
  })

  it('con vista previa muestra los tres pasos consecutivos y una sola ayuda de Hoja', () => {
    useAppStore.setState({
      fileName: 'datos.xlsx',
      sheets: SHEETS,
      selectedSheet: 'Tienda',
      preview: PREVIEW,
      mapping: ['location_name', 'city'],
    })

    render(<ImportPanel />)

    expect(screen.getByText('1. Hoja')).toBeInTheDocument()
    expect(screen.queryByText('2. Hoja')).not.toBeInTheDocument()
    expect(screen.getByText('2. Vista previa')).toBeInTheDocument()
    expect(screen.getByText('3. Mapeo de columnas')).toBeInTheDocument()
    expect(screen.getAllByText(SHEET_HELP)).toHaveLength(1)
  })

  it('sin archivo muestra la plantilla visible y Seleccionar archivo como unico primario', () => {
    render(<ImportPanel />)

    const template = screen.getByRole('button', { name: 'Descargar plantilla (.xlsx)' })
    expect(template).toBeVisible()
    expect(template.closest('details')).toBeNull()
    const templateClasses = template.className.split(/\s+/)
    expect(templateClasses).toContain('border-accent')
    expect(templateClasses).toContain('text-accent')
    expect(templateClasses).toContain('bg-accent-soft')
    expect(templateClasses).not.toContain('bg-accent-solid')

    const primary = screen
      .getAllByRole('button')
      .filter((button) => button.className.split(/\s+/).includes('bg-accent-solid'))
    expect(primary).toHaveLength(1)
    expect(primary[0]).toHaveAccessibleName('Seleccionar archivo')
  })

  it('con archivo seleccionado la plantilla sigue visible con el texto exigido', () => {
    useAppStore.setState({
      fileName: 'datos.xlsx',
      sheets: SHEETS,
      selectedSheet: 'Tienda',
      preview: PREVIEW,
      mapping: ['location_name', 'city'],
    })

    render(<ImportPanel />)

    const template = screen.getByRole('button', { name: 'Descargar plantilla (.xlsx)' })
    expect(template).toBeVisible()
    const templateClasses = template.className.split(/\s+/)
    expect(templateClasses).toContain('bg-accent-soft')
    expect(templateClasses).not.toContain('bg-accent-solid')
  })
})
