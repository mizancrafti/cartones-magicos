/// <reference path="../pb_data/types.d.ts" />
// Asistente de Los Cartones Mágicos: puente entre la app y OpenClaw (adaptado del de Sorobàn).
// La app habla con PocketBase (con la sesión del usuario); PocketBase habla con OpenClaw por dentro.
// La clave de OpenClaw NUNCA sale del servidor ni va al repositorio: se lee del entorno (el .env del portátil).
//
// Variables de entorno (en deploy/pruebas/.env; solo la clave es obligatoria):
//   OPENCLAW_TOKEN            clave del gateway de OpenClaw
//   OPENCLAW_URL              por defecto http://host.docker.internal:18789 (el portátil, visto desde Docker)
//   OPENCLAW_AGENT            por defecto cartones-asistente
//   ASISTENTE_MAX_POR_MINUTO  por defecto 6 (mensajes por usuario y minuto)
//
// Prueba: deploy/pocketbase/pruebas/prueba_asistente.py (con un OpenClaw falso).

routerAdd("POST", "/api/cm/asistente", (e) => {
  // En PocketBase cada handler corre aislado: todo lo que use tiene que estar aquí dentro.
  // Errores con el formato de docs/NORMAS.md: { error: "<codigo>", message: "<texto en español>" }
  const error = (estado, codigo, texto) => e.json(estado, { error: codigo, message: texto })

  const user = e.auth
  // Un token sigue valiendo aunque el administrador quite la verificación después: se comprueba aquí también.
  if (!user.getBool("verified")) {
    return error(403, "cuenta_sin_verificar", "Tu cuenta todavía no está aprobada. Pídeselo al administrador del grupo.")
  }

  const token = $os.getenv("OPENCLAW_TOKEN")
  if (!token) {
    console.log("[asistente] Falta OPENCLAW_TOKEN en el entorno")
    return error(503, "asistente_sin_configurar", "El asistente todavía no está configurado en el servidor.")
  }
  const base = ($os.getenv("OPENCLAW_URL") || "http://host.docker.internal:18789").replace(/\/+$/, "")
  const agente = $os.getenv("OPENCLAW_AGENT") || "cartones-asistente"
  const maxMin = parseInt($os.getenv("ASISTENTE_MAX_POR_MINUTO") || "6", 10) || 6

  // Límite por usuario: N mensajes por minuto (cuentan también los que fallan).
  const clave = "cm_asistente_" + user.id
  const ahora = Date.now()
  let previos = []
  try { previos = $app.store().get(clave) || [] } catch (_) {}
  previos = previos.filter((t) => ahora - t < 60000)
  if (previos.length >= maxMin) {
    return error(429, "demasiados_mensajes", "Vas muy deprisa: espera un momento y vuelve a preguntar.")
  }
  previos.push(ahora)
  $app.store().set(clave, previos)

  const cuerpo = e.requestInfo().body || {}
  const mensaje = String(cuerpo.message || "").trim().slice(0, 1000)
  if (!mensaje) {
    return error(400, "mensaje_vacio", "Escribe tu pregunta.")
  }
  // Contexto que manda la app (pantalla, carta abierta…). Si es enorme, se descarta.
  let contexto = (cuerpo.contexto && typeof cuerpo.contexto === "object" && !Array.isArray(cuerpo.contexto)) ? cuerpo.contexto : {}
  if (JSON.stringify(contexto).length > 8000) { contexto = {} }

  // Todo lo que recibe el asistente es un JSON. "usuario" lo pone el servidor (no se puede falsear desde la app)
  // y las palabras del usuario van solas en "mensaje", al final.
  const nombre = String(user.getString("display_name") || (user.email() || "jugador").split("@")[0]).slice(0, 40)
  const paquete = { usuario: nombre, hoy: new Date().toISOString().slice(0, 10) }
  Object.keys(contexto).forEach((k) => {
    if (k !== "usuario" && k !== "mensaje" && k !== "hoy") { paquete[k] = contexto[k] }
  })
  paquete.mensaje = mensaje

  // Hasta 2 intentos: tras un rato sin uso, la primera llamada a OpenClaw puede fallar o tardar en despertar.
  // Solo se repite si no hubo conexión o fue un 5xx (un 4xx no se arregla repitiendo).
  // «Nueva conversación» en la app: un código corto distinto empieza otra conversación en OpenClaw.
  const conv = String(cuerpo.conversacion || "")
  const sesionOC = "cm-" + user.id + (/^[a-z0-9]{1,16}$/.test(conv) ? "-" + conv : "")

  let r = null
  for (let intento = 1; intento <= 2; intento++) {
    let fallo = ""
    try {
      r = $http.send({
        url: base + "/v1/chat/completions",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + token,
          "x-openclaw-agent-id": agente,
        },
        body: JSON.stringify({
          model: "openclaw/" + agente,
          user: sesionOC,                  // una conversación propia por usuario (y por «Nueva conversación»)
          stream: false,
          max_completion_tokens: 2000,
          messages: [{ role: "user", content: JSON.stringify(paquete) }],
        }),
        timeout: 110,                      // buscar en Scryfall o en la web puede tardar
      })
      if (r.statusCode > 0 && r.statusCode < 500) { break }
      fallo = "OpenClaw respondió " + r.statusCode
    } catch (err) {
      r = null
      fallo = "No se pudo contactar con OpenClaw: " + err
    }
    console.log("[asistente] intento " + intento + " fallido: " + fallo)
  }
  if (!r || r.statusCode !== 200) {
    return error(502, "asistente_sin_respuesta", "El asistente no ha podido responder. Inténtalo de nuevo en un momento.")
  }

  let texto = ""
  try { texto = String(r.json.choices[0].message.content || "") } catch (_) {}
  if (!texto.trim()) {
    return error(502, "asistente_sin_respuesta", "El asistente no ha podido responder. Inténtalo de nuevo en un momento.")
  }
  return e.json(200, { reply: texto.slice(0, 8000) })
}, $apis.requireAuth("users"))
