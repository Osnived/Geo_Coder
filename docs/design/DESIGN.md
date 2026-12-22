# Geocoder — Especificación de Diseño (UI / UX)

Rediseño completo de la interfaz web de **Geocoder** (anteriormente *Geolocator*), herramienta interna para ubicar establecimientos comerciales en OpenStreetMap, revisar casos dudosos sobre mapa y exportar resultados a Excel.

Diseñado bajo principios **minimalistas y suizos**: abundante espacio en blanco, una sola acción principal por pantalla, lenguaje sencillo en español sin jerga técnica, y estados accesibles que combinan **símbolo + color + texto**.

---

## 1. Archivos de Mockups Generados

> **Nota sobre rutas y cuota de generación:** Las imágenes generadas se guardaron en el directorio de artefactos de la sesión (en formato `.jpg` a relación `16:9` equivalente a escritorio). Dos pantallas (`procesamiento` y `exportar`) no pudieron generarse por agotamiento de cuota del modelo de imagen (`429 RESOURCE_EXHAUSTED`), pero sus especificaciones completas para implementación en React + Tailwind CSS 4 se detallan en la sección 5.

| Pantalla | Estado | Ruta absoluta |
| :--- | :--- | :--- |
| 1. `home` | Generada | `/Users/osnivedpadilla/.gemini/antigravity-cli/brain/6d228efb-f094-4904-aaac-42982c5e1ed5/home_1797949389886.jpg` |
| 2. `login` | Generada | `/Users/osnivedpadilla/.gemini/antigravity-cli/brain/6d228efb-f094-4904-aaac-42982c5e1ed5/login_1797949387785.jpg` |
| 3. `metricas` | Generada | `/Users/osnivedpadilla/.gemini/antigravity-cli/brain/6d228efb-f094-4904-aaac-42982c5e1ed5/metricas_1797949394266.jpg` |
| 4. `datos` | Generada | `/Users/osnivedpadilla/.gemini/antigravity-cli/brain/6d228efb-f094-4904-aaac-42982c5e1ed5/datos_1797949399612.jpg` |
| 5. `procesamiento` | No generada (`429 RESOURCE_EXHAUSTED`) | *Pendiente de regenerar cuando se restablezca la cuota* |
| 6. `revision` | Generada | `/Users/osnivedpadilla/.gemini/antigravity-cli/brain/6d228efb-f094-4904-aaac-42982c5e1ed5/revision_1797949395890.jpg` |
| 7. `exportar` | No generada (`429 RESOURCE_EXHAUSTED`) | *Pendiente de regenerar cuando se restablezca la cuota* |

---

## 2. Sistema Visual y Tokens (Tailwind CSS 4)

### Paleta de Colores (Hex)

| Token | Hex | Uso principal |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` | Fondo general de la aplicación (`bg-slate-50`) |
| `--bg-surface` | `#FFFFFF` | Tarjetas, barra lateral, modales, inputs (`bg-white`) |
| `--bg-subtle` | `#F1F5F9` | Cabeceras de tabla, píldoras inactivas, resumen inferior (`bg-slate-100`) |
| `--border-default` | `#E2E8F0` | Bordes de tarjetas, divisores y sidebar (`border-slate-200`) |
| `--border-input` | `#CBD5E1` | Bordes de campos de formulario y dropzone (`border-slate-300`) |
| `--accent-primary` | `#0F766E` | Acción principal única por pantalla, logo, foco (`teal-700`) |
| `--accent-hover` | `#115E59` | Estado hover del botón principal (`teal-800`) |
| `--accent-tint` | `#F0FDFA` | Fondo de elemento activo en sidebar o tarjeta seleccionada (`teal-50`) |
| `--text-primary` | `#0F172A` | Títulos, cifras KPI, texto principal (`slate-900`) |
| `--text-secondary` | `#475569` | Subtítulos, descripciones, etiquetas de tabla (`slate-600`) |
| `--text-muted` | `#64748B` | Notas auxiliares, pies de página, metadatos (`slate-500`) |

### Estados Semánticos (Accesibilidad: Símbolo + Color + Texto)

Nunca comunicar un estado solo con color. Cada `StatusBadge` incluye un icono (`lucide-react` o SVG equivalente), fondo suave, texto de alto contraste y etiqueta clara:

