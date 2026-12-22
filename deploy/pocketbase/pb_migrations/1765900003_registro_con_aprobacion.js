/// <reference path="../pb_data/types.d.ts" />
// Cambia lo de la migración anterior (idea de Izan): cualquiera puede crearse una cuenta desde la app,
// pero no puede entrar hasta que el administrador le marque "verified" en el panel.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users")
  users.createRule = ""                 // registro abierto
  users.authRule = "verified = true"    // solo entran las cuentas aprobadas
  app.save(users)
}, (app) => {
  const users = app.findCollectionByNameOrId("users")
  users.createRule = null
  users.authRule = ""
  app.save(users)
})
