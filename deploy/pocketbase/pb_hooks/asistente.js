// Asistente de Los Cartones Mágicos (rama izan/agente). Lo carga asistente.pb.js con require().
//
// App ──► PocketBase /api/cm/asistente ──► OpenClaw /v1/chat/completions (agente cartones-asistente)
//
// El agente de OpenClaw NO tiene herramientas propias: todas las herramientas (datos del grupo, Scryfall, EDHREC,
// Brave, leer una web) las define y las ejecuta este archivo, dentro de PocketBase. Así:
//   - el agente puede ver los datos de todo el grupo (petición de Izan: es un grupo de amigos), sin tener ninguna
//     clave ni acceso directo a la base de datos;
//   - cada paso pasa por aquí y se guarda en assistant_runs, y la app lo enseña en vivo (realtime de PocketBase);
//   - la clave de OpenClaw y la de Brave nunca salen del servidor.
//
// Variables de entorno (deploy/pruebas/.env): OPENCLAW_TOKEN (obligatoria), OPENCLAW_URL, OPENCLAW_AGENT,
// ASISTENTE_MAX_POR_MINUTO, BRAVE_API_KEY (para buscar_web). Para las pruebas: CM_SCRYFALL_URL, CM_EDHREC_URL, CM_BRAVE_URL.
// Pruebas: pruebas/prueba_asistente.py (puente) y pruebas/prueba_asistente_herramientas.py (herramientas).

const MAX_VUELTAS = 8                       // idas y vueltas con OpenClaw por pregunta
const MAX_RESULTADO = 12000                 // caracteres que se devuelven al agente por herramienta
const DIA = 24 * 60 * 60 * 1000
const UA = "CartonesMagicos/1.0"
const ABC = "abcdefghijklmnopqrstuvwxyz0123456789"
// Webs que leer_web puede abrir (solo https y por nombre, nunca una IP ni el propio servidor)
const WEBS = ["wizards.com", "scryfall.com", "edhrec.com", "mtggoldfish.com", "moxfield.com", "archidekt.com", "cardmarket.com",
  "mtg.wiki", "mtgcommander.net", "draftsim.com", "cardkingdom.com", "tcgplayer.com", "starcitygames.com", "commandersherald.com"]
const TIPOS_ES = { criatura: "creature", tierra: "land", artefacto: "artifact", encantamiento: "enchantment", instantaneo: "instant",
  conjuro: "sorcery", batalla: "battle", legendaria: "legendary", legendario: "legendary", equipo: "equipment", aura: "aura" }

const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim()
const cara0 = c => (c.card_faces || [])[0] || {}
const num = v => (v === null || v === undefined || v === "") ? null : Number(v)
const base = (nombre, defecto) => ($os.getenv(nombre) || defecto).replace(/\/+$/, "")

// ── Scryfall con sus límites (CLAUDE.md), compartidos entre todas las preguntas que vayan a la vez ──
function sf(app, ruta, cuerpo) {
  const k = /^\/cards\/(search|named|random|collection)/.test(ruta) ? "lento" : "rapido"
  const clave = "cm_sf_" + k
  for (let intento = 0; intento < 3; intento++) {
    const ahora = Date.now()
    const libre = Math.max(app.store().get(clave) || 0, app.store().get("cm_sf_bloqueo") || 0)
    app.store().set(clave, Math.max(ahora, libre) + (k === "lento" ? 520 : 110))
    if (libre > ahora) sleep(Math.min(libre - ahora, 35000))
    const r = $http.send({
      url: base("CM_SCRYFALL_URL", "https://api.scryfall.com") + ruta, method: cuerpo ? "POST" : "GET", timeout: 30,
      headers: Object.assign({ Accept: "application/json", "User-Agent": UA }, cuerpo ? { "Content-Type": "application/json" } : {}),
      body: cuerpo ? JSON.stringify(cuerpo) : "",
    })
    if (r.statusCode === 429) { app.store().set("cm_sf_bloqueo", Date.now() + 30000); continue }
    if (r.statusCode === 404) return null
    if (r.statusCode >= 400) throw new Error("Scryfall respondió " + r.statusCode)
    return r.json
  }
  throw new Error("Scryfall pide esperar un poco")
}
function porLotes(app, identificadores) {
  const out = []
  for (let i = 0; i < identificadores.length; i += 75) {
    const j = sf(app, "/cards/collection", { identifiers: identificadores.slice(i, i + 75) })
    if (j && j.data) for (const c of j.data) out.push(c)
  }
  return out
}
// Una carta por su nombre (inglés o español, con erratas) o por su id de Scryfall
function resolver(app, texto) {
  const t = String(texto || "").trim()
  if (!t) return null
  if (/^[0-9a-f-]{36}$/.test(t)) return sf(app, "/cards/" + t)
  const c = sf(app, "/cards/named?fuzzy=" + encodeURIComponent(t))
  if (c) return c
  const j = sf(app, "/cards/search?include_multilingual=true&q=" + encodeURIComponent(t + " lang:es"))
  return j && j.data && j.data[0] ? j.data[0] : null
}
function noEncontrada(texto) { return { error: "No encuentro ninguna carta llamada «" + texto + "». Comprueba el nombre." } }

