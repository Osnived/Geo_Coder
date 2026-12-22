import { useMemo, useState } from 'react'

import { useAppStore } from '@/app/store'
import { Icon } from '@/components/ui/icons'
import { Button, Callout, Field, Select } from '@/components/ui/primitives'
import { ColumnMapper } from '@/features/column-mapping/ColumnMapper'
import { fieldLabel } from '@/features/column-mapping/fieldLabels'

import type { SheetPreview } from '@/infrastructure/excel'

import { analyzeDefaultableFields } from './defaultableFields'
import { CollapsibleSection } from './CollapsibleSection'
import { DefaultValueFields } from './DefaultValueFields'
import { FileDropzone } from './FileDropzone'
import { PreviewTable } from './PreviewTable'
import { TemplateButton } from './TemplateButton'

/**
 * Flujo de importacion: archivo -> hoja -> encabezados -> mapeo.
 *
 * Vive dentro de la pestana "Subir archivo" de la vista Datos. La zona de
 * carga es lo primero y lo unico con accion principal; los pasos posteriores se
 * pliegan en secciones para no convertir el archivo en un formulario eterno,
 * pero todo sigue a un clic.
 */

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

function previewDescription(preview: SheetPreview): string {
  const skipped = preview.totalDataRows - preview.nonBlankDataRows
  const shown = preview.sampleRows.length
  const base = `${String(preview.totalDataRows)} ${plural(preview.totalDataRows, 'fila', 'filas')} de datos; se ${shown === 1 ? 'muestra' : 'muestran'} las primeras ${String(shown)}.`
  return skipped > 0
    ? `${base} ${String(skipped)} ${plural(skipped, 'fila', 'filas')} en blanco no ${skipped === 1 ? 'generará' : 'generarán'} registro.`
    : base
}

