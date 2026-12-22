import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { EstablishmentRecord } from '@/domain/models/record'
import type { RecordStatus } from '@/domain/models/status'
import { makeRecord, makeResult } from '@/test/factories'

import { Sidebar } from './Sidebar'
import { useAppStore } from './store'

const INITIAL = useAppStore.getState()

function record(id: string, status: RecordStatus, withResult: boolean): EstablishmentRecord {
  return {
    ...makeRecord({ location_name: id }),
    id,
    status,
    batchId: 'b1',
    result: withResult ? makeResult() : null,
  }
}

/**
 * Seis registros para reproducir la contradiccion 2 frente a 4:
 * - Confirmados (FOUND/MANUALLY_VERIFIED): 2
 * - Dudosos por revisar (LOW_CONFIDENCE/NEEDS_REVIEW): 2
 * - Por decidir (needsReview, anade NOT_FOUND/ERROR): 4
 * - Con coordenadas (result !== null): 4
 */
const RECORDS: EstablishmentRecord[] = [
  record('r1', 'FOUND', true),
  record('r2', 'MANUALLY_VERIFIED', true),
  record('r3', 'LOW_CONFIDENCE', true),
  record('r4', 'NEEDS_REVIEW', true),
  record('r5', 'NOT_FOUND', false),
  record('r6', 'ERROR', false),
]

beforeEach(() => {
  useAppStore.setState({ ...INITIAL, records: [], batches: [] })
})

describe('Sidebar', () => {
  it('etiqueta el badge de Revision como «por decidir» e incluye no encontrados y errores', () => {
    useAppStore.setState({ records: RECORDS })

    render(<Sidebar tab="metrics" open onSelect={vi.fn()} />)

    const reviewButton = screen.getByRole('button', {
      name: /Revisión.*4 por decidir/,
    })
    expect(screen.getByRole('group', { name: 'Tema' })).toBeInTheDocument()
    expect(reviewButton).toHaveAttribute('title', 'Comprobar y corregir resultados · 4 por decidir')
    expect(reviewButton).toHaveTextContent('4 por decidir')
    expect(screen.queryByText(/pendientes de revisión/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/dudosos por revisar/i)).not.toBeInTheDocument()
  })

  it('muestra en Mapa el recuento con coordenadas, no el de confirmados', () => {
    useAppStore.setState({ records: RECORDS })

    render(<Sidebar tab="metrics" open onSelect={vi.fn()} />)

    const mapButton = screen.getByRole('button', { name: /Mapa.*4 con coordenadas/ })
    expect(mapButton).toHaveTextContent('4 con coordenadas')
  })
})
