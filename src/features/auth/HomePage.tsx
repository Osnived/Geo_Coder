import { ThemeSelector } from '@/app/theme/ThemeSelector'
import { BrandMark, Icon, type IconName } from '@/components/ui/icons'
import { Button, Card } from '@/components/ui/primitives'

const STEPS: readonly {
  readonly title: string
  readonly description: string
  readonly icon: IconName
}[] = [
  {
    title: '1. Carga tus datos',
    description: 'Sube un archivo Excel o CSV, o añade locales a mano.',
    icon: 'file',
  },
  {
    title: '2. Procesa',
    description: 'Buscamos la ubicación de cada local automáticamente.',
    icon: 'process',
  },
  {
    title: '3. Revisa',
    description: 'Confirma en el mapa los pocos casos que generen dudas.',
    icon: 'pin',
  },
  {
    title: '4. Exporta',
    description: 'Descarga tu Excel con latitud y longitud verificadas.',
    icon: 'download',
  },
]

/** Pagina publica de bienvenida: explica el flujo y lleva al inicio de sesion. */
export function HomePage({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="bg-surface text-ink flex min-h-full flex-col">
      <header className="border-border-subtle bg-surface min-h-16 shrink-0 border-b">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <BrandMark size={28} />
            <span>Geocoder</span>
          </span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ThemeSelector />
            <Button variant="primary" onClick={onSignIn}>
              Iniciar sesión
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-20">
          <h1 className="text-ink text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
            Ubica tus locales en el mapa, sin complicaciones
          </h1>
          <p className="text-ink-muted mx-auto mt-5 max-w-2xl text-base text-pretty sm:text-lg">
            Sube tu listado desde Excel, encuentra las coordenadas exactas con OpenStreetMap, revisa
            los casos dudosos y exporta el archivo listo para usar.
          </p>
          <div className="mt-8 flex justify-center">
            <Button variant="primary" onClick={onSignIn}>
              Iniciar sesión
            </Button>
          </div>
          <p className="text-ink-muted mx-auto mt-4 max-w-xl text-xs sm:text-sm">
            Acceso exclusivo para equipo autorizado. Las cuentas son creadas por un administrador.
          </p>
        </section>

        <section className="bg-surface-muted border-border-subtle border-t py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-ink text-center text-2xl font-semibold tracking-tight">
              Cómo funciona
            </h2>
            <ol className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step) => (
                <li key={step.title} className="h-full">
                  <Card className="flex h-full flex-col items-center gap-3 p-6 text-center">
                    <Icon name={step.icon} size={30} className="text-accent shrink-0" />
                    <h3 className="text-ink text-base font-semibold">{step.title}</h3>
                    <p className="text-ink-muted text-sm">{step.description}</p>
                  </Card>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-border-subtle bg-surface border-t py-6 text-center">
        <p className="text-ink-muted px-4 text-xs">
          Geocoder · Herramienta interna de geolocalización
        </p>
      </footer>
    </div>
  )
}
