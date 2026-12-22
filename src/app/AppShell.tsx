import { useState, type ReactNode } from 'react'

import { Button, Callout } from '@/components/ui/primitives'
import { Icon } from '@/components/ui/icons'
import { cx } from '@/shared/cx'

import { persistenceAvailable } from './store'
import { Sidebar, type SidebarUser } from './Sidebar'
import { FULL_HEIGHT_TABS, PARENT_TAB, TAB_LABELS, type Tab } from './tabs'

/**
 * Estructura comun de las pantallas autenticadas: barra lateral fija y area
 * principal con desplazamiento propio. En pantallas estrechas la barra se abre
 * como capa desde el boton de menu.
 */
export function AppShell({
  tab,
  onSelect,
  user,
  onSignOut,
  welcome,
  children,
}: {
  tab: Tab
  onSelect: (next: Tab) => void
  user: SidebarUser
  onSignOut: () => void
  /** Aviso opcional arriba a la derecha, en el flujo de la cabecera. */
  welcome?: ReactNode
  children: ReactNode
}) {
  const [navOpen, setNavOpen] = useState(false)

  const go = (next: Tab) => {
    setNavOpen(false)
    onSelect(next)
  }

  const fillsHeight = FULL_HEIGHT_TABS.has(tab)
  const parent = PARENT_TAB[tab]
  // Revision y Mapa aprovechan todo el ancho; el resto se centra en 1152 px.
  const fullWidth = tab === 'review' || tab === 'mapa' || tab === 'records'

  return (
    <div className="bg-canvas flex h-screen overflow-hidden">
      <Sidebar tab={tab} open={navOpen} onSelect={go} user={user} onSignOut={onSignOut} />

      {navOpen ? (
        <button
          type="button"
          aria-label="Cerrar el menú"
          className="bg-overlay fixed inset-0 z-20 md:hidden"
          onClick={() => {
            setNavOpen(false)
          }}
        />
      ) : null}

      <main
        className={cx(
          // `relative` contiene los textos `sr-only` (absolutos) dentro del scroll.
          'relative flex min-w-0 flex-1 flex-col',
          // Las vistas altas no desplazan la pagina: lo hacen por dentro.
          // Por debajo de `lg` apilan sus columnas y la pagina se desplaza.
          fillsHeight ? 'overflow-y-auto lg:overflow-hidden' : 'overflow-y-auto',
        )}
      >
        <div
          className={cx(
            'mx-auto flex w-full flex-col gap-6 p-4 sm:p-6 lg:p-8',
            fullWidth ? 'max-w-none' : 'max-w-6xl',
            fillsHeight ? 'lg:h-full lg:min-h-0' : 'min-h-full',
          )}
        >
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNavOpen(true)
              }}
              aria-label="Abrir el menú"
              className="border-border-subtle bg-surface text-ink hover:bg-surface-sunken flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium md:hidden"
            >
              <Icon name="menu" size={18} />
              {TAB_LABELS[tab]}
            </button>

            {/* Las vistas sin entrada propia en la barra necesitan una salida. */}
            {parent ? (
              <Button
                variant="ghost"
                onClick={() => {
                  onSelect(parent)
                }}
              >
                <Icon name="arrowLeft" size={16} /> Volver a {TAB_LABELS[parent]}
              </Button>
            ) : null}

            {welcome ? (
              <div className="ml-auto flex min-w-0 max-w-full justify-end">{welcome}</div>
            ) : null}
          </div>

          {!persistenceAvailable ? (
            <Callout tone="warn">
              IndexedDB no está disponible en este navegador. La sesión funcionará, pero no se
              guardará al recargar la página.
            </Callout>
          ) : null}

          <div className={cx('flex min-w-0 flex-col', fillsHeight && 'lg:min-h-0 lg:flex-1')}>
            {children}
          </div>
        </div>
      </main>
    </div>
  )
}
