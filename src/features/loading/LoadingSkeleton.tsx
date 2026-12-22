import type { ReactNode } from 'react'

import { cx } from '@/shared/cx'

import appSkeletonHtml from './app-skeleton.html?raw'
import { APP_SKELETON_LABEL, VIEW_SKELETON_LABEL } from './loadingCopy'
import { TimeoutNotice } from './TimeoutNotice'

export type LoadingSkeletonVariant = 'app' | 'view'

export interface LoadingSkeletonProps {
  /**
   * `app` reproduce la estructura de AppShell + Métricas (barra lateral,
   * cabecera, KPIs y paneles). `view` deja solo cabecera y paneles, para vistas
   * diferidas dentro del shell. Por defecto, `app`.
   */
  variant?: LoadingSkeletonVariant | undefined
  /** Muestra el aviso de espera prolongada y el botón «Reintentar». */
  timedOut?: boolean | undefined
  /** Acción del botón «Reintentar». Si falta, el botón no se muestra. */
  onRetry?: (() => void) | undefined
  className?: string | undefined
}

/** Bloque decorativo base del esqueleto. */
function Bone({ className }: { className?: string | undefined }) {
  return <div aria-hidden="true" className={cx('bg-surface-sunken rounded-md', className)} />
}

function HeaderSkeleton() {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex flex-col gap-2">
        <Bone className="h-8 w-36" />
        <Bone className="h-3.5 w-64 max-w-full" />
      </div>
      <Bone className="h-10 w-32 rounded-lg" />
    </div>
  )
}

function PanelSkeleton({
  className,
  children,
}: {
  className?: string | undefined
  children: ReactNode
}) {
  return (
    <div
      className={cx(
        'border-border-subtle bg-surface flex flex-col gap-4 rounded-xl border p-6',
        className,
      )}
    >
      {children}
    </div>
  )
}

function ViewSkeletonBody() {
  return (
    <div className="bg-canvas flex min-h-[420px] w-full flex-col">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">
        <HeaderSkeleton />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <PanelSkeleton className="min-h-64 lg:col-span-2">
            <div className="flex flex-col gap-1.5">
              <Bone className="h-5 w-40" />
              <Bone className="h-3.5 w-64 max-w-full" />
            </div>
            <div className="border-border-subtle flex min-h-40 flex-1 items-center justify-center rounded-lg border border-dashed">
              <Bone className="h-10 w-10 rounded-full" />
            </div>
          </PanelSkeleton>

          <PanelSkeleton>
            <Bone className="h-5 w-32" />
            <div className="flex flex-col gap-3">
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="border-border-subtle flex items-center gap-3 border-t pt-3"
                >
                  <Bone className="h-8 w-8 shrink-0 rounded-lg" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <Bone className="h-3.5 w-3/4" />
                    <Bone className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          </PanelSkeleton>
        </div>

        <PanelSkeleton>
          <div className="flex flex-col gap-1.5">
            <Bone className="h-5 w-48" />
            <Bone className="h-3.5 w-72 max-w-full" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[0, 1].map((item) => (
              <div
                key={item}
                className="border-border-subtle flex flex-col gap-3 rounded-lg border p-4"
              >
                <Bone className="h-4 w-28" />
                <Bone className="h-3 w-full" />
                <Bone className="h-3 w-4/5" />
              </div>
            ))}
          </div>
        </PanelSkeleton>
      </div>
    </div>
  )
}

/**
 * Esqueleto de la aplicación con la forma real de la pantalla. El envoltorio
 * anuncia la carga con `role="status"` y el texto accesible; toda la parte
 * visual queda oculta a lectores de pantalla. La animación `animate-pulse`
 * respeta la regla global de movimiento reducido de `index.css`.
 */
export function LoadingSkeleton({
  variant = 'app',
  timedOut = false,
  onRetry,
  className,
}: LoadingSkeletonProps) {
  const srLabel = variant === 'app' ? APP_SKELETON_LABEL : VIEW_SKELETON_LABEL

  return (
    <div
      role="status"
      aria-live="polite"
      className={cx(
        'relative w-full',
        variant === 'app' ? 'h-screen overflow-hidden' : 'min-h-[420px]',
        className,
      )}
    >
      {timedOut ? null : <span className="sr-only">{srLabel}</span>}

      {variant === 'app' ? (
        // Marcado fijo del repositorio; sus estilos viven en index.html.
        <div
          aria-hidden="true"
          className={cx('geo-skel--live', timedOut && 'pointer-events-none opacity-40 select-none')}
          dangerouslySetInnerHTML={{ __html: appSkeletonHtml }}
        />
      ) : (
        <div
          aria-hidden="true"
          className={cx('animate-pulse', timedOut && 'pointer-events-none opacity-40 select-none')}
        >
          <ViewSkeletonBody />
        </div>
      )}

      {timedOut ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-4 sm:p-6">
          <TimeoutNotice onRetry={onRetry} />
        </div>
      ) : null}
    </div>
  )
}
