/// <reference path="../pb_data/types.d.ts" />
// Permite guardar muchas copias de golpe (importar de ManaBox): /api/batch, hasta 100 por petición.
// Cada petición del lote pasa por las mismas reglas que si fuera sola.
migrate((app) => {
  const s = app.settings()
  s.batch.enabled = true
  s.batch.maxRequests = 100
  s.batch.timeout = 10
  app.save(s)
}, (app) => {
  const s = app.settings()
  s.batch.enabled = false
  app.save(s)
})
