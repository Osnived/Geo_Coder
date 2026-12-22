import { useState } from 'react'

import { Badge, Button } from '@/components/ui/primitives'
import type { QuickSearchResult } from '@/domain/services/quickSearch'
import { cx } from '@/shared/cx'

interface CopyFeedback {
  readonly id: string
  readonly ok: boolean
}

export interface QuickSearchResultCardProps {
  readonly result: QuickSearchResult
  readonly selected: boolean
  readonly onToggle: (id: string, selected: boolean) => void
}

/**
 * Tarjeta de un resultado de la busqueda rapida.
 *
 * El estado de "Copiado" vive en la propia tarjeta para que copiar una
 * coordenada no vuelva a pintar la lista entera.
 */
export function QuickSearchResultCard({ result, selected, onToggle }: QuickSearchResultCardProps) {
  const [copyFeedback, setCopyFeedback] = useState<CopyFeedback | null>(null)
  const coordinateText = `${result.latitude.toFixed(6)}, ${result.longitude.toFixed(6)}`
  const displayName = result.name || 'Resultado sin nombre'

  const copyCoordinates = async () => {
    try {
      const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard
      if (!clipboard || typeof clipboard.writeText !== 'function') {
        throw new Error('El portapapeles no está disponible.')
      }
      await clipboard.writeText(coordinateText)
      setCopyFeedback({ id: result.id, ok: true })
    } catch {
      setCopyFeedback({ id: result.id, ok: false })
    }
  }

  return (
    <li
      className={cx(
        'bg-surface flex min-w-0 flex-col gap-2 rounded-xl border p-4',
        selected ? 'border-accent/50' : 'border-border-subtle',
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <label className="text-ink-muted flex shrink-0 items-center gap-1.5 pt-0.5 text-xs font-medium">
          <input
            type="checkbox"
            checked={selected}
            onChange={(event) => {
              onToggle(result.id, event.target.checked)
            }}
            aria-label={`Incluir ${displayName}`}
            className="accent-accent h-4 w-4"
          />
          <span>Incluir</span>
        </label>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
            <h3 className="text-ink min-w-0 text-sm font-semibold break-words">{displayName}</h3>
            <Badge tone="neutral">{result.sourceLabel}</Badge>
          </div>

          <p className="text-ink min-w-0 text-sm break-words">
            <span className="text-ink-muted text-xs">Dirección: </span>
            {result.address || 'Sin dirección en la fuente'}
          </p>

          <p className="text-ink-muted min-w-0 text-xs break-words">
            Ciudad: {result.city || 'no informada'}
            {result.region && result.region !== result.city ? ` · ${result.region}` : ''}
            {result.postalCode ? ` · CP ${result.postalCode}` : ''}
          </p>

          {result.businessType ? (
            <p className="text-ink-muted text-xs">Tipo: {result.businessType}</p>
          ) : null}

          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-ink-muted text-xs">Coordenadas:</span>
            <span className="text-ink font-mono text-xs tabular-nums">{coordinateText}</span>
            <Button
              variant="ghost"
              className="px-2 py-1 text-xs"
              onClick={() => {
                void copyCoordinates()
              }}
              aria-label={`Copiar coordenadas de ${displayName}: ${coordinateText}`}
            >
              Copiar
            </Button>
            {copyFeedback?.id === result.id ? (
              <span
                role="status"
                className={cx('text-xs font-medium', copyFeedback.ok ? 'text-ok' : 'text-danger')}
              >
                <span aria-hidden="true">{copyFeedback.ok ? '✓ ' : '✕ '}</span>
                {copyFeedback.ok ? 'Copiado' : 'No se pudo copiar'}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  )
}
