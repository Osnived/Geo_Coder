import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { GeocodingProgress } from '@/app/store/types'

import { GeocodingProgressPanel } from './GeocodingProgressPanel'

function progress(overrides: Partial<GeocodingProgress> = {}): GeocodingProgress {
  return {
    isRunning: false,
    phase: 'idle',
    processed: 0,
    total: 0,
    currentRecordId: null,
    attempt: 0,
    maxRetries: 3,
    rounds: [],
    percentage: 0,
    stopReason: null,
    lastError: null,
    startedAt: null,
    roundStartedAt: null,
    currentRecordStartedAt: null,
    finishedAt: null,
    ...overrides,
  }
}

describe('GeocodingProgressPanel', () => {
  it('en espera indica cuantos pendientes hay por geocodificar y no inventa datos', () => {
    render(
      <GeocodingProgressPanel progress={progress()} minimumSuccessPercentage={40} idleTotal={3} />,
    )

    expect(screen.getByText('En espera · Geocodificar 3 pendientes')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '3')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByText('0 / 3')).toBeInTheDocument()
    expect(screen.getByText('0%')).toBeInTheDocument()
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)
    expect(screen.getByText('Sin datos todavía')).toBeInTheDocument()
  })

  it('muestra el progreso, exito con minimo, tiempos congelados e historial', () => {
    render(
      <GeocodingProgressPanel
        progress={progress({
          phase: 'completed',
          processed: 10,
          total: 10,
          attempt: 1,
          percentage: 86.4,
          stopReason: 'threshold-met',
          startedAt: 1_000,
          roundStartedAt: 3_000,
          finishedAt: 5_000,
          rounds: [
            { attempt: 0, processed: 10, success: 6, total: 10, percentage: 60, durationMs: 2_000 },
            {
              attempt: 1,
              processed: 4,
              success: 3,
              total: 10,
              percentage: 86.4,
              durationMs: 5_000,
            },
          ],
        })}
        minimumSuccessPercentage={40}
      />,
    )

    expect(screen.getByText('Procesamiento terminado')).toBeInTheDocument()
    expect(screen.getByText('10 / 10')).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()
    expect(screen.getByText('✓ 86.4%')).toBeInTheDocument()
    expect(screen.getByText('mínimo 40%')).toBeInTheDocument()
    expect(screen.getByText('0:02')).toBeInTheDocument()
    expect(screen.getByText('Historial de vueltas (2)')).toBeInTheDocument()
    expect(screen.getByText('6 / 10 confirmados')).toBeInTheDocument()
    expect(screen.getByText('3 / 10 confirmados')).toBeInTheDocument()
    expect(screen.queryByText(/geocodificados/)).not.toBeInTheDocument()
    expect(screen.getByText(/Resultado final:/)).toBeInTheDocument()
    expect(screen.getByText(/Se alcanzó el porcentaje mínimo/)).toBeInTheDocument()
  })

  it('en una vuelta de mas de 2 s si muestra el ritmo con su cifra', () => {
    render(
      <GeocodingProgressPanel
        progress={progress({
          phase: 'completed',
          processed: 10,
          total: 10,
          startedAt: 1_000,
          roundStartedAt: 3_000,
          finishedAt: 8_000,
        })}
        minimumSuccessPercentage={40}
      />,
    )

    expect(screen.getByText(/Ritmo:/)).toBeInTheDocument()
    // 10 registros en 5 s = 120 registros/min.
    expect(screen.getByText('120 registros/min')).toBeInTheDocument()
  })

  /**
   * Una vuelta que sale de la cache termina en milisegundos. El ritmo saldria
   * disparado (aqui 12000 registros/min) y no debe mostrarse.
   */
  it('no muestra ritmo ni "Ritmo: —" en una vuelta de cache de menos de 2 s', () => {
    render(
      <GeocodingProgressPanel
        progress={progress({
          phase: 'completed',
          processed: 200,
          total: 200,
          percentage: 100,
          startedAt: 3_000,
          roundStartedAt: 3_000,
          finishedAt: 4_000,
          rounds: [
            {
              attempt: 0,
              processed: 200,
              success: 200,
              total: 200,
              percentage: 100,
              durationMs: 1_000,
            },
          ],
        })}
        minimumSuccessPercentage={40}
      />,
    )

    expect(screen.queryByText(/Ritmo/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/registros\/min/)).not.toBeInTheDocument()
    expect(screen.queryByText(/12000 registros\/min/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Ritmo: —/)).not.toBeInTheDocument()
    // El resto del resumen y el historial siguen ahi, con la terminologia correcta.
    expect(screen.getByText('Total acumulado:')).toBeInTheDocument()
    expect(screen.getByText('Historial de vueltas (1)')).toBeInTheDocument()
    expect(screen.getByText('200 / 200 confirmados')).toBeInTheDocument()
  })

  it('en curso con menos de 2 s tampoco muestra ritmo', () => {
    const now = Date.now()
    render(
      <GeocodingProgressPanel
        progress={progress({
          isRunning: true,
          phase: 'processing',
          processed: 1,
          total: 3,
          startedAt: now - 1_000,
          roundStartedAt: now - 1_000,
        })}
        minimumSuccessPercentage={40}
      />,
    )

    expect(screen.queryByText(/Ritmo:/)).not.toBeInTheDocument()
    expect(screen.queryByText(/registros\/min/)).not.toBeInTheDocument()
  })

  it('en el historial concuerda en singular cuando la vuelta tiene un solo registro', () => {
    render(
      <GeocodingProgressPanel
        progress={progress({
          phase: 'completed',
          processed: 1,
          total: 1,
          percentage: 100,
          startedAt: 1_000,
          roundStartedAt: 1_000,
          finishedAt: 4_000,
          rounds: [
            {
              attempt: 0,
              processed: 1,
              success: 1,
              total: 1,
              percentage: 100,
              durationMs: 3_000,
            },
          ],
        })}
        minimumSuccessPercentage={40}
      />,
    )

    expect(screen.getByText('1 / 1 confirmado')).toBeInTheDocument()
    expect(screen.queryByText(/geocodificado/)).not.toBeInTheDocument()
  })

  it('avisa del ultimo error del proveedor y del periodo de un registro lento', () => {
    render(
      <GeocodingProgressPanel
        progress={progress({
          isRunning: true,
          phase: 'processing',
          processed: 1,
          total: 3,
          startedAt: 0,
          roundStartedAt: 0,
          currentRecordStartedAt: 0,
          lastError: 'Demasiadas peticiones al proveedor',
        })}
        minimumSuccessPercentage={40}
        currentRecordName="Toks Plaza"
      />,
    )

    expect(screen.getByText('Procesando registros…')).toBeInTheDocument()
    expect(screen.getByText('Toks Plaza')).toBeInTheDocument()
    expect(
      screen.getByText(/Último error del proveedor: Demasiadas peticiones/),
    ).toBeInTheDocument()
    expect(screen.getByText('⚠ 0%')).toBeInTheDocument()
    expect(screen.getByText('Por debajo del mínimo')).toBeInTheDocument()
  })

  it('junto a un error de límite muestra el panel de estado resaltando el servicio', async () => {
    render(
      <GeocodingProgressPanel
        progress={progress({ lastError: 'Exceso de solicitudes. (código NOM-429)' })}
        minimumSuccessPercentage={40}
      />,
    )

    expect(screen.getByText('Estado de los mapas')).toBeInTheDocument()
    const card = screen.getByRole('article', { name: /Nominatim/ })
    expect(within(card).getByText('Servicio con límite')).toBeInTheDocument()
    expect(await screen.findByText(/Última comprobación/)).toBeInTheDocument()
  })

  it('no añade el panel junto a errores que no son de límite', () => {
    render(
      <GeocodingProgressPanel
        progress={progress({ lastError: 'Sin coincidencias (código NOM-404)' })}
        minimumSuccessPercentage={40}
      />,
    )

    expect(screen.queryByText('Estado de los mapas')).not.toBeInTheDocument()
  })
})
