// Mi colección (fase 1). Sin frameworks: PocketBase por su API REST y Scryfall con sus límites.
// Usa $, esc, norm, sesion, api, todos, aviso y las hojas de base.js.
'use strict';
// ── Textos de la app (glosario de docs/NORMAS.md) ──
const IDIOMA = {es:'Español', en:'Inglés', fr:'Francés', de:'Alemán', it:'Italiano', pt:'Portugués', ja:'Japonés', ko:'Coreano', ru:'Ruso', zhs:'Chino simp.', zht:'Chino trad.', ph:'Phyrexiano'};
const ACABADO = {nonfoil:'Normal', foil:'Foil', etched:'Etched'};
const ESTADO = {undecided:'Sin decidir', trade:'Para cambio', private:'Privada'};
const TIPO_UBI = {binder:'Carpeta', box:'Caja', bulk:'Bulk'};

// ── Scryfall: límites de CLAUDE.md (search, named, random y collection: 2/s; el resto: 10/s; un 429 bloquea 30 s) ──
const SF = 'https://api.scryfall.com', sfMem = new Map(), sfNext = {rapido: 0, lento: 0};
async function sf(ruta, opciones = {}) {
  const clave = ruta + (opciones.body || '');
  if (sfMem.has(clave)) return sfMem.get(clave);
  const k = /^\/cards\/(search|named|random|collection)/.test(ruta) ? 'lento' : 'rapido';
  while (Date.now() < sfNext[k]) await new Promise(r => setTimeout(r, sfNext[k] - Date.now()));
  sfNext[k] = Date.now() + (k === 'lento' ? 520 : 110);
  const r = await fetch(SF + ruta, {method: opciones.body ? 'POST' : 'GET', headers: {Accept: 'application/json', ...(opciones.body ? {'Content-Type': 'application/json'} : {})}, body: opciones.body});
  if (r.status === 429) { sfNext.rapido = sfNext.lento = Date.now() + 30000; throw new Error('Scryfall pide esperar 30 segundos'); }
  const j = await r.json();
  if (!r.ok && r.status !== 404) throw new Error(j.details || ('Scryfall ' + r.status));
  if (r.ok) sfMem.set(clave, j);
  return r.ok ? j : null;
}
// Datos de cada impresión, guardados 24 h en el móvil (Scryfall pide guardar al menos 24 h)
const DIA = 864e5;
let cacheCartas = {};
const CACHE_V = 5;   // súbelo si cambia lo que se guarda de cada carta
try { cacheCartas = JSON.parse(localStorage.getItem('cm_cartas') || '{}'); } catch (e) {}
for (const k in cacheCartas) if (cacheCartas[k].v !== CACHE_V) delete cacheCartas[k];
// Lo impreso solo se guarda si está en español: en los demás idiomas (japonés, alemán…) la carta se lee en inglés,
// como en Cardmarket, aunque la imagen sí es la de esa edición.
function resumirCarta(c) {
  const cara = (c.card_faces || [])[0] || {}, es = c.lang === 'es';
  const img = c.image_uris || cara.image_uris || {};
  return {v: CACHE_V, t: Date.now(), n: c.name, pn: es && (c.printed_name || cara.printed_name) || '', o: c.oracle_id || cara.oracle_id,
    s: c.set, sn: c.set_name, cn: c.collector_number, l: c.lang,
    tl: es && (c.printed_type_line || cara.printed_type_line) || c.type_line || cara.type_line || '',
    te: cara.type_line || c.type_line || '',                       // tipo en inglés, para ordenar
    col: c.colors || cara.colors || [], ci: c.color_identity || [], cmc: c.cmc || 0, pm: c.produced_mana || [],
    tx: es && (c.printed_text || cara.printed_text) || c.oracle_text || cara.oracle_text || '',
    img: img.normal || '', mini: img.small || img.normal || '', fin: c.finishes || ['nonfoil'],
    eur: c.prices && c.prices.eur != null ? +c.prices.eur : (c.prices && c.prices.eur_foil != null ? +c.prices.eur_foil : null),
    ef: c.prices && c.prices.eur_foil != null ? +c.prices.eur_foil : null,   // precio de la foil
    er: c.edhrec_rank || null};                                             // puesto en EDHREC: cuanto más bajo, más se juega
}
function guardarCache() { try { localStorage.setItem('cm_cartas', JSON.stringify(cacheCartas)); } catch (e) {} }
async function datosDe(ids) {
  const faltan = [...new Set(ids)].filter(id => !cacheCartas[id] || !cacheCartas[id].te || Date.now() - cacheCartas[id].t > DIA);
  for (let i = 0; i < faltan.length; i += 75) {
    const j = await sf('/cards/collection', {body: JSON.stringify({identifiers: faltan.slice(i, i + 75).map(id => ({id}))})});
    (j && j.data || []).forEach(c => { cacheCartas[c.id] = resumirCarta(c); });
  }
  if (faltan.length) guardarCache();
}
const nombreDe = (d, copia) => (d && d.pn) || (copia && copia.lang === 'es' && copia.name_es) || (d && d.n) || (copia && copia.name_en) || 'Carta';

// ── Mi colección ──
let copias = [], ubicaciones = [];
AL_MOSTRAR.push(m => { if (m === 'col') pintar(); });
AL_SALIR.push(() => { copias = []; ubicaciones = []; sitio = null; });
AL_ENTRAR.push(async () => {
  cargando = true; pintarSitios();
  cargarImportaciones();
  try { await cargar(); } catch (e) { cargando = false; $('lista-sitios').innerHTML = `<p class="vacio">No se ha podido cargar: ${esc(e.message)}</p>`; }
});
async function cargar() {
  [copias, ubicaciones] = await Promise.all([todos('copies', '&sort=-added_at'), todos('locations', '&sort=name')]);
  cargando = false; pintar();
  await datosDe(copias.map(c => c.scryfall_id));
  pintar();
}
// ── Orden de carpeta (ideas de Miguel): colores WUBRG, multicolor por número de colores, incoloras, tierras.
// Dentro de cada grupo, por tipo de carta y de menor a mayor coste.
const WUBRG = 'WUBRG', COLOR = {W: 'Blanco', U: 'Azul', B: 'Negro', R: 'Rojo', G: 'Verde'};
// Orden de tipos: el de Moxfield según Miguel (primero las criaturas). Cambiar aquí si hace falta.
const TIPOS = [['Creature', 'Criaturas'], ['Planeswalker', 'Planeswalkers'], ['Battle', 'Batallas'], ['Instant', 'Instantáneos'],
  ['Sorcery', 'Conjuros'], ['Artifact', 'Artefactos'], ['Enchantment', 'Encantamientos'], ['Land', 'Tierras']];
