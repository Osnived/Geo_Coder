import { useId } from 'react'

import { useAppStore } from '@/app/store'
import { Field, Select } from '@/components/ui/primitives'
import { cx } from '@/shared/cx'
import { COUNTRIES, findCountryByCode } from '@/shared/countries'

const HINT =
  'Se aplica a los registros que no traen país propio; nunca pisa el que venga en el archivo.'

/**
 * Selector de pais global (spec seccion 8). Se guarda nombre y codigo ISO,
 * y se aplica a los registros que no traen pais propio.
 */
export function CountrySelector({ layout = 'inline' }: { layout?: 'inline' | 'stacked' }) {
  const country = useAppStore((state) => state.country)
  const requireCountry = useAppStore((state) => state.requireCountry)
  const setCountry = useAppStore((state) => state.setCountry)
  const setRequireCountry = useAppStore((state) => state.setRequireCountry)

  const hintId = useId()
  const stacked = layout === 'stacked'

  const field = (
    <Field label="País por defecto">
      <Select
        className={cx('h-10', stacked ? 'w-full' : 'w-56')}
        aria-describedby={hintId}
        value={country?.code ?? ''}
        onChange={(event) => {
          setCountry(event.target.value === '' ? null : findCountryByCode(event.target.value))
        }}
      >
        <option value="">Sin definir</option>
        {COUNTRIES.map((option) => (
          <option key={option.code} value={option.code}>
            {option.name} ({option.code})
          </option>
        ))}
      </Select>
    </Field>
  )

  const requireCheckbox = (
    <label className="text-ink-muted flex h-10 items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={requireCountry}
        onChange={(event) => {
          setRequireCountry(event.target.checked)
        }}
      />
      Exigir país
    </label>
  )

  if (stacked) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex w-full flex-col gap-1.5">
          {field}
          <p id={hintId} className="text-ink-muted text-xs">
            {HINT}
          </p>
        </div>
        {requireCheckbox}
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0">{field}</div>
        {requireCheckbox}
      </div>
      <p id={hintId} className="text-ink-muted text-xs">
        {HINT}
      </p>
    </div>
  )
}
