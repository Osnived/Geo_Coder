import { useAppStore } from '@/app/store'
import { ThemeSelector } from '@/app/theme/ThemeSelector'
import { BrandMark, Icon, type IconName } from '@/components/ui/icons'
import { needsReview } from '@/domain/services/reviewService'
import { COUNTRIES, findCountryByCode } from '@/shared/countries'
import { cx } from '@/shared/cx'

import { TAB_GROUPS, type Tab } from './tabs'

/**
 * Navegacion lateral.
 *
 * Sigue el flujo real del trabajo —Metricas, Datos, Procesamiento, Revision,
 * Exportar— y agrupa las herramientas aparte. Las entradas con trabajo
 * pendiente muestran su recuento para no tener que entrar a mirar.
 */

export interface SidebarUser {
  readonly email: string
  readonly role: 'admin' | 'user'
}

const TAB_ICONS: Record<Tab, IconName> = {
  metrics: 'metrics',
  quick: 'search',
  data: 'data',
  search: 'process',
  review: 'review',
  export: 'export',
  mapa: 'map',
  settings: 'settings',
  records: 'data',
}

function initialsOf(email: string): string {
  const local = email.split('@')[0] ?? ''
  const parts = local.split(/[._-]+/).filter((part) => part.length > 0)
  const letters =
    parts.length >= 2 ? `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}` : local.slice(0, 2)
  return (letters || 'US').toUpperCase()
}

export function Sidebar({
  tab,
  onSelect,
  open,
  user,
  onSignOut,
}: {
  tab: Tab
  onSelect: (next: Tab) => void
  /** Solo cuenta por debajo de `md`: en pantallas anchas siempre esta visible. */
  open: boolean
  user?: SidebarUser | null | undefined
  onSignOut?: (() => void) | undefined
}) {
  const recordCount = useAppStore((state) => state.records.length)
  const country = useAppStore((state) => state.country)
  const setCountry = useAppStore((state) => state.setCountry)
  const pending = useAppStore(
    (state) =>
      state.records.filter((record) => record.status === 'PENDING' || record.status === 'ERROR')
        .length,
  )
  const toReview = useAppStore(
    (state) => state.records.filter((record) => needsReview(record)).length,
  )
  const withCoordinates = useAppStore(
    (state) => state.records.filter((record) => record.result !== null).length,
  )

  const badgeFor = (id: Tab): number | null => {
    if (id === 'data') return recordCount || null
    if (id === 'search') return pending || null
    if (id === 'review') return toReview || null
    if (id === 'mapa') return withCoordinates || null
    if (id === 'export') return recordCount || null
    return null
  }

  /** Texto accesible y del tooltip para el recuento de cada seccion. */
  const badgeLabelFor = (id: Tab, badge: number): string => {
    if (id === 'review') return `${String(badge)} por decidir`
    if (id === 'mapa') return `${String(badge)} con coordenadas`
    return String(badge)
  }

  return (
    <aside
      className={cx(
        'border-border-subtle bg-surface w-60 shrink-0 flex-col border-r',
        open
          ? 'absolute inset-y-0 left-0 z-30 flex shadow-lg md:static md:shadow-none'
          : 'hidden md:flex',
      )}
    >
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center gap-2">
          <BrandMark size={28} />
          <span className="text-ink text-lg font-semibold tracking-tight">Geocoder</span>
        </div>
      </div>

      <div className="border-border-subtle border-b px-4 pb-4">
        <label className="relative block">
          <span className="sr-only">País por defecto</span>
          <select
            aria-label="País por defecto"
            value={country?.code ?? ''}
            onChange={(event) => {
              setCountry(event.target.value === '' ? null : findCountryByCode(event.target.value))
            }}
            className="border-border-subtle bg-surface text-ink focus:border-accent w-full appearance-none rounded-lg border px-3 py-2 pr-8 text-sm"
          >
            <option value="">Sin país</option>
            {COUNTRIES.map((option) => (
              <option key={option.code} value={option.code}>
                {option.name}
              </option>
            ))}
          </select>
          <Icon
            name="chevronDown"
            size={16}
            className="text-ink-muted pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2"
          />
        </label>
      </div>

      <nav aria-label="Secciones" className="min-h-0 flex-1 overflow-y-auto pb-3">
        {TAB_GROUPS.map((group) => (
          <div
            key={group.name}
            className="border-border-subtle border-t px-3 py-4 first:border-t-0"
          >
            <p className="text-ink-faint px-3 pb-1.5 text-[11px] font-semibold tracking-wider uppercase">
              {group.name}
            </p>
            <ul className="flex flex-col gap-0.5">
              {group.tabs.map((entry) => {
                const badge = badgeFor(entry.id)
                const badgeLabel = badge === null ? null : badgeLabelFor(entry.id, badge)
                const active = tab === entry.id
                const title =
                  badgeLabel !== null &&
                  (entry.id === 'review' || entry.id === 'mapa' || entry.id === 'search')
                    ? `${entry.hint} · ${badgeLabel}`
                    : entry.hint

                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(entry.id)
                      }}
                      aria-current={active ? 'page' : undefined}
                      title={title}
                      className={cx(
                        'relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors',
                        active
                          ? 'bg-accent-soft text-accent font-medium'
                          : 'text-ink-muted hover:bg-surface-sunken hover:text-ink font-normal',
                      )}
                    >
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="bg-accent absolute inset-y-1.5 left-0 w-0.5 rounded-full"
                        />
                      ) : null}
                      <Icon name={TAB_ICONS[entry.id]} size={17} className="shrink-0" />
                      <span className="truncate">{entry.label}</span>
                      {badge !== null ? (
                        <span
                          className={cx(
                            'ml-auto rounded-full px-1.5 py-0.5 text-[11px] tabular-nums',
                            active
                              ? 'bg-surface/60 text-accent'
                              : 'bg-surface-sunken text-ink-muted',
                          )}
                        >
                          {badge}
                          {entry.id === 'review' ? (
                            <span className="sr-only"> por decidir</span>
                          ) : null}
                          {entry.id === 'mapa' ? (
                            <span className="sr-only"> con coordenadas</span>
                          ) : null}
                        </span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-border-subtle flex flex-col gap-3 border-t px-4 py-3">
        <ThemeSelector className="w-full" />
        {user ? (
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="bg-accent-soft text-accent flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
            >
              {initialsOf(user.email)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-ink truncate text-xs font-medium" title={user.email}>
                {user.email}
              </p>
              <p className="text-ink-muted text-[11px]">
                {user.role === 'admin' ? 'Administrador' : 'Usuario'}
              </p>
            </div>
            {onSignOut ? (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className="text-ink-muted hover:bg-surface-sunken hover:text-ink rounded-lg p-1.5"
              >
                <Icon name="logout" size={17} />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </aside>
  )
}
