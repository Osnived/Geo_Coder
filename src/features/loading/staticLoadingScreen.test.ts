import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

function read(path: string): string {
  return readFileSync(resolve(process.cwd(), path), 'utf8')
}

describe('pantalla de carga estatica de index.html', () => {
  it('reutiliza el mapamundi generado y lo repite en horizontal dentro del circulo', () => {
    const html = read('index.html')
    const worldMap = read('src/features/loading/world-map.svg')
    const worldPath = /<path\b[^>]*\bd="([^"]+)"/.exec(worldMap)?.[1]
    expect(worldPath).toBeTruthy()

    const root = html.slice(html.indexOf('<div id="root">'), html.indexOf('<script type="module"'))
    expect(root).toContain(`d="${worldPath}"`)
    expect(root).toContain('<clipPath id="geo-globe-clip">')
    expect(root).toContain('<circle cx="180" cy="100" r="54"')
    expect(root).toContain('<g transform="translate(72 44) scale(0.32)">')
    expect(root).toContain('<use href="#geo-world-map" x="0" />')
    expect(root).toContain('<use href="#geo-world-map" x="720" />')
    expect(root).toContain('<use href="#geo-world-map" x="1440" />')
    expect(root).toContain('transform: translateX(-720px)')
    expect(root).toContain('viewBox="0 0 360 210"')

    // Sin peticiones externas dentro de la pantalla estatica.
    expect(root).not.toMatch(/<img\b/i)
    expect(root).not.toMatch(/url\(\s*['"]?https?:/i)
    expect(root).not.toMatch(/@import\b/i)
  })

  it('muestra la marca final y respeta prefers-reduced-motion', () => {
    const html = read('index.html')
    const root = html.slice(html.indexOf('<div id="root">'), html.indexOf('<script type="module"'))

    expect(root).toContain('Geocoder')
    expect(root).toContain('class="geo-load__brand"')
    expect(root).toContain('M16 3.5c-4.7 0-8.4 3.7-8.4 8.3')
    expect(root).toContain('@media (prefers-reduced-motion: reduce)')
    expect(root).toMatch(/\.geo-load__brand\s*\{[^}]*opacity:\s*1;/s)
    expect(root).toMatch(/\.geo-load__globe[\s\S]*?opacity:\s*0;/)

    // «Cargando…» solo existe en un nodo oculto visualmente.
    expect(root).toContain('<p class="geo-load__text">Cargando…</p>')
    expect(root).toMatch(/\.geo-load__text\s*\{[^}]*clip-path:\s*inset\(50%\);/s)
  })
})