// ── Datos del grupo ──
function jugadoresMap(app) {
  const m = {}
  for (const u of app.findAllRecords("users")) {
    m[u.id] = u.getString("display_name") || (u.email() || "jugador").split("@")[0]
  }
  return m
}
// Quién del grupo tiene cada oracle_id: { oracle_id: { nombreJugador: nCopias } }
function duenosDe(app, oracles) {
  const out = {}
  if (!oracles.length) return out
  const nombres = jugadoresMap(app)
  for (const c of app.findAllRecords("copies", $dbx.in("oracle_id", ...oracles))) {
    const o = c.getString("oracle_id"), j = nombres[c.getString("owner")] || "?"
    out[o] = out[o] || {}
    out[o][j] = (out[o][j] || 0) + 1
  }
  return out
}
const listaDuenos = d => Object.keys(d || {}).sort()
function buscarJugador(app, yo, nombre) {
  const n = norm(nombre)
  if (!n || ["yo", "mi", "mia", "mio", "me"].indexOf(n) >= 0) return yo
  const usuarios = app.findAllRecords("users")
  const nom = u => norm(u.getString("display_name") || (u.email() || "").split("@")[0])
  return usuarios.find(u => nom(u) === n) || usuarios.find(u => nom(u).indexOf(n) === 0) || null
}
const nombreDe = u => u.getString("display_name") || (u.email() || "jugador").split("@")[0]

// ── Caché de Scryfall en card_cache (24 h) ──
function asegurarCache(app, ids, avisar) {
  const unicos = Array.from(new Set(ids))
  const tengo = {}
  for (let i = 0; i < unicos.length; i += 500) {
    for (const r of app.findAllRecords("card_cache", $dbx.in("scryfall_id", ...unicos.slice(i, i + 500)))) tengo[r.getString("scryfall_id")] = r
  }
  const faltan = unicos.filter(id => !tengo[id] || Date.now() - tengo[id].getInt("fetched") > DIA)
  if (faltan.length) {
    if (avisar) avisar("Consultando Scryfall: datos de " + faltan.length + " cartas")
    const col = app.findCollectionByNameOrId("card_cache")
    for (const c of porLotes(app, faltan.map(id => ({ id: id })))) {
      const r = tengo[c.id] || new Record(col)
      r.set("scryfall_id", c.id); r.set("oracle_id", c.oracle_id || cara0(c).oracle_id || "")
      r.set("name", c.name); r.set("name_es", c.printed_name || cara0(c).printed_name || "")
      r.set("type_line", c.type_line || cara0(c).type_line || ""); r.set("mana_cost", c.mana_cost || cara0(c).mana_cost || "")
      r.set("cmc", c.cmc || 0); r.set("color_identity", c.color_identity || [])
      r.set("eur", num(c.prices && c.prices.eur)); r.set("eur_foil", num(c.prices && c.prices.eur_foil))
      r.set("commander", (c.legalities && c.legalities.commander) || ""); r.set("rarity", c.rarity || "")
      r.set("set_name", c.set_name || ""); r.set("fetched", Date.now())
      app.save(r); tengo[c.id] = r
    }
  }
  return tengo
}
const identidad = r => { try { return JSON.parse(r.getString("color_identity") || "[]") } catch (_) { return [] } }

