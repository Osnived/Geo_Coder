# Geocoder

Aplicación web para ubicar establecimientos comerciales en OpenStreetMap, revisar los casos dudosos sobre un mapa y exportar los resultados a Excel.

La interfaz está diseñada para ser minimalista y fácil de entender: una acción principal por pantalla, mucho espacio en blanco y estados que combinan **símbolo + color + texto**.

---

## Requisitos

- Node.js 20 o superior (probado con 24.16).
- Un navegador moderno.
- Conexión a internet para consultar los geocodificadores.
- Una cuenta del proyecto Supabase compartido con acceso activo a Geocoder.

## Configuración

Copia `.env.example` a `.env.local` y completa las dos variables públicas del proyecto Supabase:

```bash
VITE_SUPABASE_URL=...
VITE_SUPABASE_PUBLISHABLE_KEY=...
```

Son las únicas variables que usa la aplicación. Nunca se debe usar una clave `service_role` en el frontend.

El proyecto Supabase es compartido con otras aplicaciones. Tener una cuenta no basta: el acceso se comprueba contra la tabla `geocoder.members` (`user_id`, `role` y `is_active`). Las cuentas y los permisos se crean y administran desde el servidor; la aplicación no permite registro ni recuperación de contraseña.

## Puesta en marcha

```bash
npm install
```

```bash
npm run dev
```

Abre `http://localhost:5173`.

## Scripts

| Script               | Qué hace                                            |
| -------------------- | --------------------------------------------------- |
| `npm run dev`        | Servidor de desarrollo con recarga en caliente      |
| `npm run build`      | Compilación de producción en `dist/`                |
| `npm run preview`    | Sirve `dist/` para revisar la compilación           |
| `npm test`           | Tests con Vitest                                    |
| `npm run test:watch` | Tests en modo watch                                 |
| `npm run lint`       | ESLint                                              |
| `npm run typecheck`  | TypeScript sin emitir                               |
| `npm run check`      | lint + typecheck + tests + build                    |
| `npm run template`   | Regenera la plantilla de carga en `public/samples/` |

## Cómo se usa

Sin sesión solo se ven la **página de inicio** y el **inicio de sesión**. Al entrar, la primera pantalla es **Métricas**.

La barra lateral sigue el flujo real del trabajo:

```text
Flujo         Métricas · Buscar · Datos · Procesamiento · Revisión · Exportar
Herramientas  Mapa · Ajustes
```

Cada entrada lleva el recuento de lo que queda por hacer en esa etapa. El selector de país está arriba en la barra lateral y el cierre de sesión en su pie. En pantallas estrechas la barra se pliega detrás de un botón.

### Inicio y sesión

- Página pública con la explicación de la herramienta y un único botón **Iniciar sesión**.
- Inicio de sesión con correo y contraseña. No hay registro público.
- Tras iniciar sesión con correo y contraseña se muestra a pantalla completa el globo orbital durante un ciclo (unos 1,5 s); se puede saltar con clic, Escape o Enter y con `prefers-reduced-motion` se entra directo. Los datos se cargan por debajo. Al recargar con la sesión guardada se ve el esqueleto de siempre, sin repetir la animación.
- Al terminar la animación aparece arriba a la derecha, una vez por inicio de sesión, el aviso «¡Bienvenido a Geocoder!» con el correo del usuario. Se cierra solo a los 5 s (en pausa mientras el ratón o el foco estén encima) o con **Cerrar**.
- Si la cuenta no tiene una fila activa en `geocoder.members`, se cierra la sesión y se explica que no tiene acceso.
- La sesión sobrevive a recargar la página.
- Códigos de error de autenticación:

| Código        | Qué significa                                                              |
| ------------- | -------------------------------------------------------------------------- |
| `AUTH-CRED`   | Correo o contraseña incorrectos                                            |
| `AUTH-ACCESO` | La cuenta no es miembro activo de Geocoder                                 |
| `AUTH-RED`    | No se pudo conectar con el servicio de autenticación                       |
| `AUTH-CONFIG` | Faltan variables de entorno o el schema `geocoder` no está expuesto (`PGRST106`) |

### Tema claro y oscuro

El selector **Tema** tiene tres opciones: **Claro**, **Oscuro** y **Sistema**. Por defecto sigue **Sistema**, que sigue en vivo la preferencia `prefers-color-scheme` del navegador. La elección se guarda en `localStorage` (`geocoder.theme`).

