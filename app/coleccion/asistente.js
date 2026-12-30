// Asistente (rama izan/agente): chat con el agente de OpenClaw a través de PocketBase (/api/cm/asistente).
// Dudas de cartas, reglas y novedades de Magic, de las colecciones del grupo y de la app; también con una foto.
// Cada pregunta es un «run» en el servidor (assistant_runs): la app ve en vivo lo que va haciendo el agente
// con el realtime de PocketBase (y, si falla, preguntando cada 2 s). La conversación vive en el servidor.
// Usa api(), esc(), aviso(), abrirHoja() y sesion de comun/base.js, y copias, cacheCartas, nombreDe y fichaOracle de coleccion.js.
'use strict';
const AS = {runs: [], conv: '', carta: null, foto: null, esperando: false, cargada: false};
const AS_ABC = 'abcdefghijklmnopqrstuvwxyz0123456789';
const asId = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => AS_ABC[b % AS_ABC.length]).join('');
const asClave = () => 'cm_asistente_conv_' + (sesion && sesion.user ? sesion.user.id : 'nadie');
function asConv() {
  try { AS.conv = localStorage.getItem(asClave()) || ''; } catch (e) { AS.conv = ''; }
  if (!AS.conv) { AS.conv = asId(8); try { localStorage.setItem(asClave(), AS.conv); } catch (e) {} }
}