const tipoDe = d => { const te = (d && d.te) || ''; const i = TIPOS.findIndex(([en]) => te.includes(en)); return i < 0 ? TIPOS.length : i; };
const ordenColores = cs => [...cs].sort((a, b) => WUBRG.indexOf(a) - WUBRG.indexOf(b)).join('');
function grupoDe(d) {
  if (!d || !d.te) return {k: 'z', t: 'Cargando…'};
  if (d.te.includes('Land') && !d.te.includes('Creature')) {
    const da = (d.pm || []).filter(c => WUBRG.includes(c));
    const [n, t] = d.te.includes('Basic') ? [0, 'Básicas'] : da.length >= 4 ? [4, 'De todos los colores'] : da.length === 3 ? [3, 'De tres colores'] : da.length === 2 ? [2, 'De dos colores'] : da.length === 1 ? [1, 'De un color'] : [5, 'Incoloras'];
    return {k: 't' + n, t: 'Tierras · ' + t, sub: ordenColores(da)};
  }
  const c = ordenColores(d.col || []);
  if (!c) return {k: 'n', t: 'Artefactos e incoloras'};
  if (c.length === 1) return {k: 'c' + WUBRG.indexOf(c), t: COLOR[c], sim: c};
  // multicolor: por número de colores y, dentro, por combinación en orden blanco, azul, negro, rojo, verde
  const orden = [...c].map(x => WUBRG.indexOf(x)).join('');
  return {k: 'm' + c.length + orden, t: 'Multicolor', sim: c};
}
// Colores de una carta para buscar: los de su coste; las tierras (que no tienen color), los del maná que dan
function coloresDe(d) {
  if (!d) return [];
  const te = d.te || '';
  return te.includes('Land') && !te.includes('Creature') ? (d.pm || []).filter(c => WUBRG.includes(c)) : (d.col || []);
}
// Exactamente esos colores (idea de Miguel): blanco + azul + verde son solo las cartas blanca, azul y verde a la vez.
// (Para montar un mazo con un comandante hará falta el otro filtro, el de «cabe en estos colores».)
function mismosColores(d, sel) { const cs = new Set(coloresDe(d)); return cs.size === sel.size && [...sel].every(x => cs.has(x)); }
function filtrar() {
  const f = norm($('filtro').value);
  return copias.filter(c => {
    if (borrando.has(c.id)) return false;
    if (!enSitioActual(c)) return false;
    const d = cacheCartas[c.scryfall_id];
    if (colores.size && !mismosColores(d, colores)) return false;
    if (tipoSel !== null && tipoDe(d) !== tipoSel) return false;
    return !f || norm(nombreDe(d, c)).includes(f) || norm(c.name_en).includes(f);
  });
}
function pintar() {
  const vis = filtrar(), porCarta = new Map();
  for (const c of vis) { if (!porCarta.has(c.oracle_id)) porCarta.set(c.oracle_id, []); porCarta.get(c.oracle_id).push(c); }
  const total = copias.filter(c => !borrando.has(c.id)).length;
  pintarSitios();
  if (sitio === null) return;
  const enSitio = copias.filter(c => !borrando.has(c.id) && enSitioActual(c)).length;
  $('resumen').textContent = enSitio ? `${vis.length} de ${enSitio} ${enSitio === 1 ? 'carta' : 'cartas'} · ${porCarta.size} ${porCarta.size === 1 ? 'distinta' : 'distintas'}` : '';
  $('vacio').hidden = enSitio > 0;
  const items = [...porCarta.values()].map(cs => { const d = cacheCartas[cs[0].scryfall_id]; return {cs, d, g: grupoDe(d), ti: tipoDe(d)}; });
  items.sort((a, b) => a.g.k.localeCompare(b.g.k) || (a.g.sub || '').localeCompare(b.g.sub || '') || a.ti - b.ti || ((a.d && a.d.cmc) || 0) - ((b.d && b.d.cmc) || 0) || nombreDe(a.d, a.cs[0]).localeCompare(nombreDe(b.d, b.cs[0])));
  let html = '', clave = null;
  for (const it of items) {
    const tipoTxt = it.g.k[0] === 't' ? '' : (TIPOS[it.ti] || [0, 'Otras'])[1];
    const k = it.g.k + '|' + (it.g.sim || '') + '|' + tipoTxt;
    if (k !== clave) {
      if (clave !== null) html += '</div></section>';
      clave = k;
      const sims = (it.g.sim || '').split('').filter(Boolean).map(c => `<img src="https://svgs.scryfall.io/card-symbols/${c}.svg" alt="">`).join('');
      html += `<section class="seccion"><h3>${sims}${esc(it.g.t)}${tipoTxt ? ` <small>· ${esc(tipoTxt)}</small>` : ''}</h3><div class="rejilla">`;
    }
    const c = it.cs[0], d = it.d;
    const img = d && d.mini ? `<img src="${esc(d.mini)}" alt="${esc(nombreDe(d, c))}" loading="lazy">` : `<span class="sin-img">${esc(nombreDe(d, c))}</span>`;
    const enMazo = it.cs.some(x => x.deck_id), privada = it.cs.some(x => x.status === 'private');
    const esFoil = it.cs.some(x => x.finish !== 'nonfoil');
    html += `<button class="carta${esFoil ? ' foil' + (sensor ? '' : ' sola') : ''}" data-o="${esc(c.oracle_id)}">${img}${it.cs.length > 1 ? `<span class="num">×${it.cs.length}</span>` : ''}${enMazo ? `<span class="mazo-ico" title="En un mazo">${ICONO.mazo}</span>` : ''}${privada ? `<span class="candado" title="Colección privada">${ICONO.candado}</span>` : ''}</button>`;
  }
  if (clave !== null) html += '</div></section>';
  $('secciones').innerHTML = html || (enSitio ? '<p class="vacio">No hay cartas con este filtro.</p>' : '');
  if (elegidas.size) pintarSeleccion();   // las elegidas siguen marcadas al repintar
}
const ICONO = {
  mazo: '<img src="iconos/mazos.webp" alt="">',
  candado: '<img src="iconos/privada.webp" alt="">',
};
// Pentágono: se tocan los colores (una vez se añade, otra se quita) y el centro busca.
// Busca las cartas de exactamente esos colores (ver mismosColores).
const RGB = {W: '248,231,185', U: '110,170,235', B: '175,135,235', R: '245,95,60', G: '95,200,110'};
const POS = {W: '50% 0%', U: '100% 38%', B: '80% 100%', R: '20% 100%', G: '0% 38%'};
let colores = new Set(), elegidos = new Set();
function pintarCentro() {
  const capas = [...elegidos].map(c => `radial-gradient(circle at ${POS[c]}, rgba(${RGB[c]},.85), rgba(${RGB[c]},0) 75%)`);
  $('p-buscar').style.background = (capas.length ? capas.join(',') + ',' : '') + 'radial-gradient(circle,#211b15,#120f0c)';
  $('p-texto').textContent = elegidos.size ? 'Buscar' : (colores.size ? 'Quitar' : 'Todos');
}
$('pentagono').addEventListener('click', e => {
  const b = e.target.closest('.mana'); if (!b) return;
  const c = b.dataset.c; elegidos.has(c) ? elegidos.delete(c) : elegidos.add(c);
  b.setAttribute('aria-pressed', elegidos.has(c)); pintarCentro();
});
$('p-buscar').addEventListener('click', () => {
  colores = new Set(elegidos);
  if (!elegidos.size) document.querySelectorAll('.mana').forEach(b => b.setAttribute('aria-pressed', 'false'));
  pintarCentro(); pintar();
  const PL = {W: 'blancas', U: 'azules', B: 'negras', R: 'rojas', G: 'verdes'}, cs = [...colores].sort((a, b) => WUBRG.indexOf(a) - WUBRG.indexOf(b)).map(c => PL[c]);
  if (cs.length) aviso('Cartas ' + (cs.length > 1 ? cs.slice(0, -1).join(', ') + ' y ' + cs.at(-1) + ' a la vez' : cs[0]));
});
// Tipos de carta, con iconos (sin texto); tocar otra vez lo quita
const ICONOS_TIPO = ['criatura', 'planeswalker', 'batalla', 'instantaneo', 'conjuro', 'artefacto', 'encantamiento', 'tierra'];
let tipoSel = null;
const CORTO = TIPOS.map(([, t]) => t);
$('tipos').innerHTML = TIPOS.map(([, t], i) => `<button class="tipo" data-i="${i}" aria-label="${t}"><img src="iconos/${ICONOS_TIPO[i]}.webp" alt=""><span>${CORTO[i]}</span></button>`).join('');
$('tipos').addEventListener('click', e => {
  const b = e.target.closest('.tipo'); if (!b) return;
  const i = +b.dataset.i; tipoSel = tipoSel === i ? null : i;
  [...$('tipos').children].forEach(x => x.classList.toggle('sel', +x.dataset.i === tipoSel));
    pintar();
});
$('filtro').addEventListener('input', () => { if (sitio === null && $('filtro').value.trim()) abrirSitio('todo'); else pintar(); });
// buscador del santuario: de momento busca en tu colección (buscar en todas las cartas de Magic, más adelante)
$('buscar-menu').addEventListener('keydown', e => { if (e.key !== 'Enter') return; $('filtro').value = e.target.value; e.target.value = ''; e.target.blur(); location.hash = '#col'; abrirSitio('todo'); });
$('secciones').addEventListener('click', e => {
  const b = e.target.closest('.carta'); if (!b) return;
  if (pulsoLargo) { pulsoLargo = false; return; }   // ese toque ya empezó la selección
  if (elegidas.size) return alternar(b.dataset.o);
  abierta = null; abrirFicha(b.dataset.o);
});
// Mantener pulsada una carta: modo selección, como en la galería del móvil
let tPulso = 0, pulsoLargo = false, inicioPulso = null;
$('secciones').addEventListener('pointerdown', e => {
  const b = e.target.closest('.carta'); if (!b) return;
  pulsoLargo = false; inicioPulso = [e.clientX, e.clientY]; clearTimeout(tPulso);
  tPulso = setTimeout(() => { pulsoLargo = true; if (!elegidas.has(b.dataset.o)) alternar(b.dataset.o); if (navigator.vibrate) navigator.vibrate(30); }, 500);
});
$('secciones').addEventListener('pointermove', e => { if (inicioPulso && Math.hypot(e.clientX - inicioPulso[0], e.clientY - inicioPulso[1]) > 10) clearTimeout(tPulso); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => $('secciones').addEventListener(ev, () => { clearTimeout(tPulso); inicioPulso = null; }));
$('secciones').addEventListener('contextmenu', e => { if (e.target.closest('.carta')) e.preventDefault(); });

// ── Mis sitios: carpetas, cajas y bulk ──
// Mi colección empieza por la lista de sitios; al tocar uno se entra y se ven sus cartas, con el pentágono y los tipos.
// sitio: null (la lista), 'todo' (toda la colección), 'sin' (cartas sin sitio) o el id de una ubicación.
let sitio = null, cargando = false;
const ICONO_UBI = {binder: 'carpeta', box: 'caja', bulk: 'bulk'};
const AYUDA_UBI = {binder: 'Una carpeta o archivador de fundas: las cartas que quieres ver y enseñar.',
  box: 'Una caja de mazos o de cartas sueltas.', bulk: 'Donde van las cartas a granel: comunes, repetidas, las de poco valor.'};
const ORDEN_UBI = {binder: 0, box: 1, bulk: 2};
const sitioDe = c => (c.location_id && ubicaciones.some(u => u.id === c.location_id)) ? c.location_id : 'sin';
const nombreSitio = s => s === 'todo' ? 'Toda la colección' : s === 'sin' ? 'Por ordenar' : s === 'personal' ? 'Colección privada' : ((ubicaciones.find(u => u.id === s) || {}).name || '');
// La colección privada (como la llaman las normas; Miguel dice «personal») es una sola: las cartas que no se cambian (estado «privada»), estén donde estén
const enSitioActual = c => sitio === 'todo' || (sitio === 'personal' ? c.status === 'private' : sitioDe(c) === sitio);
function cuenta(lista) { const n = lista.length, d = new Set(lista.map(c => c.oracle_id)).size; return n ? `${n.toLocaleString('es')} ${n === 1 ? 'carta' : 'cartas'} · ${d.toLocaleString('es')} ${d === 1 ? 'distinta' : 'distintas'}` : 'Sin cartas'; }
function pintarSitios() {
  $('col-sitios').hidden = sitio !== null; $('col-dentro').hidden = sitio === null;
  if (sitio !== null) {
    const u = ubicaciones.find(x => x.id === sitio);
    $('dentro-tit').textContent = nombreSitio(sitio) + (u ? ` · ${TIPO_UBI[u.kind]}` : '');
    $('b-editar-sitio').hidden = !u;
    return;
  }
  if (cargando && !copias.length && !ubicaciones.length) { $('lista-sitios').innerHTML = '<p class="vacio">Cargando tu colección…</p>'; return; }
  const vivas = copias.filter(c => !borrando.has(c.id)), por = {};
  for (const c of vivas) (por[sitioDe(c)] = por[sitioDe(c)] || []).push(c);
  const fila = (s, ico, tit, sub) => `<button class="sitio" data-s="${esc(s)}" type="button"><img src="iconos/${ico}.webp" alt=""><span class="s-txt"><b>${esc(tit)}</b><small>${esc(sub)}</small></span><span class="s-flecha" aria-hidden="true">›</span></button>`;
  let html = fila('todo', 'coleccion', 'Toda la colección', cuenta(vivas));
  const personales = vivas.filter(c => c.status === 'private');
  if (personales.length) html += fila('personal', 'privada', 'Colección privada', 'Las que no cambias · ' + cuenta(personales));
  [...ubicaciones].sort((a, b) => ORDEN_UBI[a.kind] - ORDEN_UBI[b.kind] || a.name.localeCompare(b.name, 'es'))
    .forEach(u => { html += fila(u.id, ICONO_UBI[u.kind], u.name, `${TIPO_UBI[u.kind]} · ${cuenta(por[u.id] || [])}`); });
  if ((por.sin || []).length) html += fila('sin', 'cambio', 'Por ordenar', 'Aún sin carpesano ni bulk · ' + cuenta(por.sin));
  if (!ubicaciones.length) html += '<p class="vacio">Aún no tienes carpetas, cajas ni bulk. Crea los sitios donde guardas tus cartas y así sabrás siempre dónde está cada una.</p>';
  $('lista-sitios').innerHTML = html;
}
function abrirSitio(s, conHistorial = true) {
  if (sitio === null && s !== null && conHistorial) history.pushState({sitio: s}, '', location.href);   // el botón «atrás» del móvil vuelve a Mis sitios
  sitio = s;
  if (s === null) { $('filtro').value = ''; }
  pintar(); document.querySelector('#p-col').scrollTop = 0;
}
$('lista-sitios').addEventListener('click', e => { const b = e.target.closest('.sitio'); if (b) abrirSitio(b.dataset.s); });
$('b-sitios').addEventListener('click', () => { if (history.state && history.state.sitio) history.back(); else abrirSitio(null); });
addEventListener('popstate', () => { if (sitio !== null) abrirSitio(null, false); });
// crear, cambiar de nombre o borrar un sitio
let sitioEditando = null, tipoNuevo = 'binder';
function abrirHojaSitio(u) {
  sitioEditando = u || null; tipoNuevo = u ? u.kind : (ubicaciones.some(x => x.kind === 'binder') && !ubicaciones.some(x => x.kind === 'bulk') ? 'bulk' : 'binder');
  $('s-titulo').textContent = u ? 'Cambiar ' + u.name : 'Nueva carpeta, caja o bulk';
  $('s-nombre').value = u ? u.name : ''; $('s-guardar').textContent = u ? 'Guardar' : 'Crear'; $('s-borrar').hidden = !u;
  pintarTipoSitio(); abrirHoja('h-sitio'); if (!u) setTimeout(() => $('s-nombre').focus(), 50);
}
function pintarTipoSitio() { chips('s-tipo', TIPO_UBI, tipoNuevo); $('s-ayuda').textContent = AYUDA_UBI[tipoNuevo]; }
$('s-tipo').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { tipoNuevo = b.dataset.v; pintarTipoSitio(); } });
$('b-nuevo-sitio').addEventListener('click', () => abrirHojaSitio(null));
$('b-editar-sitio').addEventListener('click', () => { const u = ubicaciones.find(x => x.id === sitio); if (u) abrirHojaSitio(u); });
$('s-nombre').addEventListener('keydown', e => { if (e.key === 'Enter') $('s-guardar').click(); });
$('s-guardar').addEventListener('click', async () => {
  const nombre = $('s-nombre').value.trim(); if (!nombre) return $('s-nombre').focus();
  $('s-guardar').disabled = true;
  try {
    if (sitioEditando) {
      const u = await api('PATCH', `collections/locations/records/${encodeURIComponent(sitioEditando.id)}`, {name: nombre, kind: tipoNuevo});
      Object.assign(sitioEditando, u); aviso('Guardado');
    } else {
      const u = await api('POST', 'collections/locations/records', {owner: sesion.user.id, kind: tipoNuevo, name: nombre});
      ubicaciones.push(u); aviso(`Listo: «${u.name}» ya está en tus sitios`);
    }
    cerrarHojas(); pintar();
  } catch (err) { aviso('No se ha podido guardar: ' + err.message); }
  $('s-guardar').disabled = false;
});
$('s-borrar').addEventListener('click', async () => {
  const u = sitioEditando; if (!u) return;
  const dentro = copias.filter(c => c.location_id === u.id);
  if (!confirm(dentro.length ? `¿Borrar «${u.name}»? Sus ${dentro.length} cartas no se borran: quedan en «Por ordenar».` : `¿Borrar «${u.name}»?`)) return;
  $('s-borrar').disabled = true;
  try {
    for (let i = 0; i < dentro.length; i += 100) {   // las cartas, a «Por ordenar», de 100 en 100
      await api('POST', 'batch', {requests: dentro.slice(i, i + 100).map(c => ({method: 'PATCH', url: `/api/collections/copies/records/${c.id}`, body: {location_id: ''}}))});
      dentro.slice(i, i + 100).forEach(c => { c.location_id = ''; });
    }
    await api('DELETE', `collections/locations/records/${encodeURIComponent(u.id)}`);
    ubicaciones = ubicaciones.filter(x => x !== u); cerrarHojas();
    if (sitio === u.id) abrirSitio(null, false); else pintar();
    aviso(`«${u.name}» borrado`);
  } catch (err) { aviso('No se ha podido borrar: ' + err.message); }
  $('s-borrar').disabled = false;
});
const sitioPorDefecto = () => (sitio && sitio !== 'todo' && sitio !== 'sin') ? sitio : '';