Está en la barra lateral, junto al usuario, y también en la página de inicio y en el inicio de sesión. Un script en `<head>` aplica el tema antes del primer pintado para evitar destellos; el globo, el nombre «Geocoder», el esqueleto de carga y el mapa de OpenStreetMap también respetan el tema oscuro. El mapa atenúa las teselas con un filtro y mantiene legibles las chinchetas, los controles y la atribución.

La paleta se define con los tokens de `src/index.css` (el tema oscuro los redefine bajo `html.dark`) y usa `color-scheme` para que selectores, casillas y barras de desplazamiento nativas sigan el tema. Los bordes de tarjetas, tablas y separadores se mantienen visibles en ambos temas, y el texto cumple un contraste mínimo de 4,5:1.

### Métricas

Primera pantalla tras iniciar sesión. Se calcula a partir de los registros reales:

- registros cargados, **confirmados** (% de `FOUND` + `MANUALLY_VERIFIED`), **con coordenadas** (% con resultado, aunque falte revisarlo), **dudosos por revisar** (`LOW_CONFIDENCE` + `NEEDS_REVIEW`) y no encontrados;
- distribución por estado;
- resultado por grupo, con confirmados y con coordenadas por separado;
- errores recientes agrupados por código, a partir de los intentos fallidos guardados en los registros y del último fallo de búsqueda de la sesión.

Los conceptos **confirmados** y **con coordenadas** son distintos: un resultado dudoso puede tener coordenadas sin estar confirmado. En Revisión y en la barra lateral, el recuento «por decidir» incluye también los no encontrados y los que dieron error.

Con cero registros se muestra un estado vacío que indica el primer paso: cargar datos.

Incluye siempre el panel **Estado de los mapas**, con la disponibilidad y el consumo diario de Nominatim, Photon y Overpass. Para cada servicio muestra `Consultas hoy: N de M · te quedan R`, una barra, el contador local de este navegador y cuándo vuelve a estar disponible (hora local y cuenta atrás si está en espera). El límite diario es un **límite de referencia de la app**, no un cupo del proveedor: el proveedor puede limitar antes porque cuenta por red y no por esta app.

- Por defecto: 1.000 consultas al día por servicio. Se pueden cambiar en **Ajustes**.
- El contador persiste en este navegador y solo cuenta peticiones reales: los aciertos de caché no gastan cupo.
- Al agotar el límite diario, la app deja de enviar peticiones a ese servicio hasta la medianoche local.
- Un `429` con `Retry-After` legible usa ese tiempo exacto; si no viene o CORS lo oculta, se muestra una espera **estimada** (60 s, duplicando hasta 15 min si se repite) y se avisa de que un bloqueo por abuso puede durar más.
- La comprobación del estado de Overpass (`https://overpass-api.de/api/status`) solo se hace al abrir el panel o al pulsar **Comprobar**, nunca en bucle. Un `502`/`504` deja Overpass como **saturado, sin hora conocida**.
- Mientras un servicio está en espera no se le envían peticiones y se usa el respaldo si está configurado. En **Procesamiento** se avisa antes de empezar si los registros pendientes no caben en lo que queda hoy de Nominatim.

### Buscar (búsqueda rápida)

Pantalla para buscar una **cadena** o un **local concreto** sin cargar archivos ni pasar por Procesamiento. Se elige país (obligatorio), ciudad opcional y se pulsa **Buscar**; no se consulta nada mientras se escribe.

- **Cadena**: primero se buscan todos los locales de la marca en Overpass. Si Overpass falla o no devuelve resultados, se busca por nombre en Nominatim acotado al país (`countrycodes`) y, si tampoco, en Photon filtrando por país. En esos casos se avisa de que **la lista puede estar incompleta**.
- **Local concreto**: Nominatim por nombre y, como respaldo, Photon; los resultados se ordenan del más parecido al menos.
- Los resultados se ven en lista y en mapa, con nombre, dirección, ciudad, coordenadas en monoespaciada (con botón **Copiar**) y fuente (`Overpass`, `Nominatim` o `Photon`, sobre OpenStreetMap).
- Con los resultados seleccionados, **Guardar como grupo** los incorpora al flujo normal (Datos, Métricas, Mapa, Revisión y Exportar) como registros de OpenStreetMap, con su atribución ODbL.
- Respeta el limitador, la caché, los límites diarios de referencia y los códigos de error existentes.

### Datos

Todo el ingreso de información ocurre aquí, sin cambiar de pantalla. Tres pestañas eligen el método:

