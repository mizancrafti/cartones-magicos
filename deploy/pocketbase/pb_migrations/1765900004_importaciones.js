/// <reference path="../pb_data/types.d.ts" />
// Importaciones hechas en el servidor: el móvil sube la lista o el CSV de ManaBox y se puede cerrar la app.
// La tarea de pb_hooks/importar.pb.js las recoge cada minuto, busca las cartas en Scryfall y crea las copias.
//
// El usuario solo crea (siempre «pending») y ve o borra las suyas; el estado y el resultado los escribe el servidor.

const SOLO_MIO = "@request.auth.id != '' && owner = @request.auth.id"
const CREAR = "@request.auth.id != '' && @request.body.owner = @request.auth.id" +
  " && (@request.body.state:isset = false || @request.body.state = 'pending')" +
  " && @request.body.progress:isset = false && @request.body.result:isset = false"

migrate((app) => {
  const users = app.findCollectionByNameOrId("users")
  const imports = new Collection({
    type: "base",
    name: "imports",
    listRule: SOLO_MIO, viewRule: SOLO_MIO, createRule: CREAR, updateRule: null, deleteRule: SOLO_MIO,
    fields: [
      { name: "owner", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "kind", type: "select", values: ["list", "manabox"], maxSelect: 1, required: true },
      { name: "source", type: "text", required: true, max: 3000000 },          // la lista o el CSV, tal cual
      { name: "options", type: "json", maxSize: 20000 },                        // idioma, estado, ubicaciones…
      { name: "state", type: "select", values: ["pending", "working", "done", "error"], maxSelect: 1 },
      { name: "progress", type: "json", maxSize: 2000 },                        // {fase, hechas, total}
      { name: "result", type: "json", maxSize: 500000 },                        // {added, not_found, …}
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_imports_owner ON imports (owner)", "CREATE INDEX idx_imports_state ON imports (state)"],
  })
  app.save(imports)
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("imports")) } catch (e) {}
})