// ── Ordenar colección: cada carta a su sitio ──
// Al carpesano, las que valen al menos el límite (la foil, por el precio de la foil) y, si se marca, las baratas muy jugadas;
// el resto, al bulk. No se tocan la colección privada, las de un mazo ni las que no tienen precio.
const MUY_JUGADA = 1500;   // puesto en EDHREC
function precioDe(c) {
  const d = cacheCartas[c.scryfall_id]; if (!d) return null;
  const foil = c.finish === 'foil' || c.finish === 'etched';
  return foil ? (d.ef ?? d.eur ?? null) : (d.eur ?? d.ef ?? null);
}
function planOrdenar({ambito, limite, jugadas, carpeta, bulk}) {
  const p = {carpeta: [], bulk: [], personal: 0, mazo: 0, sinPrecio: 0};
  for (const c of copias) {
    if (borrando.has(c.id) || (ambito !== 'todo' && sitioDe(c) !== 'sin')) continue;
    if (c.status === 'private') { p.personal++; continue; }
    if (c.deck_id) { p.mazo++; continue; }
    const precio = precioDe(c), d = cacheCartas[c.scryfall_id] || {};
    const jugada = jugadas && d.er && d.er <= MUY_JUGADA;
    if (precio == null && !jugada) { p.sinPrecio++; continue; }
    const destino = (precio != null && precio >= limite) || jugada ? 'carpeta' : 'bulk';
    const id = destino === 'carpeta' ? carpeta : bulk;
    if (id && c.location_id !== id) p[destino].push(c);   // las que ya están en su sitio no cuentan
  }
  return p;
}
const ordenar = {ambito: 'sin'};
function opcionesOrdenar() {
  return {ambito: ordenar.ambito === 'todo' ? 'todo' : 'por-ordenar', limite: Math.max(0, parseFloat(String($('o-limite').value).replace(',', '.')) || 0),
    jugadas: $('o-jugadas').checked, carpeta: $('o-carpeta').value, bulk: $('o-bulk').value};
}
async function abrirOrdenar() {
  const carpetas = ubicaciones.filter(u => u.kind === 'binder'), bulks = ubicaciones.filter(u => u.kind !== 'binder');
  const ops = (lista, sel) => lista.map(u => `<option value="${esc(u.id)}"${u.id === sel ? ' selected' : ''}>${esc(u.name)}</option>`).join('');
  $('o-carpeta').innerHTML = ops(carpetas, $('o-carpeta').value || (carpetas[0] || {}).id);
  $('o-bulk').innerHTML = ops(bulks, $('o-bulk').value || ((bulks.find(u => u.kind === 'bulk') || bulks[0]) || {}).id);
  chips('o-ambito', {sin: 'Las de Por ordenar', todo: 'Toda la colección'}, ordenar.ambito);
  abrirHoja('h-ordenar');
  if (!carpetas.length || !bulks.length) {
    $('o-resumen').innerHTML = `<p>Para ordenar hace falta al menos ${!carpetas.length ? 'un carpesano' : ''}${!carpetas.length && !bulks.length ? ' y ' : ''}${!bulks.length ? 'un bulk o una caja' : ''}. Créalo con <b>Nueva carpeta, caja o bulk</b>.</p>`;
    $('o-hacer').disabled = true; return;
  }
  // hacen falta los precios de todas: los que no están guardados se piden ahora
  const faltan = copias.filter(c => !cacheCartas[c.scryfall_id]);
  if (faltan.length) { $('o-resumen').textContent = 'Mirando los precios…'; $('o-hacer').disabled = true; try { await datosDe(faltan.map(c => c.scryfall_id)); } catch (e) {} }
  resumenOrdenar();
}
function resumenOrdenar() {
  const o = opcionesOrdenar(), p = planOrdenar(o), n = x => x.toLocaleString('es');
  const nom = id => esc((ubicaciones.find(u => u.id === id) || {}).name || '');
  const quedan = [p.personal ? `${n(p.personal)} de tu colección privada` : '', p.mazo ? `${n(p.mazo)} en mazos` : '', p.sinPrecio ? `${n(p.sinPrecio)} sin precio` : ''].filter(Boolean);
  $('o-resumen').innerHTML = `<p><b>${n(p.carpeta.length)}</b> al carpesano «${nom(o.carpeta)}»</p><p><b>${n(p.bulk.length)}</b> a «${nom(o.bulk)}»</p>`
    + (quedan.length ? `<p class="sub">Se quedan donde están: ${quedan.join(', ')}.</p>` : '');
  const total = p.carpeta.length + p.bulk.length;
  $('o-hacer').textContent = total ? `Ordenar ${n(total)} ${total === 1 ? 'carta' : 'cartas'}` : 'Ya está todo en su sitio';
  $('o-hacer').disabled = !total;
}
$('b-ordenar').addEventListener('click', abrirOrdenar);
$('o-ambito').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { ordenar.ambito = b.dataset.v; chips('o-ambito', {sin: 'Las de Por ordenar', todo: 'Toda la colección'}, ordenar.ambito); resumenOrdenar(); } });
['o-limite', 'o-jugadas', 'o-carpeta', 'o-bulk'].forEach(id => $(id).addEventListener(id === 'o-limite' ? 'input' : 'change', resumenOrdenar));
// Cambia muchas copias de golpe, de 100 en 100, y avisa de cómo va
async function cambiarCopias(lista, datos, boton) {
  const textoAntes = boton && boton.textContent;
  for (let i = 0; i < lista.length; i += 100) {
    if (boton) boton.textContent = `Guardando… ${Math.min(i + 100, lista.length).toLocaleString('es')} de ${lista.length.toLocaleString('es')}`;
    const tanda = lista.slice(i, i + 100);
    await api('POST', 'batch', {requests: tanda.map(c => ({method: 'PATCH', url: `/api/collections/copies/records/${c.id}`, body: typeof datos === 'function' ? datos(c) : datos}))});
    tanda.forEach(c => Object.assign(c, typeof datos === 'function' ? datos(c) : datos));
  }
  if (boton) boton.textContent = textoAntes;
}
$('o-hacer').addEventListener('click', async () => {
  const o = opcionesOrdenar(), p = planOrdenar(o), total = p.carpeta.length + p.bulk.length; if (!total) return;
  $('o-hacer').disabled = true;
  try {
    const lista = [...p.carpeta.map(c => [c, o.carpeta]), ...p.bulk.map(c => [c, o.bulk])], destino = new Map(lista.map(([c, id]) => [c, id]));
    await cambiarCopias(lista.map(([c]) => c), c => ({location_id: destino.get(c)}), $('o-hacer'));
    cerrarHojas(); pintar(); aviso(`Ordenadas: ${p.carpeta.length.toLocaleString('es')} al carpesano y ${p.bulk.length.toLocaleString('es')} al bulk`);
  } catch (err) { aviso('No se ha podido terminar: ' + err.message + '. Lo hecho hasta ahí se queda guardado.'); pintar(); }
  $('o-hacer').disabled = false;
});

