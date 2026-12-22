import { useEffect, useId, useRef, useState, type FormEvent } from 'react'

import { useNavigation } from '@/app/navigationContext'
import { useAppStore } from '@/app/store'
import { runQuickSearch, saveQuickSearchResults } from '@/app/store/quickSearch'
import { Icon } from '@/components/ui/icons'
import {
  Button,
  Callout,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Select,
  TextInput,
} from '@/components/ui/primitives'
import {
  describeQuickSearchError,
  QUICK_SEARCH_ATTRIBUTION,
  type QuickSearchInput,
  type QuickSearchMode,
  type QuickSearchOutcome,
  type QuickSearchResult,
} from '@/domain/services/quickSearch'
import { LocationMap } from '@/features/map/LocationMap'
import { MapStatusPanel } from '@/features/service-status/MapStatusPanel'
import { COUNTRIES, findCountryByCode } from '@/shared/countries'
import { cx } from '@/shared/cx'

import {
  affectedServiceForError,
  findRateLimitError,
  uniqueQuickSearchErrors,
} from './quickSearchErrors'
import { QuickSearchResultCard } from './QuickSearchResultCard'

const DEFAULT_COUNTRY_CODE = 'CO'

export interface QuickSearchPanelProps {
  /** Inyectable en tests; por defecto usa los proveedores reales del store. */
  readonly search?: (
    input: QuickSearchInput,
    options?: { readonly signal?: AbortSignal | undefined },
  ) => Promise<QuickSearchOutcome>
  /** Inyectable en tests; por defecto persiste en el repositorio y el store. */
  readonly save?: (
    input: QuickSearchInput,
    results: readonly QuickSearchResult[],
  ) => Promise<number>
}

function initialCountryCode(sessionCountry: ReturnType<typeof useAppStore.getState>['country']) {
  if (sessionCountry) {
    const match = findCountryByCode(sessionCountry.code)
    if (match) return match.code
  }
  return findCountryByCode(DEFAULT_COUNTRY_CODE)?.code ?? COUNTRIES[0]?.code ?? DEFAULT_COUNTRY_CODE
}

/**
 * Pantalla «Buscar»: búsqueda rápida de una cadena o de un local concreto.
 *
 * Solo consulta al enviar el formulario, nunca mientras se escribe. Muestra
 * los resultados en lista y mapa, avisa cuando la lista puede estar incompleta
 * y permite guardar los elegidos como un grupo nuevo de OpenStreetMap.
 */
