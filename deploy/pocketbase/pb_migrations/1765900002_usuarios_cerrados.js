/// <reference path="../pb_data/types.d.ts" />
// Grupo privado: nadie puede crearse una cuenta desde fuera. Las cuentas las crea Izan en el panel.
// (De serie, PocketBase deja que cualquiera se registre en "users".)
migrate((app) => {
  const users = app.findCollectionByNameOrId("users")
  users.createRule = null
  app.save(users)
}, (app) => {
  const users = app.findCollectionByNameOrId("users")
  users.createRule = ""
  app.save(users)
})
