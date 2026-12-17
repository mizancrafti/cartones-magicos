# Mi colección (parte de Miguel)

Fase 1. Página propia dentro de `app/`, con su service worker y su manifest (alcance `/coleccion/`), para no tocar *Mis mazos*.

- `coleccion.js`: entrar con la cuenta de PocketBase, ver la colección agrupada por carta, añadir copias a mano (nombre en español o inglés, edición, idioma, acabado, estado, ubicación y cantidad) y quitarlas.
- Datos: tablas `copies` y `locations` de PocketBase (`deploy/pocketbase/pb_migrations/`), con los nombres de `docs/NORMAS.md`.
- Scryfall: `sf()` respeta los límites de `CLAUDE.md`; los datos de cada impresión se guardan 24 h en el móvil.
- Estilo: el del prototipo «Santuario» (sección blanca).
