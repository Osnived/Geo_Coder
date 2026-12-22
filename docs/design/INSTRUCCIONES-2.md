# Segunda tanda: búsqueda rápida y disponibilidad de los mapas gratuitos

Mismas reglas que `INSTRUCCIONES.md` (arquitectura, minimalismo, accesibilidad, sin dependencias, sin commit, tests sin red). Usa subagentes si los archivos no se solapan.

## 1. Búsqueda rápida (pantalla «Buscar», en la barra lateral bajo Métricas)
El usuario escribe **el nombre de una cadena o de un local** y elige el **país** (ciudad opcional). Pulsa «Buscar» y obtiene la respuesta ahí mismo, sin cargar archivos ni pasar por Procesamiento.

- Resultados en lista y mapa: nombre, dirección, ciudad, coordenadas (botón copiar) y fuente.
- Cadena: primero el descubrimiento por marca (Overpass), que da la lista completa. Si falla o no devuelve nada, buscar por nombre en Nominatim (`countrycodes`) y, si no, en Photon (filtrando por país), avisando de que **la lista puede estar incompleta**.
- Local concreto: los mismos buscadores por nombre, del más parecido al menos.
- La búsqueda es solo al enviar (nada de consultar mientras se escribe). Respeta el limitador, la caché y los códigos de error existentes.
- «Guardar como grupo» lleva los resultados elegidos al flujo normal, con atribución a OpenStreetMap.

## 2. Cuándo se puede volver a consultar
Panel «Estado de los mapas» (en Métricas y junto a cualquier error de límite): por cada servicio, disponible o en espera, con cuenta atrás y hora local.

- **Siempre visible, por servicio:** «Consultas hoy: 120 de 1.000 · te quedan 880», con barra, y el estimado de cuándo vuelve a estar disponible.
- Ese total es un **límite propio de la app**, no un cupo del proveedor, y así se rotula («límite de referencia de la app»). Valores por defecto, editables en Ajustes: Nominatim 1.000, Photon 1.000, Overpass 1.000 al día. Al llegar al límite se dejan de enviar peticiones a ese servicio hasta la medianoche local, y se muestra la hora y la cuenta atrás.
- El contador es de este navegador, persiste al recargar y cuenta cada petición real (no los aciertos de caché). Indica que el proveedor puede limitar antes, porque cuenta por red y no por esta app.
- En una carga masiva, avisa antes de empezar si los registros pendientes no caben en lo que queda hoy.
- Overpass: `https://overpass-api.de/api/status` es texto. «N slots available now» = disponible; «Slot available after: <ISO>, in N seconds.» = espera exacta. Un 502/504 significa servidor saturado, sin hora conocida.
- 429 con `Retry-After` legible: usa ese tiempo. Si el navegador no puede leerlo (CORS) o no viene, muestra una espera **estimada**, etiquetada como tal (60 s; duplicando hasta 15 min si se repite), y explica que un bloqueo por abuso puede durar más.
- Muestra además las consultas que esta app ha hecho hoy a cada servicio (contador local), rotulado así.
- Mientras un servicio esté en espera, no se le envían peticiones; se usa el respaldo si lo hay.
- El estado se consulta solo al abrir el panel o al pulsar «Comprobar», no en bucle.

## 3. Correcciones de la primera tanda
- El título de la pestaña del navegador sigue diciendo «Geolocator» (index.html y donde aparezca como nombre visible): debe ser «Geocoder». No cambies el nombre de la base IndexedDB ni del paquete.