// ── Markdown sencillo y seguro: primero se escapa todo, luego se aplica el formato ──
// Los símbolos {W} {2/U} {T}… se pintan con los oficiales de Scryfall.
const asSimbolo = s => `<img class="simbolo" src="https://svgs.scryfall.io/card-symbols/${encodeURIComponent(s.replace(/\//g, '').toUpperCase())}.svg" alt="{${s}}">`;
function asEnLinea(t) {
  return t
    .replace(/\{([0-9WUBRGCXYZSTQEPH]{1,2}(?:\/[WUBRGCP2])?)\}/gi, (m, s) => asSimbolo(s))
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/https:\/\/(?:[\w-]+\.)?(?:scryfall\.com|wizards\.com|edhrec\.com)\/[^\s<)]*/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace(/^https:\/\//, '').slice(0, 48)}</a>`);
}
function asMarkdown(texto) {
  const out = [];
  let lista = null;
  const cerrar = () => { if (lista) { out.push(`</${lista}>`); lista = null; } };
  for (const l of esc(texto).split(/\r?\n/)) {
    let m;
    if ((m = l.match(/^\s*[-•]\s+(.*)/))) { if (lista !== 'ul') { cerrar(); out.push('<ul>'); lista = 'ul'; } out.push(`<li>${asEnLinea(m[1])}</li>`); }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (lista !== 'ol') { cerrar(); out.push('<ol>'); lista = 'ol'; } out.push(`<li>${asEnLinea(m[1])}</li>`); }
    else if ((m = l.match(/^#{1,3}\s+(.*)/))) { cerrar(); out.push(`<h4>${asEnLinea(m[1])}</h4>`); }
    else if (!l.trim()) cerrar();
    else { cerrar(); out.push(`<p>${asEnLinea(l)}</p>`); }
  }
  cerrar();
  return out.join('');
}

// ── Pantalla ──
const asPasos = pasos => (pasos || []).length ? `<ul class="as-pasos">${pasos.map(p => `<li class="${p.hecho ? 'hecho' : ''}">${esc(p.texto)}</li>`).join('')}</ul>` : '';
// Texto a medio escribir: cierra la negrita que aún no ha terminado, para no enseñar los asteriscos
function asParcial(t) {
  const linea = t.slice(t.lastIndexOf('\n') + 1);
  if ((linea.match(/\*\*/g) || []).length % 2 === 0) return t.replace(/\*$/, m => /\*\*$/.test(t) ? m : '');
  return /\*\*\s*$/.test(t) ? t.replace(/\*\*\s*$/, '') : t.replace(/\*$/, '') + '**';
}
// Fundido: envuelve cada palabra nueva en un <span> animado, una detrás de otra. La burbuja se vuelve a pintar varias
// veces por segundo, así que r.vivo recuerda cuándo entró cada palabra y el retraso (negativo) sigue la animación donde iba.
const AS_FUNDIDO = 450;                                    // ms; igual que la animación asAparece de asistente.css
function asFundir(html, r, ahora = Date.now()) {
  const trozos = html.match(/<[^>]*>|&[^;\s]+;|[^<&]+|&/g) || [];
  const letras = trozos.flatMap(t => t[0] === '<' ? [] : t[0] === '&' ? [t] : Array.from(t));
  const antes = r.vivo || {letras: [], palabras: []};
  let i = 0;
  while (i < antes.letras.length && antes.letras[i] === letras[i]) i++;
  const palabras = antes.palabras.filter(p => p.hasta <= i && ahora - p.t < AS_FUNDIDO), nuevas = [];
  while (i < letras.length) {
    const desde = i;
    while (i < letras.length && letras[i] !== ' ') i++;
    while (letras[i] === ' ') i++;
    nuevas.push({desde, hasta: i});
  }
  const paso = Math.min(40, 300 / (nuevas.length || 1));
  nuevas.forEach((p, n) => palabras.push({...p, t: ahora + n * paso}));
  r.vivo = {letras, palabras};
  if (!palabras.length) return html;
  let pos = 0, k = 0;
  return trozos.map(t => {
    if (t[0] === '<') return t;
    const suyas = t[0] === '&' ? [t] : Array.from(t), fin = pos + suyas.length;
    let out = '';
    while (pos < fin) {
      while (k < palabras.length && palabras[k].hasta <= pos) k++;
      const p = palabras[k], dentro = p && p.desde <= pos, hasta = Math.min(fin, dentro ? p.hasta : p ? p.desde : fin);
      const texto = suyas.slice(suyas.length - (fin - pos), suyas.length - (fin - hasta)).join('');
      out += dentro ? `<span class="as-nueva" style="animation-delay:${Math.round(p.t - ahora)}ms">${texto}</span>` : texto;
      pos = hasta;
    }
    return out;
  }).join('');
}
const asTrabajando = r => asPasos(r.steps) + (r.reply ? asFundir(asMarkdown(asParcial(r.reply)), r) : '') + '<div class="pensando"><span></span><span></span><span></span></div>';
function asBurbujas(r) {
  const u = `<div class="as-msg u">${r.thumb ? `<img class="as-foto" src="${esc(r.thumb)}" alt="Foto adjunta">` : ''}<p>${esc(r.question)}</p></div>`;
  if (r.state === 'working') return u + `<div class="as-msg a trabajando" data-run="${esc(r.id)}">${asTrabajando(r)}</div>`;
  if (r.state === 'error') return u + `<div class="as-msg a err"><p>${esc(r.error || 'No he podido responder.')}</p></div>`;
  const pasos = (r.steps || []).length ? `<details class="as-hecho"><summary>Lo que he hecho (${r.steps.length})</summary>${asPasos(r.steps)}</details>` : '';
  const texto = asMarkdown(r.reply || '');
  return u + `<div class="as-msg a">${pasos}${r.vivo ? asFundir(texto, r) : texto}</div>`;   // r.vivo: se acaba de escribir delante de ti
}
function asPintar() {
  const log = $('as-log'), abajo = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  log.innerHTML = `<div class="as-msg a"><p>¡Hola! Pregúntame lo que quieras de cualquier carta, de las reglas, de las colecciones del grupo o de cómo funciona la app. También puedes mandarme una foto de una carta.</p></div>`
    + (AS.cargada ? '' : '<p class="as-cargando">Cargando la conversación…</p>') + AS.runs.map(asBurbujas).join('');
  $('as-carta').hidden = !AS.carta;
  if (AS.carta) $('as-carta-nombre').textContent = AS.carta.nombre;
  $('as-foto-previa').hidden = !AS.foto;
  if (AS.foto) $('as-foto-mini').src = AS.foto.mini;
  $('as-enviar').disabled = AS.esperando;
  $('as-sugerencias').hidden = AS.runs.length > 0 || !AS.cargada;
  if (abajo || AS.esperando) requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
}
// Solo la burbuja que se está escribiendo. Acompaña al texto si ya estabas abajo; si has subido a leer, no te mueve.
function asPintarEnVivo(r) {
  const log = $('as-log'), b = log.querySelector(`[data-run="${r.id}"]`);
  const abajo = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  if (b) b.innerHTML = asTrabajando(r);
  if (abajo) log.scrollTop = log.scrollHeight;
}
async function asCargar() {
  AS.cargada = false; asPintar();
  try {
    const f = encodeURIComponent(`conversation='${AS.conv}'`);
    const j = await api('GET', `collections/assistant_runs/records?filter=${f}&sort=-created&perPage=40&fields=id,question,thumb,state,steps,reply,error,updated`);
    AS.runs = j.items.reverse();
    // Una pregunta que se quedó a medias (se cerró la app): si es reciente, se sigue esperando
    const pend = AS.runs.find(r => r.state === 'working' && Date.now() - new Date(r.updated.replace(' ', 'T')).getTime() < 5 * 60000);
    if (pend && !AS.esperando) asSeguir(pend);
  } catch (e) { AS.runs = []; }
  AS.cargada = true; asPintar();
}
function abrirAsistente(carta) {
  $('menu').hidden = true;
  asConv();
  AS.carta = carta || null;
  $('h-asistente').classList.remove('entera');
  abrirHoja('h-asistente');
  asCargar();
  setTimeout(() => $('as-texto').focus(), 60);
}
function asContexto() {
  const pantalla = location.hash.replace('#', '') || 'menu';
  const nombres = {menu: 'Mi santuario', col: 'Mi colección', maz: 'Mis mazos', lis: 'Mis listas', par: 'Partidas', gru: 'Grupo', entrar: 'Entrar'};
  const ctx = {pantalla: nombres[pantalla] || pantalla, app: 'Mi colección (' + (window.CM_VERSION || 'pruebas') + ')'};
  if (AS.carta) ctx.carta = AS.carta;
  return ctx;
}

// ── Seguir un run en vivo: realtime de PocketBase y, por si acaso, consultarlo cada 2 s ──
function asEscuchar(id, alCambiar) {
  let es = null, parado = false, t = 0;
  // Solo lo que cambia: la miniatura de la foto no se vuelve a mandar con cada trozo de texto
  const campos = 'id,state,steps,reply,error,updated';
  const tema = 'assistant_runs/' + id + '?options=' + encodeURIComponent(JSON.stringify({query: {fields: campos}}));
  const consultar = async () => {
    if (parado) return;
    try { alCambiar(await api('GET', 'collections/assistant_runs/records/' + id + '?fields=' + campos)); } catch (e) {}
    if (!parado) t = setTimeout(consultar, es && es.readyState === 1 ? 4000 : 2000);
  };
  try {
    es = new EventSource('/api/realtime');
    es.addEventListener('PB_CONNECT', ev => {
      const clientId = JSON.parse(ev.data).clientId;
      fetch('/api/realtime', {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: sesion.token},
        body: JSON.stringify({clientId, subscriptions: [tema]})}).catch(() => {});
    });
    es.addEventListener(tema, ev => { try { alCambiar(JSON.parse(ev.data).record); } catch (e) {} });
  } catch (e) { es = null; }
  t = setTimeout(consultar, 1500);
  return () => { parado = true; clearTimeout(t); if (es) es.close(); };
}
function asSeguir(r) {
  AS.esperando = true;
  let parar = null;
  const fin = () => { if (parar) parar(); clearTimeout(limite); AS.esperando = false; asPintar(); };
  const limite = setTimeout(() => { if (r.state === 'working') { r.state = 'error'; r.error = 'El asistente está tardando demasiado. Prueba otra vez.'; } fin(); }, 5 * 60000);
  parar = asEscuchar(r.id, rec => {
    if (!rec || rec.id !== r.id || (r.updated && rec.updated < r.updated)) return;   // un aviso atrasado no borra lo ya escrito
    Object.assign(r, rec);
    if (rec.state !== 'working') fin(); else asPintarEnVivo(r);
  });
  return {r, fin};
}
async function asEnviar(texto) {
  texto = String(texto || '').trim();
  if (!texto || AS.esperando) return;
  if (!navigator.onLine) return aviso('Sin conexión: el asistente necesita internet.');
  const foto = AS.foto;
  const r = {id: asId(15), question: texto, thumb: foto ? foto.mini : '', state: 'working', steps: []};
  AS.runs.push(r); AS.foto = null; $('as-texto').value = ''; asAjustar();
  const seg = asSeguir(r); asPintar();
  try {
    const j = await api('POST', 'cm/asistente', {message: texto, contexto: asContexto(), conversacion: AS.conv, run: r.id,
      ...(foto ? {imagen: foto.grande, miniatura: foto.mini} : {})});
    if (r.state === 'working') { r.state = 'done'; r.reply = j.reply; }
    seg.fin();
  } catch (err) {
    // Conexión cortada (sin respuesta o el túnel cortando a los 100 s): el servidor sigue y la respuesta llega por el run.
    if (!err.status || err.status === 502 && !err.message.includes('asistente') || err.status === 504 || err.status === 524) return;
    if (r.state === 'working') { r.state = 'error'; r.error = err.status === 401 ? 'La sesión ha caducado. Vuelve a entrar.' : err.message; }
    seg.fin();
  }
}
// El cuadro de texto crece con lo que escribes (hasta 5 líneas)
function asAjustar() { const t = $('as-texto'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 132) + 'px'; }

// ── Foto: se reduce en el móvil (1280 px para el asistente y una miniatura para la conversación) ──
function asReducir(img, lado, calidad) {
  const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', calidad);
}
$('as-archivo').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (!/^image\//.test(f.type)) return aviso('Eso no es una foto');
  const url = URL.createObjectURL(f), img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    let grande = asReducir(img, 1280, .85);
    if (grande.length > 3400000) grande = asReducir(img, 1024, .7);
    AS.foto = {grande, mini: asReducir(img, 240, .7)};
    if (!$('as-texto').value) $('as-texto').value = '¿Qué carta es esta? Explícamela.';
    asPintar(); $('as-texto').focus();
  };
  img.onerror = () => { URL.revokeObjectURL(url); aviso('No he podido abrir la foto'); };
  img.src = url;
});
$('as-camara').addEventListener('click', () => $('as-archivo').click());
$('as-quitar-foto').addEventListener('click', () => { AS.foto = null; asPintar(); });

