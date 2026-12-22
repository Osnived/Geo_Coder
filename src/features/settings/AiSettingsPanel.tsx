import { useAppStore } from '@/app/store'
import { Callout, Card, Field, PageHeader, Section, TextInput } from '@/components/ui/primitives'
import { MapStatusPanel } from '@/features/service-status/MapStatusPanel'
import { ServiceLimitsSettings } from '@/features/service-status/ServiceLimitsSettings'

import { CountrySelector } from './CountrySelector'
import { GeocodingSettingsPanel } from './GeocodingSettingsPanel'

/**
 * Pantalla de Ajustes (spec secciones 8 y 22).
 *
 * Reúne el país por defecto, los reintentos de procesamiento y la capa de IA
 * opcional. El componente conserva su nombre histórico porque `App` lo importa
 * así; por dentro es la pantalla completa.
 */
export function AiSettingsPanel() {
  const ai = useAppStore((state) => state.ai)
  const setAiSettings = useAppStore((state) => state.setAiSettings)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Ajustes"
        subtitle="Configura el país por defecto, los reintentos de procesamiento, los límites diarios y el asistente de IA."
        icon="settings"
      />

      <Card>
        <Section
          title="País por defecto"
          description="Filtra y completa los registros que no traen país propio."
        >
          <CountrySelector layout="stacked" />
        </Section>
      </Card>

      <Card>
        <Section
          title="Procesamiento"
          description="Decide cuándo se reintenta un lote y cuántas veces."
        >
          <GeocodingSettingsPanel />
        </Section>
      </Card>

      <Card>
        <Section
          title="Límites diarios de referencia de la app"
          description="Límite propio de la app, no un cupo del proveedor. Por defecto 1.000 consultas al día por servicio; el proveedor puede limitar antes porque cuenta por red y no por esta app."
        >
          <ServiceLimitsSettings />
        </Section>
      </Card>

      <MapStatusPanel />

      <Card>
        <Section
          title="Asistente de IA (opcional)"
          description="Apagado por defecto. La aplicación funciona igual sin él."
        >
          <div className="flex flex-col gap-3">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={ai.enabled}
                onChange={(event) => {
                  setAiSettings({ enabled: event.target.checked })
                }}
              />
              <span>
                Activar asistente
                <span className="text-ink-muted block text-xs">
                  Se usa solo en dos sitios: interpretar columnas que la detección automática no
                  reconoció, y proponer búsquedas alternativas cuando un registro no se encuentra.
                  Nunca sustituye a una regla determinista.
                </span>
              </span>
            </label>

            <Callout tone="accent">
              Se conecta a un modelo que corre en <strong>tu propia máquina</strong> (Ollama, LM
              Studio o similar) mediante su API compatible con OpenAI. No se usa ningún servicio de
              pago ni hace falta clave: una clave de API en el navegador quedaría a la vista de
              cualquiera. Para un modelo alojado, apunta el endpoint a un proxy propio.
            </Callout>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Endpoint" hint="API compatible con OpenAI">
                <TextInput
                  value={ai.endpoint}
                  disabled={!ai.enabled}
                  onChange={(event) => {
                    setAiSettings({ endpoint: event.target.value })
                  }}
                />
              </Field>
              <Field label="Modelo" hint="Debe estar descargado en tu equipo">
                <TextInput
                  value={ai.model}
                  disabled={!ai.enabled}
                  onChange={(event) => {
                    setAiSettings({ model: event.target.value })
                  }}
                />
              </Field>
            </div>

            {ai.enabled ? (
              <Callout tone="warn">
                Si no hay ningún modelo escuchando en ese endpoint, el asistente no hará nada y la
                aplicación seguirá funcionando con sus reglas de siempre.
              </Callout>
            ) : null}
          </div>
        </Section>
      </Card>
    </div>
  )
}
