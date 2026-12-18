/// <reference path="../pb_data/types.d.ts" />
// Importaciones en el servidor. La lógica está en importar.js (PocketBase solo carga solos los *.pb.js,
// y cada función de aquí corre aparte: por eso cada una hace su require()).

// Toda importación nueva empieza «pending»
onRecordCreate((e) => {
  if (!e.record.getString("state")) e.record.set("state", "pending")
  e.next()
}, "imports")

// Cada minuto: recoge las pendientes
cronAdd("cm_importaciones", "* * * * *", () => {
  require(`${__hooks}/importar.js`).procesar($app)
})

// Para pruebas: un superusuario puede lanzarla sin esperar al minuto. Si ya está en marcha, espera a que acabe.
routerAdd("POST", "/api/cm/importaciones/procesar", (e) => {
  const imp = require(`${__hooks}/importar.js`)
  let r = imp.procesar($app)
  for (let i = 0; r.busy && i < 120; i++) { sleep(1000); r = imp.procesar($app) }
  return e.json(200, r)
}, $apis.requireSuperuserAuth())
