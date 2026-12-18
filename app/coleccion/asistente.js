// Asistente (rama izan/agente): chat con el agente de OpenClaw a través de PocketBase (/api/cm/asistente).
// Resuelve dudas de cartas, reglas y novedades de Magic, y de cómo se usa la app. La clave de OpenClaw nunca
// llega al móvil: la pone el servidor. Usa api(), esc(), aviso(), abrirHoja(), sesion y fichaOracle de coleccion.js.
'use strict';
const AS = {msgs: [], conv: '', carta: null, esperando: false};
const AS_MAX = 60;                       // mensajes que se guardan en el móvil
const asClave = () => 'cm_asistente_' + (sesion && sesion.user ? sesion.user.id : 'nadie');
function asCargar() {
  try { const g = JSON.parse(localStorage.getItem(asClave()) || 'null'); if (g) { AS.msgs = g.msgs || []; AS.conv = g.conv || ''; return; } } catch (e) {}
  AS.msgs = []; AS.conv = '';
}
function asGuardar() { try { localStorage.setItem(asClave(), JSON.stringify({msgs: AS.msgs.slice(-AS_MAX), conv: AS.conv})); } catch (e) {} }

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
  const lineas = esc(texto).split(/\r?\n/), out = [];
  let lista = null;
  const cerrar = () => { if (lista) { out.push(`</${lista}>`); lista = null; } };
  for (const l of lineas) {
    let m;
    if ((m = l.match(/^\s*[-•]\s+(.*)/))) { if (lista !== 'ul') { cerrar(); out.push('<ul>'); lista = 'ul'; } out.push(`<li>${asEnLinea(m[1])}</li>`); }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (lista !== 'ol') { cerrar(); out.push('<ol>'); lista = 'ol'; } out.push(`<li>${asEnLinea(m[1])}</li>`); }
    else if ((m = l.match(/^#{1,3}\s+(.*)/))) { cerrar(); out.push(`<h4>${asEnLinea(m[1])}</h4>`); }
    else if (!l.trim()) { cerrar(); }
    else { cerrar(); out.push(`<p>${asEnLinea(l)}</p>`); }
  }
  cerrar();
  return out.join('');
}

// ── Pantalla ──
function asPintar() {
  const log = $('as-log');
  const saludo = `<div class="as-msg a"><p>¡Hola! Pregúntame lo que quieras de cualquier carta, de las reglas o de cómo funciona la app.</p></div>`;
  log.innerHTML = saludo + AS.msgs.map(m => `<div class="as-msg ${m.r}${m.err ? ' err' : ''}">${m.r === 'u' ? `<p>${esc(m.t)}</p>` : asMarkdown(m.t)}</div>`).join('')
    + (AS.esperando ? '<div class="as-msg a pensando"><span></span><span></span><span></span></div>' : '');
  $('as-carta').hidden = !AS.carta;
  if (AS.carta) $('as-carta-nombre').textContent = AS.carta.nombre;
  $('as-enviar').disabled = AS.esperando;
  $('as-sugerencias').hidden = AS.msgs.length > 0;
  requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
}
function abrirAsistente(carta) {
  $('menu').hidden = true;
  asCargar();
  AS.carta = carta || null;
  abrirHoja('h-asistente'); asPintar();
  setTimeout(() => $('as-texto').focus(), 60);
}
function asContexto() {
  const pantalla = location.hash.replace('#', '') || 'menu';
  const nombres = {menu: 'Mi santuario', col: 'Mi colección', maz: 'Mis mazos', lis: 'Mis listas', par: 'Partidas', gru: 'Grupo', entrar: 'Entrar'};
  const ctx = {pantalla: nombres[pantalla] || pantalla, app: 'Mi colección (' + (window.CM_VERSION || 'pruebas') + ')'};
  if (AS.carta) ctx.carta = AS.carta;
  return ctx;
}
async function asEnviar(texto) {
  texto = String(texto || '').trim();
  if (!texto || AS.esperando) return;
  if (!navigator.onLine) return aviso('Sin conexión: el asistente necesita internet.');
  AS.msgs.push({r: 'u', t: texto}); AS.esperando = true; $('as-texto').value = ''; asAjustar(); asPintar();
  try {
    const j = await api('POST', 'cm/asistente', {message: texto, contexto: asContexto(), conversacion: AS.conv});
    AS.msgs.push({r: 'a', t: j.reply || 'No he recibido respuesta. Prueba otra vez.'});
  } catch (err) {
    AS.msgs.push({r: 'a', err: true, t: err.status === 401 ? 'La sesión ha caducado. Vuelve a entrar.' : (err.message || 'No he podido hablar con el asistente.')});
  }
  AS.esperando = false; asGuardar(); asPintar();
}
// El cuadro de texto crece con lo que escribes (hasta 5 líneas)
function asAjustar() { const t = $('as-texto'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 132) + 'px'; }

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
  if (!AS.msgs.length) return;
  AS.msgs = []; AS.conv = Math.random().toString(36).slice(2, 10); asGuardar(); asPintar();
  aviso('Conversación nueva');
});
