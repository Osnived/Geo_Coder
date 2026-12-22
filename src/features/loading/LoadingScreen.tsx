import { useId } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { LazyMotion, domAnimation, m, type MotionStyle } from 'motion/react'

import { BrandMark } from '@/components/ui/icons'
import { cx } from '@/shared/cx'

import { DEFAULT_LOADING_LABEL } from './loadingCopy'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'
import worldMapSvg from './world-map.svg?raw'

/** Duracion total de la animacion (una sola pasada, termina en la marca). */
const CYCLE_SECONDS = 1.4

/** Separacion horizontal entre copias del mapamundi (viewBox 0 0 720 360). */
const MAP_TILE_WIDTH = 720
const MAP_COPIES = [0, MAP_TILE_WIDTH, MAP_TILE_WIDTH * 2] as const

/**
 * Contorno completo generado por `scripts/generate-world-map.ts`. Se extrae del
 * SVG versionado para no duplicar el trazado ni hacer peticiones en tiempo de ejecucion.
 */
const WORLD_MAP_PATH = /<path\b[^>]*\bd="([^"]+)"/.exec(worldMapSvg)?.[1] ?? ''

const OUTER_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-canvas, #F8FAFC)',
  minHeight: '100%',
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 32,
  boxSizing: 'border-box',
  fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
  color: 'var(--color-ink, #0F172A)',
  lineHeight: 1.5,
  WebkitFontSmoothing: 'antialiased',
}

const STACK_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  width: 'min(100%, 420px)',
}

const STAGE_STYLE: CSSProperties = {
  position: 'relative',
  width: 'min(360px, 78vw)',
  aspectRatio: '360 / 210',
}

const SCENE_STYLE: CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'block',
}

const GLOBE_STYLE = {
  transformOrigin: '180px 100px',
  transformBox: 'view-box',
} as MotionStyle

const TARGET_CSS_STYLE: CSSProperties = {
  transformOrigin: '188px 88px',
  transformBox: 'view-box',
}

const TARGET_STYLE = TARGET_CSS_STYLE as MotionStyle

const BRAND_OVERLAY_STYLE: CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  transformOrigin: 'center',
}

const BRAND_TEXT_STYLE: CSSProperties = {
  fontSize: 18,
  fontWeight: 600,
  letterSpacing: '-0.02em',
  color: 'var(--color-ink, #0F172A)',
}

/** Solo para lectores de pantalla: nunca se muestra texto de «Cargando». */
const SR_ONLY_STYLE: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
  border: 0,
}

function MapCopies({ mapId }: { mapId: string }) {
  return (
    <>
      {MAP_COPIES.map((x) => (
        <use key={x} href={`#${mapId}`} x={x} />
      ))}
    </>
  )
}

interface GlobeProps {
  clipId: string
  mapStrip: ReactNode
  targetRing: ReactNode
  targetDot: ReactNode
}

function GlobeContent({ clipId, mapStrip, targetRing, targetDot }: GlobeProps) {
  return (
    <>
      <circle
        className="geo-globe-sphere"
        cx="180"
        cy="100"
        r="54"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="1.5"
      />
      <g clipPath={`url(#${clipId})`}>
        <g transform="translate(72 44) scale(0.32)">{mapStrip}</g>
        {/* Meridianos y paralelos suaves sobre el mapamundi */}
        <ellipse
          className="geo-globe-grid"
          cx="180"
          cy="100"
          rx="26"
          ry="54"
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="1"
        />
        <line
          className="geo-globe-grid"
          x1="126"
          y1="100"
          x2="234"
          y2="100"
          stroke="#E2E8F0"
          strokeWidth="1"
        />
        <line
          className="geo-globe-grid"
          x1="132"
          y1="74"
          x2="228"
          y2="74"
          stroke="#E2E8F0"
          strokeWidth="0.9"
        />
        <line
          className="geo-globe-grid"
          x1="132"
          y1="126"
          x2="228"
          y2="126"
          stroke="#E2E8F0"
          strokeWidth="0.9"
        />
      </g>
      <circle
        className="geo-globe-outline"
        cx="180"
        cy="100"
        r="54"
        fill="none"
        stroke="#94A3B8"
        strokeWidth="1.25"
      />
      {targetRing}
      {targetDot}
    </>
  )
}

export interface LoadingScreenProps {
  /** Texto accesible de la pantalla (oculto visualmente). Por defecto, «Cargando…». */
  label?: string | undefined
  /** Duración de la animación en segundos. Por defecto, 1.4. */
  cycleSeconds?: number | undefined
  className?: string | undefined
}

/**
 * Pantalla de carga: globo orbital que gira, frena, marca un punto y termina
 * en la marca «Geocoder». Una sola pasada: se desmonta en cuanto la app está
 * lista. Con movimiento reducido pinta directamente la imagen final.
 */
