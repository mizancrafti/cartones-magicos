# Mi colección (parte de Miguel)

Fase 1. Es una sección de la web: se abre desde el santuario (`/#col`), con la página, el service worker y el manifest de `app/`. Aquí van solo sus archivos; lo común está en `app/comun/`. El `sw.js` de esta carpeta únicamente retira la versión antigua, que se servía en `/coleccion/`.

El **santuario** (`app/comun/santuario.*`, pasado del prototipo de `prototipos/`) tiene luces, partículas, sonidos (`app/sonidos/`) y las cinco secciones. *Mi colección* es la sección blanca; las demás, de momento, «Próximamente». El santuario es diseño común: entra en la app oficial cuando lo apruebe Marcos.

- **Mi colección empieza por «Mis sitios»:** tus carpetas, cajas y bulk (crear, cambiar el nombre y borrar; al borrar uno, sus cartas pasan a «Sin sitio»), más «Toda la colección». Al entrar en uno salen el pentágono, los tipos y sus cartas, y «Añadir cartas» las mete ahí. El pentágono busca cartas de **exactamente** esos colores (blanco + azul + verde: solo las que son de los tres a la vez); las tierras, por el maná que dan.
- **Sonido:** el navegador no deja sonar nada hasta el primer toque en la pantalla; en ese toque empieza. Al salir de la app se calla y al volver sigue. Los mp3 se guardan la primera vez.
- **Service worker (`sw.js`):** todo sale de lo guardado (iconos y sonidos incluidos), así que abre al momento. Al publicar, sube `VERSION`: al abrir la app con una versión nueva, se recarga sola en unos segundos.
- `coleccion.js`: entrar con la cuenta de PocketBase; ver la colección como una carpeta (colores blanco, azul, negro, rojo y verde; multicolor por número de colores; incoloras; tierras según el maná que dan; dentro, por tipo y coste); pestañas Carpeta, Bulk y Todo; pentágono de maná y tipos de carta para filtrar; añadir copias a mano; cambiar estado y ubicación de una copia; quitarla con «Deshacer»; pegar una lista (la exportación de Moxfield o ManaBox: cantidad, nombre, edición, número y *F* de foil; nombres en español o inglés) o importar el CSV de ManaBox (con su Scryfall ID, idioma, foil y conservación, repartiendo por precio entre carpeta, 1 € o más, y bulk).
- **Las listas y el CSV los importa el servidor:** el móvil solo sube el texto a la tabla `imports` y se puede cerrar la app. Cada minuto, `deploy/pocketbase/pb_hooks/importar.js` recoge las pendientes, busca las cartas en Scryfall (con sus límites) y crea todas las copias de una vez (todo o nada). La app enseña el progreso arriba de *Mi colección* y, al terminar, lo añadido y lo que no encontró, con «Corregirlas». Prueba: `deploy/pocketbase/pruebas/prueba_importar.py`.
- Datos: tablas `copies` y `locations` de PocketBase (`deploy/pocketbase/pb_migrations/`), con los nombres de `docs/NORMAS.md`.
- Scryfall: `sf()` respeta los límites de `CLAUDE.md`; los datos de cada impresión se guardan 24 h en el móvil.
- Estilo: el del prototipo «Santuario» (sección blanca).

## Meter muchas cartas y ordenarlas (23/12)

- **Pegar una lista o importar ManaBox ya no pregunta lo de una carta suelta.** Cada carta de la lista entra en el idioma en que se escribe su nombre (`lang: 'auto'` en `importar.js`), sin calidad y en **Por ordenar** (sin sitio). ManaBox respeta el idioma y la calidad de su archivo. En «Más opciones»: todas en un idioma, colección privada y el sitio.
- **Ordenar colección** (en Mis sitios, y «Ordenar ahora» al acabar una importación): al carpesano elegido, las que valen al menos el límite (1 € de entrada; la foil, por el precio de la foil) y, si se marca, las baratas muy jugadas (entre las 1.500 primeras de EDHREC, `edhrec_rank` de Scryfall); el resto, al bulk elegido. No toca la colección privada, las de un mazo ni las que no tienen precio. Antes de mover nada dice cuántas van a cada sitio. Prueba: `deploy/pocketbase/pruebas/prueba_pantalla_ordenar.mjs`.
- **Colección privada:** una sola, con las copias en estado `private`, estén donde estén.
- **Elegir varias cartas:** mantener pulsada una carta; luego tocar otras. Barra con Mover a…, Privada, Para cambio y Quitar.

