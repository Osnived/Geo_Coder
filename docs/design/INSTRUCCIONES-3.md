# Tercera tanda: correcciones halladas probando en el navegador

Mismas reglas que `INSTRUCCIONES.md`. Cada corrección con su test.

1. **Porcentajes contradictorios (importante).** Con los mismos 5 registros, Métricas dice «% Ubicados 20 %» y Revisión y Exportar dicen 60 %. Hay dos conceptos y deben llamarse distinto en toda la app, incluidos grupos, tablas y distribución:
   - **Confirmados**: estado Encontrado o Verificado manualmente (la regla de éxito de Procesamiento, que no cambia).
   - **Con coordenadas**: cualquier registro que tenga coordenadas, aunque falte revisarlo.
   No uses «ubicados» ni «geocodificados» para ninguno de los dos. Métricas muestra ambas cifras. Comprueba también que Métricas, barra lateral y Revisión no den cifras de «pendientes de revisión» distintas (se vio 2 en Métricas y 4 en Revisión y barra lateral): si cuentan cosas distintas, rotúlalo; si no, unifícalo.
2. Procesamiento muestra «Ritmo: 12000 registros/min» y «0:00» cuando una vuelta sale de la caché. Si la vuelta dura demasiado poco para medir (menos de 2 s), no muestres ritmo.
3. En Datos, los pasos del archivo empiezan en «2.» y la ayuda de «Hoja» aparece dos veces.
4. El subtítulo de Procesamiento dice «para registros»: redáctalo bien (con y sin grupo).
5. **Descargar plantilla** pasa casi inadvertido. Debe verse claramente como una descarga: botón secundario con borde y color de acento, icono de descarga y el texto «Descargar plantilla (.xlsx)», visible antes y después de elegir archivo. La acción principal de la pantalla sigue siendo «Seleccionar archivo».
6. **Descubrir locales de una marca:** los campos «Marca», «País» y el botón están descuadrados (la ayuda de «Marca» empuja su caja a otra altura). Etiquetas, cajas y botón deben quedar en la misma línea y con la misma altura; la ayuda va debajo sin mover nada. Revisa a 375 px y en el resto de formularios que usen el mismo patrón, incluida la pantalla «Buscar».