// ── Elegir varias cartas: mover, colección personal, para cambio o quitar ──
// Se eligen cartas (todas sus copias de lo que se está viendo), como fotos en la galería.
const elegidas = new Set();
function copiasElegidas() { const vis = filtrar(); return vis.filter(c => elegidas.has(c.oracle_id)); }
function alternar(o) { elegidas.has(o) ? elegidas.delete(o) : elegidas.add(o); pintarSeleccion(); }
function pintarSeleccion() {
  document.querySelectorAll('#secciones .carta').forEach(b => b.classList.toggle('elegida', elegidas.has(b.dataset.o)));
  const n = copiasElegidas().length;
  $('barra-sel').hidden = !elegidas.size; document.body.classList.toggle('eligiendo', elegidas.size > 0);
  $('sel-num').textContent = `${elegidas.size} ${elegidas.size === 1 ? 'carta elegida' : 'cartas elegidas'}` + (n !== elegidas.size ? ` (${n} copias)` : '');
}
function dejarDeElegir() { elegidas.clear(); pintarSeleccion(); }
$('sel-salir').addEventListener('click', dejarDeElegir);
AL_MOSTRAR.push(dejarDeElegir);
async function aplicarSeleccion(datos, texto) {
  const cs = copiasElegidas(); if (!cs.length) return;
  try { await cambiarCopias(cs, datos); dejarDeElegir(); cerrarHojas(); pintar(); aviso(texto(cs.length)); }
  catch (err) { aviso('No se ha podido guardar: ' + err.message); pintar(); }
}
$('sel-personal').addEventListener('click', () => aplicarSeleccion({status: 'private'}, n => `${n} ${n === 1 ? 'copia' : 'copias'} a tu colección privada`));
$('sel-cambio').addEventListener('click', () => aplicarSeleccion({status: 'trade'}, n => `${n} ${n === 1 ? 'copia' : 'copias'} para cambio`));
$('sel-mover').addEventListener('click', () => {
  const n = copiasElegidas().length;
  $('mover-tit').textContent = `Mover ${n} ${n === 1 ? 'copia' : 'copias'} a…`;
  const fila = (s, ico, tit, sub) => `<button class="sitio" data-s="${esc(s)}" type="button"><img src="iconos/${ico}.webp" alt=""><span class="s-txt"><b>${esc(tit)}</b><small>${esc(sub)}</small></span></button>`;
  $('mover-lista').innerHTML = [...ubicaciones].sort((a, b) => ORDEN_UBI[a.kind] - ORDEN_UBI[b.kind] || a.name.localeCompare(b.name, 'es'))
    .map(u => fila(u.id, ICONO_UBI[u.kind], u.name, TIPO_UBI[u.kind])).join('') + fila('', 'cambio', 'Por ordenar', 'Sin sitio de momento');
  abrirHoja('h-mover');
});
$('mover-lista').addEventListener('click', e => {
  const b = e.target.closest('.sitio'); if (!b) return;
  aplicarSeleccion({location_id: b.dataset.s}, n => `${n} ${n === 1 ? 'copia movida' : 'copias movidas'} a «${nombreSitio(b.dataset.s || 'sin')}»`);
});
$('sel-quitar').addEventListener('click', async () => {
  const cs = copiasElegidas(); if (!cs.length) return;
  if (!confirm(`¿Quitar ${cs.length} ${cs.length === 1 ? 'copia' : 'copias'} de tu colección? Esto no se puede deshacer.`)) return;
  try {
    for (let i = 0; i < cs.length; i += 100) await api('POST', 'batch', {requests: cs.slice(i, i + 100).map(c => ({method: 'DELETE', url: `/api/collections/copies/records/${c.id}`}))});
    const fuera = new Set(cs.map(c => c.id)); copias = copias.filter(c => !fuera.has(c.id));
    dejarDeElegir(); pintar(); aviso(`${cs.length} ${cs.length === 1 ? 'copia quitada' : 'copias quitadas'}`);
  } catch (err) { aviso('No se ha podido quitar: ' + err.message); }
});