| Estado | Símbolo | Texto / Icono | Fondo | Uso |
| :--- | :--- | :--- | :--- | :--- |
| **Ubicado / Éxito** | `✓` (`CheckCircle2`) | `#059669` (`emerald-600`) | `#ECFDF5` (`emerald-50`) | Locales ubicados, grupos listos |
| **Dudoso / Revisión** | `!` (`AlertCircle`) | `#D97706` (`amber-600`) | `#FFFBEB` (`amber-50`) | Casos con múltiples candidatos o baja confianza |
| **No encontrado / Error** | `✕` (`XCircle`) | `#DC2626` (`red-600`) | `#FEF2F2` (`red-50`) | Sin resultados o fallo de consulta |
| **En proceso / Pendiente** | `◔` (`Clock`) | `#0284C7` (`sky-600`) | `#F0F9FF` (`sky-50`) | En cola de procesamiento o consultando |

### Tipografía

- **UI / Sans:** `'Inter', system-ui, -apple-system, sans-serif`
  - Título de página (`h1`): `24px` (`text-2xl`), `font-semibold` (`600`), `tracking-tight`, `#0F172A`.
  - Subtítulo de página: `14px` (`text-sm`), `font-normal` (`400`), `#475569`.
  - Título de tarjeta (`h2`): `16px` (`text-base`), `font-semibold` (`600`), `#0F172A`.
  - Cifra KPI: `30px` (`text-3xl`), `font-bold` (`700`), `tabular-nums`, `#0F172A`.
  - Cuerpo / Tabla: `14px` (`text-sm`), `#0F172A` / `#475569`.
- **Monospace:** `'JetBrains Mono', ui-monospace, monospace`
  - Uso exclusivo para coordenadas (`39.4699, -0.3264`), códigos de error (`OVP-502`, `NOM-429`, `DIR-404`) y tiempos (`04:18`).

### Espaciado, Radios y Sombras

- **Viewport objetivo:** `1440x900` (responsive hasta `1024px` colapsando sidebar).
- **Padding del área principal:** `32px` vertical y horizontal (`p-8`), contenedor centrado con `max-w-6xl` (`1152px`) excepto en `Revisión`, que usa ancho completo (`w-full`) para maximizar el mapa.
- **Gap entre secciones y tarjetas:** `24px` (`gap-6`) en dashboards; `16px` (`gap-4`) en formularios y paneles divididos.
- **Radio de borde:** `12px` (`rounded-xl`) para tarjetas; `8px` (`rounded-lg`) para botones, inputs e ítems de navegación; `9999px` (`rounded-full`) para badges de estado.
- **Elevación:** Diseño plano basado en bordes `1px solid #E2E8F0`. Solo la tarjeta de `login` usa `shadow-sm`.

---

## 3. Estructura Base (App Shell Autenticado)

Todas las pantallas autenticadas (`metricas`, `datos`, `procesamiento`, `revision`, `exportar`, `mapa`, `ajustes`) comparten un layout de 2 columnas (`flex h-screen bg-slate-50`):

1. **Sidebar Izquierda (`w-60 shrink-0 bg-white border-r border-slate-200 flex flex-col`):**
   - **Cabecera (`p-5`):** Logo SVG geométrico (pin + cuadrícula en `#0F766E`) + wordmark `Geocoder` (`font-semibold text-slate-900`).
   - **Selector de país (`px-4 pb-4`):** Dropdown compacto `w-full rounded-lg border border-slate-200 px-3 py-2 text-sm` (ej. `🇪🇸 España ▾`).
   - **Navegación (`flex-1 px-3 space-y-6`):**
     - Grupo `FLUJO` (`text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3`):
       - `Métricas` (primera pantalla tras iniciar sesión)
       - `Datos`
       - `Procesamiento`
       - `Revisión`
       - `Exportar`
     - Grupo `HERRAMIENTAS`:
       - `Mapa`
       - `Ajustes`
     - **Estado activo:** `bg-teal-50 text-teal-700 font-medium` con borde o indicador izquierdo en `#0F766E`.
   - **Pie de sidebar (`p-4 border-t border-slate-200`):** Avatar circular con iniciales (`AG`) + `Ana García · Admin` y acción discreta de cerrar sesión.

2. **Área Principal (`flex-1 overflow-y-auto`):**
   - **PageHeader:** Título + subtítulo de 1 línea a la izquierda; **un solo botón primario sólido (`bg-teal-700 hover:bg-teal-800 text-white`)** a la derecha cuando corresponda.

---

## 4. Componentes Reutilizables Clave