export function ImportPanel() {
  const {
    fileName,
    sheets,
    selectedSheet,
    preview,
    mapping,
    displacedColumns,
    isLoadingFile,
    importError,
    openFile,
    selectSheet,
    setHeaderRow,
    setColumnField,
    resetMappingToSuggestion,
    importDefaults,
    setImportDefault,
    clearImport,
    confirmImport,
    ai,
    aiBusy,
    assistColumnMapping,
  } = useAppStore()

  const [lastImported, setLastImported] = useState<number | null>(null)
  const [aiApplied, setAiApplied] = useState<number | null>(null)

  const mappedCount = mapping.filter((field) => field !== null).length

  const defaultable = useMemo(
    () => (preview ? analyzeDefaultableFields(preview, mapping) : []),
    [preview, mapping],
  )

  const handleConfirm = async () => {
    const count = await confirmImport()
    setLastImported(count)
    if (count > 0) clearImport()
  }

  return (
    <div className="flex flex-col gap-4">
      {!fileName ? (
        <>
          <FileDropzone
            isLoading={isLoadingFile}
            onFile={(file) => {
              setLastImported(null)
              void openFile(file)
            }}
          />

          {importError ? <Callout tone="danger">{importError}</Callout> : null}

          {lastImported !== null && lastImported > 0 ? (
            <Callout tone="ok">
              {lastImported} {plural(lastImported, 'registro cargado', 'registros cargados')}. Ya{' '}
              {lastImported === 1 ? 'está' : 'están'} en la lista de grupos.
            </Callout>
          ) : null}

          <div className="border-border-subtle bg-surface-muted flex flex-col gap-3 rounded-lg border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-ink-muted max-w-2xl text-xs">
              ¿No sabes cómo estructurar el archivo? La plantilla trae los encabezados que la
              aplicación reconoce sola, filas de ejemplo y una hoja con instrucciones.
            </p>
            <TemplateButton />
          </div>
        </>
      ) : (
        <>
          <div className="border-border-subtle bg-surface-muted flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <Icon name="file" size={18} className="text-accent shrink-0" />
              <div className="min-w-0">
                <p className="text-ink truncate text-sm font-medium" title={fileName}>
                  {fileName}
                </p>
                <p className="text-ink-muted text-xs">
                  {sheets.length} {plural(sheets.length, 'hoja', 'hojas')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <TemplateButton />
              <Button
                variant="ghost"
                onClick={() => {
                  clearImport()
                  setLastImported(null)
                  setAiApplied(null)
                }}
              >
                Quitar archivo
              </Button>
            </div>
          </div>

          {importError ? <Callout tone="danger">{importError}</Callout> : null}
        </>
      )}

      {sheets.length > 0 ? (
        <CollapsibleSection
          title="1. Hoja"
          summary={selectedSheet ? `Hoja seleccionada: ${selectedSheet}` : 'Falta elegir la hoja'}
          defaultOpen={selectedSheet === null}
        >
          <p className="text-ink-muted text-xs">
            Elige la hoja y confirma cuál fila trae los encabezados.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Hoja">
              <Select
                value={selectedSheet ?? ''}
                onChange={(event) => {
                  selectSheet(event.target.value)
                }}
              >
                <option value="" disabled>
                  Selecciona una hoja
                </option>
                {sheets.map((sheet) => (
                  <option key={sheet.name} value={sheet.name} disabled={sheet.isEmpty}>
                    {sheet.name}
                    {sheet.isEmpty
                      ? ' (vacía)'
                      : ` — ${String(sheet.rowCount)} filas, ${String(sheet.columnCount)} columnas`}
                  </option>
                ))}
              </Select>
            </Field>

            {preview ? (
              <Field
                label="Fila de encabezados"
                hint="Se detecta automáticamente. Cámbiala si el archivo tiene títulos arriba."
              >
                <input
                  type="number"
                  min={1}
                  value={preview.headerRowNumber}
                  onChange={(event) => {
                    const value = Number(event.target.value)
                    if (Number.isInteger(value) && value >= 1) setHeaderRow(value)
                  }}
                  className="border-border-strong bg-surface text-ink focus:border-accent w-full rounded-lg border px-3 py-2 text-sm tabular-nums transition-colors"
                />
              </Field>
            ) : null}
          </div>
        </CollapsibleSection>
      ) : null}

      {preview ? (
        <>
          <CollapsibleSection
            title="2. Vista previa"
            summary={previewDescription(preview)}
            defaultOpen={false}
          >
            <PreviewTable preview={preview} />
          </CollapsibleSection>

          <CollapsibleSection
            title="3. Mapeo de columnas"
            summary={`${mappedCount} de ${mapping.length} ${plural(mapping.length, 'columna mapeada', 'columnas mapeadas')}`}
            description="La detección automática es una sugerencia: revisa y corrige lo que haga falta."
            defaultOpen
            actions={
              <>
                {ai.enabled ? (
                  <Button
                    disabled={aiBusy}
                    onClick={() => {
                      void assistColumnMapping().then(setAiApplied)
                    }}
                    title="Pregunta al asistente solo por las columnas sin reconocer"
                  >
                    <Icon name="sparkles" size={16} />
                    {aiBusy ? 'Consultando…' : 'Ayuda de IA'}
                  </Button>
                ) : null}
                <Button variant="ghost" onClick={resetMappingToSuggestion}>
                  Restaurar sugerencia
                </Button>
              </>
            }
          >
            <ColumnMapper
              preview={preview}
              mapping={mapping}
              displacedColumns={displacedColumns}
              onChange={setColumnField}
            />

            {aiApplied !== null ? (
              <Callout tone={aiApplied > 0 ? 'accent' : 'warn'}>
                {aiApplied > 0
                  ? `El asistente resolvió ${String(aiApplied)} ${plural(aiApplied, 'columna', 'columnas')}. Revísalas: siguen siendo sugerencias.`
                  : 'El asistente no pudo resolver ninguna columna.'}
              </Callout>
            ) : null}

            {mappedCount === 0 ? (
              <Callout tone="warn">
                No hay ninguna columna mapeada. Los registros se importarían vacíos.
              </Callout>
            ) : null}

            <DefaultValueFields
              statuses={defaultable}
              defaults={importDefaults}
              recordCount={preview.nonBlankDataRows}
              onChange={setImportDefault}
            />
          </CollapsibleSection>

          <div className="border-border-subtle flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <p className="text-ink-muted text-xs">
              {mappedCount} de {mapping.length} columnas mapeadas a:{' '}
              {mapping
                .filter((field) => field !== null)
                .map((field) => fieldLabel(field))
                .join(', ') || '—'}
            </p>
            <Button variant="primary" onClick={() => void handleConfirm()}>
              Agregar {String(preview.nonBlankDataRows)}{' '}
              {plural(preview.nonBlankDataRows, 'registro', 'registros')}
            </Button>
          </div>
        </>
      ) : null}
    </div>
  )
}
