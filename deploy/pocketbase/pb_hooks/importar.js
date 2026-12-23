// Importaciones en el servidor (tabla «imports»). Lo carga importar.pb.js con require().
// Hace lo mismo que hacía el móvil al pegar una lista o importar el CSV de ManaBox, pero aquí,
// para que se pueda cerrar la app mientras tanto.
//
// Scryfall (CLAUDE.md): /cards/search, /cards/named, /cards/random y /cards/collection, 2 por segundo;
// el resto, 10 por segundo; un 429 bloquea 30 s. El servidor manda su propio User-Agent.

const SF = "https://api.scryfall.com"
const IDIOMAS = ["en", "es", "fr", "de", "it", "pt", "ja", "ko", "ru", "zhs", "zht", "ph"]
const ESTADOS = ["trade", "private", "undecided"]
const CONSERVACION = ["near_mint", "excellent", "good", "light_played", "played", "poor"]
const IDIOMA_MB = { zh_CN: "zhs", zh_TW: "zht" }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/   // Scryfall rechaza el lote entero si uno no es válido
const MAX_COPIAS = 20000          // por importación
const CERROJO = "cm_importando"   // en $app.store(): que no vayan dos a la vez a Scryfall
const CADUCA = 15 * 60 * 1000     // una importación «working» sin moverse en 15 min se retoma
const MAX_REINTENTOS = 5         // veces que vuelve a la cola si Scryfall pide esperar

const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
const fecha = ms => new Date(ms).toISOString().replace("T", " ")
const cara0 = c => (c.card_faces || [])[0] || {}
const oracleDe = c => c.oracle_id || cara0(c).oracle_id
const nombreImpreso = c => c.printed_name || cara0(c).printed_name || ""
const nombresDe = c => [c.name].concat((c.card_faces || []).map(f => f.name)).map(norm)
// Cartas de dos caras: Scryfall las encuentra por el nombre de la cara de delante, no por "A // B"
const delante = n => String(n).split(/\s+\/\/?\s+/)[0]

// ── Scryfall ──
function nuevoSf() { return { lento: 0, rapido: 0, bloqueo: 0, peticiones: 0 } }
function sf(ctx, ruta, cuerpo) {
  const k = /^\/cards\/(search|named|random|collection)/.test(ruta) ? "lento" : "rapido"
  for (let intento = 0; intento < 4; intento++) {
    const espera = Math.max(ctx[k], ctx.bloqueo) - Date.now()
    if (espera > 0) sleep(espera)
    ctx[k] = Date.now() + (k === "lento" ? 520 : 110)
    ctx.peticiones++
    const r = $http.send({
      url: SF + ruta, method: cuerpo ? "POST" : "GET", timeout: 60,
      headers: Object.assign({ Accept: "application/json", "User-Agent": "CartonesMagicos/1.0" }, cuerpo ? { "Content-Type": "application/json" } : {}),
      body: cuerpo ? JSON.stringify(cuerpo) : "",
    })
    // Un 429 bloquea 30 s: se espera 30, 60 y 90 s; si sigue, la importación vuelve a la cola y se retoma más tarde
    if (r.statusCode === 429) { ctx.bloqueo = Date.now() + 30000 * (intento + 1); continue }
    if (r.statusCode === 404) return null
    if (r.statusCode >= 400) throw new Error("Scryfall " + r.statusCode + ((r.json && r.json.details) ? ": " + r.json.details : ""))
    return r.json
  }
  const e = new Error("Scryfall pide esperar"); e.reintentar = true; throw e
}
function porLotes(ctx, identificadores, alAvanzar) {   // /cards/collection de 75 en 75
  const out = []
  for (let i = 0; i < identificadores.length; i += 75) {
    const j = sf(ctx, "/cards/collection", { identifiers: identificadores.slice(i, i + 75) })
    if (j && j.data) for (const c of j.data) out.push(c)
    if (alAvanzar) alAvanzar(Math.min(i + 75, identificadores.length))
  }
  return out
}

