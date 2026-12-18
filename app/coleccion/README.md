# Mi colección (parte de Miguel)

Fase 1. Página propia dentro de `app/`, con su service worker y su manifest (alcance `/coleccion/`), para no tocar *Mis mazos*.

La portada es el **santuario** (`santuario.js` y `santuario.css`, pasados del prototipo de `prototipos/`): luces, partículas, sonidos (`sonidos/`) y las cinco secciones. *Mi colección* es la sección blanca; *Mis mazos* lleva a la app de Marcos (`/index.html`); *Mis listas*, *Partidas* y *Grupo*, de momento, «Próximamente». El santuario es diseño común: entra en la app oficial cuando lo apruebe Marcos.

- `coleccion.js`: entrar con la cuenta de PocketBase; ver la colección como una carpeta (colores blanco, azul, negro, rojo y verde; multicolor por número de colores; incoloras; tierras según el maná que dan; dentro, por tipo y coste); pestañas Carpeta, Bulk y Todo; pentágono de maná y tipos de carta para filtrar; añadir copias a mano; cambiar estado y ubicación de una copia; quitarla con «Deshacer»; pegar una lista (la exportación de Moxfield o ManaBox: cantidad, nombre, edición, número y *F* de foil; nombres en español o inglés) o importar el CSV de ManaBox (con su Scryfall ID, idioma, foil y conservación, repartiendo por precio entre carpeta, 1 € o más, y bulk).
- **Las listas y el CSV los importa el servidor:** el móvil solo sube el texto a la tabla `imports` y se puede cerrar la app. Cada minuto, `deploy/pocketbase/pb_hooks/importar.js` recoge las pendientes, busca las cartas en Scryfall (con sus límites) y crea todas las copias de una vez (todo o nada). La app enseña el progreso arriba de *Mi colección* y, al terminar, lo añadido y lo que no encontró, con «Corregirlas». Prueba: `deploy/pocketbase/pruebas/prueba_importar.py`.
- Datos: tablas `copies` y `locations` de PocketBase (`deploy/pocketbase/pb_migrations/`), con los nombres de `docs/NORMAS.md`.
- Scryfall: `sf()` respeta los límites de `CLAUDE.md`; los datos de cada impresión se guardan 24 h en el móvil.
- Estilo: el del prototipo «Santuario» (sección blanca).