$('m-asistente').addEventListener('click', () => abrirAsistente(null));
$('f-preguntar').addEventListener('click', () => {
  const c = (typeof copias !== 'undefined' ? copias : []).find(x => x.oracle_id === fichaOracle);
  const d = c && typeof cacheCartas !== 'undefined' ? cacheCartas[c.scryfall_id] : null;
  abrirAsistente(c ? {nombre: nombreDe(d, c), oracle_id: c.oracle_id, scryfall_id: c.scryfall_id} : null);
});
$('as-quitar-carta').addEventListener('click', () => { AS.carta = null; asPintar(); });
$('as-form').addEventListener('submit', e => { e.preventDefault(); asEnviar($('as-texto').value); });
$('as-texto').addEventListener('input', asAjustar);
$('as-texto').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); asEnviar($('as-texto').value); } });
$('as-sugerencias').addEventListener('click', e => { const b = e.target.closest('button'); if (b) asEnviar(b.textContent); });
$('as-nueva').addEventListener('click', () => {
  if (!AS.runs.length || AS.esperando) return;
  AS.conv = asId(8); try { localStorage.setItem(asClave(), AS.conv); } catch (e) {}
  AS.runs = []; asPintar(); aviso('Conversación nueva');
});

// ── Arrastrar los paneles por la barra de arriba: hacia abajo se cierran; el asistente, hacia arriba, ocupa toda la pantalla ──
document.querySelectorAll('.hoja .asa').forEach(asa => {
  const hoja = asa.parentNode, crece = hoja.id === 'h-asistente';
  let y0 = null, alto = 0, dy = 0, fin = 0, rastro = [];   // rastro: por dónde ha pasado el dedo justo antes de soltar
  const limpiar = () => { clearTimeout(fin); hoja.classList.remove('suelta'); hoja.style.transform = hoja.style.height = hoja.style.maxHeight = ''; };
  asa.addEventListener('pointerdown', e => {
    if (y0 !== null || e.button) return;
    limpiar(); y0 = e.clientY; dy = 0; rastro = []; alto = hoja.offsetHeight; asa.setPointerCapture(e.pointerId);
  });
  asa.addEventListener('pointermove', e => {
    if (y0 === null) return;
    dy = e.clientY - y0; rastro = [...rastro.filter(p => e.timeStamp - p.t < 150), {t: e.timeStamp, dy}];
    if (dy >= 0 || !crece) { hoja.style.height = hoja.style.maxHeight = ''; hoja.style.transform = `translateY(${Math.max(0, dy)}px)`; }
    else { hoja.style.transform = ''; hoja.style.maxHeight = '100%'; hoja.style.height = Math.min(alto - dy, hoja.parentNode.clientHeight) + 'px'; }
  });
  const soltar = e => {
    if (y0 === null) return;
    const ult = rastro.filter(p => e.timeStamp - p.t < 150), vel = ult.length > 1 ? (dy - ult[0].dy) / (e.timeStamp - ult[0].t) : 0;   // px por ms al soltar
    const rapido = Math.abs(dy) > 30 && vel * dy > 0 && Math.abs(vel) > .25, entera = hoja.classList.contains('entera');
    y0 = null;
    if (e.type === 'pointercancel') return limpiar();
    hoja.classList.add('suelta');
    if (dy > alto * .33 || rapido && dy > 0 && !entera) { hoja.style.transform = 'translateY(100%)'; fin = setTimeout(() => { limpiar(); cerrarHojas(); }, 230); return; }
    if (crece && (dy < -60 || rapido && dy < 0)) hoja.classList.add('entera');
    else if (entera && (dy > 60 || rapido && dy > 0)) hoja.classList.remove('entera');
    hoja.style.transform = hoja.style.height = hoja.style.maxHeight = ''; fin = setTimeout(limpiar, 260);
  };
  asa.addEventListener('pointerup', soltar); asa.addEventListener('pointercancel', soltar);
});
// Al abrirse el teclado la conversación se encoge: si estabas al final, sigues viendo el final
let asAlFinal = true;
$('as-log').addEventListener('scroll', () => { const l = $('as-log'); asAlFinal = l.scrollHeight - l.scrollTop - l.clientHeight < 80; });
if (window.ResizeObserver) new ResizeObserver(() => { if (asAlFinal) $('as-log').scrollTop = $('as-log').scrollHeight; }).observe($('as-log'));
