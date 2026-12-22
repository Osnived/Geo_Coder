import { useRef, useState, type DragEvent } from 'react'

import { Icon } from '@/components/ui/icons'
import { Button } from '@/components/ui/primitives'
import { cx } from '@/shared/cx'

const ACCEPT = '.xlsx,.xlsm,.csv,.tsv'

/**
 * Zona de carga del archivo.
 *
 * El boton es la unica accion principal de la pestana: el input real sigue
 * existiendo pero se abre desde el boton, de modo que teclado y lector de
 * pantalla encuentran un control con nombre claro. Arrastrar sigue funcionando
 * como atajo.
 */
export function FileDropzone({
  onFile,
  isLoading,
}: {
  onFile: (file: File) => void
  isLoading: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isOver, setIsOver] = useState(false)

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsOver(false)
    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault()
        setIsOver(true)
      }}
      onDragLeave={() => {
        setIsOver(false)
      }}
      onDrop={handleDrop}
      className={cx(
        'rounded-lg border border-dashed px-4 py-8 text-center transition-colors sm:py-10',
        isOver ? 'border-accent bg-accent-soft' : 'border-border-strong bg-surface-muted',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        aria-label="Seleccionar archivo Excel o CSV"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onFile(file)
          // Permite volver a elegir el mismo archivo tras corregirlo.
          event.target.value = ''
        }}
      />

      <Icon name="upload" size={36} className="text-accent mx-auto" />
      <p className="text-ink mt-3 text-base font-semibold sm:text-lg">
        {isLoading ? 'Leyendo archivo…' : 'Arrastra tu archivo Excel o CSV aquí'}
      </p>
      <p className="text-ink-muted mx-auto mt-1 max-w-xl text-sm">
        Columnas recomendadas: Nombre del local, Dirección, Ciudad, Código postal
      </p>

      <Button
        variant="primary"
        className="mt-5"
        disabled={isLoading}
        onClick={() => inputRef.current?.click()}
      >
        {isLoading ? 'Leyendo archivo…' : 'Seleccionar archivo'}
      </Button>

      <p className="text-ink-muted mt-4 text-xs">
        Formatos admitidos: .xlsx, .xlsm, .csv, .tsv. Los .xls antiguos deben guardarse como .xlsx.
      </p>
    </div>
  )
}