// ── Lista pegada: "1 Sol Ring (CMM) 410 *F*", "4x Forest", "Anillo solar"… (igual que en el móvil) ──
const RE_LINEA = /^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([^\s*]+))?)?((?:\s+\*[A-Za-z]+\*)*)\s*$/
const TITULOS = /^(commander|comandante|deck|mazo|sideboard|banquillo|maybeboard|companion|compañero|about|name .*|creatures?|criaturas?|lands?|tierras?)\s*:?\s*$/i
function leerLineas(texto) {
  const out = []
  for (let l of String(texto).split(/\r?\n/)) {
    l = l.replace(/\s+#.*$/, "").trim()
    if (!l || l.indexOf("//") === 0 || /:$/.test(l) || TITULOS.test(l)) continue
    const m = l.match(RE_LINEA); if (!m) continue
    const marcas = (m[5] || "").toUpperCase()
    out.push({ texto: l, cant: Math.max(1, Math.min(99, +(m[1] || 1))), nombre: m[2].trim(), set: m[3] ? m[3].toLowerCase() : "", num: m[4] || "",
      fin: marcas.indexOf("*E*") >= 0 ? "etched" : marcas.indexOf("*F*") >= 0 ? "foil" : "nonfoil", carta: null })
  }
  return out
}

function importarLista(ctx, texto, op, avanza) {
  const ls = leerLineas(texto)
  const total = ls.length
  avanza("buscando", 0, total)
  // 1) De golpe: por edición y número si los trae; si no, por nombre en inglés
  porLotes(ctx, ls.map(x => x.set && x.num ? { set: x.set, collector_number: x.num } : { name: delante(x.nombre) }), n => avanza("buscando", Math.round(n / 2), total))
    .forEach(c => {
      if (c.digital) return   // MTGO o Arena: no son cartas de papel
      const nombres = nombresDe(c)
      for (const x of ls) if (!x.carta && (x.set && x.num ? x.set === c.set && x.num === c.collector_number : nombres.indexOf(norm(delante(x.nombre))) >= 0)) x.carta = c
    })
  // 1b) Edición y número que no aparecen: por nombre
  const sinEd = ls.filter(x => !x.carta && x.set)
  porLotes(ctx, sinEd.map(x => ({ name: delante(x.nombre) }))).forEach(c => {
    if (c.digital) return
    const nombres = nombresDe(c)
    for (const x of sinEd) if (!x.carta && nombres.indexOf(norm(delante(x.nombre))) >= 0) { x.carta = c; x.otraEd = true }
  })
  // 2) Las que faltan: puede que estén en español
  const faltan = ls.filter(x => !x.carta)
  faltan.forEach((x, i) => {
    const j = sf(ctx, "/cards/search?include_multilingual=true&unique=prints&q=" + encodeURIComponent(x.nombre + " lang:es"))
    const c = ((j && j.data) || []).find(c => !c.digital && norm(nombreImpreso(c)) === norm(x.nombre))
    if (c) { x.carta = c; x.nombreEs = nombreImpreso(c) }
    avanza("buscando", Math.round(total / 2 + (i + 1) / faltan.length * total / 2), total)
  })
  // 3) La impresión en el idioma elegido, si Scryfall la tiene
  const enIdioma = {}
  const copias = []
  for (const x of ls.filter(x => x.carta)) {
    let c = x.carta
    // «auto» (meter muchas cartas sin preguntar): cada carta en el idioma en que se escribió su nombre
    const lang = op.lang === "auto" ? (x.nombreEs ? "es" : "en") : op.lang
    if (c.lang !== lang) {
      const k = c.set + "/" + c.collector_number + "/" + lang
      if (!(k in enIdioma)) enIdioma[k] = sf(ctx, "/cards/" + encodeURIComponent(c.set) + "/" + encodeURIComponent(c.collector_number) + "/" + lang)
      if (enIdioma[k] && enIdioma[k].id) c = enIdioma[k]
    }
    const acabados = c.finishes || ["nonfoil"]
    const datos = { scryfall_id: c.id, oracle_id: oracleDe(c), lang, finish: acabados.indexOf(x.fin) >= 0 ? x.fin : acabados[0],
      condition: "", status: op.status, location_id: op.location_id, name_en: x.carta.name,
      name_es: lang === "es" ? (nombreImpreso(c) || x.nombreEs || "") : "" }
    for (let i = 0; i < x.cant; i++) copias.push(datos)
  }
  return { copias, resultado: {
    lines: total,
    not_found: ls.filter(x => !x.carta).map(x => x.texto).slice(0, 500),
    other_edition: ls.filter(x => x.otraEd).length,
  } }
}

// ── CSV de ManaBox (trae el Scryfall ID de cada carta) ──
function leerCSV(texto) {
  const filas = []; let fila = [], campo = "", comillas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (comillas) { if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++ } else comillas = false } else campo += c }
    else if (c === '"') comillas = true
    else if (c === ",") { fila.push(campo); campo = "" }
    else if (c === "\n" || c === "\r") { if (c === "\r" && texto[i + 1] === "\n") i++; fila.push(campo); filas.push(fila); fila = []; campo = "" }
    else campo += c
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila) }
  const cab = (filas.shift() || []).map(x => x.trim().replace(/^\uFEFF/, ""))
  return filas.filter(f => f.length > 1).map(f => { const o = {}; cab.forEach((k, j) => { o[k] = (f[j] || "").trim() }); return o })
}

