/// <reference path="../pb_data/types.d.ts" />
// Nombre que ven los demás. Es de la base de la web (lo pide el registro), no de ninguna sección.
// Si la base ya lo tiene, porque antes lo creaba la migración de la colección, no cambia nada.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users")
  if (users.fields.getByName("display_name")) return
  users.fields.add(new TextField({ name: "display_name", max: 40 }))
  app.save(users)
}, (app) => {})
