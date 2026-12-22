import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { EstablishmentRecord } from '@/domain/models/record'
import type { RecordStatus } from '@/domain/models/status'
import { makeRecord, makeResult } from '@/test/factories'

import { summarizeReview } from './reviewFilters'
import { ReviewSummaryBar } from './ReviewSummaryBar'

function record(id: string, status: RecordStatus, withResult: boolean): EstablishmentRecord {
  return {
    ...makeRecord({ location_name: id }),
    id,
    status,
    batchId: 'b1',
    result: withResult ? makeResult() : null,
  }
}

const RECORDS: EstablishmentRecord[] = [
  record('r1', 'FOUND', true),
  record('r2', 'MANUALLY_VERIFIED', true),
  record('r3', 'LOW_CONFIDENCE', true),
  record('r4', 'NEEDS_REVIEW', true),
  record('r5', 'NOT_FOUND', false),
  record('r6', 'ERROR', false),
]

describe('ReviewSummaryBar', () => {
  it('muestra el porcentaje con coordenadas y los registros por decidir', () => {
    const summary = summarizeReview(RECORDS)
    render(<ReviewSummaryBar summary={summary} groupLabel="Todos los grupos · 4 por decidir" />)

    const line = screen.getByText(
      (_, element) =>
        element?.tagName === 'P' &&
        /con coordenadas/.test(element.textContent ?? '') &&
        /4 por decidir/.test(element.textContent ?? ''),
    )
    expect(line).toHaveTextContent('67% con coordenadas')
    expect(line).toHaveTextContent('4 por decidir')
    expect(screen.queryByText(/geocodificados/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/ubicados/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/pendientes de revisión/i)).not.toBeInTheDocument()
  })
})