function importarManaBox(ctx, texto, op, avanza) {
  const todas = leerCSV(String(texto)).filter(x => x["Scryfall ID"])
  const proxies = todas.filter(x => x["Proxy"] === "true").length
  const filas = todas.filter(x => x["Proxy"] !== "true")
  const ids = []; const visto = {}
  for (const x of filas) { const id = x["Scryfall ID"].toLowerCase(); if (!visto[id] && UUID.test(id)) { visto[id] = 1; ids.push(id) } }
  avanza("buscando", 0, ids.length)
  const cartas = {}
  porLotes(ctx, ids.map(id => ({ id })), n => avanza("buscando", n, ids.length)).forEach(c => { cartas[c.id] = c })
  const copias = []; const desconocidas = []; let caras = 0, baratas = 0
  for (const x of filas) {
    const c = cartas[x["Scryfall ID"].toLowerCase()]
    if (!c) { desconocidas.push(x["Name"] || x["Scryfall ID"]); continue }
    const p = c.prices || {}
    const precio = p.eur != null ? +p.eur : p.eur_foil != null ? +p.eur_foil : (parseFloat(x["Purchase price"]) || 0)
    let lang = IDIOMA_MB[x["Language"]] || x["Language"] || "en"; if (IDIOMAS.indexOf(lang) < 0) lang = "en"
    const fin = x["Foil"] === "foil" ? "foil" : x["Foil"] === "etched" ? "etched" : "nonfoil"
    const acabados = c.finishes || ["nonfoil"]
    const cara = precio >= 1
    const ubi = op.mode === "uno" ? op.location_id : (cara ? op.location_expensive : op.location_cheap)
    const datos = { scryfall_id: c.id, oracle_id: oracleDe(c), lang, finish: acabados.indexOf(fin) >= 0 ? fin : "nonfoil",
      condition: CONSERVACION.indexOf(x["Condition"]) >= 0 ? x["Condition"] : "", status: op.status, location_id: ubi,
      name_en: x["Name"] || c.name, name_es: lang === "es" ? nombreImpreso(c) : "" }
    const cant = Math.max(1, Math.min(999, parseInt(x["Quantity"]) || 1))
    for (let i = 0; i < cant; i++) copias.push(datos)
    if (cara) caras += cant; else baratas += cant
  }
  return { copias, resultado: { proxies, unknown: desconocidas.length, unknown_names: desconocidas.slice(0, 200), expensive: caras, cheap: baratas } }
}

// ── Opciones: solo valores válidos y ubicaciones del propio usuario ──
function limpiarOpciones(app, rec) {
  let o = {}
  try { o = JSON.parse(rec.getString("options") || "{}") || {} } catch (e) {}
  const dueno = rec.getString("owner")
  let ajena = false
  const ubi = id => {
    if (!id) return ""
    try { const l = app.findRecordById("locations", String(id)); if (l.getString("owner") === dueno) return l.id } catch (e) {}
    ajena = true; return ""
  }
  const op = {
    lang: o.lang === "auto" || IDIOMAS.indexOf(o.lang) >= 0 ? o.lang : "auto",
    status: ESTADOS.indexOf(o.status) >= 0 ? o.status : "undecided",
    mode: o.mode === "uno" ? "uno" : "reparto",
    location_id: ubi(o.location_id), location_expensive: ubi(o.location_expensive), location_cheap: ubi(o.location_cheap),
  }
  if (rec.getString("kind") === "list") op.mode = "uno"
  return { op, ajena }
}

