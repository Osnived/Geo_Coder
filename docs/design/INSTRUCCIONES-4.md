# Cuarta tanda: carga sin pantalla en blanco, animación y favicon

Mismas reglas que `INSTRUCCIONES.md`, con una excepción: se permiten `motion` (dependencia) y `world-atlas` y `topojson-client` (solo desarrollo), ya instaladas.

## 1. Nunca una pantalla en blanco
- `index.html` debe pintar una pantalla de carga **antes de que llegue el JavaScript**: SVG y CSS en línea dentro de `#root`, sin peticiones externas.
- React la continúa sin salto visual (mismo tamaño y posición) mientras recupera la sesión.

## 2. Animación
- Mapa del mundo en el que cae un punto que marca la posición, con una onda suave alrededor. **El punto es el pin del logo actual** (`components/ui/icons.tsx`): al final se integra con el logo y el nombre «Geocoder».
- Contornos: script en `scripts/` que genera una sola vez, desde `world-atlas` (land-110m), un SVG ligero y lo guarda en el repo. La app no importa `world-atlas`.
- En React, animar con `motion` (`motion/react`, importando con `LazyMotion` para no inflar el bundle). La versión de `index.html` usa CSS.
- Respeta `prefers-reduced-motion`: sin movimiento, imagen final fija.
- No alargues la carga para lucir la animación: en cuanto la app está lista, se muestra.

## 3. Esqueleto si tarda
- Si a los 800 ms la app sigue sin estar lista (sesión, datos o una vista diferida como Revisión o Mapa), muestra un **esqueleto de la aplicación**: barra lateral, encabezado y tarjetas con la forma real de la pantalla. Sin sesión guardada no se muestra el esqueleto privado.
- `role="status"` con texto para lectores de pantalla. Si pasan 15 s, mensaje claro y botón «Reintentar».
- Sustituye los textos sueltos «Cargando sesión...» y «Cargando mapa...».

## 4. Favicon
- `public/favicon.svg` con el mismo logo de la app (color `#0F766E`, legible a 16 px y en tema oscuro), más un PNG de 180 px para `apple-touch-icon` si puedes generarlo sin dependencias nuevas. Enlazados en `index.html`.

## Verificación
Tests del estado de carga (esqueleto a los 800 ms, aviso a los 15 s con temporizadores falsos) y `npm run check` en verde.