- **`PrimaryButton`:** `bg-[#0F766E] hover:bg-[#115E59] text-white font-medium text-sm px-4 py-2.5 rounded-lg transition-colors`. Máximo **uno visible por pantalla**.
- **`SecondaryButton`:** `bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-sm px-4 py-2.5 rounded-lg`.
- **`Card`:** `bg-white border border-slate-200 rounded-xl p-6`.
- **`StatusBadge`:** `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium` con icono SVG obligatorio + texto.
- **`DataTable`:** Cabecera `text-xs font-medium text-slate-500 border-b border-slate-200`, filas `py-3.5 text-sm text-slate-700 border-b border-slate-100 last:border-0`.

---

## 5. Especificación por Pantalla

### 1. `home` — Página pública de bienvenida
- **Objetivo:** Explicar en 5 segundos qué hace la herramienta y llevar al inicio de sesión. Sin registro público.
- **Estructura:**
  - Barra superior (`h-16 bg-white border-b border-slate-200`): Logo `Geocoder` a la izquierda; botón `Iniciar sesión` (`#0F766E`) a la derecha.
  - Hero centrado con mucho aire (`py-20`):
    - Titular: *"Ubica tus locales en el mapa, sin complicaciones"*
    - Subtítulo: *"Sube tu listado desde Excel, encuentra las coordenadas exactas con OpenStreetMap, revisa los casos dudosos y exporta el archivo listo para usar."*
    - CTA único: `Iniciar sesión` + nota debajo: *"Acceso exclusivo para equipo autorizado. Las cuentas son creadas por un administrador."*
  - Sección **"Cómo funciona"** (`bg-slate-50 py-16`): Grid de 4 tarjetas blancas (`grid-cols-4 gap-6`):
    1. `1. Carga tus datos` — Sube un archivo Excel o CSV, o añade locales a mano.
    2. `2. Procesa` — Buscamos la ubicación de cada local automáticamente.
    3. `3. Revisa` — Confirma en el mapa los pocos casos que generen dudas.
    4. `4. Exporta` — Descarga tu Excel con latitud y longitud verificadas.
  - Footer mínimo: `Geocoder · Herramienta interna de geolocalización`.

### 2. `login` — Inicio de sesión
- **Objetivo:** Acceso directo sin distracciones.
- **Estructura:**
  - Fondo `#F8FAFC` con patrón de cuadrícula cartográfica muy sutil (`#E2E8F0` al 30% de opacidad).
  - Enlace superior izquierdo: `← Volver al inicio`.
  - Tarjeta central (`w-[400px] bg-white border border-slate-200 rounded-xl p-10 shadow-sm`):
    - Logo `Geocoder` centrado + título `Iniciar sesión` + subtítulo `Ingresa con tu cuenta corporativa`.
    - Campo `Correo electrónico` (`h-11 rounded-lg border-slate-300`).
    - Campo `Contraseña` con botón de mostrar/ocultar (`Eye` icon).
    - Botón único ancho completo (`#0F766E`): `Entrar`.
    - Nota al pie: *"¿No tienes acceso? Solicita una cuenta a tu administrador."*

### 3. `metricas` — Resumen general (Primera pantalla tras iniciar sesión)
- **Objetivo:** Dar visibilidad inmediata del estado global sin abrumar.
- **Estructura:**
  - Header: `Métricas` + CTA derecho `+ Cargar datos`.
  - **Fila 1 (`grid-cols-4 gap-4`):** 4 tarjetas KPI limpias:
    - `Registros cargados`: `2.480`
    - `% Ubicados`: `84,5%` con símbolo `✓`
    - `Pendientes de revisión`: `264` con símbolo `!`
    - `No encontrados`: `120` con símbolo `✕`
  - **Fila 2 (`grid-cols-12 gap-6`):**
    - Izquierda (`col-span-7`): **Distribución por estado** — Barra horizontal segmentada (`#059669`, `#D97706`, `#DC2626`) + leyenda vertical con símbolo, color, cantidad y porcentaje.
    - Derecha (`col-span-5`): **Errores recientes por código** — Tabla compacta de 3 filas con código en monospace (`OVP-502`, `NOM-429`, `DIR-404`), descripción clara en español y conteo.
  - **Fila 3:** **Resultado por grupo** — Tabla limpia con columnas: `Grupo`, `Registros`, `Ubicados`, `Pendientes`, `Estado` (`StatusBadge`).