// ── Herramientas ──
// Cada una: descripción para el agente (en inglés, como AGENTS.md), parámetros, texto del paso y la función.
const HERRAMIENTAS = {
  jugadores: {
    desc: "List the players of the group (display names) and how many copies each one has in their collection.",
    params: {},
    paso: () => "Mirando quién hay en el grupo",
    hacer(app) {
      return { jugadores: app.findAllRecords("users").map(u => ({ nombre: nombreDe(u), copias: app.countRecords("copies", $dbx.hashExp({ owner: u.id })) })) }
    },
  },
  buscar_carta: {
    desc: "Look up one card on Scryfall by name (English or Spanish, typos allowed) or scryfall_id: current Oracle text, type, cost, Commander legality, prices in EUR, Spanish name, and who in the group owns it.",
    params: { nombre: { type: "string", description: "Card name or scryfall_id" } }, req: ["nombre"],
    paso: a => "Buscando «" + (a.nombre || "…") + "» en Scryfall",
    hacer(app, a) {
      const c = resolver(app, a.nombre)
      if (!c) return noEncontrada(a.nombre)
      const o = c.oracle_id || cara0(c).oracle_id
      let es = c.lang === "es" ? (c.printed_name || cara0(c).printed_name) : ""
      if (!es) {
        const j = sf(app, "/cards/search?include_multilingual=true&unique=prints&q=" + encodeURIComponent("oracleid:" + o + " lang:es"))
        es = j && j.data && j.data[0] ? (j.data[0].printed_name || cara0(j.data[0]).printed_name || "") : ""
      }
      const caras = c.card_faces && !c.oracle_text ? c.card_faces.map(f => f.name + ": " + (f.oracle_text || "")).join("\n// ") : (c.oracle_text || "")
      const d = duenosDe(app, [o])[o] || {}
      return {
        nombre: c.name, nombre_es: es, oracle_id: o, scryfall_id: c.id, coste: c.mana_cost || cara0(c).mana_cost || "",
        tipo: c.type_line || cara0(c).type_line || "", texto: caras, identidad_color: c.color_identity || [],
        commander: (c.legalities || {}).commander || "", eur: num(c.prices && c.prices.eur), eur_foil: num(c.prices && c.prices.eur_foil),
        rareza: c.rarity, edicion: c.set_name, enlace: (c.scryfall_uri || "").split("?")[0],
        en_el_grupo: Object.keys(d).sort().map(j => ({ jugador: j, copias: d[j] })),
      }
    },
  },
  reglas_carta: {
    desc: "Official rulings (clarifications) of a card, from Scryfall.",
    params: { carta: { type: "string", description: "Card name or scryfall_id" } }, req: ["carta"],
    paso: a => "Leyendo los rulings de «" + (a.carta || "…") + "»",
    hacer(app, a) {
      const c = resolver(app, a.carta)
      if (!c) return noEncontrada(a.carta)
      const j = sf(app, "/cards/" + c.id + "/rulings") || {}
      return { carta: c.name, rulings: (j.data || []).map(r => ({ fecha: r.published_at, texto: r.comment })) }
    },
  },
  buscar_cartas: {
    desc: "Search cards with Scryfall search syntax (e.g. 'c:g t:creature f:commander', 'id<=wub o:proliferate', 'otag:ramp'). Returns up to 25 cards with price and who in the group owns each one.",
    params: { consulta: { type: "string", description: "Scryfall query" }, orden: { type: "string", description: "Optional: edhrec, usd, eur, cmc, name" } }, req: ["consulta"],
    paso: a => "Buscando en Scryfall: " + (a.consulta || "…"),
    hacer(app, a) {
      const j = sf(app, "/cards/search?q=" + encodeURIComponent(a.consulta) + (a.orden ? "&order=" + encodeURIComponent(a.orden) : ""))
      if (!j || !j.data) return { total: 0, cartas: [], nota: "Scryfall no encuentra ninguna carta con esa búsqueda." }
      const cs = j.data.slice(0, 25)
      const d = duenosDe(app, cs.map(c => c.oracle_id || cara0(c).oracle_id))
      return {
        total: j.total_cards, cartas: cs.map(c => {
          const o = c.oracle_id || cara0(c).oracle_id
          return { nombre: c.name, coste: c.mana_cost || cara0(c).mana_cost || "", tipo: c.type_line || cara0(c).type_line || "",
            eur: num(c.prices && c.prices.eur), commander: (c.legalities || {}).commander || "", en_el_grupo: listaDuenos(d[o]) }
        }),
      }
    },
  },
  quien_tiene: {
    desc: "Who in the group owns a card (any edition and language): number of copies per player, how many are foil, for trade, private, in a deck or lent.",
    params: { carta: { type: "string", description: "Card name (English or Spanish) or scryfall_id" } }, req: ["carta"],
    paso: a => "Mirando quién del grupo tiene «" + (a.carta || "…") + "»",
    hacer(app, a) {
      const c = resolver(app, a.carta)
      if (!c) return noEncontrada(a.carta)
      const o = c.oracle_id || cara0(c).oracle_id
      const nombres = jugadoresMap(app), por = {}
      for (const x of app.findAllRecords("copies", $dbx.hashExp({ oracle_id: o }))) {
        const j = nombres[x.getString("owner")] || "?"
        const p = por[j] = por[j] || { jugador: j, copias: 0, foil: 0, para_cambio: 0, privadas: 0, en_mazo: 0, prestadas: 0 }
        p.copias++
        if (x.getString("finish") !== "nonfoil") p.foil++
        if (x.getString("status") === "trade") p.para_cambio++
        if (x.getString("status") === "private") p.privadas++
        if (x.getString("deck_id")) p.en_mazo++
        if (x.getString("loaned_to")) p.prestadas++
      }
      const tienen = Object.keys(por).sort().map(k => por[k])
      return { carta: { nombre: c.name, oracle_id: o }, tienen: tienen, nota: tienen.length ? "" : "Nadie del grupo la tiene en su colección de la app." }
    },
  },
  ver_coleccion: {
    desc: "Look at a player's collection (\"yo\" = the user asking). Optional filters: text in the name, colour identity that must fit inside the given colours (letters WUBRG, C = colourless only), card type (English or Spanish), minimum price. Returns totals, value in EUR and the cards sorted by price.",
    params: {
      jugador: { type: "string", description: "Player display name, or \"yo\"" }, texto: { type: "string" },
      colores: { type: "string", description: "e.g. \"BG\" for cards that fit a Golgari deck" }, tipo: { type: "string" },
      min_eur: { type: "number" }, limite: { type: "integer", description: "Max cards to list (default 60, max 150)" },
    },
    paso: (a, yo) => !a.jugador || norm(a.jugador) === "yo" ? "Revisando tu colección" : "Revisando la colección de " + a.jugador,
    hacer(app, a, yo, avisar) {
      const u = buscarJugador(app, yo, a.jugador)
      if (!u) return { error: "No hay ningún jugador «" + a.jugador + "». Jugadores: " + app.findAllRecords("users").map(nombreDe).join(", ") }
      const copias = app.findAllRecords("copies", $dbx.hashExp({ owner: u.id }))
      const cache = asegurarCache(app, copias.map(c => c.getString("scryfall_id")), avisar)
      const colores = a.colores ? String(a.colores).toUpperCase().replace(/[^WUBRGC]/g, "").split("") : null
      let tipo = a.tipo ? norm(a.tipo) : ""
      tipo = TIPOS_ES[tipo.replace(/s$/, "")] || TIPOS_ES[tipo] || tipo
      const texto = a.texto ? norm(a.texto) : ""
      const por = {}
      let n = 0, valor = 0
      for (const x of copias) {
        const k = cache[x.getString("scryfall_id")]
        const nombre = (k && k.getString("name")) || x.getString("name_en") || "?"
        const es = (k && k.getString("name_es")) || x.getString("name_es")
        if (texto && norm(nombre).indexOf(texto) < 0 && norm(es).indexOf(texto) < 0) continue
        if (colores && k && !identidad(k).every(c => colores.indexOf(c) >= 0)) continue
        if (colores && colores.join("") === "C" && k && identidad(k).length) continue
        if (tipo && k && norm(k.getString("type_line")).indexOf(tipo) < 0) continue
        const foil = x.getString("finish") !== "nonfoil"
        const precio = k ? (foil && k.get("eur_foil") ? k.getFloat("eur_foil") : k.getFloat("eur")) : 0
        if (a.min_eur && precio < a.min_eur) continue
        const o = x.getString("oracle_id")
        const p = por[o] = por[o] || { nombre: nombre, nombre_es: es || "", tipo: k ? k.getString("type_line") : "", copias: 0, foil: 0, eur: 0, valor: 0, estados: {} }
        p.copias++; if (foil) p.foil++
        p.eur = Math.max(p.eur, precio); p.valor = Math.round((p.valor + precio) * 100) / 100
        p.estados[x.getString("status")] = (p.estados[x.getString("status")] || 0) + 1
        n++; valor += precio
      }
      const limite = Math.min(Math.max(parseInt(a.limite || 60, 10) || 60, 1), 150)
      const cartas = Object.keys(por).map(k => por[k]).sort((x, y) => y.eur - x.eur || x.nombre.localeCompare(y.nombre))
      return { jugador: nombreDe(u), copias: n, cartas_distintas: cartas.length, valor_eur: Math.round(valor * 100) / 100,
        cartas: cartas.slice(0, limite), recortado: cartas.length > limite, nota_precios: "Cardmarket vía Scryfall, se actualizan una vez al día" }
    },
  },
  ver_mazos: {
    desc: "List the decks of a player (or of everybody) stored on the server.",
    params: { jugador: { type: "string", description: "Player display name, \"yo\", or empty for everybody" } },
    paso: a => a.jugador ? "Mirando los mazos de " + a.jugador : "Mirando los mazos del grupo",
    hacer(app, a, yo) {
      let col = null
      try { col = app.findCollectionByNameOrId("decks") } catch (_) {}
      if (!col) return { aviso: "Los mazos todavía no se guardan en el servidor: cada uno los tiene en su móvil, en la app de mazos de Marcos («Mis mazos»). Cuando se pasen al servidor podré verlos. Sí puedo ver qué copias de la colección están marcadas como «en un mazo»." }
      const nombres = jugadoresMap(app)
      const u = a.jugador ? buscarJugador(app, yo, a.jugador) : null
      const recs = u ? app.findAllRecords("decks", $dbx.hashExp({ owner: u.id })) : app.findAllRecords("decks")
      return { mazos: recs.slice(0, 100).map(r => {
        const o = JSON.parse(JSON.stringify(r.publicExport())); o.jugador = nombres[o.owner] || "?"; delete o.owner; return o
      }) }
    },
  },
  sinergias_comandante: {
    desc: "EDHREC data for a commander: themes, high-synergy and most played cards (with synergy score and % of decks), each one marked with who in the group owns it. Use it to recommend cards for a deck.",
    params: { comandante: { type: "string", description: "Commander name (English or Spanish)" } }, req: ["comandante"],
    paso: a => "Consultando EDHREC: sinergias de «" + (a.comandante || "…") + "»",
    hacer(app, a) {
      const c = resolver(app, a.comandante)
      if (!c) return noEncontrada(a.comandante)
      const slug = norm(String(c.name).split(" // ")[0]).replace(/['’,.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
      const r = $http.send({ url: base("CM_EDHREC_URL", "https://json.edhrec.com") + "/pages/commanders/" + slug + ".json", method: "GET", timeout: 30, headers: { Accept: "application/json", "User-Agent": UA } })
      if (r.statusCode !== 200 || !r.json) return { error: "EDHREC no tiene página para «" + c.name + "» (¿es un comandante?)." }
      const listas = (((r.json.container || {}).json_dict || {}).cardlists || []).slice(0, 8).map(l => ({
        titulo: l.header, cartas: (l.cardviews || []).slice(0, 15).map(v => ({
          nombre: v.name, sinergia: v.synergy !== undefined ? Math.round(v.synergy * 100) + "%" : "",
          porcentaje_mazos: v.potential_decks ? Math.round(100 * (v.num_decks || v.inclusion || 0) / v.potential_decks) + "%" : "",
        })),
      }))
      // Quién del grupo tiene cada carta: por oracle_id (NORMAS: nunca unir por el nombre)
      const nombres = Array.from(new Set([].concat.apply([], listas.map(l => l.cartas.map(x => x.nombre)))))
      const oracle = {}
      for (const x of porLotes(app, nombres.map(n => ({ name: n })))) oracle[x.name] = x.oracle_id || cara0(x).oracle_id
      const d = duenosDe(app, Object.keys(oracle).map(k => oracle[k]))
      listas.forEach(l => l.cartas.forEach(x => { x.en_el_grupo = listaDuenos(d[oracle[x.nombre]]) }))
      const temas = (((r.json.panels || {}).taglinks) || []).slice(0, 10).map(t => ({ tema: t.value, mazos: t.count }))
      return { comandante: c.name, mazos_en_edhrec: r.json.num_decks_avg || null, temas: temas, listas: listas, fuente: "https://edhrec.com/commanders/" + slug }
    },
  },
  buscar_web: {
    desc: "Web search (Brave) for Magic news: new sets, spoilers, ban announcements, articles. Returns titles, URLs, snippets and age.",
    params: { consulta: { type: "string" } }, req: ["consulta"],
    paso: a => "Buscando en internet: «" + (a.consulta || "…") + "»",
    hacer(app, a) {
      const clave = $os.getenv("BRAVE_API_KEY")
      if (!clave) return { error: "La búsqueda en internet no está configurada en el servidor (falta BRAVE_API_KEY)." }
      const r = $http.send({ url: base("CM_BRAVE_URL", "https://api.search.brave.com") + "/res/v1/web/search?count=6&q=" + encodeURIComponent(a.consulta),
        method: "GET", timeout: 30, headers: { Accept: "application/json", "X-Subscription-Token": clave } })
      if (r.statusCode !== 200) return { error: "La búsqueda ha fallado (" + r.statusCode + ")." }
      return { resultados: (((r.json || {}).web || {}).results || []).slice(0, 6).map(x => ({ titulo: x.title, url: x.url, descripcion: x.description, fecha: x.age || "" })) }
    },
  },
  leer_web: {
    desc: "Read the text of a web page from a Magic site (wizards.com, scryfall.com, edhrec.com, mtggoldfish.com, moxfield.com, archidekt.com, cardmarket.com, mtg.wiki…), e.g. a result of buscar_web.",
    params: { url: { type: "string", description: "https URL" } }, req: ["url"],
    paso: a => "Leyendo " + (String(a.url).match(/^https?:\/\/([^/]+)/) || [, "una web"])[1],
    hacer(app, a) {
      const m = String(a.url || "").match(/^https:\/\/([a-z0-9.-]+)(?::443)?(\/[^\s]*)?$/i)
      const host = m ? m[1].toLowerCase() : ""
      const ok = m && !/^[0-9.]+$/.test(host) && WEBS.some(d => host === d || host.slice(-d.length - 1) === "." + d)
      if (!ok) return { error: "Dirección no permitida: solo webs de Magic conocidas, por https." }
      const r = $http.send({ url: a.url, method: "GET", timeout: 30, headers: { Accept: "text/html,application/json", "User-Agent": UA } })
      if (r.statusCode !== 200) return { error: "La página respondió " + r.statusCode + "." }
      let t = ""
      try { t = toString(r.body) } catch (_) { t = String(r.raw || "") }
      t = t.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim()
      return { url: a.url, texto: t.slice(0, 8000), recortado: t.length > 8000 }
    },
  },
}

function especificaciones() {
  return Object.keys(HERRAMIENTAS).map(n => ({
    type: "function",
    function: { name: n, description: HERRAMIENTAS[n].desc,
      parameters: { type: "object", properties: HERRAMIENTAS[n].params, required: HERRAMIENTAS[n].req || [] } },
  }))
}

// ── OpenClaw ──
// La respuesta se lee a medida que el agente la escribe (stream). $http.send espera la respuesta entera, así que
// la petición la hace curl, que va dejando lo que llega en un archivo, y aquí se lee ese archivo cada poco.
// La clave y la pregunta van en archivos de una carpeta privada que se borra al acabar, no en la línea de comandos.
const ESPERA = 200                          // ms entre lecturas
const MAX_SEGUNDOS = 110                    // por vuelta

// Junta los trozos del stream en un mensaje como el de una respuesta normal
function lectorSSE() {
  const m = { content: "", tool_calls: [] }
  const lector = { mensaje: m, acabado: false, error: "" }
  lector.linea = l => {
    if (l.slice(0, 5) !== "data:") return
    const dato = l.slice(5).trim()
    if (dato === "[DONE]") { lector.acabado = true; return }
    let j = null
    try { j = JSON.parse(dato) } catch (_) { return }
    if (j.error) { lector.error = String(j.error.message || "error").slice(0, 200); return }
    const delta = ((j.choices || [])[0] || {}).delta || {}
    if (delta.content) m.content += delta.content
    for (const t of delta.tool_calls || []) {
      const n = t.index || 0, f = t.function || {}
      while (m.tool_calls.length <= n) m.tool_calls.push({ id: "", type: "function", function: { name: "", arguments: "" } })
      if (t.id) m.tool_calls[n].id = t.id
      if (f.name) m.tool_calls[n].function.name = f.name
      if (f.arguments) m.tool_calls[n].function.arguments += f.arguments
    }
  }
  return lector
}

// Una petición. alEscribir(texto) recibe todo lo escrito hasta ese momento. Devuelve { estado, mensaje, error }.
function pedirEnDirecto(url, cabeceras, cuerpo, alEscribir) {
  const dir = $os.tempDir() + "/cm-asistente-" + $security.randomStringWithAlphabet(20, ABC)
  const comillas = t => '"' + String(t).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]/g, "") + '"'
  const leer = nombre => { try { return toString($os.readFile(dir + "/" + nombre)) } catch (_) { return "" } }
  let cmd = null, estado = ""
  $os.mkdirAll(dir, 0o700)
  try {
    $os.writeFile(dir + "/cuerpo", JSON.stringify(cuerpo), 0o600)
    $os.writeFile(dir + "/curl", ["url = " + comillas(url), "silent", "no-buffer", "max-time = " + MAX_SEGUNDOS,
      "data-binary = " + comillas("@" + dir + "/cuerpo"), "output = " + comillas(dir + "/salida"), 'write-out = "%{http_code}"']
      .concat(Object.keys(cabeceras).map(k => "header = " + comillas(k + ": " + cabeceras[k]))).join("\n") + "\n", 0o600)
    // «estado» aparece cuando curl ha terminado: el código HTTP y el de salida de curl
    cmd = $os.cmd("sh", "-c", 'cd "$1" && c=$(curl --config curl); echo "$c $?" > estado.tmp && mv estado.tmp estado', "sh", dir)
    cmd.start()
    const lector = lectorSSE()
    let hecho = 0, enviado = "", salida = ""
    const limite = Date.now() + (MAX_SEGUNDOS + 5) * 1000
    while (true) {
      estado = leer("estado")               // antes que la salida: así, si ya ha acabado, la salida está entera
      salida = leer("salida")
      const hasta = salida.lastIndexOf("\n") + 1   // solo líneas completas: un carácter a medias no se lee
      if (hasta > hecho) { salida.slice(hecho, hasta).split("\n").forEach(lector.linea); hecho = hasta }
      if (!lector.error && lector.mensaje.content !== enviado) { enviado = lector.mensaje.content; alEscribir(enviado) }
      if (estado || lector.acabado || lector.error || Date.now() > limite) break
      sleep(ESPERA)
    }
    const http = parseInt(estado, 10) || (hecho ? 200 : 0)
    if (http !== 200) return { estado: http, mensaje: null, error: "OpenClaw respondió " + (http || "nada (" + estado.trim() + ")") }
    if (lector.error) return { estado: http, mensaje: lector.mensaje, error: lector.error }
    if (lector.acabado) return { estado: http, mensaje: lector.mensaje, error: "" }
    // Sin stream: la respuesta entera en un JSON
    try { return { estado: http, mensaje: JSON.parse(salida).choices[0].message, error: "" } } catch (_) {}
    return { estado: http, mensaje: lector.mensaje, error: "la respuesta se ha cortado" }
  } finally {
    if (cmd) { try { if (!estado) cmd.process.kill() } catch (_) {} try { cmd.wait() } catch (_) {} }
    try { $os.removeAll(dir) } catch (_) {}
  }
}

