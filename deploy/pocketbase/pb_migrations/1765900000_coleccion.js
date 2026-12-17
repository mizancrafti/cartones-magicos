/// <reference path="../pb_data/types.d.ts" />
// Colección (fase 1): ubicaciones y copias, con los nombres de docs/NORMAS.md (apartados 3 y 4).
// Cada usuario solo ve y cambia lo suyo. Lo que verá el grupo (quién tiene una carta) se añade en otra migración.

const SOLO_MIO = "@request.auth.id != '' && owner = @request.auth.id"
const CREAR_MIO = "@request.auth.id != '' && @request.body.owner = @request.auth.id"
const CAMBIAR_MIO = SOLO_MIO + " && (@request.body.owner:isset = false || @request.body.owner = @request.auth.id)"
const IDIOMAS = ["en", "es", "fr", "de", "it", "pt", "ja", "ko", "ru", "zhs", "zht", "ph"]

migrate((app) => {
  // Usuario: nombre que ven los demás
  const users = app.findCollectionByNameOrId("users")
  if (!users.fields.getByName("display_name")) {
    users.fields.add(new TextField({ name: "display_name", max: 40 }))
    app.save(users)
  }

  // Ubicación: carpeta, caja o cajón, bulk
  const locations = new Collection({
    type: "base",
    name: "locations",
    listRule: SOLO_MIO, viewRule: SOLO_MIO, createRule: CREAR_MIO, updateRule: CAMBIAR_MIO, deleteRule: SOLO_MIO,
    fields: [
      { name: "owner", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "kind", type: "select", values: ["binder", "box", "bulk"], maxSelect: 1, required: true },
      { name: "name", type: "text", required: true, max: 60 },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_locations_owner ON locations (owner)"],
  })
  app.save(locations)

  // Copia: una carta física
  const copies = new Collection({
    type: "base",
    name: "copies",
    listRule: SOLO_MIO, viewRule: SOLO_MIO, createRule: CREAR_MIO, updateRule: CAMBIAR_MIO, deleteRule: SOLO_MIO,
    fields: [
      { name: "owner", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "scryfall_id", type: "text", required: true, pattern: "^[0-9a-f-]{36}$" },
      { name: "oracle_id", type: "text", required: true, pattern: "^[0-9a-f-]{36}$" },
      { name: "lang", type: "select", values: IDIOMAS, maxSelect: 1, required: true },
      { name: "finish", type: "select", values: ["nonfoil", "foil", "etched"], maxSelect: 1, required: true },
      { name: "condition", type: "select", values: ["near_mint", "excellent", "good", "light_played", "played", "poor"], maxSelect: 1 },
      { name: "status", type: "select", values: ["trade", "private", "undecided"], maxSelect: 1, required: true },
      { name: "location_id", type: "relation", collectionId: locations.id, maxSelect: 1 },
      { name: "deck_id", type: "text", max: 40 },
      { name: "loaned_to", type: "relation", collectionId: users.id, maxSelect: 1 },
      // Solo para mostrar más rápido; nunca para buscar ni unir datos (NORMAS, apartado 2)
      { name: "name_en", type: "text", max: 200 },
      { name: "name_es", type: "text", max: 200 },
      { name: "added_at", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: [
      "CREATE INDEX idx_copies_owner ON copies (owner)",
      "CREATE INDEX idx_copies_oracle ON copies (oracle_id)",
      "CREATE INDEX idx_copies_added ON copies (owner, added_at)",
    ],
  })
  app.save(copies)
}, (app) => {
  for (const n of ["copies", "locations"]) {
    try { app.delete(app.findCollectionByNameOrId(n)) } catch (e) {}
  }
})
