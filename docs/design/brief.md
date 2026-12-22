# Encargo de diseño: Geocoder (nombre actual en la interfaz: Geolocator)

Genera IMÁGENES (mockups) de cómo sugieres rediseñar por completo la interfaz de esta aplicación web. No escribas código.

## Qué hace
Herramienta interna para ubicar establecimientos comerciales (tiendas, restaurantes). Se cargan desde Excel/CSV o a mano, se geocodifican contra OpenStreetMap, se revisan los dudosos sobre un mapa y se exportan a Excel con coordenadas. Interfaz en español.

## Pantallas a diseñar (una imagen cada una, escritorio 1440x900)
1. home.png: página pública que presenta la herramienta (qué hace, los pasos, botón "Iniciar sesión"). Sin registro: las cuentas las crea un administrador.
2. login.png: inicio de sesión sencillo, correo y contraseña.
3. datos.png: carga de archivo, ingreso manual, descubrir locales de una marca, y lista de grupos cargados.
4. procesamiento.png: progreso de la geocodificación con porcentaje de éxito, tiempo y lista de consultas.
5. revision.png: cola de registros a la izquierda, mapa grande, detalle y candidatos abajo.
6. exportar.png: selección de grupos, registros y columnas.

## Estructura actual
Barra lateral: Datos, Procesamiento, Revisión, Exportar (flujo); Mapa, Ajustes (herramientas). Selector de país.

## Requisitos
Sistema visual coherente entre pantallas. Estados con símbolo además de color. Contraste accesible. Usa datos de ejemplo ficticios.

## Entrega
Guarda las 6 imágenes en el directorio actual y un archivo DESIGN.md con paleta (hex), tipografía, espaciado, componentes y notas por pantalla, suficiente para que otro agente lo implemente con React y Tailwind CSS 4.

## Requisitos añadidos (tienen prioridad)
- **Minimalista y fácil de entender**: mucho espacio en blanco, una sola acción principal por pantalla, pocos colores, lenguaje sencillo, sin jerga. Alguien que la abre por primera vez debe saber qué hacer.
- **Métricas**: añade una séptima pantalla, metricas.png, que sea la primera tras iniciar sesión. Muestra pocas cifras y claras: registros cargados, % ubicados, pendientes de revisión, no encontrados; distribución por estado; resultado por grupo; errores recientes por código (p. ej. OVP-502). Entrada "Métricas" en la barra lateral.
