# Rediseño de la interfaz de Geocoder: instrucciones de implementación

Lee antes: `docs/design/DESIGN.md`, las imágenes `docs/design/*.jpg`, `ARCHITECTURE.md` y `README.md`.

## Objetivo
Cambiar por completo la UI: **minimalista y muy fácil de entender**, con una acción principal por pantalla. Añadir página de inicio pública, login sencillo y una pantalla de métricas. El nombre visible pasa a ser **Geocoder**.

## Reglas que mandan sobre los mockups
1. **No se pierde ninguna función existente** (aceptar/rechazar/elegir candidato/marcar punto/buscar de nuevo/historial, filtros, grupos, reintentos, cronómetro, exportación por grupo y bloques de columnas, mapa agrupado, ajustes, IA, descubrir marcas, códigos de error y su detalle). Lo que no quepa a la vista va en secciones plegables o pestañas.
2. **Los mockups son guía visual, no de datos.** No inventes funciones, campos, cifras ni códigos (`DIR-404`, «Registro catastral», latencias, usuarios de ejemplo). Todo sale del estado real. `procesamiento` y `exportar` no tienen imagen: sigue la sección 5 de DESIGN.md.
3. Respeta la arquitectura: `src/domain` es TypeScript puro; lo externo va en `infrastructure`/`providers`. Sin dependencias nuevas (`@supabase/supabase-js` ya está instalada; iconos en SVG propio; sin fuentes remotas).
4. Accesibilidad como hoy: símbolo además de color, etiquetas visibles, foco visible, teclado, sin desborde a 375 px.
5. Textos en español correcto, con tildes. Sin jerga.

## Login (Supabase Auth)
- Variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (ya en `.env.local`). Nunca otra clave.
- Pon la autenticación detrás de una interfaz propia (puerto) con implementación Supabase en `infrastructure`, para probarla con un doble. Los tests no salen a la red.
- Correo y contraseña. **Sin registro** ni recuperación de contraseña.
- El proyecto Supabase se comparte con otras apps: **tener cuenta no basta**. Tras iniciar sesión se consulta `geocoder.members` (cliente con `db: { schema: 'geocoder' }`; columnas `user_id`, `role` 'admin'|'user', `is_active`). Sin fila activa: se cierra la sesión y se explica que no tiene acceso.
- Errores con código, igual que los proveedores: `AUTH-CRED` (correo o contraseña), `AUTH-ACCESO` (no es miembro), `AUTH-RED` (sin conexión), `AUTH-CONFIG` (faltan variables o el schema `geocoder` no está expuesto: error PGRST106).
- Sin sesión solo se ven inicio y login. La sesión sobrevive a recargar. Cerrar sesión desde la barra lateral.
- Los errores de proveedores de un usuario con sesión se registran además en `geocoder.error_logs` (`reference`≤20, `provider`≤40, `message`≤500, `detail`≤2000, recortando). Si falla el registro, se ignora. No envíes datos de los registros (nombres ni direcciones).

## Métricas (primera pantalla tras entrar)
Función pura en `domain` con tests: registros cargados, % ubicados, pendientes de revisión, no encontrados, distribución por estado y resultado por grupo, a partir de los registros reales. Errores recientes agrupados por código a partir de los intentos fallidos guardados en los registros y del último fallo de búsqueda de la sesión. Con cero registros, un estado vacío que diga qué hacer.

## Cómo trabajar: con subagentes
1. Tú primero: tokens en `src/index.css`, primitivas en `components/ui`, layout y navegación.
2. Después lanza **subagentes** (herramienta task) en paralelo, cada uno con archivos que no se solapen:
   a) inicio + login + autenticación; b) métricas; c) Datos + Procesamiento; d) Revisión + Exportar + Mapa + Ajustes.
3. Tú al final: integra y ejecuta `npm run check` hasta que pase. Actualiza tests que dependan de textos cambiados sin debilitar lo que comprueban. Actualiza README.

## Prohibido
Hacer commit o push; tocar `supabase/`, `.env.local` o archivos fuera del repositorio; llamar a Supabase o a proveedores reales desde tests o scripts.

Termina con un resumen: qué cambiaste, qué quedó sin hacer y el resultado de `npm run check`.