### 4. `datos` — Carga de datos y grupos
- **Objetivo:** Permitir subir archivos, añadir locales a mano o descubrir una marca sin saturar la vista.
- **Estructura:**
  - Header: `Datos` + subtítulo descriptivo.
  - **Tarjeta superior con 3 pestañas (`Subir archivo` activo con subrayado `#0F766E`, `Ingreso manual`, `Descubrir locales de una marca`):**
    - En la pestaña activa: zona dropzone con borde discontinuo (`border-dashed border-slate-300`), texto *"Arrastra tu archivo Excel o CSV aquí"*, recomendación de columnas y **un solo botón primario** `Seleccionar archivo`.
    - Enlaces rápidos discretos debajo hacia las otras 2 pestañas.
  - **Tarjeta inferior (`Grupos cargados`):** Tabla con `Nombre del grupo`, `Origen`, `Locales`, `Fecha`, `Estado` (`StatusBadge`) y `Acción` (`Ver` / `Procesar`).

### 5. `procesamiento` — Progreso de geocodificación
- **Objetivo:** Mostrar avance en tiempo real de forma clara y tranquilizadora.
- **Estructura (para implementar en React + Tailwind 4):**
  - Header: `Procesamiento` + subtítulo *"Buscando coordenadas en OpenStreetMap para el grupo: Restaurantes Norte"*. Derecha: badge `◔ En curso` y botón secundario `Pausar proceso` (o botón primario `Iniciar procesamiento` si está en espera).
  - **Tarjeta de progreso principal (`Card`):**
    - Barra de progreso (`h-3 rounded-full bg-slate-200`, relleno `bg-[#0F766E]` al `68%`).
    - Fila de 4 métricas (`grid-cols-4 gap-6 pt-6`):
      1. `Progreso`: `762 / 1.120 (68%)`
      2. `Porcentaje de éxito`: `86,4%` (con `✓` verde)
      3. `Tiempo transcurrido`: `04:18` (monospace)
      4. `Tiempo restante est.`: `~02:01` (monospace)
  - **Tarjeta inferior (`Consultas recientes`):** Lista/tabla en vivo con 5–6 filas mostrando: símbolo de estado, nombre del local y dirección, resultado (`StatusBadge` con coordenadas en monospace o motivo) y latencia (`0,4s`).

### 6. `revision` — Revisión en mapa
- **Objetivo:** Resolver casos dudosos o no encontrados en 2 clics.
- **Estructura:**
  - Barra superior compacta: `Revisión` + pill de grupo (`Restaurantes Norte · 42 pendientes`) + botón primario único a la derecha: `✓ Confirmar ubicación`.
  - **Workspace dividido (`flex gap-4 h-[calc(100vh-120px)]`):**
    - **Columna izquierda (`w-[300px] shrink-0`):** `Cola de revisión` con filtro rápido (`Todos` / `Dudosos`) y lista de ítems con símbolo de estado (`!` o `✕`), nombre y dirección. El ítem activo usa fondo `#F0FDFA` y borde izquierdo `#0F766E`.
    - **Columna derecha (`flex-1 flex flex-col gap-4`):**
      - **Arriba (`flex-[3]`):** Mapa limpio estilo OpenStreetMap con controles `+`/`-` y pines numerados (`A` seleccionado en `#0F766E`, `B` alternativo en `#D97706`).
      - **Abajo (`flex-[2]`):** `Detalle y candidatos` dividido en 2 columnas: datos originales + coordenadas seleccionadas en monospace a la izquierda; tarjetas radio seleccionables de candidatos (`A`, `B`) con porcentaje de coincidencia a la derecha.

### 7. `exportar` — Exportación a Excel
- **Objetivo:** Configurar y descargar el archivo final en 3 pasos claros.
- **Estructura (para implementar en React + Tailwind 4):**
  - Header: `Exportar` + subtítulo *"Elige qué grupos, registros y columnas quieres incluir en tu archivo Excel"*. Derecha: botón primario único `Descargar Excel (.xlsx)`.
  - **3 tarjetas apiladas (`space-y-4`):**
    1. `1. Selecciona los grupos`: Lista de checkboxes con nombre de grupo, total de registros y `% ubicados`.
    2. `2. Filtra qué registros incluir`: Opciones con símbolo y conteo (`✓ Solo ubicados (1.700)`, `! Incluir dudosos (196)`, `✕ Incluir no encontrados (74)`).
    3. `3. Columnas a exportar`: Grid de checkboxes (`grid-cols-4 gap-3`) para `Nombre del local`, `Dirección original`, `Dirección normalizada`, `Latitud`, `Longitud`, `Estado`, `Nivel de confianza`, `Fecha de proceso`.
  - **Franja resumen inferior (`bg-slate-100 rounded-lg px-4 py-3 text-sm text-slate-700`):** *"Se exportarán 1.700 registros de 2 grupos en formato Excel (.xlsx)."*