export function LoadingScreen({
  label = DEFAULT_LOADING_LABEL,
  cycleSeconds = CYCLE_SECONDS,
  className,
}: LoadingScreenProps) {
  const reducedMotion = usePrefersReducedMotion()
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const clipId = `geo-globe-clip-${uid}`
  const mapId = `geo-world-map-${uid}`

  const mapStrip = reducedMotion ? (
    <g data-globe-map="">
      <MapCopies mapId={mapId} />
    </g>
  ) : (
    <m.g
      data-globe-map=""
      initial={{ x: 0 }}
      animate={{ x: [0, -MAP_TILE_WIDTH, -MAP_TILE_WIDTH] }}
      transition={{
        duration: cycleSeconds,
        times: [0, 0.48, 1],
        ease: [0.18, 0.88, 0.28, 1],
      }}
    >
      <MapCopies mapId={mapId} />
    </m.g>
  )

  const targetRing = reducedMotion ? (
    <circle
      className="geo-globe-target-ring"
      data-target-ring=""
      cx="188"
      cy="88"
      r="10"
      fill="none"
      stroke="#0F766E"
      strokeWidth="1.75"
      style={{ ...TARGET_CSS_STYLE, opacity: 0 }}
    />
  ) : (
    <m.circle
      className="geo-globe-target-ring"
      data-target-ring=""
      cx="188"
      cy="88"
      r="10"
      fill="none"
      stroke="#0F766E"
      strokeWidth="1.75"
      style={TARGET_STYLE}
      initial={{ opacity: 0, scale: 0.4 }}
      animate={{
        opacity: [0, 0, 0.7, 0, 0],
        scale: [0.4, 0.4, 1, 2.1, 2.1],
      }}
      transition={{
        duration: cycleSeconds,
        times: [0, 0.46, 0.52, 0.64, 1],
        ease: 'easeOut',
      }}
    />
  )

  const targetDot = reducedMotion ? (
    <circle
      className="geo-globe-target-dot"
      data-target-dot=""
      cx="188"
      cy="88"
      r="4.5"
      fill="#0F766E"
      style={{ opacity: 0 }}
    />
  ) : (
    <m.circle
      className="geo-globe-target-dot"
      data-target-dot=""
      cx="188"
      cy="88"
      r="4.5"
      fill="#0F766E"
      style={TARGET_STYLE}
      initial={{ opacity: 0, scale: 0 }}
      animate={{
        opacity: [0, 0, 1, 1, 0, 0],
        scale: [0, 0, 1, 1, 0.5, 0.5],
      }}
      transition={{
        duration: cycleSeconds,
        times: [0, 0.44, 0.5, 0.64, 0.74, 1],
        ease: 'easeOut',
      }}
    />
  )

  const globe = reducedMotion ? (
    <g data-globe="" style={{ opacity: 0 }}>
      <GlobeContent
        clipId={clipId}
        mapStrip={mapStrip}
        targetRing={targetRing}
        targetDot={targetDot}
      />
    </g>
  ) : (
    <m.g
      data-globe=""
      style={GLOBE_STYLE}
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{
        opacity: [0, 1, 1, 0, 0],
        scale: [0.92, 1, 1, 0.86, 0.86],
      }}
      transition={{
        duration: cycleSeconds,
        times: [0, 0.08, 0.62, 0.72, 1],
        ease: 'linear',
      }}
    >
      <GlobeContent
        clipId={clipId}
        mapStrip={mapStrip}
        targetRing={targetRing}
        targetDot={targetDot}
      />
    </m.g>
  )

  const brand = (
    <>
      <BrandMark size={28} />
      <span style={BRAND_TEXT_STYLE}>Geocoder</span>
    </>
  )

  return (
    <LazyMotion features={domAnimation}>
      <div
        role="status"
        aria-live="polite"
        data-loading-screen=""
        data-reduced-motion={reducedMotion ? 'true' : 'false'}
        className={cx(className)}
        style={OUTER_STYLE}
      >
        <div style={STACK_STYLE}>
          <div aria-hidden="true" style={STAGE_STYLE}>
            <svg
              data-globe-scene=""
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 360 210"
              style={SCENE_STYLE}
              aria-hidden="true"
              focusable="false"
            >
              <defs>
                <clipPath id={clipId}>
                  <circle cx="180" cy="100" r="54" />
                </clipPath>
                <path
                  className="geo-globe-map"
                  id={mapId}
                  d={WORLD_MAP_PATH}
                  fill="#CBD5E1"
                  fillRule="evenodd"
                />
              </defs>
              {globe}
            </svg>

            {reducedMotion ? (
              <div data-brand="" style={{ ...BRAND_OVERLAY_STYLE, opacity: 1, transform: 'none' }}>
                {brand}
              </div>
            ) : (
              <m.div
                data-brand=""
                style={BRAND_OVERLAY_STYLE as MotionStyle}
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                // Con retardo, y no con `times`: una curva global adelantaria
                // la marca y se montaria sobre el globo.
                transition={{
                  delay: cycleSeconds * 0.7,
                  duration: cycleSeconds * 0.16,
                  ease: 'easeOut',
                }}
              >
                {brand}
              </m.div>
            )}
          </div>

          <p className="sr-only" style={SR_ONLY_STYLE}>
            {label}
          </p>
        </div>
      </div>
    </LazyMotion>
  )
}
