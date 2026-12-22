import { useMemo, useState } from 'react'

import { useAppStore } from '@/app/store'
import { PageHeader } from '@/components/ui/primitives'
import { TabPanel, Tabs, type TabOption } from '@/components/ui/Tabs'
import { summarizeBatches } from '@/domain/models/batch'
import { DiscoveryPanel } from '@/features/discovery/DiscoveryPanel'
import { CollapsibleSection } from '@/features/import/CollapsibleSection'
import { ImportPanel } from '@/features/import/ImportPanel'
import { ManualEntryForm } from '@/features/manual-entry/ManualEntryForm'

import { GeocodingSettings } from './GeocodingSettings'
import { GroupList } from './GroupList'

/**
 * Unica entrada de datos de la aplicacion.
 *
 * El metodo de ingreso es una pestana dentro de la vista y el resultado —los
 * grupos cargados— aparece debajo, sin cambiar de pantalla. La configuracion
 * del procesamiento vive en una seccion plegable: se decide con los datos
 * delante, pero no debe competir con la accion principal de carga.
 */

type Method = 'excel' | 'manual' | 'osm'

const METHODS: readonly TabOption<Method>[] = [
  { id: 'excel', label: 'Subir archivo' },
  { id: 'manual', label: 'Ingreso manual' },
  { id: 'osm', label: 'Descubrir locales de una marca' },
]

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

export function DataPanel() {
  const [method, setMethod] = useState<Method>('excel')
  const records = useAppStore((state) => state.records)
  const batches = useAppStore((state) => state.batches)
  const groupCount = useMemo(() => summarizeBatches(batches, records).length, [batches, records])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 lg:overflow-y-auto lg:pr-1">
      <PageHeader
        title="Datos"
        subtitle="Añade nuevos establecimientos o gestiona los grupos cargados"
      />

      <section
        aria-label="Ingreso de datos"
        className="border-border-subtle bg-surface shrink-0 overflow-hidden rounded-xl border"
      >
        <div className="overflow-x-auto px-4 pt-2 sm:px-6">
          <Tabs label="Método de ingreso" options={METHODS} value={method} onChange={setMethod} />
        </div>

        <TabPanel id={method} className="p-4 sm:p-6">
          {method === 'excel' ? <ImportPanel /> : null}
          {method === 'manual' ? <ManualEntryForm /> : null}
          {method === 'osm' ? <DiscoveryPanel /> : null}
        </TabPanel>

        {method === 'excel' ? (
          <div className="border-border-subtle flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t px-4 py-3 text-center text-xs sm:text-sm">
            <button
              type="button"
              onClick={() => {
                setMethod('manual')
              }}
              className="text-ink-muted hover:text-ink rounded text-sm"
            >
              ¿Prefieres añadir uno a mano?{' '}
              <span className="text-accent font-medium">→ Ingreso manual</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod('osm')
              }}
              className="text-ink-muted hover:text-ink rounded text-sm"
            >
              Buscar por marca <span className="text-accent font-medium">→ Descubrir locales</span>
            </button>
          </div>
        ) : null}
      </section>

      <section
        aria-label="Grupos cargados"
        className="border-border-subtle bg-surface flex shrink-0 flex-col gap-4 rounded-xl border p-4 sm:p-6"
      >
        <div>
          <h2 className="text-ink text-base font-semibold">Grupos cargados</h2>
          <p className="text-ink-muted mt-0.5 text-sm">
            {records.length} {plural(records.length, 'registro', 'registros')} en {groupCount}{' '}
            {plural(groupCount, 'grupo', 'grupos')}
          </p>
        </div>
        <GroupList />
      </section>

      <CollapsibleSection
        variant="card"
        title="Configuración de geocodificación"
        summary="Porcentaje mínimo de éxito y máximo de reintentos"
      >
        <GeocodingSettings />
      </CollapsibleSection>
    </div>
  )
}
