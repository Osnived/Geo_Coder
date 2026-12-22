# Quinta tanda: bienvenida y animación tras el login

Mismas reglas que `INSTRUCCIONES.md`.

1. **Animación tras iniciar sesión.** Al entrar con correo y contraseña (no al recargar con sesión guardada) se muestra a pantalla completa el globo orbital de `src/features/loading`, el ciclo completo una vez (unos 2,5 s), y después la app. Se puede saltar con clic, Escape o Enter. Con `prefers-reduced-motion` no se retiene: se entra directo. Los datos se cargan por debajo mientras tanto. Al recargar sigue el esqueleto de siempre.
2. **Mensaje de bienvenida** arriba a la derecha, una vez por inicio de sesión, al terminar la animación: «¡Bienvenido a Geocoder!» y debajo el nombre o correo del usuario. No es un modal: no oscurece, no roba el foco, no bloquea clics fuera de su caja y **no tapa el botón principal de la cabecera** (colócalo sobre el margen o desplázalo lo necesario). Se cierra solo a los 5 s (se pausa con el ratón o el foco encima) y con un botón «Cerrar». `role="status"`. En móvil, sin desbordar a 375 px.
3. El botón «Descargar plantilla (.xlsx)» sigue viéndose gris: borde y texto en color de acento y fondo de tinte suave.
4. En «Grupos cargados», a unos 1150 px de ancho la columna de acciones se corta («Ver registros» partido). Debe verse entera sin partir palabras, también a 375 px.

Tests con temporizadores falsos para 1 y 2. `npm run check` en verde.
