/// <reference path="../pb_data/types.d.ts" />
// Asistente (rama izan/agente).
// - assistant_runs: cada pregunta al asistente, con los pasos que va dando (la app los ve en vivo por realtime)
//   y la respuesta. Cada uno ve y borra las suyas; solo las crea y cambia el servidor (pb_hooks/asistente.js).
// - card_cache: datos de Scryfall de cada impresión (tipo, colores, precio…), guardados 24 h como pide Scryfall,
//   para que el asistente pueda filtrar y valorar colecciones enteras sin preguntar carta a carta. Solo el servidor.

const SOLO_MIO = "@request.auth.id != '' && owner = @request.auth.id"

migrate((app) => {
  const users = app.findCollectionByNameOrId("users")
  const runs = new Collection({
    type: "base",
    name: "assistant_runs",
    listRule: SOLO_MIO, viewRule: SOLO_MIO, createRule: null, updateRule: null, deleteRule: SOLO_MIO,
    fields: [
      { name: "owner", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "conversation", type: "text", max: 16 },                  // «Nueva conversación» cambia este código
      { name: "question", type: "text", max: 1200 },
      { name: "thumb", type: "text", max: 120000 },                     // miniatura de la foto, si la hubo
      { name: "state", type: "select", values: ["working", "done", "error"], maxSelect: 1 },
      { name: "steps", type: "json", maxSize: 50000 },                  // [{texto, hecho}] lo que va haciendo
      { name: "reply", type: "text", max: 20000 },
      { name: "error", type: "text", max: 400 },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_runs_owner ON assistant_runs (owner, conversation, created)"],
  })
  app.save(runs)

  const cache = new Collection({
    type: "base",
    name: "card_cache",
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "scryfall_id", type: "text", required: true, pattern: "^[0-9a-f-]{36}$" },
      { name: "oracle_id", type: "text", pattern: "^[0-9a-f-]{36}$" },
      { name: "name", type: "text", max: 200 },
      { name: "name_es", type: "text", max: 200 },
      { name: "type_line", type: "text", max: 300 },
      { name: "mana_cost", type: "text", max: 100 },
      { name: "cmc", type: "number" },
      { name: "color_identity", type: "json", maxSize: 100 },
      { name: "eur", type: "number" },
      { name: "eur_foil", type: "number" },
      { name: "commander", type: "text", max: 20 },                     // legal, banned, not_legal
      { name: "rarity", type: "text", max: 20 },
      { name: "set_name", type: "text", max: 200 },
      { name: "fetched", type: "number" },                              // cuándo se pidió a Scryfall (ms)
    ],
    indexes: ["CREATE UNIQUE INDEX idx_cache_id ON card_cache (scryfall_id)", "CREATE INDEX idx_cache_oracle ON card_cache (oracle_id)"],
  })
  app.save(cache)
}, (app) => {
  for (const n of ["assistant_runs", "card_cache"]) {
    try { app.delete(app.findCollectionByNameOrId(n)) } catch (e) {}
  }
})
