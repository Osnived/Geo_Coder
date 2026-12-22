# Sexta tanda: modo oscuro

Mismas reglas que `INSTRUCCIONES.md`.

1. **Tema claro y oscuro** redefiniendo los tokens de `src/index.css` (selector `html.dark`), sin sembrar `dark:` por los componentes salvo donde un color esté fijo (`bg-white/60`, SVG de la marca, mapa del mundo, pantallas de carga).
2. **Selector** con tres opciones: Claro, Oscuro y Sistema (por defecto Sistema, sigue `prefers-color-scheme` en vivo). Va en la barra lateral, junto al usuario, y también accesible en la página de inicio y el login. La elección se guarda en `localStorage` (`geocoder.theme`).
3. **Sin destello:** el script del `<head>` de `index.html` aplica la clase antes del primer pintado; el globo, el nombre «Geocoder» y el esqueleto (`app-skeleton.html` y su CSS) respetan el tema.
4. **Contraste:** texto 4,5:1 como mínimo; bordes de tarjetas, tablas y separadores claramente visibles en ambos temas (el usuario se quejó de que en claro no se distinguían: no los suavices). Comprueba también texto blanco sobre `accent` en oscuro.
5. **Mapa (Leaflet):** legible en oscuro (atenuar las teselas con un filtro CSS; marcadores y atribución legibles).
6. `color-scheme` correcto para que selects, casillas y barras de desplazamiento nativos sigan el tema.

No toques el `relative` de `<main>` en `AppShell.tsx`. Tests nuevos para el selector y la persistencia. `npm run check` en verde. Sin commit.
