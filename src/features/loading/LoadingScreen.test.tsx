import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { LoadingScreen } from './LoadingScreen'

function stubMatchMedia(matches: boolean) {
  const list = {
    matches,
    media: '(prefers-reduced-motion: reduce)',
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }
  const matchMedia = vi.fn(() => list as unknown as MediaQueryList)
  vi.stubGlobal('matchMedia', matchMedia)
  return { matchMedia, list }
}

function worldMapPath(): string {
  const svg = readFileSync(resolve(process.cwd(), 'src/features/loading/world-map.svg'), 'utf8')
  const match = /<path\b[^>]*\bd="([^"]+)"/.exec(svg)
  if (!match?.[1]) throw new Error('world-map.svg no contiene un path')
  return match[1]
}

describe('LoadingScreen', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('muestra el globo orbital con el mapa repetido, el punto y la marca final', () => {
    const { container } = render(<LoadingScreen />)

    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toHaveTextContent('Cargando…')
    expect(screen.getByText('Geocoder')).toBeInTheDocument()

    // El texto de carga existe solo para lectores de pantalla.
    const label = screen.getByText('Cargando…')
    expect(label).toHaveClass('sr-only')
    expect(label.style.position).toBe('absolute')
    expect(label.style.clipPath).toBe('inset(50%)')

    const scene = container.querySelector('[data-globe-scene]')
    expect(scene).toHaveAttribute('viewBox', '0 0 360 210')
    expect(scene).toHaveAttribute('aria-hidden', 'true')

    const clipCircle = container.querySelector('clipPath circle')
    expect(clipCircle).toHaveAttribute('cx', '180')
    expect(clipCircle).toHaveAttribute('cy', '100')
    expect(clipCircle).toHaveAttribute('r', '54')

    // El contorno es el SVG generado (world-map.svg) y se repite en horizontal.
    const mapPath = container.querySelector('defs path')
    expect(mapPath).toHaveAttribute('d', worldMapPath())
    expect(mapPath).toHaveAttribute('fill', '#CBD5E1')

    const uses = Array.from(container.querySelectorAll('[data-globe-map] use'))
    expect(uses).toHaveLength(3)
    expect(uses.map((use) => use.getAttribute('x'))).toEqual(['0', '720', '1440'])
    for (const use of uses) {
      expect(use.getAttribute('href')).toBe(`#${mapPath?.getAttribute('id')}`)
    }

    // Punto objetivo y marca final (BrandMark + nombre).
    expect(container.querySelector('[data-target-dot]')).toHaveAttribute('cx', '188')
    expect(container.querySelector('[data-target-dot]')).toHaveAttribute('cy', '88')
    expect(container.querySelector('[data-target-ring]')).toHaveAttribute('r', '10')
    expect(container.querySelector('[data-brand] svg path')).not.toBeNull()
    expect(container.querySelector('[data-brand] svg path[stroke-linecap]')).not.toBeNull()
  })

  it('acepta un texto accesible y clases personalizadas', () => {
    const { container } = render(
      <LoadingScreen label="Preparando la aplicación…" className="clase-propia" />,
    )

    expect(screen.getByRole('status')).toHaveTextContent('Preparando la aplicación…')
    expect(container.querySelector('[data-loading-screen]')).toHaveClass('clase-propia')
  })

  it('con prefers-reduced-motion pinta directamente la imagen final sin animar', () => {
    const { matchMedia } = stubMatchMedia(true)
    const { container } = render(<LoadingScreen />)

    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
    expect(container.querySelector('[data-loading-screen]')).toHaveAttribute(
      'data-reduced-motion',
      'true',
    )

    const globe = container.querySelector('[data-globe]') as HTMLElement
    expect(globe.style.opacity).toBe('0')

    const dot = container.querySelector('[data-target-dot]') as HTMLElement
    expect(dot.style.opacity).toBe('0')
    const ring = container.querySelector('[data-target-ring]') as HTMLElement
    expect(ring.style.opacity).toBe('0')

    const brand = container.querySelector('[data-brand]') as HTMLElement
    expect(brand.style.opacity).toBe('1')
    expect(brand.style.transform).toBe('none')

    // Imagen final fija: marca y nombre visibles.
    expect(screen.getByText('Geocoder')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
  })

  it('no falla si el navegador no expone matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)

    expect(() => render(<LoadingScreen />)).not.toThrow()
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
  })

  it('anima con LazyMotion y el componente m, sin importar motion completo', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/features/loading/LoadingScreen.tsx'),
      'utf8',
    )

    expect(source).toContain('LazyMotion')
    expect(source).toContain('features={domAnimation}')
    expect(source).toMatch(/import\s*\{[^}]*\bm\b[^}]*\}\s*from\s*'motion\/react'/)
    expect(source).not.toMatch(/import\s*\{[^}]*\bmotion\b[^}]*\}\s*from\s*'motion\/react'/)
    expect(source).not.toMatch(/<motion\./)
  })
})