// ── Ficha de una carta: sus copias, que se pueden cambiar o quitar ──
let fichaOracle = null, abierta = null;
const borrando = new Map();
function abrirFicha(oracle) {
  fichaOracle = oracle;
  const cs = copias.filter(c => c.oracle_id === oracle && !borrando.has(c.id)); if (!cs.length) return cerrarHojas();
  const ver = cs.find(c => c.id === abierta) || cs[0], d = cacheCartas[ver.scryfall_id] || {};   // la copia que tienes abierta
  $('f-img').src = d.img || ''; $('f-img').alt = nombreDe(d, ver);
  const fo = cs.some(x => x.finish !== 'nonfoil'); $('f-marco').className = 'marco-img' + (fo ? ' foil' + (sensor ? '' : ' sola') : ''); if (fo) pedirSensor();
  $('f-nombre').textContent = nombreDe(d, ver); $('f-tipo').textContent = d.tl || ''; $('f-texto').textContent = d.tx || '';
  const ubi = id => { const u = ubicaciones.find(x => x.id === id); return u ? u.name : 'Sin sitio'; };
  $('f-copias').innerHTML = cs.map(c => {
    const dc = cacheCartas[c.scryfall_id] || {};
    const editar = abierta === c.id ? `<div class="editar">
        <div class="chips">${Object.entries(ESTADO).map(([k, t]) => `<button type="button" class="chip${k === c.status ? ' sel' : ''}" data-est="${k}" data-id="${esc(c.id)}">${esc(t)}</button>`).join('')}</div>
        <label class="fila-idioma">Idioma <select data-lang="${esc(c.id)}">${Object.entries(IDIOMA).map(([k, t]) => `<option value="${k}"${k === c.lang ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        <select data-ubi="${esc(c.id)}" aria-label="Dónde la guardas"><option value="">Sin sitio</option>${ubicaciones.map(u => `<option value="${esc(u.id)}"${u.id === c.location_id ? ' selected' : ''}>${esc(TIPO_UBI[u.kind])} · ${esc(u.name)}</option>`).join('')}</select>
        <button class="borrar" data-id="${esc(c.id)}"><img class="mini-ico" src="iconos/quitar.webp" alt="">Quitar de mi colección</button></div>` : '';
    return `<li data-copia="${esc(c.id)}"><span class="idioma">${esc((c.lang || '').toUpperCase())}</span><span class="datos"><span>${esc(dc.sn || '')} ${dc.cn ? '#' + esc(dc.cn) : ''} · ${c.finish !== 'nonfoil' ? '<img class="mini-ico" src="iconos/foil.webp" alt="">' : ''}${esc(ACABADO[c.finish] || '')}</span><small>${c.status === 'private' ? '<img class="mini-ico" src="iconos/privada.webp" alt="">' : ''}${esc(ESTADO[c.status] || '')} · ${esc(ubi(c.location_id))}${c.deck_id ? ' · <span class="en-mazo"><img class="mini-ico" src="iconos/mazos.webp" alt="">en un mazo</span>' : ''}</small></span>${editar}</li>`;
  }).join('');
  abrirHoja('h-ficha');
}
async function cambiarCopia(id, datos) {
  try { const r = await api('PATCH', 'collections/copies/records/' + id, datos); copias = copias.map(c => c.id === id ? r : c); pintar(); abrirFicha(fichaOracle); }
  catch (err) { aviso('No se ha podido cambiar: ' + err.message); }
}
$('f-copias').addEventListener('click', e => {
  const est = e.target.closest('[data-est]'); if (est) return cambiarCopia(est.dataset.id, {status: est.dataset.est});
  const b = e.target.closest('.borrar');
  if (b) {   // se quita al momento de la pantalla y de verdad a los 6 segundos, salvo que toques «Deshacer»
    const id = b.dataset.id;
    borrando.set(id, setTimeout(async () => {
      try { await api('DELETE', 'collections/copies/records/' + id); copias = copias.filter(c => c.id !== id); }
      catch (err) { aviso('No se ha podido quitar: ' + err.message); }
      borrando.delete(id); pintar();
    }, 6000));
    abierta = null; pintar(); abrirFicha(fichaOracle);
    return aviso('Copia quitada', () => { clearTimeout(borrando.get(id)); borrando.delete(id); pintar(); if (!$('h-ficha').hidden) abrirFicha(fichaOracle); });
  }
  if (e.target.closest('.editar')) return;
  const li = e.target.closest('li[data-copia]'); if (!li) return;
  abierta = abierta === li.dataset.copia ? null : li.dataset.copia; abrirFicha(fichaOracle);
});
$('f-copias').addEventListener('change', e => {
  const s = e.target.closest('[data-ubi]'); if (s) return cambiarCopia(s.dataset.ubi, {location_id: s.value});
  const l = e.target.closest('[data-lang]'); if (l) { l.disabled = true; cambiarIdioma(l.dataset.lang, l.value); }
});
// Cambia el idioma de una copia y, si esa edición existe en ese idioma, también su impresión (de ella sale la imagen).
// Si no existe, la inglesa; y si tampoco (hay ediciones solo en japonés), se queda la que tenía.
async function cambiarIdioma(id, lang) {
  const c = copias.find(x => x.id === id); if (!c) return;
  try {
    await datosDe([c.scryfall_id]);
    const d = cacheCartas[c.scryfall_id], datos = {lang, name_es: ''};
    if (d && d.l !== lang) {
      const ruta = `/cards/${encodeURIComponent(d.s)}/${encodeURIComponent(d.cn)}/`;
      let j = await sf(ruta + lang); if (!j && lang !== 'en' && d.l !== 'en') j = await sf(ruta + 'en');
      if (j && j.id) { cacheCartas[j.id] = resumirCarta(j); guardarCache(); datos.scryfall_id = j.id; }
    }
    if (lang === 'es') datos.name_es = (cacheCartas[datos.scryfall_id || c.scryfall_id] || {}).pn || c.name_es || '';
    await cambiarCopia(id, datos);
  } catch (err) { aviso('No se ha podido cambiar el idioma: ' + err.message); if (!$('h-ficha').hidden) abrirFicha(fichaOracle); }
}

// ── Añadir carta a mano ──
const nueva = {};
function reiniciarNueva() { Object.assign(nueva, {nombre: null, nombreEs: '', prints: [], print: null, lang: 'es', fin: 'nonfoil', est: 'undecided', cant: 1}); }
$('b-anadir').addEventListener('click', () => {
  reiniciarNueva(); $('a-nombre').value = ''; $('a-sug').innerHTML = ''; $('a-paso2').hidden = true; $('a-ubi-form').hidden = true;
  ['a-ubi', 'l-ubi', 'm-ubi'].forEach(id => { $(id).innerHTML = ''; });   // así cogen el sitio en el que estás
  $('a-modo').firstElementChild.click();
  abrirHoja('h-anadir'); setTimeout(() => $('a-nombre').focus(), 50);
});
let tSug = 0, nSug = 0;
$('a-nombre').addEventListener('input', () => {
  clearTimeout(tSug); const q = $('a-nombre').value.trim();
  if (q.length < 2) { $('a-sug').innerHTML = ''; return; }
  tSug = setTimeout(() => sugerir(q), 300);
});
async function sugerir(q) {
  const yo = ++nSug, enc = encodeURIComponent, ql = norm(q);
  try {
    const [en, es] = await Promise.all([
      sf('/cards/autocomplete?q=' + enc(q)).then(j => (j && j.data) || []),
      q.length < 3 ? [] : sf('/cards/search?include_multilingual=true&unique=cards&q=' + enc(q + ' lang:es')).then(j => ((j && j.data) || []).map(c => ({en: c.name, es: c.printed_name || ((c.card_faces || [])[0] || {}).printed_name || ''}))).catch(() => []),
    ]);
    if (yo !== nSug) return;
    const vistos = new Set(), out = [];
    const meter = x => { if (!vistos.has(x.en) && out.length < 8) { vistos.add(x.en); out.push(x); } };
    es.filter(x => norm(x.es).startsWith(ql)).forEach(meter); en.forEach(n => meter({en: n, es: ''})); es.forEach(meter);
    $('a-sug').innerHTML = out.map(x => `<li><button data-en="${esc(x.en)}" data-es="${esc(x.es)}">${esc(x.es || x.en)}${x.es && x.es !== x.en ? `<small>${esc(x.en)}</small>` : ''}</button></li>`).join('') || '<li class="sub">No encuentro ninguna carta con ese nombre.</li>';
  } catch (e) { if (yo === nSug) $('a-sug').innerHTML = `<li class="sub">${esc(e.message)}</li>`; }
}
$('a-sug').addEventListener('click', async e => {
  const b = e.target.closest('button[data-en]'); if (!b) return;
  nueva.nombre = b.dataset.en; nueva.nombreEs = b.dataset.es || ''; $('a-nombre').value = b.dataset.es || b.dataset.en; $('a-sug').innerHTML = '';
  $('a-ed').innerHTML = '<span class="sub">Buscando ediciones…</span>'; $('a-paso2').hidden = false;
  try {
    const j = await sf('/cards/search?unique=prints&order=released&dir=desc&q=' + encodeURIComponent('!"' + nueva.nombre + '"'));
    const ESPECIAL = ['promo', 'box', 'funny', 'memorabilia', 'token', 'minigame', 'arsenal', 'from_the_vault', 'spellbook', 'premium_deck', 'duel_deck', 'treasure_chest', 'vanguard', 'alchemy'];
    const datos = ((j && j.data) || []).filter(c => !c.digital);
    nueva.prints = [...datos.filter(c => !ESPECIAL.includes(c.set_type)), ...datos.filter(c => ESPECIAL.includes(c.set_type))].map(resumirConId);
    nueva.print = nueva.prints[0] || null; pintarPaso2();
  } catch (err) { $('a-ed').innerHTML = `<span class="sub">${esc(err.message)}</span>`; }
});
function resumirConId(c) { return {id: c.id, ...resumirCarta(c), year: (c.released_at || '').slice(0, 4)}; }
function chips(cont, valores, actual, desact = []) {
  $(cont).innerHTML = Object.entries(valores).map(([k, t]) => `<button type="button" class="chip${k === actual ? ' sel' : ''}" data-v="${k}"${desact.includes(k) ? ' disabled' : ''}>${esc(t)}</button>`).join('');
}
function pintarPaso2() {
  const p = nueva.print;
  $('a-ed').innerHTML = nueva.prints.map(x => `<button type="button" class="ed${x === p ? ' sel' : ''}${x === p && nueva.fin !== 'nonfoil' ? ' foil' + (sensor ? '' : ' sola') : ''}" data-id="${esc(x.id)}"><img src="${esc(x.mini)}" alt="" loading="lazy"><span>${esc(x.sn)} (${esc(x.year)}) #${esc(x.cn)}</span></button>`).join('');
  const LANGS = {es: 'Español', en: 'Inglés', otro: 'Otro…'};
  const otro = !['es', 'en'].includes(nueva.lang);
  chips('a-lang', LANGS, otro ? 'otro' : nueva.lang);
  if (otro) $('a-lang').insertAdjacentHTML('beforeend', `<select id="a-lang-otro" aria-label="Otro idioma">${Object.entries(IDIOMA).filter(([k]) => !['es', 'en'].includes(k)).map(([k, t]) => `<option value="${k}"${k === nueva.lang ? ' selected' : ''}>${t}</option>`).join('')}</select>`);
  if (p && !p.fin.includes(nueva.fin)) nueva.fin = p.fin[0];
  chips('a-fin', ACABADO, nueva.fin, p ? Object.keys(ACABADO).filter(k => !p.fin.includes(k)) : []);
  chips('a-est', ESTADO, nueva.est);
  const antesUbi = $('a-ubi').value || sitioPorDefecto();
  $('a-ubi').innerHTML = '<option value="">Por ordenar</option>' + ubicaciones.map(u => `<option value="${esc(u.id)}"${u.id === antesUbi ? ' selected' : ''}>${esc(TIPO_UBI[u.kind])} · ${esc(u.name)}</option>`).join('');
  $('a-cant').textContent = nueva.cant;
}
$('a-ed').addEventListener('click', e => { const b = e.target.closest('.ed'); if (!b) return; nueva.print = nueva.prints.find(x => x.id === b.dataset.id); pintarPaso2(); });
$('a-lang').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  nueva.lang = b.dataset.v === 'otro' ? (['es', 'en'].includes(nueva.lang) ? 'fr' : nueva.lang) : b.dataset.v; pintarPaso2();
});
$('a-lang').addEventListener('change', e => { if (e.target.id === 'a-lang-otro') nueva.lang = e.target.value; });
$('a-fin').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b && !b.disabled) { nueva.fin = b.dataset.v; pintarPaso2(); } });
$('a-est').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { nueva.est = b.dataset.v; pintarPaso2(); } });
$('a-menos').addEventListener('click', () => { nueva.cant = Math.max(1, nueva.cant - 1); $('a-cant').textContent = nueva.cant; });
$('a-mas').addEventListener('click', () => { nueva.cant = Math.min(99, nueva.cant + 1); $('a-cant').textContent = nueva.cant; });
$('a-nueva-ubi').addEventListener('click', () => { $('a-ubi-form').hidden = !$('a-ubi-form').hidden; if (!$('a-ubi-form').hidden) $('u-nombre').focus(); });
$('u-crear').addEventListener('click', async () => {
  const nombre = $('u-nombre').value.trim(); if (!nombre) return $('u-nombre').focus();
  try {
    const u = await api('POST', 'collections/locations/records', {owner: sesion.user.id, kind: $('u-tipo').value, name: nombre});
    ubicaciones.push(u); ubicaciones.sort((a, b) => a.name.localeCompare(b.name));
    $('u-nombre').value = ''; $('a-ubi-form').hidden = true; pintarPaso2(); $('a-ubi').value = u.id; aviso('Creada: ' + nombre);
  } catch (err) { aviso('No se ha podido crear: ' + err.message); }
});
$('a-guardar').addEventListener('click', async () => {
  const p = nueva.print; if (!p) return;
  const ubi = $('a-ubi').value; $('a-guardar').disabled = true;
  try {
    // La impresión en el idioma de la copia, si Scryfall la tiene; si no, la inglesa (el idioma queda en "lang")
    let id = p.id, d = p;
    if (nueva.lang !== 'en') {
      const j = await sf(`/cards/${encodeURIComponent(p.s)}/${encodeURIComponent(p.cn)}/${nueva.lang}`).catch(() => null);
      if (j && j.id) { id = j.id; d = resumirCarta(j); }
    }
    if (!cacheCartas[id] || !cacheCartas[id].te) cacheCartas[id] = {...d, t: Date.now()}; guardarCache();
    const datos = {owner: sesion.user.id, scryfall_id: id, oracle_id: p.o, lang: nueva.lang, finish: nueva.fin, status: nueva.est,
      location_id: ubi || '', name_en: p.n, name_es: nueva.lang === 'es' ? (d.pn || nueva.nombreEs || '') : ''};
    for (let i = 0; i < nueva.cant; i++) copias.unshift(await api('POST', 'collections/copies/records', datos));
    pintar(); cerrarHojas(); aviso(`Añadida: ${nombreDe(cacheCartas[id], datos)}${nueva.cant > 1 ? ' ×' + nueva.cant : ''}`);
  } catch (err) { aviso('No se ha podido añadir: ' + err.message); }
  $('a-guardar').disabled = false;
});