function llamarOpenClaw(token, url, agente, sesionOC, mensajes, ultima, alEscribir) {
  for (let intento = 1; intento <= 2; intento++) {
    let r = null
    try {
      r = pedirEnDirecto(url + "/v1/chat/completions",
        { "Content-Type": "application/json", "Authorization": "Bearer " + token, "x-openclaw-agent-id": agente },
        { model: "openclaw/" + agente, user: sesionOC, stream: true, max_completion_tokens: 2000,
          tools: especificaciones(), tool_choice: ultima ? "none" : "auto", messages: mensajes }, alEscribir)
    } catch (err) { r = { estado: 0, mensaje: null, error: "No se pudo contactar con OpenClaw: " + err } }
    if (!r.error) return { message: r.mensaje }
    console.log("[asistente] intento " + intento + " fallido: " + r.error)
    // No se repite si la culpa es de la petición (4xx) ni si el usuario ya ha visto parte de la respuesta
    if ((r.estado >= 400 && r.estado < 500) || (r.mensaje && r.mensaje.content)) return null
  }
  return null
}

function ejecutar(app, nombre, argsTexto, yo, avisar) {
  const h = HERRAMIENTAS[nombre]
  if (!h) return { error: "Herramienta desconocida: " + nombre }
  let args = {}
  try { args = argsTexto ? JSON.parse(argsTexto) : {} } catch (_) { return { error: "Los argumentos no son JSON válido." } }
  try { return h.hacer(app, args || {}, yo, avisar) } catch (err) {
    console.log("[asistente] " + nombre + ": " + err)
    return { error: "No he podido completar " + nombre + ": " + String(err && err.message || err).slice(0, 200) }
  }
}

