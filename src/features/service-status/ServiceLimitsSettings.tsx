import { useEffect, useState } from 'react'

import { useAppStore } from '@/app/store'
import { Button, Callout, Field } from '@/components/ui/primitives'
import {
  DEFAULT_SERVICE_LIMITS,
  MAX_SERVICE_LIMIT,
  MIN_SERVICE_LIMIT,
  SERVICE_IDS,
  SERVICE_LABELS,
  type ServiceId,
} from '@/domain/services/serviceAvailability'

import { formatCount } from './presentation'

const LIMIT_ERROR = `Escribe un número entero entre ${String(MIN_SERVICE_LIMIT)} y ${String(MAX_SERVICE_LIMIT)}.`

function parseLimit(raw: string): number | null {
  const text = raw.trim()
  if (!/^\d+$/.test(text)) return null
  const value = Number(text)
  if (!Number.isSafeInteger(value) || value < MIN_SERVICE_LIMIT || value > MAX_SERVICE_LIMIT) {
    return null
  }
  return value
}

type Draft = Record<ServiceId, string>

function draftFromLimits(limits: Record<ServiceId, number>): Draft {
  return {
    nominatim: String(limits.nominatim),
    photon: String(limits.photon),
    overpass: String(limits.overpass),
  }
}

/**
 * Límites diarios de referencia de la app por servicio externo.
 *
 * Se editan en un borrador local y se confirman con «Guardar límites»: así
 * borrar un dígito para escribir otro no deja el límite en un valor absurdo a
 * mitad de edición. No son cupos del proveedor: son el tope propio de la app.
 */
export function ServiceLimitsSettings() {
  const serviceLimits = useAppStore((state) => state.serviceLimits)
  const [draft, setDraft] = useState<Draft>(() => draftFromLimits(serviceLimits))
  const [saved, setSaved] = useState(false)

  // Si los límites cambian por fuera (hidratación), el borrador los sigue.
  useEffect(() => {
    setDraft(draftFromLimits(serviceLimits))
  }, [serviceLimits])

  const parsed: Record<ServiceId, number | null> = {
    nominatim: parseLimit(draft.nominatim),
    photon: parseLimit(draft.photon),
    overpass: parseLimit(draft.overpass),
  }
  const hasError = SERVICE_IDS.some((service) => parsed[service] === null)
  const dirty = SERVICE_IDS.some((service) => parsed[service] !== serviceLimits[service])

  const handleSave = () => {
    const { nominatim, photon, overpass } = parsed
    if (nominatim === null || photon === null || overpass === null) return
    useAppStore.getState().setServiceLimits({ nominatim, photon, overpass })
    setSaved(true)
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink-muted text-xs">
        Es un límite propio de la app, no un cupo del proveedor. Por defecto es de{' '}
        {formatCount(DEFAULT_SERVICE_LIMITS.nominatim)} consultas al día por servicio. El proveedor
        puede limitar antes porque cuenta por red y no por esta app. El contador es de este
        navegador y cuenta cada petición real.
      </p>

      <div className="grid gap-3 sm:grid-cols-3">
        {SERVICE_IDS.map((service) => {
          const label = SERVICE_LABELS[service]
          const error = parsed[service] === null ? LIMIT_ERROR : null
          return (
            <Field
              key={service}
              label={label}
              hint={`Por defecto ${formatCount(DEFAULT_SERVICE_LIMITS[service])} al día. Entre ${formatCount(MIN_SERVICE_LIMIT)} y ${formatCount(MAX_SERVICE_LIMIT)}.`}
              error={error}
            >
              <input
                type="number"
                inputMode="numeric"
                min={MIN_SERVICE_LIMIT}
                max={MAX_SERVICE_LIMIT}
                step={1}
                aria-invalid={error !== null}
                value={draft[service]}
                onChange={(event) => {
                  const value = event.target.value
                  setDraft((current) => ({ ...current, [service]: value }))
                  setSaved(false)
                }}
                className="border-border-strong bg-surface text-ink focus:border-accent w-full rounded-lg border px-3 py-2 text-sm tabular-nums sm:max-w-[12rem]"
              />
            </Field>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" disabled={hasError || !dirty} onClick={handleSave}>
          Guardar límites
        </Button>
        <span className="text-ink-muted text-xs">
          {`Actual: Nominatim ${formatCount(serviceLimits.nominatim)} · Photon ${formatCount(serviceLimits.photon)} · Overpass ${formatCount(serviceLimits.overpass)} consultas al día.`}
        </span>
      </div>

      {saved && !dirty ? <Callout tone="ok">Límites guardados.</Callout> : null}
    </div>
  )
}