export function QuickSearchPanel({
  search = runQuickSearch,
  save = saveQuickSearchResults,
}: QuickSearchPanelProps = {}) {
  const sessionCountry = useAppStore((state) => state.country)
  const { go } = useNavigation()

  const [text, setText] = useState('')
  const [city, setCity] = useState('')
  const [countryCode, setCountryCode] = useState(() => initialCountryCode(sessionCountry))
  const [mode, setMode] = useState<QuickSearchMode>('chain')

  const [isSearching, setIsSearching] = useState(false)
  const [outcome, setOutcome] = useState<QuickSearchOutcome | null>(null)
  const [searchedInput, setSearchedInput] = useState<QuickSearchInput | null>(null)
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set())

  const [isSaving, setIsSaving] = useState(false)
  const [savedCount, setSavedCount] = useState<number | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [unexpectedError, setUnexpectedError] = useState<string | null>(null)

  const requestRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const modeGroupName = useId()
  const mapHeadingId = useId()
  const textHintId = useId()
  const countryHintId = useId()
  const cityHintId = useId()

  // Al desmontar la pantalla se cancela cualquier búsqueda en vuelo.
  useEffect(
    () => () => {
      abortRef.current?.abort()
    },
    [],
  )

  const buildInput = (): QuickSearchInput | null => {
    const country = findCountryByCode(countryCode)
    if (!country) return null
    return { text, country, city: city.trim(), mode }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const input = buildInput()
    if (!input) {
      setUnexpectedError('Elige un país válido antes de buscar.')
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    const requestId = requestRef.current + 1
    requestRef.current = requestId

    setIsSearching(true)
    setOutcome(null)
    setSearchedInput(input)
    setSelectedIds(new Set())
    setSavedCount(null)
    setSaveError(null)
    setUnexpectedError(null)

    void search(input, { signal: controller.signal })
      .then((next) => {
        if (requestRef.current !== requestId || controller.signal.aborted) return
        setOutcome(next)
        setSelectedIds(new Set(next.results.map((result) => result.id)))
        setIsSearching(false)
      })
      .catch((error: unknown) => {
        if (requestRef.current !== requestId || controller.signal.aborted) return
        setUnexpectedError(
          error instanceof Error ? error.message : 'No se pudo completar la búsqueda.',
        )
        setIsSearching(false)
      })
  }

  const handleCancel = () => {
    abortRef.current?.abort()
    requestRef.current += 1
    setIsSearching(false)
  }

  const handleClear = () => {
    abortRef.current?.abort()
    requestRef.current += 1
    setIsSearching(false)
    setText('')
    setCity('')
    setOutcome(null)
    setSearchedInput(null)
    setSelectedIds(new Set())
    setSavedCount(null)
    setSaveError(null)
    setUnexpectedError(null)
  }

  const toggleResult = (id: string, selected: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (selected) next.add(id)
      else next.delete(id)
      return next
    })
    setSaveError(null)
  }

  const hasResults = outcome !== null && outcome.results.length > 0
  const selectedResults = outcome
    ? outcome.results.filter((result) => selectedIds.has(result.id))
    : []
  const allSelected = hasResults && outcome.results.every((result) => selectedIds.has(result.id))
  const canSave = hasResults && selectedResults.length > 0 && !isSaving

  const toggleAll = () => {
    if (!outcome) return
    setSelectedIds(allSelected ? new Set() : new Set(outcome.results.map((result) => result.id)))
  }

  const handleSave = () => {
    if (!outcome || selectedResults.length === 0 || isSaving) return
    const input = searchedInput ?? buildInput()
    if (!input) {
      setSaveError('Elige un país válido antes de guardar.')
      return
    }

    setIsSaving(true)
    setSaveError(null)
    setSavedCount(null)

    void save(input, selectedResults)
      .then((count) => {
        if (count > 0) setSavedCount(count)
        else setSaveError('No se guardó ningún resultado.')
      })
      .catch((error: unknown) => {
        setSaveError(
          error instanceof Error
            ? `No se pudo guardar el grupo: ${error.message}`
            : 'No se pudo guardar el grupo.',
        )
      })
      .finally(() => {
        setIsSaving(false)
      })
  }

  const visibleErrors = outcome ? uniqueQuickSearchErrors(outcome.errors) : []
  const rateLimitError = findRateLimitError(visibleErrors)
  const affectedService = rateLimitError ? affectedServiceForError(rateLimitError) : null
  const showPartialWarning =
    outcome !== null &&
    outcome.results.length > 0 &&
    (outcome.incomplete || visibleErrors.length > 0)
  const mapPoints =
    outcome?.results.map((result) => ({
      id: result.id,
      latitude: result.latitude,
      longitude: result.longitude,
      label: result.name || 'Resultado sin nombre',
      detail: [result.address, result.city, result.sourceLabel]
        .filter((part) => part !== '')
        .join(' · '),
      selected: selectedIds.has(result.id),
    })) ?? []
  const mapCenter = mapPoints[0]
    ? { latitude: mapPoints[0].latitude, longitude: mapPoints[0].longitude }
    : { latitude: 4.711, longitude: -74.0721 }
  const searchedLabel = searchedInput ? searchedInput.text.trim() : ''

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title="Buscar"
        subtitle="Busca una cadena o un local concreto por nombre en OpenStreetMap, sin cargar archivos."
        icon="search"
      />

      <Card>
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="text-ink text-sm font-medium">Tipo de búsqueda</legend>
            <div className="flex flex-wrap gap-2">
              <label
                className={cx(
                  'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors',
                  mode === 'chain'
                    ? 'border-accent bg-accent-soft text-accent font-medium'
                    : 'border-border-strong bg-surface text-ink hover:bg-surface-sunken',
                )}
              >
                <input
                  type="radio"
                  name={modeGroupName}
                  value="chain"
                  checked={mode === 'chain'}
                  onChange={() => {
                    setMode('chain')
                  }}
                  className="accent-accent h-4 w-4"
                />
                Cadena
              </label>
              <label
                className={cx(
                  'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors',
                  mode === 'place'
                    ? 'border-accent bg-accent-soft text-accent font-medium'
                    : 'border-border-strong bg-surface text-ink hover:bg-surface-sunken',
                )}
              >
                <input
                  type="radio"
                  name={modeGroupName}
                  value="place"
                  checked={mode === 'place'}
                  onChange={() => {
                    setMode('place')
                  }}
                  className="accent-accent h-4 w-4"
                />
                Local concreto
              </label>
            </div>
            <p className="text-ink-muted text-xs">
              {mode === 'chain'
                ? 'Cadena: busca todos los locales de la marca, primero con Overpass.'
                : 'Local concreto: busca por su nombre, del más parecido al menos.'}
            </p>
          </fieldset>

          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Field label={mode === 'chain' ? 'Marca o cadena' : 'Nombre del local'}>
                <TextInput
                  className="h-10"
                  aria-describedby={textHintId}
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value)
                  }}
                  autoComplete="off"
                  placeholder={mode === 'chain' ? 'Starbucks Coffee' : 'Starbucks Prado'}
                />
              </Field>
              <p id={textHintId} className="text-ink-muted text-xs">
                {mode === 'chain' ? 'Ejemplo: Starbucks Coffee.' : 'Ejemplo: Starbucks Prado.'}
              </p>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <Field label="País">
                <Select
                  className="h-10"
                  aria-describedby={countryHintId}
                  value={countryCode}
                  onChange={(event) => {
                    setCountryCode(event.target.value)
                  }}
                  aria-required="true"
                >
                  {COUNTRIES.map((country) => (
                    <option key={country.code} value={country.code}>
                      {country.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <p id={countryHintId} className="text-ink-muted text-xs">
                Obligatorio para acotar la búsqueda.
              </p>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="contents min-w-0 gap-4 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <div className="order-1 min-w-0">
                <Field label="Ciudad">
                  <TextInput
                    className="h-10"
                    aria-describedby={cityHintId}
                    value={city}
                    onChange={(event) => {
                      setCity(event.target.value)
                    }}
                    autoComplete="off"
                    placeholder="Bogotá"
                  />
                </Field>
              </div>

              <div className="order-3 mt-2.5 flex min-w-0 flex-wrap items-center gap-2 sm:mt-0">
                <Button
                  type="submit"
                  variant={hasResults ? 'secondary' : 'primary'}
                  disabled={isSearching}
                  className="h-10 w-full sm:w-auto"
                >
                  <Icon name="search" size={16} />
                  {isSearching ? 'Buscando…' : 'Buscar'}
                </Button>
                {outcome ? (
                  <Button
                    variant="ghost"
                    onClick={handleClear}
                    disabled={isSaving}
                    title="Borra el texto, la ciudad y los resultados"
                    className="h-10 w-full sm:w-auto"
                  >
                    Limpiar
                  </Button>
                ) : null}
              </div>
            </div>
            <p id={cityHintId} className="text-ink-muted order-2 text-xs">
              Opcional. Ayuda a acercar la búsqueda al lugar.
            </p>
          </div>
        </form>
      </Card>

      {isSearching ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-ink-muted text-sm">
            Buscando resultados en OpenStreetMap…
          </p>
          <Button variant="ghost" onClick={handleCancel}>
            Cancelar
          </Button>
        </div>
      ) : null}

      {unexpectedError ? <Callout tone="danger">{unexpectedError}</Callout> : null}

      {!outcome && !isSearching && !unexpectedError ? (
        <EmptyState
          title="Busca una cadena o un local"
          hint="Escribe el nombre, elige el país y pulsa Buscar. Verás los resultados en una lista y en el mapa, sin cargar archivos."
        />
      ) : null}

      {outcome && outcome.results.length === 0 ? (
        <div className="flex flex-col gap-3">
          {visibleErrors.length > 0 ? (
            <>
              <Callout tone="danger">
                <p className="font-medium">No se encontraron resultados.</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
                  {visibleErrors.map((error, index) => (
                    <li key={`${error.provider}-${error.reference ?? ''}-${String(index)}`}>
                      {describeQuickSearchError(error)}
                    </li>
                  ))}
                </ul>
              </Callout>
              {rateLimitError ? (
                <MapStatusPanel compact highlightService={affectedService} />
              ) : null}
            </>
          ) : (
            <Callout tone="warn">
              {outcome.warning ?? 'No se encontraron resultados para esta búsqueda.'}
            </Callout>
          )}
        </div>
      ) : null}

      {outcome && outcome.results.length > 0 ? (
        <div className="flex min-w-0 flex-col gap-4">
          {showPartialWarning ? (
            <div className="flex flex-col gap-3">
              <Callout tone="warn">
                <p>{outcome.warning ?? 'La lista puede estar incompleta.'}</p>
                {visibleErrors.length > 0 ? (
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
                    {visibleErrors.map((error, index) => (
                      <li key={`${error.provider}-${error.reference ?? ''}-${String(index)}`}>
                        {describeQuickSearchError(error)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Callout>
              {rateLimitError ? (
                <MapStatusPanel compact highlightService={affectedService} />
              ) : null}
            </div>
          ) : null}

          {savedCount !== null ? (
            <Callout tone="ok">
              <p>
                {savedCount === 1
                  ? 'Se guardó 1 resultado como grupo nuevo en Datos.'
                  : `Se guardaron ${String(savedCount)} resultados como grupo nuevo en Datos.`}
              </p>
              <div className="mt-2">
                <Button
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => {
                    go('data')
                  }}
                >
                  Ver en Datos
                </Button>
              </div>
            </Callout>
          ) : null}

          {saveError ? <Callout tone="danger">{saveError}</Callout> : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-ink min-w-0 text-sm break-words">
              <span className="font-semibold tabular-nums">{outcome.results.length}</span>{' '}
              {outcome.results.length === 1 ? 'resultado' : 'resultados'}
              {searchedLabel !== '' ? ` para «${searchedLabel}»` : ''}
              {searchedInput ? ` en ${searchedInput.country.name}` : ''}.{' '}
              <span className="text-ink-muted">
                {selectedResults.length} de {outcome.results.length} seleccionados.
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" onClick={toggleAll} disabled={isSaving}>
                {allSelected ? 'Quitar selección' : 'Seleccionar todos'}
              </Button>
              <Button variant="primary" onClick={handleSave} disabled={!canSave}>
                {isSaving ? 'Guardando…' : `Guardar ${String(selectedResults.length)} como grupo`}
              </Button>
            </div>
          </div>

          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
            <section aria-label="Resultados de la búsqueda" className="min-w-0">
              <ul className="flex min-w-0 flex-col gap-2">
                {outcome.results.map((result) => (
                  <QuickSearchResultCard
                    key={result.id}
                    result={result}
                    selected={selectedIds.has(result.id)}
                    onToggle={toggleResult}
                  />
                ))}
              </ul>
            </section>

            <section aria-labelledby={mapHeadingId} className="flex min-w-0 flex-col gap-2">
              <h2 id={mapHeadingId} className="text-ink text-sm font-semibold">
                Mapa de resultados
              </h2>
              <LocationMap points={mapPoints} center={mapCenter} fitToPoints heightClass="h-80" />
            </section>
          </div>

          <p className="text-ink-muted text-xs">
            {QUICK_SEARCH_ATTRIBUTION} Los resultados que guardes conservarán esta atribución.
          </p>
        </div>
      ) : null}
    </div>
  )
}
