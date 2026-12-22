import { useId, useState, type ReactNode } from 'react'

import { Icon } from '@/components/ui/icons'
import { cx } from '@/shared/cx'

/**
 * Seccion plegable con el patron nativo `details`/`summary`.
 *
 * Se usa para lo que no debe ocupar la pantalla por defecto pero si estar a un
 * clic: opciones del paso de mapeo, configuracion de geocodificacion o el
 * historial de vueltas. El resumen dice que hay dentro y cuanto ocupa, de modo
 * que se pueda decidir si abrirlo sin abrirlo.
 */
export function CollapsibleSection({
  title,
  summary,
  description,
  actions,
  defaultOpen = false,
  variant = 'plain',
  className,
  children,
}: {
  title: string
  /** Linea breve visible con la seccion cerrada. */
  summary?: string | undefined
  description?: string | undefined
  actions?: ReactNode
  defaultOpen?: boolean
  /** `card` para bloques de primer nivel; `plain` dentro de una tarjeta. */
  variant?: 'plain' | 'card'
  className?: string | undefined
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const contentId = useId()

  return (
    <details
      open={open}
      onToggle={(event) => {
        setOpen(event.currentTarget.open)
      }}
      className={cx(
        'group',
        variant === 'card'
          ? 'border-border-subtle bg-surface rounded-xl border'
          : 'border-border-subtle bg-surface-muted rounded-lg border',
        className,
      )}
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="text-ink block text-sm font-semibold">{title}</span>
          {summary ? <span className="text-ink-muted mt-0.5 block text-xs">{summary}</span> : null}
        </span>
        <span className="text-ink-muted flex shrink-0 items-center gap-2">
          <Icon
            name="chevronDown"
            size={16}
            className="transition-transform group-open:rotate-180"
          />
        </span>
      </summary>

      <div id={contentId} className="border-border-subtle flex flex-col gap-3 border-t px-4 py-3">
        {description || actions ? (
          <div className="flex flex-wrap items-start justify-between gap-2">
            {description ? (
              <p className="text-ink-muted max-w-3xl text-xs">{description}</p>
            ) : (
              <span />
            )}
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
        ) : null}
        {children}
      </div>
    </details>
  )
}
