import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { TemplateButton } from './TemplateButton'

describe('TemplateButton', () => {
  it('es un boton secundario de acento con icono y el texto de descarga', () => {
    render(<TemplateButton />)

    const button = screen.getByRole('button', { name: 'Descargar plantilla (.xlsx)' })
    const classes = button.className.split(/\s+/)

    expect(classes).toContain('border-accent')
    expect(classes).toContain('text-accent')
    expect(classes).toContain('bg-accent-soft')
    expect(classes).not.toContain('bg-accent-solid')
    expect(button.querySelector('svg')).not.toBeNull()
  })
})
