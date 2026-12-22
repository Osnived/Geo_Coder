import { useEffect, useState } from 'react'

import { useAppStore } from '@/app/store'
import { Button, Callout, Field, TextInput } from '@/components/ui/primitives'
import {
  clampMaxRetries,
  clampSuccessPercentage,
  DEFAULT_RETRY_SETTINGS,
  MAX_ALLOWED_RETRIES,
  MAX_SUCCESS_PERCENTAGE,
  MIN_SUCCESS_PERCENTAGE,
} from '@/domain/services/retryPolicy'

/**
 * Porcentaje minimo de exito y numero maximo de reintentos.
 *
 * Copia local del panel de ajustes con la tipografia y las tildes de la vista
 * Datos: el boton de guardado es secundario para no competir con la accion
 * principal de la pestana (Seleccionar archivo).
 *
 * Se edita en un borrador local y se confirma con "Guardar": con guardado
 * inmediato, borrar un digito para escribir otro dejaba el valor en 4 durante
 * un instante, y eso es un ajuste que decide cuantas peticiones se hacen.
 */
export function GeocodingSettings() {
  const retry = useAppStore((state) => state.retry)
  const setRetrySettings = useAppStore((state) => state.setRetrySettings)

  const [percentage, setPercentage] = useState(String(retry.minimumSuccessPercentage))
  const [maxRetries, setMaxRetries] = useState(String(retry.maxRetries))
  const [saved, setSaved] = useState(false)

  // Si los ajustes cambian por fuera (hidratacion), el borrador los sigue.
  useEffect(() => {
    setPercentage(String(retry.minimumSuccessPercentage))
    setMaxRetries(String(retry.maxRetries))
  }, [retry.minimumSuccessPercentage, retry.maxRetries])

  const parsedPercentage = Number(percentage)
  const parsedRetries = Number(maxRetries)

  const percentageError =
    percentage.trim() === '' ||
    !Number.isFinite(parsedPercentage) ||
    parsedPercentage < MIN_SUCCESS_PERCENTAGE ||
    parsedPercentage > MAX_SUCCESS_PERCENTAGE
      ? `Escribe un número entre ${String(MIN_SUCCESS_PERCENTAGE)} y ${String(MAX_SUCCESS_PERCENTAGE)}.`
      : null

  const retriesError =
    maxRetries.trim() === '' ||
    !Number.isFinite(parsedRetries) ||
    parsedRetries < 0 ||
    parsedRetries > MAX_ALLOWED_RETRIES
      ? `Escribe un número entre 0 y ${String(MAX_ALLOWED_RETRIES)}.`
      : null

  const dirty =
    clampSuccessPercentage(parsedPercentage) !== retry.minimumSuccessPercentage ||
    clampMaxRetries(parsedRetries) !== retry.maxRetries

  const handleSave = () => {
    if (percentageError !== null || retriesError !== null) return
    setRetrySettings({
      minimumSuccessPercentage: parsedPercentage,
      maxRetries: parsedRetries,
    })
    setSaved(true)
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink-muted text-xs">
        Al terminar de procesar todos los registros se mide el porcentaje de éxito. Si queda por
        debajo del mínimo, se reintentan <strong className="text-ink">solo</strong> los que no
        obtuvieron resultado.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Porcentaje mínimo de éxito"
          hint={`Por defecto ${String(DEFAULT_RETRY_SETTINGS.minimumSuccessPercentage)}%. Rango ${String(MIN_SUCCESS_PERCENTAGE)}-${String(MAX_SUCCESS_PERCENTAGE)}.`}
          error={percentageError}
          htmlFor="minimo-exito"
        >
          <div className="flex items-center gap-2">
            <TextInput
              id="minimo-exito"
              type="number"
              inputMode="numeric"
              min={MIN_SUCCESS_PERCENTAGE}
              max={MAX_SUCCESS_PERCENTAGE}
              value={percentage}
              onChange={(event) => {
                setPercentage(event.target.value)
                setSaved(false)
              }}
              className="w-24 tabular-nums"
            />
            <span className="text-ink-muted text-sm" aria-hidden="true">
              %
            </span>
          </div>
        </Field>

        <Field
          label="Máximo de reintentos"
          hint={`Por defecto ${String(DEFAULT_RETRY_SETTINGS.maxRetries)}. Con 0 no se reintenta.`}
          error={retriesError}
        >
          <TextInput
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_ALLOWED_RETRIES}
            value={maxRetries}
            onChange={(event) => {
              setMaxRetries(event.target.value)
              setSaved(false)
            }}
            className="w-24 tabular-nums"
          />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          disabled={percentageError !== null || retriesError !== null || !dirty}
          onClick={handleSave}
        >
          Guardar configuración
        </Button>
        {dirty ? null : (
          <span className="text-ink-muted text-xs">
            Activo: mínimo {retry.minimumSuccessPercentage}% · hasta {retry.maxRetries}{' '}
            {retry.maxRetries === 1 ? 'reintento' : 'reintentos'}
          </span>
        )}
      </div>

      {saved && !dirty ? <Callout tone="ok">Configuración guardada.</Callout> : null}
    </div>
  )
}