// ── Pegar una lista (la exportación de Moxfield o ManaBox, o escrita a mano) ──
$('a-modo').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  [...$('a-modo').children].forEach(x => x.classList.toggle('sel', x === b));
  $('a-una').hidden = b.dataset.v !== 'una'; $('a-lista').hidden = b.dataset.v !== 'lista'; $('a-manabox').hidden = b.dataset.v !== 'manabox';
  if (b.dataset.v === 'lista') pintarOpcionesLista();
});
const lista = {lang: 'auto'};
// "1 Sol Ring (CMM) 410 *F*", "4x Forest", "Anillo solar"... Se saltan las líneas de título ("Commander", "Sideboard:", etc.)
const RE_LINEA = /^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([^\s*]+))?)?((?:\s+\*[A-Za-z]+\*)*)\s*$/;
const TITULOS = /^(commander|comandante|deck|mazo|sideboard|banquillo|maybeboard|companion|compañero|about|name .*|creatures?|criaturas?|lands?|tierras?)\s*:?\s*$/i;
function leerLineas(texto) {
  const out = [];
  for (let l of texto.split(/\r?\n/)) {
    l = l.replace(/\s+#.*$/, '').trim();
    if (!l || l.startsWith('//') || l.endsWith(':') || TITULOS.test(l)) continue;
    const m = l.match(RE_LINEA); if (!m) continue;
    const marcas = (m[5] || '').toUpperCase();
    out.push({texto: l, cant: Math.max(1, Math.min(99, +(m[1] || 1))), nombre: m[2].trim(), set: m[3] ? m[3].toLowerCase() : '', num: m[4] || '',
      fin: marcas.includes('*E*') ? 'etched' : marcas.includes('*F*') ? 'foil' : 'nonfoil', carta: null});
  }
  return out;
}
// Contar en el móvil solo sirve para el botón; las cartas las busca el servidor (pb_hooks/importar.js)
const cartasEnLista = () => leerLineas($('l-texto').value).reduce((n, x) => n + x.cant, 0);
function pintarOpcionesLista() {
  chips('l-lang', {auto: 'Según el nombre', es: 'Todas en español', en: 'Todas en inglés'}, lista.lang);
  const antes = $('l-ubi').value || sitioPorDefecto();
  $('l-ubi').innerHTML = '<option value="">Por ordenar</option>' + ubicaciones.map(u => `<option value="${esc(u.id)}"${u.id === antes ? ' selected' : ''}>${esc(TIPO_UBI[u.kind])} · ${esc(u.name)}</option>`).join('');
  const n = cartasEnLista();
  $('l-guardar').textContent = n ? `Añadir ${n.toLocaleString('es')} ${n === 1 ? 'carta' : 'cartas'}` : 'Añadir'; $('l-guardar').disabled = !n;
}
$('l-texto').addEventListener('input', () => { clearTimeout(pintarOpcionesLista.t); pintarOpcionesLista.t = setTimeout(pintarOpcionesLista, 250); });
$('l-lang').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { lista.lang = b.dataset.v; pintarOpcionesLista(); } });
$('l-guardar').addEventListener('click', async () => {
  const texto = $('l-texto').value.trim(), n = cartasEnLista();
  if (!n) return aviso('No encuentro ninguna carta en la lista');
  $('l-guardar').disabled = true;
  try {
    await crearImportacion('list', texto, {lang: lista.lang, status: $('l-personal').checked ? 'private' : 'undecided', location_id: $('l-ubi').value});
    $('l-texto').value = ''; $('l-personal').checked = false; lista.lang = 'auto'; $('l-mas').open = false; cerrarHojas(); aviso(`Lista enviada. La termina el servidor aunque cierres la app.`);
  } catch (err) { aviso('No se ha podido enviar: ' + err.message); }
  pintarOpcionesLista();
});