- **Subir archivo** — `.xlsx`, `.xlsm`, `.csv` o `.tsv`. Elige la hoja, confirma cuál fila trae los encabezados, revisa la vista previa y corrige el mapeo de columnas. La detección automática es siempre una sugerencia.

  ¿No sabes cómo estructurar el archivo? El botón **Descargar plantilla (.xlsx)** —siempre visible antes y después de elegir archivo— genera un `.xlsx` con los encabezados que la aplicación reconoce sola, tres filas de ejemplo y una hoja de instrucciones. También está en [`public/samples/plantilla-geocoder.xlsx`](public/samples/plantilla-geocoder.xlsx).

  **Si al archivo le falta el cliente o el tipo de establecimiento**, el paso de mapeo deja escribirlo una vez para toda la carga. Solo rellena los huecos —nunca pisa el valor que sí trae una fila— y las columnas originales del archivo no se tocan. El cliente pesa un 20 % en la puntuación de la búsqueda.

- **Ingreso manual** — registros a mano, que producen exactamente el mismo modelo que los importados.

  **Ciudad y departamento se autocompletan**, acotados al país que tengas fijado. Escribe `barran` con Colombia y te ofrece Barranquilla (Atlántico), Barrancas (La Guajira), Barranca de Upía (Meta)… Al elegir una ciudad **se rellena su departamento**. Siguen siendo campos de texto normales: si no hay internet, se avisa y se escribe a mano.

  El código postal no se sugiere: una ciudad tiene cientos de códigos postales. Se rellena solo al geocodificar una dirección concreta.

- **Descubrir locales de una marca** — busca locales de una marca en OpenStreetMap mediante Overpass, completa direcciones con geocodificación inversa y permite guardarlos como un grupo nuevo.

Debajo están los **grupos cargados** y la **configuración de geocodificación** plegable.

#### Grupos

Todo registro pertenece a un **grupo**, que dice de dónde salió:

| Origen                                     | Grupo                                                 |
| ------------------------------------------ | ----------------------------------------------------- |
| `clientes_barranquilla.xlsx` con 500 filas | `clientes_barranquilla.xlsx` · 500 registros          |
| Después, `clientes_cartagena.xlsx` con 320 | `clientes_cartagena.xlsx` · 320 registros, **aparte** |
| Una tanda de 20 escritos a mano            | `Manual — 31/08/2026 08:45` · 20 registros            |

Cada archivo que cargas forma su propio grupo, incluso si es el mismo archivo dos veces. Los registros escritos a mano seguidos van al mismo grupo; **Cerrar grupo** termina la tanda para que la siguiente forme otro.

Cada grupo muestra su origen, nombre, cantidad, fecha y estado. **Ver** abre la tabla completa ya filtrada por ese grupo y **Borrar grupo** elimina el grupo con todos sus registros.

#### Configuración de geocodificación

| Ajuste                     | Por defecto | Para qué                                        |
| -------------------------- | ----------- | ----------------------------------------------- |
| Porcentaje mínimo de éxito | 40 %        | Por debajo de esto se reintenta automáticamente |
| Máximo de reintentos       | 3           | Vueltas extra, después de la pasada inicial     |

Acepta valores de 0 a 100 y de 0 a 10 reintentos, con validación. Se guarda y sobrevive a recargar la página.

### Procesamiento

Muestra el avance en tiempo real y el plan de consultas:

- barra de progreso, porcentaje de éxito con el mínimo configurado, tiempo transcurrido, tiempo restante estimado, ritmo e historial de vueltas; el ritmo solo se muestra cuando la vuelta lleva al menos 2 s, para no inventar cifras con vueltas resueltas desde la caché;
- registro en curso con su propio contador;
- consultas recientes con nombre, dirección, estado y coordenadas reales;
- botón para iniciar, detener o reintentar, usar Photon como respaldo, ver la caché y vaciarla.

Cuando termina la pasada inicial de **todos** los registros, se mide el porcentaje de éxito. Si queda por debajo del mínimo, se reintentan solo los que no obtuvieron resultado y se vuelve a medir. Un registro que ya obtuvo candidato no se vuelve a pedir: la consulta sería idéntica y el proveedor devolvería lo mismo. Esos casos se resuelven en Revisión.

### Revisión

El mapa es el área de trabajo principal:

```text
┌───────────────────────────────────────────────────────────┐
│ Revisión   Grupo · N por decidir          [✓ Aceptar]      │
├──────────────┬────────────────────────────────────────────┤
│ Cola de      │                                            │
│ revisión     │                  MAPA                      │
│              ├────────────────────────────────────────────┤
│              │ Detalle y candidatos                       │
└──────────────┴────────────────────────────────────────────┘
```

A la izquierda, la cola con filtros rápidos (**Todos** / **Por decidir**) y el resto de filtros en una sección plegable, agrupada por origen con cabecera pegajosa por grupo.

Puedes **aceptar**, **rechazar**, **elegir otro candidato**, **marcar el punto a mano** o **volver a buscar**. Tocar una ficha de candidato lo enseña en el mapa sin cambiar nada: el mapa vuela hasta él y la chincheta se resalta. El registro solo cambia al pulsar **Usar este**. El detalle muestra el resultado con sus componentes geográficos, candidatos, datos originales e historial.

### Exportar

Elige **qué grupos** exportar —todos, uno o varios—, qué registros (todos, solo los que tienen coordenadas, solo los verificados) y qué bloques de columnas incluir.

El `.xlsx` **conserva todas las columnas del archivo original** y añade la información geográfica en columnas separadas, con nombres que se entienden:

| Estado/Departamento | Municipio/Ciudad | Código ZIP | Dirección encontrada | Coordenadas           | Latitud | Longitud |
| ------------------- | ---------------- | ---------- | -------------------- | --------------------- | ------: | -------: |
| Atlántico           | Barranquilla     | 080001     | Calle 72 # 50-20     | -74.801200, 10.987800 | 10.9878 | -74.8012 |

La columna `Coordenadas` va siempre en **longitud, latitud**, la misma convención en toda la aplicación. Latitud y longitud van además como números independientes. El código postal se escribe como texto para no perder el cero de delante.

Después se añaden el resultado (estado, confianza, proveedor, consulta usada, verificación manual), el grupo de procedencia con su tipo y fecha, y la trazabilidad interna.

### Mapa

Todos los registros con coordenadas en un solo mapa, junto a la lista y los filtros.

Con muchos puntos las chinchetas se amontonan, así que **se agrupan por cercanía** mostrando cuántos esconde cada globo. Pinchar un grupo lo abre. Se activa solo a partir de 25 puntos y hay un interruptor **Agrupar** para forzarlo o quitarlo. El punto seleccionado nunca se esconde dentro de un grupo.

- **Tocas una tarjeta de la lista** y el mapa vuela a ese punto con zoom cercano.
- **Pinchas un marcador** y se resalta su fila, pero el mapa no se mueve.
- **Ver todos** vuelve a encuadrar el conjunto completo.

### La tabla de registros

Se llega desde **Ver** en una tarjeta de grupo. Tabla unificada con filtros por texto, grupo, origen y estado; edición en línea, duplicado y borrado. Cada registro muestra sus problemas de validación sin que nada se descarte, y guarda su fecha de creación y de última modificación.

Tiene **la barra horizontal arriba** además de abajo, sincronizadas, y cabecera fija.

### Ajustes

Reúne el país por defecto y la opción **Exigir país**, la configuración de reintentos, los **límites diarios de referencia de la app** (Nominatim, Photon y Overpass; 1.000 por defecto) y el **asistente de IA opcional** (apagado por defecto). También muestra el panel de estado de los mapas.

El asistente se conecta a un modelo que corre **en tu máquina** (Ollama, LM Studio o similar) mediante su API compatible con OpenAI. Solo actúa en dos sitios, y en ambos después de que las reglas deterministas se hayan rendido:

- Interpretar columnas que la detección automática no reconoció.
- Proponer búsquedas alternativas para un registro que no se encontró.

No se usa ningún servicio de pago ni hace falta clave: una clave de API en el navegador quedaría a la vista de cualquiera. Para un modelo alojado, apunta el endpoint a un proxy propio que guarde la clave en el servidor.

## Sobre la precisión

La aplicación prefiere pedirte que revises antes que darte unas coordenadas equivocadas.

Un caso real que ilustra por qué: buscar `Toks, Ciudad de Mexico` devuelve _algún_ Toks de la cadena con todas las señales coincidiendo al 100%, porque nada en el registro distingue una sucursal de otra. En vez de aceptarlo, la confianza se limita al 75% y el registro entra en la cola de revisión con el motivo escrito.

Las dos situaciones que fuerzan revisión:

- La consulta no incluyó dirección ni código postal.
- Dos candidatos quedaron prácticamente empatados.

