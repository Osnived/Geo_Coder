import { useEffect, useReducer, useState } from 'react'

import type { ServiceAvailability, ServiceId } from '@/domain/services/serviceAvailability'
import { getServiceUsageTracker } from '@/infrastructure/services/serviceUsageTracker'

/**
 * Reloj local que avanza cada segundo solo en el componente que lo usa.
 *
 * No consulta la red ni el store: sirve para mover cuentas atrás y horas
 * locales sin volver a renderizar toda la aplicación.
 */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now())
    }, intervalMs)
    return () => {
      clearInterval(timer)
    }
  }, [intervalMs])

  return now
}

export interface ServiceStatuses {
  readonly now: number
  readonly snapshot: Readonly<Record<ServiceId, ServiceAvailability>>
}

/**
 * Estado de disponibilidad de los tres servicios, reactivo al contador local y
 * al reloj. El contador notifica cada petición, espera o cambio de límites.
 */
export function useServiceStatuses(): ServiceStatuses {
  const tracker = getServiceUsageTracker()
  const now = useNow()
  const [, refresh] = useReducer((count: number) => count + 1, 0)

  useEffect(() => tracker.subscribe(refresh), [tracker])

  return { now, snapshot: tracker.getSnapshot(now) }
}