// ── Importar ManaBox (archivo CSV con el Scryfall ID de cada carta) ──
function leerCSV(texto) {   // CSV sencillo con comillas
  const filas = []; let fila = [], campo = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) { if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false; } else campo += c; }
    else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && texto[i + 1] === '\n') i++; fila.push(campo); filas.push(fila); fila = []; campo = ''; }
    else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  const cab = (filas.shift() || []).map(x => x.trim());
  return filas.filter(f => f.length > 1).map(f => Object.fromEntries(cab.map((k, j) => [k, (f[j] || '').trim()])));
}
const IDIOMA_MB = {zh_CN: 'zhs', zh_TW: 'zht'};
const mb = {texto: ''};
$('m-archivo').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  const texto = await f.text(), filas = leerCSV(texto).filter(x => x['Scryfall ID']);
  if (!filas.length) return aviso('Este archivo no parece una exportación de ManaBox');
  const buenas = filas.filter(x => x['Proxy'] !== 'true'), proxies = filas.length - buenas.length;
  const total = buenas.reduce((n, x) => n + Math.max(1, parseInt(x['Quantity']) || 1), 0);
  const ids = new Set(buenas.map(x => x['Scryfall ID'])), ya = copias.filter(c => ids.has(c.scryfall_id)).length;
  mb.texto = texto; mb.total = total;
  $('m-resumen').textContent = `${total.toLocaleString('es')} cartas · ${new Set(buenas.map(x => x['Name'])).size.toLocaleString('es')} distintas`;
  $('m-aviso').textContent = [proxies ? `${proxies} proxies que no se importan.` : '',
    ya ? `Ojo: ya tienes ${ya} copias de estas cartas en tu colección; si importas, se suman.` : ''].filter(Boolean).join(' ');
  $('m-paso2').hidden = false; pintarMB();
});
function pintarMB() {
  const sel = $('m-ubi').value || sitioPorDefecto();
  $('m-ubi').innerHTML = '<option value="">Por ordenar</option>' + ubicaciones.map(u => `<option value="${esc(u.id)}"${u.id === sel ? ' selected' : ''}>${esc(TIPO_UBI[u.kind])} · ${esc(u.name)}</option>`).join('');
  $('m-importar').textContent = `Importar ${(mb.total || 0).toLocaleString('es')} cartas`; $('m-importar').disabled = !mb.total;
}
$('m-importar').addEventListener('click', async () => {
  $('m-importar').disabled = true;
  try {
    await crearImportacion('manabox', mb.texto, {status: $('m-personal').checked ? 'private' : 'undecided', mode: 'uno', location_id: $('m-ubi').value});
    $('m-paso2').hidden = true; $('m-personal').checked = false; $('m-mas').open = false; $('m-archivo').value = ''; mb.texto = ''; mb.total = 0; cerrarHojas();
    aviso('Archivo enviado. Lo termina el servidor aunque cierres la app.');
  } catch (err) { aviso('No se ha podido enviar: ' + err.message); }
  $('m-importar').disabled = false;
});