// ── Una importación ──
function procesarUna(app, rec, ctx) {
  let reintentos = 0
  try { reintentos = (JSON.parse(rec.getString("progress") || "{}") || {}).retries || 0 } catch (e) {}
  rec.set("state", "working"); rec.set("progress", { phase: "buscando", done: 0, total: 0, retries: reintentos }); app.save(rec)
  let ultima = 0
  const avanza = (fase, hechas, total) => {
    if (Date.now() - ultima < 2000 && hechas < total) return   // no guardar más de una vez cada 2 s
    ultima = Date.now(); rec.set("progress", { phase: fase, done: hechas, total, retries: reintentos }); app.save(rec)
  }
  try {
    const { op, ajena } = limpiarOpciones(app, rec)
    const r = rec.getString("kind") === "manabox" ? importarManaBox(ctx, rec.getString("source"), op, avanza) : importarLista(ctx, rec.getString("source"), op, avanza)
    if (r.copias.length > MAX_COPIAS) throw new Error("Demasiadas cartas de una vez (" + r.copias.length + "); el máximo es " + MAX_COPIAS)
    rec.set("progress", { phase: "guardando", done: 0, total: r.copias.length }); app.save(rec)
    const dueno = rec.getString("owner")
    // Todo o nada: si el servidor se para a medias, no quedan copias sueltas ni duplicadas al retomarla
    app.runInTransaction(tx => {
      const col = tx.findCollectionByNameOrId("copies")
      for (const d of r.copias) {
        const c = new Record(col)
        c.set("owner", dueno)
        for (const k in d) c.set(k, d[k])
        tx.save(c)
      }
      const fresca = tx.findRecordById("imports", rec.id)
      fresca.set("state", "done")
      fresca.set("progress", { phase: "hecho", done: r.copias.length, total: r.copias.length })
      fresca.set("result", Object.assign({ added: r.copias.length, foreign_location: ajena }, r.resultado))
      tx.save(fresca)
    })
    return { copias: r.copias.length }
  } catch (err) {
    const otraVez = err && err.reintentar && reintentos < MAX_REINTENTOS
    try {
      const fresca = app.findRecordById("imports", rec.id)
      if (otraVez) { fresca.set("state", "pending"); fresca.set("progress", { phase: "esperando", done: 0, total: 0, retries: reintentos + 1 }) }
      else { fresca.set("state", "error"); fresca.set("result", { added: 0, error: String(err && err.message || err) }) }
      app.save(fresca)
    } catch (e) {}   // la han borrado mientras tanto
    return { copias: 0, esperar: otraVez }
  }
}

// Reserva una importación en la propia base, en una sola orden: el cerrojo de $app.store() solo vale dentro de un PocketBase,
// y puede haber dos con la misma carpeta de datos. Solo hay una «working» a la vez, para no pasar el límite de Scryfall.
function reservar(app, id) {
  const limite = fecha(Date.now() - CADUCA)
  const r = app.nonconcurrentDB().newQuery(
    "UPDATE imports SET state = 'working', updated = {:ahora} WHERE id = {:id}" +
    " AND (state IN ('pending', '') OR (state = 'working' AND updated < {:limite}))" +
    " AND NOT EXISTS (SELECT 1 FROM imports WHERE state = 'working' AND updated >= {:limite})"
  ).bind({ id, limite, ahora: fecha(Date.now()) }).execute()
  return r.rowsAffected() > 0
}

// Recoge las pendientes (y las que se quedaron «working» sin moverse) y las hace una detrás de otra.
function procesar(app) {
  const store = app.store()
  const ocupado = store.get(CERROJO)
  if (ocupado && Date.now() - ocupado < CADUCA) return { busy: true, done: 0 }
  store.set(CERROJO, Date.now())
  const ctx = nuevoSf()
  let hechas = 0, copias = 0
  try {
    for (;;) {
      const recs = app.findRecordsByFilter("imports", "state = 'pending' || state = '' || (state = 'working' && updated < {:limite})", "created", 1, 0, { limite: fecha(Date.now() - CADUCA) })
      if (!recs || !recs.length) break
      if (!reservar(app, recs[0].id)) { if (!hechas) return { busy: true, done: 0 }; break }   // la lleva el otro PocketBase
      store.set(CERROJO, Date.now())
      const r = procesarUna(app, recs[0], ctx)
      copias += r.copias; hechas++
      if (r.esperar) break   // Scryfall nos ha frenado: se sigue en el próximo minuto
    }
  } finally {
    store.remove(CERROJO)
  }
  return { busy: false, done: hechas, copies: copias, scryfall: ctx.peticiones }
}

module.exports = { procesar, leerLineas, leerCSV }
