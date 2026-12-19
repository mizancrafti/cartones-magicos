/// <reference path="../pb_data/types.d.ts" />
// display_name pasa a ser el nombre de usuario: no se repite (sin mirar mayúsculas) y no puede ser un correo.
// Quien solo tenía «name» (cuentas creadas en el panel) lo recibe como nombre de usuario.
const INDICE = "CREATE UNIQUE INDEX idx_users_display_name ON users (display_name COLLATE NOCASE) WHERE display_name != ''"

migrate((app) => {
  const vistos = {}
  for (const u of app.findAllRecords("users")) {
    const antes = u.getString("display_name")
    const base = (antes || u.getString("name")).split("@")[0].trim().slice(0, 36)
    if (base.length < 2) { if (antes) { u.set("display_name", ""); app.save(u) } continue }
    let nombre = base
    for (let i = 2; vistos[nombre.toLowerCase()]; i++) nombre = base + i
    vistos[nombre.toLowerCase()] = true
    if (nombre !== antes) { u.set("display_name", nombre); app.save(u) }
  }
  const users = app.findCollectionByNameOrId("users")
  users.fields.getByName("display_name").pattern = "^[^@]{2,40}$"
  users.indexes = users.indexes.concat([INDICE])
  app.save(users)
}, (app) => {
  const users = app.findCollectionByNameOrId("users")
  users.fields.getByName("display_name").pattern = ""
  users.indexes = users.indexes.filter(i => i.indexOf("idx_users_display_name") < 0)
  app.save(users)
})
