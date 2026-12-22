import { Icon } from '@/components/ui/icons'
import { cx } from '@/shared/cx'

import { THEME_OPTIONS } from './theme'
import { useTheme } from './useTheme'

function titleFor(id: (typeof THEME_OPTIONS)[number]['id'], label: string): string {
  return id === 'system' ? 'Seguir el tema del sistema' : `Tema ${label.toLowerCase()}`
}

export function ThemeSelector({ className }: { className?: string }) {
  const { preference, setPreference } = useTheme()

  return (
    <div
      role="group"
      aria-label="Tema"
      className={cx(
        'inline-grid grid-cols-3 gap-0.5 rounded-lg border border-border-subtle bg-surface-muted p-0.5',
        className,
      )}
    >
      {THEME_OPTIONS.map((option) => {
        const active = preference === option.id
        return (
          <button
            key={option.id}
            type="button"
            title={titleFor(option.id, option.label)}
            aria-pressed={active}
            onClick={() => setPreference(option.id)}
            className={cx(
              'flex items-center justify-center gap-0.5 rounded-md px-1 py-1.5 text-[11px] font-medium leading-none whitespace-nowrap transition-colors',
              active
                ? 'bg-accent-soft text-accent font-semibold'
                : 'text-ink-muted hover:bg-surface-sunken hover:text-ink',
            )}
          >
            <Icon name={option.icon} size={12} />
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