// ── Importaciones en el servidor: el móvil sube el texto y el servidor busca las cartas y las guarda ──
// Mientras haya alguna en marcha, se mira cómo va cada 3 s (solo con la app a la vista).
let importaciones = [], tImp = 0;
const enMarcha = imp => !imp.state || imp.state === 'pending' || imp.state === 'working';
async function crearImportacion(kind, source, options) {
  const r = await api('POST', 'collections/imports/records?fields=id,kind,state,progress,result,options', {owner: sesion.user.id, kind, source, options});
  importaciones.unshift(r); pintarImportaciones(); vigilar();
}
async function cargarImportaciones() {
  const antes = new Map(importaciones.map(i => [i.id, i.state]));
  try { importaciones = await todos('imports', '&sort=-created&fields=id,kind,state,progress,result,options'); } catch (e) { return; }
  const acabadas = importaciones.filter(i => i.state === 'done' && antes.has(i.id) && antes.get(i.id) !== 'done');
  pintarImportaciones();
  if (acabadas.length) {
    const n = acabadas.reduce((t, i) => t + ((i.result || {}).added || 0), 0);
    aviso(`Importación terminada: ${n.toLocaleString('es')} cartas añadidas`);
    cargar().catch(() => {});
  }
  vigilar();
}
function vigilar() {
  clearTimeout(tImp);
  if (importaciones.some(enMarcha) && !document.hidden) tImp = setTimeout(cargarImportaciones, 3000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && sesion) cargarImportaciones(); });
function pintarImportaciones() {
  const n = x => Number(x || 0).toLocaleString('es');
  $('importaciones').innerHTML = importaciones.map(imp => {
    const p = imp.progress || {}, r = imp.result || {};
    const tit = `<b>${imp.kind === 'manabox' ? 'Importación de ManaBox' : 'Lista pegada'}</b>`;
    if (enMarcha(imp)) {
      const txt = imp.state === 'working'
        ? (p.phase === 'guardando' ? `Guardando ${n(p.total)} cartas…` : `Buscando las cartas… ${n(p.done)} de ${n(p.total)}`)
        : (p.phase === 'esperando' ? 'Scryfall ha pedido esperar un poco; sigue sola en un minuto.' : 'En cola: empieza en menos de un minuto. Puedes cerrar la app.');
      const pct = imp.state !== 'working' ? 0 : p.phase === 'guardando' ? 100 : p.total ? Math.round(100 * p.done / p.total) : 0;
      return `<div class="importacion">${tit}<span>${esc(txt)}</span><div class="barra"><i style="width:${pct}%"></i></div></div>`;
    }
    if (imp.state === 'error') return `<div class="importacion error">${tit}<span>No se ha podido terminar y no se ha añadido nada: ${esc(r.error || 'error desconocido')}</span><div class="botones"><button data-quitar="${esc(imp.id)}">Quitar aviso</button></div></div>`;
    const partes = [r.added === 1 ? 'Añadida <b>1</b> carta a tu colección.' : `Añadidas <b>${n(r.added)}</b> cartas a tu colección.`];
    if (imp.kind === 'manabox' && (imp.options || {}).mode !== 'uno' && r.added) partes.push(`${n(r.expensive)} de 1 € o más y ${n(r.cheap)} de menos.`);
    if (r.other_edition) partes.push(`${n(r.other_edition)} con otra edición, porque no encontré la que ponía la lista.`);
    if (r.proxies) partes.push(r.proxies === 1 ? '1 proxy sin importar.' : `${n(r.proxies)} proxies sin importar.`);
    if (r.foreign_location) partes.push('La ubicación elegida ya no existe: han quedado sin ubicación.');
    const nf = r.not_found || [], unk = r.unknown_names || [];
    let fallos = '';
    if (nf.length) fallos += `<span>No he encontrado ${n(nf.length)}:</span><ul>${nf.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
    if (r.unknown) fallos += `<span>${n(r.unknown)} que Scryfall no reconoce:</span><ul>${unk.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
    return `<div class="importacion">${tit}<span>${partes.join(' ')}</span>${fallos}<div class="botones">${nf.length ? `<button data-corregir="${esc(imp.id)}">Corregirlas</button>` : ''}${r.added && !(imp.options || {}).location_id ? `<button data-ordenar="${esc(imp.id)}">Ordenar ahora</button>` : ''}<button data-quitar="${esc(imp.id)}">Vale</button></div></div>`;
  }).join('');
}
$('importaciones').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.dataset.quitar || b.dataset.corregir || b.dataset.ordenar, imp = importaciones.find(i => i.id === id); if (!imp) return;
  if (b.dataset.ordenar) abrirOrdenar();
  if (b.dataset.corregir) {   // las que no encontró, a la pestaña Lista para arreglarlas y volver a enviarlas
    const op = imp.options || {};
    $('b-anadir').click(); $('a-modo').querySelector('[data-v="lista"]').click();
    $('l-texto').value = ((imp.result || {}).not_found || []).join('\n');
    lista.lang = op.lang || lista.lang; $('l-personal').checked = op.status === 'private'; pintarOpcionesLista(); $('l-ubi').value = op.location_id || '';
  }
  importaciones = importaciones.filter(i => i !== imp); pintarImportaciones();
  api('DELETE', `collections/imports/records/${encodeURIComponent(id)}`).catch(() => {});
});

// ── Brillo foil que se mueve al inclinar el móvil ──
let sensor = false, pedido = false, cuadroFoil = 0;
function alInclinar(e) {
  if (e.gamma == null) return;
  if (!sensor) { sensor = true; document.querySelectorAll('.foil.sola').forEach(x => x.classList.remove('sola')); }
  cancelAnimationFrame(cuadroFoil);
  cuadroFoil = requestAnimationFrame(() => {
    const v = Math.max(0, Math.min(100, 50 + e.gamma * 1.4 + ((e.beta || 45) - 45) * .6));
    document.documentElement.style.setProperty('--brillo', v.toFixed(1) + '%');
  });
}
function pedirSensor() {   // en iPhone hay que pedir permiso tras un toque; en Android no
  if (pedido) return; pedido = true;
  const D = window.DeviceOrientationEvent;
  if (D && typeof D.requestPermission === 'function') D.requestPermission().then(r => { if (r === 'granted') addEventListener('deviceorientation', alInclinar); }).catch(() => {});
}
if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== 'function') addEventListener('deviceorientation', alInclinar);

// ── Exportar la colección para llevarla a otra app ──
function descargar(nombre, texto, tipo) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], {type: tipo})); a.download = nombre;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function agrupadas() {   // copias iguales (misma impresión, idioma, acabado y conservación) juntas, con su cantidad
  const g = new Map();
  for (const c of copias) { if (borrando.has(c.id)) continue; const k = [c.scryfall_id, c.lang, c.finish, c.condition].join('|'); g.set(k, [...(g.get(k) || []), c]); }
  return [...g.values()];
}
$('m-exportar-lista').addEventListener('click', () => {
  $('menu').hidden = true;
  const lineas = agrupadas().map(cs => { const c = cs[0], d = cacheCartas[c.scryfall_id] || {};
    return `${cs.length} ${(d.n || c.name_en || '').replace(' // ', ' / ')}${d.s ? ` (${d.s.toUpperCase()}) ${d.cn}` : ''}${c.finish === 'foil' ? ' *F*' : c.finish === 'etched' ? ' *E*' : ''}`; });
  descargar('mi-coleccion.txt', lineas.join('\n') + '\n', 'text/plain;charset=utf-8');
  aviso('Lista descargada: ' + lineas.length + ' líneas');
});
$('m-exportar-csv').addEventListener('click', () => {
  $('menu').hidden = true;
  const q = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const filas = [['Name', 'Set code', 'Set name', 'Collector number', 'Foil', 'Quantity', 'Scryfall ID', 'Condition', 'Language']];
  for (const cs of agrupadas()) { const c = cs[0], d = cacheCartas[c.scryfall_id] || {};
    filas.push([d.n || c.name_en || '', (d.s || '').toUpperCase(), d.sn || '', d.cn || '', c.finish === 'nonfoil' ? 'normal' : c.finish, cs.length, c.scryfall_id, c.condition || 'near_mint', c.lang]); }
  descargar('mi-coleccion.csv', '\ufeff' + filas.map(f => f.map(q).join(',')).join('\n') + '\n', 'text/csv;charset=utf-8');
  aviso('CSV descargado: ' + (filas.length - 1) + ' líneas');
});


reiniciarNueva(); pintarCentro();