// ── La ruta ──
function atender(e) {
  const app = $app
  const error = (estado, codigo, texto) => e.json(estado, { error: codigo, message: texto })
  const user = e.auth
  if (!user.getBool("verified")) return error(403, "cuenta_sin_verificar", "Tu cuenta todavía no está aprobada. Pídeselo al administrador del grupo.")

  const token = $os.getenv("OPENCLAW_TOKEN")
  if (!token) { console.log("[asistente] Falta OPENCLAW_TOKEN"); return error(503, "asistente_sin_configurar", "El asistente todavía no está configurado en el servidor.") }
  const url = base("OPENCLAW_URL", "http://host.docker.internal:18789")
  const agente = $os.getenv("OPENCLAW_AGENT") || "cartones-asistente"
  const maxMin = parseInt($os.getenv("ASISTENTE_MAX_POR_MINUTO") || "6", 10) || 6

  // Límite por usuario y minuto (cuentan también las que fallan)
  const clave = "cm_asistente_" + user.id, ahora = Date.now()
  let previos = []
  try { previos = app.store().get(clave) || [] } catch (_) {}
  previos = previos.filter(t => ahora - t < 60000)
  if (previos.length >= maxMin) return error(429, "demasiados_mensajes", "Vas muy deprisa: espera un momento y vuelve a preguntar.")
  previos.push(ahora); app.store().set(clave, previos)

  const cuerpo = e.requestInfo().body || {}
  const mensaje = String(cuerpo.message || "").trim().slice(0, 1000)
  if (!mensaje) return error(400, "mensaje_vacio", "Escribe tu pregunta.")
  const imagen = cuerpo.imagen ? String(cuerpo.imagen) : ""
  if (imagen && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imagen)) return error(400, "imagen_no_valida", "La foto no es una imagen JPEG, PNG o WebP.")
  if (imagen.length > 3500000) return error(400, "imagen_demasiado_grande", "La foto es demasiado grande (máximo unos 2,5 MB).")
  const miniatura = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(cuerpo.miniatura || "")) && String(cuerpo.miniatura).length < 110000 ? String(cuerpo.miniatura) : ""
  let contexto = (cuerpo.contexto && typeof cuerpo.contexto === "object" && !Array.isArray(cuerpo.contexto)) ? cuerpo.contexto : {}
  if (JSON.stringify(contexto).length > 8000) contexto = {}
  const conv = /^[a-z0-9]{1,16}$/.test(String(cuerpo.conversacion || "")) ? String(cuerpo.conversacion) : ""

  // El run: lo que la app ve en vivo. El identificador lo puede elegir la app para suscribirse antes de preguntar.
  let runId = String(cuerpo.run || "")
  if (!/^[a-z0-9]{15}$/.test(runId)) runId = $security.randomStringWithAlphabet(15, ABC)
  try { app.findRecordById("assistant_runs", runId); return error(409, "run_repetido", "Esa pregunta ya se ha enviado.") } catch (_) {}
  const run = new Record(app.findCollectionByNameOrId("assistant_runs"))
  run.set("id", runId); run.set("owner", user.id); run.set("conversation", conv); run.set("question", mensaje)
  run.set("thumb", miniatura); run.set("state", "working"); run.set("steps", [])
  app.save(run)
  const pasos = []
  const guardar = () => { run.set("steps", pasos); app.save(run) }
  // Lo que va escribiendo: se guarda en el run y la app lo recibe al momento por realtime
  const escribiendo = texto => { run.set("reply", texto.trim().slice(0, 20000)); app.save(run) }
  const avisar = texto => { pasos.push({ texto: texto, hecho: false }); guardar() }
  const terminar = (estado, texto, err) => {
    pasos.forEach(p => { p.hecho = true })
    run.set("steps", pasos); run.set("state", estado); run.set("reply", texto || ""); run.set("error", err || ""); app.save(run)
  }

  // Lo que recibe el agente: un JSON. "usuario" lo pone el servidor; las palabras del usuario van solas, al final.
  const paquete = { usuario: nombreDe(user), hoy: new Date().toISOString().slice(0, 10) }
  Object.keys(contexto).forEach(k => { if (["usuario", "mensaje", "hoy"].indexOf(k) < 0) paquete[k] = contexto[k] })
  if (imagen) paquete.foto = "El usuario adjunta una foto (normalmente de una carta)."
  paquete.mensaje = mensaje
  const texto = JSON.stringify(paquete)
  const mensajes = [{ role: "user", content: imagen ? [{ type: "text", text: texto }, { type: "image_url", image_url: { url: imagen } }] : texto }]
  const sesionOC = "cm-" + user.id + (conv ? "-" + conv : "")

  try {
    for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
      const ultima = vuelta === MAX_VUELTAS - 1
      const eleccion = llamarOpenClaw(token, url, agente, sesionOC, mensajes, ultima, escribiendo)
      if (!eleccion || !eleccion.message) {
        terminar("error", "", "El asistente no ha podido responder.")
        return error(502, "asistente_sin_respuesta", "El asistente no ha podido responder. Inténtalo de nuevo en un momento.")
      }
      const m = eleccion.message
      const llamadas = m.tool_calls || []
      if (!llamadas.length || ultima) {
        let respuesta = String(m.content || "").trim()
        if (!respuesta && llamadas.length) respuesta = "He tenido que parar: tu pregunta necesitaba demasiados pasos. Prueba a preguntarla por partes."
        if (!respuesta) { terminar("error", "", "Respuesta vacía."); return error(502, "asistente_sin_respuesta", "El asistente no ha podido responder. Inténtalo de nuevo en un momento.") }
        respuesta = respuesta.slice(0, 20000)
        terminar("done", respuesta)
        return e.json(200, { reply: respuesta, run: runId })
      }
      mensajes.push({ role: "assistant", content: m.content || "", tool_calls: llamadas })
      for (const ll of llamadas) {
        const f = ll.function || {}
        let args = {}
        try { args = JSON.parse(f.arguments || "{}") || {} } catch (_) {}
        const h = HERRAMIENTAS[f.name]
        pasos.push({ texto: h ? String(h.paso(args, user)).slice(0, 160) : "Herramienta desconocida", hecho: false }); guardar()
        const resultado = JSON.stringify(ejecutar(app, f.name, f.arguments, user, avisar))
        pasos.forEach(p => { p.hecho = true }); guardar()
        mensajes.push({ role: "tool", tool_call_id: ll.id, content: resultado.length > MAX_RESULTADO ? resultado.slice(0, MAX_RESULTADO) + "…(recortado)" : resultado })
      }
    }
  } catch (err) {
    console.log("[asistente] error: " + err)
    terminar("error", "", "Error en el servidor.")
    return error(500, "error_servidor", "Ha fallado algo en el servidor. Inténtalo de nuevo.")
  }
  terminar("error", "", "Sin respuesta.")
  return error(502, "asistente_sin_respuesta", "El asistente no ha podido responder.")
}

module.exports = { atender, HERRAMIENTAS, especificaciones }