**Cuanto mejor sea la dirección en tu Excel, más registros se resolverán solos.** Sin dirección, espera revisar a mano.

## Proveedores y límites

| Proveedor                 | Papel              | Límite                                                 |
| ------------------------- | ------------------ | ------------------------------------------------------ |
| Nominatim (OpenStreetMap) | Principal          | **1 consulta por segundo**, impuesto por la aplicación |
| Photon                    | Respaldo, opcional | Se activa en la sección Procesamiento                  |
| Overpass (OpenStreetMap)  | Descubrir marcas   | Búsqueda por marca y estado puntual del servicio       |

Además, la app aplica su propio **límite diario de referencia** por servicio (1.000 consultas al día por defecto, editable en Ajustes). No es un cupo del proveedor: cuenta las peticiones reales de este navegador y se reinicia a la medianoche local.

Un grupo de N registros tarda del orden de N a 4N segundos, porque cada registro puede necesitar varias estrategias. Las consultas repetidas salen de la caché y no cuestan nada.

No se promete una tasa de acierto del 100%. Depende de la calidad de tus datos y de lo que exista en OpenStreetMap.

## Códigos de error

Cuando falla un proveedor, el mensaje termina con un código como `OVP-504`.

| Prefijo | Servicio                             |
| ------- | ------------------------------------ |
| `OVP`   | Overpass (descubrir locales)         |
| `NOM`   | Nominatim (geocodificación)          |
| `NOMR`  | Nominatim (completar direcciones)    |
| `PHO`   | Photon (respaldo de geocodificación) |
| `PHOL`  | Photon (sugerencias de ciudad)       |

| Sufijo          | Qué pasó                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------ |
| `429`           | Demasiadas peticiones (se muestra espera exacta o estimada según `Retry-After`)            |
| `403` u otro nº | El servidor respondió con ese estado HTTP                                                  |
| `TIMEOUT`       | No respondió a tiempo                                                                      |
| `RED`           | El navegador no pudo leer ninguna respuesta: sin conexión, bloqueador, red o rechazo CORS |
| `RESP`          | Respondió algo que no se pudo leer                                                         |

La búsqueda de locales se intenta hasta tres veces, alternando entre `overpass-api.de` y `overpass.private.coffee`, y un resultado correcto se guarda durante un día. Si Overpass responde `502`/`504` se marca como saturado sin hora conocida hasta que se compruebe su estado. Un `429` deja el servicio en espera: si trae `Retry-After` legible se usa ese tiempo; si no, la espera estimada empieza en 60 s y se duplica hasta 15 min si se repite, avisando de que un bloqueo por abuso puede durar más.

Con sesión iniciada, los errores de proveedores se registran además en `geocoder.error_logs` (`reference`, `provider`, `message`, `detail`) recortados a la longitud admitida por la tabla. Si el registro falla, se ignora. Nunca se envían nombres ni direcciones de los registros.

## Formatos de Excel

Se admiten `.xlsx` y `.xlsm`. **El formato antiguo `.xls` (Excel 97-2003) no se admite**: ábrelo en Excel y guárdalo como `.xlsx`. La aplicación lo detecta y te lo dice.

Para CSV se detecta automáticamente el separador (`,`, `;`, tabulador o `|`) y se recupera la codificación Windows-1252 que usa Excel en español.

## Privacidad

Los archivos se leen y procesan en tu navegador; no se suben a ningún sitio. Lo que sale a internet son la autenticación contra Supabase, el registro de errores técnicos de proveedores (sin datos de los registros), las **consultas de texto** a Nominatim, Photon y Overpass (nombre, dirección, ciudad y país) y la comprobación puntual del estado de Overpass. El contador diario y las esperas se guardan solo en este navegador (`localStorage`). Nada más.

Hay un archivo de prueba en [`public/samples/ejemplo-tiendas.xlsx`](public/samples/ejemplo-tiendas.xlsx) con casos incómodos a propósito: título suelto antes de los encabezados, columna duplicada, columna irrelevante, fila en blanco, registro casi vacío y acentos.

## Documentación

- [ARCHITECTURE.md](ARCHITECTURE.md) — estructura del código y decisiones tomadas.
- [PROJECT_STATUS.md](PROJECT_STATUS.md) — qué está hecho, qué se verificó y qué queda abierto.
- [docs/design/DESIGN.md](docs/design/DESIGN.md) — sistema visual y especificación de pantallas.
