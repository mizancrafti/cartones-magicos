/// <reference path="../pb_data/types.d.ts" />
// Asistente de Los Cartones Mágicos: puente entre la app y OpenClaw (adaptado del de Sorobàn).
// Toda la lógica (herramientas, pasos en vivo, foto) está en asistente.js: PocketBase solo carga solos los *.pb.js
// y cada handler corre aislado, por eso se hace require() dentro.

routerAdd("POST", "/api/cm/asistente", (e) => {
  return require(`${__hooks}/asistente.js`).atender(e)
}, $apis.requireAuth("users"))
