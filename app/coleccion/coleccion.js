// Mi colección (fase 1). Sin frameworks: PocketBase por su API REST y Scryfall con sus límites.
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ── Textos de la app (glosario de docs/NORMAS.md) ──
const IDIOMA = {es:'Español', en:'Inglés', fr:'Francés', de:'Alemán', it:'Italiano', pt:'Portugués', ja:'Japonés', ko:'Coreano', ru:'Ruso', zhs:'Chino simp.', zht:'Chino trad.', ph:'Phyrexiano'};
const ACABADO = {nonfoil:'Normal', foil:'Foil', etched:'Etched'};
const ESTADO = {undecided:'Sin decidir', trade:'Para cambio', private:'Privada'};
const TIPO_UBI = {binder:'Carpeta', box:'Caja', bulk:'Bulk'};

// ── Servidor (PocketBase, misma dirección que la app) ──
let sesion = null;
try { sesion = JSON.parse(localStorage.getItem('cm_sesion') || 'null'); } catch (e) {}
function guardarSesion(s) { sesion = s; try { s ? localStorage.setItem('cm_sesion', JSON.stringify(s)) : localStorage.removeItem('cm_sesion'); } catch (e) {} }
async function api(metodo, ruta, cuerpo) {
  const r = await fetch('/api/' + ruta, {
    method: metodo,
    headers: {'Content-Type': 'application/json', ...(sesion ? {Authorization: sesion.token} : {})},
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (r.status === 401) { guardarSesion(null); mostrar('entrar'); }
  if (!r.ok) { const e = new Error(j.message || ('Error ' + r.status)); e.status = r.status; throw e; }
  return j;
}
async function todos(coleccion, extra = '') {
  let pag = 1, out = [];
  for (;;) {
    const j = await api('GET', `collections/${coleccion}/records?perPage=500&page=${pag}${extra}`);
    out = out.concat(j.items);
    if (pag >= j.totalPages) return out;
    pag++;
  }
}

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
const CACHE_V = 3;   // súbelo si cambia lo que se guarda de cada carta
try { cacheCartas = JSON.parse(localStorage.getItem('cm_cartas') || '{}'); } catch (e) {}
for (const k in cacheCartas) if (cacheCartas[k].v !== CACHE_V) delete cacheCartas[k];
function resumirCarta(c) {
  const cara = (c.card_faces || [])[0] || {};
  const img = c.image_uris || cara.image_uris || {};
  return {v: CACHE_V, t: Date.now(), n: c.name, pn: c.printed_name || cara.printed_name || '', o: c.oracle_id || cara.oracle_id,
    s: c.set, sn: c.set_name, cn: c.collector_number, l: c.lang,
    tl: c.printed_type_line || cara.printed_type_line || c.type_line || cara.type_line || '',
    te: cara.type_line || c.type_line || '',                       // tipo en inglés, para ordenar
    col: c.colors || cara.colors || [], ci: c.color_identity || [], cmc: c.cmc || 0, pm: c.produced_mana || [],
    tx: c.printed_text || cara.printed_text || c.oracle_text || cara.oracle_text || '',
    img: img.normal || '', mini: img.small || img.normal || '', fin: c.finishes || ['nonfoil'],
    eur: c.prices && c.prices.eur != null ? +c.prices.eur : (c.prices && c.prices.eur_foil != null ? +c.prices.eur_foil : null)};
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

// ── Pantallas ──
function mostrar(p) { document.querySelectorAll('.pantalla').forEach(s => s.classList.toggle('activa', s.id === 'p-' + p)); cerrarHojas(); $('menu').hidden = true; }
function aviso(t, deshacer) {
  $('toast-texto').textContent = t; $('toast-deshacer').hidden = !deshacer; aviso.deshacer = deshacer || null;
  $('toast').hidden = false; clearTimeout(aviso.t); aviso.t = setTimeout(() => $('toast').hidden = true, deshacer ? 6000 : 2600);
}
$('toast-deshacer').addEventListener('click', () => { if (aviso.deshacer) aviso.deshacer(); aviso.deshacer = null; $('toast').hidden = true; });

$('f-entrar').addEventListener('submit', async e => {
  e.preventDefault(); $('e-error').hidden = true;
  try {
    const j = await api('POST', 'collections/users/auth-with-password', {identity: $('e-correo').value.trim(), password: $('e-clave').value});
    guardarSesion({token: j.token, user: j.record}); $('e-clave').value = ''; entrar();
  } catch (err) {
    $('e-error').textContent = err.status === 400 ? 'Correo o contraseña incorrectos.'
      : err.status === 403 ? 'Tu cuenta aún no está aprobada. Avisa al administrador del grupo.' : 'No se puede conectar con el servidor.';
    $('e-error').hidden = false;
  }
});

// Crear cuenta: se registra con verified = false y no puede entrar hasta que el administrador la apruebe
$('e-a-registro').addEventListener('click', () => { $('f-entrar').hidden = true; $('f-registro').hidden = false; $('r-ok').hidden = true; $('r-nombre').focus(); });
$('r-a-entrar').addEventListener('click', () => { $('f-registro').hidden = true; $('f-entrar').hidden = false; });
$('f-registro').addEventListener('submit', async e => {
  e.preventDefault(); const err = $('r-error'); err.hidden = true;
  if ($('r-clave').value !== $('r-clave2').value) { err.textContent = 'Las dos contraseñas no coinciden.'; err.hidden = false; return; }
  try {
    await api('POST', 'collections/users/records', {display_name: $('r-nombre').value.trim(), email: $('r-correo').value.trim(), password: $('r-clave').value, passwordConfirm: $('r-clave2').value});
    $('f-registro').hidden = true; $('f-entrar').hidden = false; $('r-ok').hidden = false;
    $('e-correo').value = $('r-correo').value.trim(); ['r-clave', 'r-clave2'].forEach(id => $(id).value = '');
  } catch (e2) {
    err.textContent = e2.status === 400 ? 'No se ha podido crear: puede que ese correo ya tenga cuenta o que la contraseña sea muy corta.' : 'No se puede conectar con el servidor.';
    err.hidden = false;
  }
});

// Menú del usuario: la inicial abre "Actualizar" y "Cerrar sesión"
$('b-perfil').addEventListener('click', e => { e.stopPropagation(); $('menu').hidden = !$('menu').hidden; });
document.addEventListener('click', e => { if (!e.target.closest('#menu')) $('menu').hidden = true; });
$('m-salir').addEventListener('click', () => { guardarSesion(null); copias = []; mostrar('entrar'); });
$('m-actualizar').addEventListener('click', () => { $('menu').hidden = true; location.reload(); });

// ── Mi colección ──
let copias = [], ubicaciones = [];
async function entrar() {
  if (!sesion) return mostrar('entrar');
  try { const j = await api('POST', 'collections/users/auth-refresh'); guardarSesion({token: j.token, user: j.record}); }
  catch (e) { if (!sesion) return; }
  const u = sesion.user || {};
  const nombre = u.display_name || u.name || (u.email || '').split('@')[0];
  $('b-perfil').textContent = (nombre[0] || '·').toUpperCase(); $('m-nombre').textContent = nombre;
  mostrar('col'); $('resumen').textContent = 'Cargando tu colección…';
  try { await cargar(); } catch (e) { $('resumen').textContent = 'No se ha podido cargar: ' + e.message; }
}
async function cargar() {
  [copias, ubicaciones] = await Promise.all([todos('copies', '&sort=-added_at'), todos('locations', '&sort=name')]);
  pintar();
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
function filtrar() {
  const f = norm($('filtro').value);
  return copias.filter(c => {
    if (borrando.has(c.id)) return false;
    const u = ubicaciones.find(x => x.id === c.location_id), enBulk = u && (u.kind === 'bulk' || u.kind === 'box');
    if (vista === 'carpeta' && enBulk) return false;
    if (vista === 'bulk' && !enBulk) return false;
    const d = cacheCartas[c.scryfall_id];
    if (colores.size) { const ci = (d && d.ci) || []; if (!ci.length || !ci.every(x => colores.has(x))) return false; }
    if (tipoSel !== null && tipoDe(d) !== tipoSel) return false;
    return !f || norm(nombreDe(d, c)).includes(f) || norm(c.name_en).includes(f);
  });
}
function pintar() {
  const vis = filtrar(), porCarta = new Map();
  for (const c of vis) { if (!porCarta.has(c.oracle_id)) porCarta.set(c.oracle_id, []); porCarta.get(c.oracle_id).push(c); }
  const total = copias.filter(c => !borrando.has(c.id)).length;
  $('resumen').textContent = total ? `${vis.length} de ${total} ${total === 1 ? 'carta' : 'cartas'} · ${porCarta.size} ${porCarta.size === 1 ? 'distinta' : 'distintas'}` : '';
  $('vacio').hidden = total > 0;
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
  $('secciones').innerHTML = html || (total ? '<p class="vacio">No hay cartas con este filtro.</p>' : '');
}
const ICONO = {
  mazo: '<img src="iconos/mazos.webp" alt="">',
  candado: '<img src="iconos/privada.webp" alt="">',
};
// Pestañas: Carpeta (lo que no está en el bulk), Bulk y Todo
let vista = 'carpeta';
$('vista').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; vista = b.dataset.v; [...$('vista').children].forEach(x => x.classList.toggle('sel', x === b)); pintar(); });
// Pentágono: se tocan los colores (una vez se añade, otra se quita) y el centro busca.
// Busca cartas jugables en esos colores (su identidad de color está dentro de los elegidos), como al montar un mazo.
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
  if (colores.size) aviso('Cartas en ' + [...colores].map(c => COLOR[c].toLowerCase()).join(', '));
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
$('filtro').addEventListener('input', pintar);
$('secciones').addEventListener('click', e => { const b = e.target.closest('.carta'); if (b) { abierta = null; abrirFicha(b.dataset.o); } });

// ── Ficha de una carta: sus copias, que se pueden cambiar o quitar ──
let fichaOracle = null, abierta = null;
const borrando = new Map();
function abrirFicha(oracle) {
  fichaOracle = oracle;
  const cs = copias.filter(c => c.oracle_id === oracle && !borrando.has(c.id)); if (!cs.length) return cerrarHojas();
  const d = cacheCartas[cs[0].scryfall_id] || {};
  $('f-img').src = d.img || ''; $('f-img').alt = nombreDe(d, cs[0]);
  const fo = cs.some(x => x.finish !== 'nonfoil'); $('f-marco').className = 'marco-img' + (fo ? ' foil' + (sensor ? '' : ' sola') : ''); if (fo) pedirSensor();
  $('f-nombre').textContent = nombreDe(d, cs[0]); $('f-tipo').textContent = d.tl || ''; $('f-texto').textContent = d.tx || '';
  const ubi = id => { const u = ubicaciones.find(x => x.id === id); return u ? u.name : 'Sin ubicación'; };
  $('f-copias').innerHTML = cs.map(c => {
    const dc = cacheCartas[c.scryfall_id] || {};
    const editar = abierta === c.id ? `<div class="editar">
        <div class="chips">${Object.entries(ESTADO).map(([k, t]) => `<button type="button" class="chip${k === c.status ? ' sel' : ''}" data-est="${k}" data-id="${esc(c.id)}">${esc(t)}</button>`).join('')}</div>
        <select data-ubi="${esc(c.id)}" aria-label="Dónde la guardas"><option value="">Sin ubicación</option>${ubicaciones.map(u => `<option value="${esc(u.id)}"${u.id === c.location_id ? ' selected' : ''}>${esc(TIPO_UBI[u.kind])} · ${esc(u.name)}</option>`).join('')}</select>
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
$('f-copias').addEventListener('change', e => { const s = e.target.closest('[data-ubi]'); if (s) cambiarCopia(s.dataset.ubi, {location_id: s.value}); });

// ── Hojas (paneles que suben desde abajo) ──
function abrirHoja(id) { document.querySelectorAll('.hoja').forEach(h => h.hidden = h.id !== id); $('velo').hidden = false; }
function cerrarHojas() { document.querySelectorAll('.hoja').forEach(h => h.hidden = true); $('velo').hidden = true; }
$('velo').addEventListener('click', cerrarHojas);

// ── Añadir carta a mano ──
const nueva = {};
function reiniciarNueva() { Object.assign(nueva, {nombre: null, nombreEs: '', prints: [], print: null, lang: 'es', fin: 'nonfoil', est: 'undecided', cant: 1}); }
$('b-anadir').addEventListener('click', () => {
  reiniciarNueva(); $('a-nombre').value = ''; $('a-sug').innerHTML = ''; $('a-paso2').hidden = true; $('a-ubi-form').hidden = true;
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
  $('a-ubi').innerHTML = '<option value="">Sin ubicación</option>' + ubicaciones.map(u => `<option value="${esc(u.id)}">${esc(TIPO_UBI[u.kind])} · ${esc(u.name)}</option>`).join('');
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
});
const lista = {lineas: [], lang: 'es', est: 'undecided'};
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
$('l-leer').addEventListener('click', async () => {
  const ls = leerLineas($('l-texto').value);
  if (!ls.length) return aviso('No encuentro ninguna carta en la lista');
  $('l-leer').disabled = true; $('l-leer').textContent = 'Buscando ' + ls.length + ' cartas…';
  try {
    // 1) De golpe, de 75 en 75: por edición y número si los trae; si no, por nombre en inglés
    for (let i = 0; i < ls.length; i += 75) {
      const trozo = ls.slice(i, i + 75);
      const j = await sf('/cards/collection', {body: JSON.stringify({identifiers: trozo.map(x => x.set && x.num ? {set: x.set, collector_number: x.num} : {name: x.nombre.replace(/\s+\/\s+/, ' // ')})})});
      for (const c of (j && j.data) || []) {
        const nombres = [c.name, ...(c.card_faces || []).map(f => f.name)].map(norm);
        if (c.digital) continue;   // MTGO o Arena: no son cartas de papel
        for (const x of trozo) if (!x.carta && (x.set && x.num ? x.set === c.set && x.num === c.collector_number : nombres.includes(norm(x.nombre.replace(/\s+\/\s+/, ' // '))))) x.carta = c;
      }
    }
    // 1b) Las que traían edición y número pero no aparecen (o son de MTGO, que no es papel): por nombre, en inglés
    const sinEd = ls.filter(x => !x.carta && x.set);
    for (let i = 0; i < sinEd.length; i += 75) {
      const trozo = sinEd.slice(i, i + 75);
      const j = await sf('/cards/collection', {body: JSON.stringify({identifiers: trozo.map(x => ({name: x.nombre.replace(/\s+\/\s+/, ' // ')}))})});
      for (const c of (j && j.data) || []) {
        const nombres = [c.name, ...(c.card_faces || []).map(f => f.name)].map(norm);
        for (const x of trozo) if (!x.carta && (nombres.includes(norm(x.nombre)) || norm(c.name) === norm(x.nombre.replace(/\s+\/\s+/, ' // ')))) { x.carta = c; x.otraEd = true; }
      }
    }
    // 2) Las que no aparecen: puede que estén en español
    for (const x of ls.filter(x => !x.carta)) {
      const j = await sf('/cards/search?include_multilingual=true&unique=prints&q=' + encodeURIComponent(x.nombre + ' lang:es')).catch(() => null);
      const c = ((j && j.data) || []).find(c => norm(c.printed_name || ((c.card_faces || [])[0] || {}).printed_name) === norm(x.nombre));
      if (c) { x.carta = c; x.nombreEs = c.printed_name || ''; }
    }
    lista.lineas = ls; pintarLista();
  } catch (err) { aviso('No se ha podido leer: ' + err.message); }
  $('l-leer').disabled = false; $('l-leer').textContent = 'Leer la lista';
});
function pintarLista() {
  const bien = lista.lineas.filter(x => x.carta), mal = lista.lineas.filter(x => !x.carta);
  const total = bien.reduce((n, x) => n + x.cant, 0);
  $('l-resumen').textContent = `${total} ${total === 1 ? 'carta' : 'cartas'} reconocidas` + (mal.length ? ` · ${mal.length} sin reconocer` : '');
  const tengo = o => copias.filter(c => c.oracle_id === o && !borrando.has(c.id)).length;
  $('l-leidas').innerHTML = [...mal, ...bien].map(x => {
    if (!x.carta) return `<li class="mal"><span class="cant">${x.cant}</span><span class="nom">${esc(x.texto)}<small> · no la encuentro</small></span></li>`;
    const c = x.carta, o = c.oracle_id || ((c.card_faces || [])[0] || {}).oracle_id, ya = tengo(o);
    return `<li><span class="cant">${x.cant}</span><span class="nom">${esc(x.nombreEs || c.printed_name || c.name)} <small>${esc((c.set || '').toUpperCase())} #${esc(c.collector_number)}${x.fin !== 'nonfoil' ? ' · ' + esc(ACABADO[x.fin]) : ''}${x.otraEd ? ' · <span class="ya">otra edición</span>' : ''}</small></span>${ya ? `<span class="ya">ya tienes ${ya}</span>` : ''}</li>`;
  }).join('');
  chips('l-lang', {es: 'Español', en: 'Inglés'}, lista.lang); chips('l-est', ESTADO, lista.est);
  $('l-ubi').innerHTML = '<option value="">Sin ubicación</option>' + ubicaciones.map(u => `<option value="${esc(u.id)}">${esc(TIPO_UBI[u.kind])} · ${esc(u.name)}</option>`).join('');
  $('l-guardar').textContent = `Añadir ${total} ${total === 1 ? 'carta' : 'cartas'}`; $('l-guardar').disabled = !total;
  $('l-paso2').hidden = false;
}
$('l-lang').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { lista.lang = b.dataset.v; chips('l-lang', {es: 'Español', en: 'Inglés'}, lista.lang); } });
$('l-est').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { lista.est = b.dataset.v; chips('l-est', ESTADO, lista.est); } });
$('l-guardar').addEventListener('click', async () => {
  const bien = lista.lineas.filter(x => x.carta), total = bien.reduce((n, x) => n + x.cant, 0), ubi = $('l-ubi').value;
  let hechas = 0; $('l-guardar').disabled = true;
  try {
    for (const x of bien) {
      let c = x.carta;
      // la impresión en el idioma elegido, si Scryfall la tiene
      if (c.lang !== lista.lang) {
        const j = await sf(`/cards/${encodeURIComponent(c.set)}/${encodeURIComponent(c.collector_number)}/${lista.lang}`).catch(() => null);
        if (j && j.id) c = j;
      }
      const d = resumirCarta(c); cacheCartas[c.id] = d;
      const fin = (d.fin || []).includes(x.fin) ? x.fin : (d.fin || ['nonfoil'])[0];
      const datos = {owner: sesion.user.id, scryfall_id: c.id, oracle_id: d.o, lang: lista.lang, finish: fin, status: lista.est, location_id: ubi,
        name_en: x.carta.name, name_es: lista.lang === 'es' ? (d.pn || x.nombreEs || '') : ''};
      for (let i = 0; i < x.cant; i++) {
        copias.unshift(await api('POST', 'collections/copies/records', datos));
        $('l-guardar').textContent = `Añadiendo ${++hechas} de ${total}…`;
      }
    }
    guardarCache(); pintar(); cerrarHojas(); aviso(`Añadidas ${hechas} cartas`);
    $('l-texto').value = ''; $('l-paso2').hidden = true; lista.lineas = [];
  } catch (err) { pintar(); aviso(`Se han añadido ${hechas}; ha fallado una: ${err.message}`); $('l-guardar').textContent = 'Reintentar'; }
  $('l-guardar').disabled = false;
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
const mb = {filas: [], est: 'undecided', modo: 'reparto'};
$('m-archivo').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return; mb.pendientes = null;
  const filas = leerCSV(await f.text()).filter(x => x['Scryfall ID']);
  if (!filas.length) return aviso('Este archivo no parece una exportación de ManaBox');
  const proxies = filas.filter(x => x['Proxy'] === 'true').length;
  mb.filas = filas.filter(x => x['Proxy'] !== 'true');
  $('m-paso2').hidden = false; $('m-resumen').textContent = 'Leyendo las cartas en Scryfall…'; $('m-importar').disabled = true;
  try {
    await datosDe(mb.filas.map(x => x['Scryfall ID']));   // también deja guardados nombres e imágenes en el móvil
    // precio actual (de Cardmarket, vía Scryfall) para repartir carpeta / bulk; si no lo hay, el que guardó ManaBox
    for (const x of mb.filas) {
      const d = cacheCartas[x['Scryfall ID']];
      x.precio = d && d.eur != null ? d.eur : parseFloat(x['Purchase price']) || 0;
      x.foil = x['Foil'] === 'foil' ? 'foil' : x['Foil'] === 'etched' ? 'etched' : 'nonfoil';
      x.cant = Math.max(1, parseInt(x['Quantity']) || 1);
    }
  } catch (err) { $('m-resumen').textContent = 'No se ha podido leer: ' + err.message; return; }
  const total = mb.filas.reduce((n, x) => n + x.cant, 0), sinDatos = mb.filas.filter(x => !cacheCartas[x['Scryfall ID']]).length;
  const ids = new Set(mb.filas.map(x => x['Scryfall ID'])), ya = copias.filter(c => ids.has(c.scryfall_id)).length;
  $('m-resumen').textContent = `${total.toLocaleString('es')} cartas · ${new Set(mb.filas.map(x => x['Name'])).size.toLocaleString('es')} distintas`;
  $('m-aviso').textContent = [proxies ? `${proxies} proxies que no se importan.` : '', sinDatos ? `${sinDatos} que Scryfall no reconoce y no se importan.` : '',
    ya ? `Ojo: ya tienes ${ya} copias de estas cartas en tu colección; si importas, se suman.` : ''].filter(Boolean).join(' ');
  pintarMB();
});
function pintarMB() {
  const caras = mb.filas.filter(x => x.precio >= 1).reduce((n, x) => n + x.cant, 0), baratas = mb.filas.filter(x => x.precio < 1).reduce((n, x) => n + x.cant, 0);
  chips('m-est', ESTADO, mb.est); chips('m-modo', {reparto: 'Repartir por precio', uno: 'Todas al mismo sitio'}, mb.modo);
  $('m-uno').hidden = mb.modo !== 'uno'; $('m-reparto').hidden = mb.modo !== 'reparto';
  $('m-caras').textContent = `Las de 1 € o más (${caras}):`; $('m-baratas').textContent = `Las de menos de 1 € (${baratas}):`;
  const ops = sel => '<option value="">Sin ubicación</option>' + ubicaciones.map(u => `<option value="${esc(u.id)}"${u.id === sel ? ' selected' : ''}>${esc(TIPO_UBI[u.kind])} · ${esc(u.name)}</option>`).join('');
  const carpeta = (ubicaciones.find(u => u.kind === 'binder') || {}).id, bulk = (ubicaciones.find(u => u.kind === 'bulk' || u.kind === 'box') || {}).id;
  $('m-ubi').innerHTML = ops($('m-ubi').value); $('m-ubi-caras').innerHTML = ops($('m-ubi-caras').value || carpeta); $('m-ubi-baratas').innerHTML = ops($('m-ubi-baratas').value || bulk);
  const total = caras + baratas; $('m-importar').textContent = `Importar ${total.toLocaleString('es')} cartas`; $('m-importar').disabled = !total;
}
$('m-est').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { mb.est = b.dataset.v; pintarMB(); } });
$('m-modo').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { mb.modo = b.dataset.v; pintarMB(); } });
$('m-importar').addEventListener('click', async () => {
  if (mb.pendientes) return importarLotes();   // reintento: solo lo que faltaba
  const peticiones = [];
  for (const x of mb.filas) {
    const d = cacheCartas[x['Scryfall ID']]; if (!d) continue;
    const lang = IDIOMA_MB[x['Language']] || x['Language'] || 'en';
    const ubi = mb.modo === 'uno' ? $('m-ubi').value : (x.precio >= 1 ? $('m-ubi-caras').value : $('m-ubi-baratas').value);
    const cond = ['near_mint', 'excellent', 'good', 'light_played', 'played', 'poor'].includes(x['Condition']) ? x['Condition'] : '';
    const body = {owner: sesion.user.id, scryfall_id: x['Scryfall ID'], oracle_id: d.o, lang: IDIOMA[lang] ? lang : 'en',
      finish: (d.fin || []).includes(x.foil) ? x.foil : 'nonfoil', condition: cond, status: mb.est, location_id: ubi,
      name_en: x['Name'] || d.n, name_es: lang === 'es' ? (d.pn || '') : ''};
    for (let i = 0; i < x.cant; i++) peticiones.push({method: 'POST', url: '/api/collections/copies/records', body});
  }
  mb.pendientes = peticiones; mb.total = peticiones.length; mb.hechas = 0; importarLotes();
});
async function importarLotes() {
  $('m-importar').disabled = true;
  try {
    while (mb.pendientes.length) {                              // de 100 en 100 (lotes de PocketBase)
      const lote = mb.pendientes.slice(0, 100);
      const r = await api('POST', 'batch', {requests: lote});
      for (const x of r) if (x.status < 300) copias.unshift(x.body);
      mb.pendientes = mb.pendientes.slice(lote.length); mb.hechas += lote.length;
      $('m-importar').textContent = `Importando ${mb.hechas.toLocaleString('es')} de ${mb.total.toLocaleString('es')}…`;
    }
    pintar(); cerrarHojas(); aviso(`Importadas ${mb.hechas.toLocaleString('es')} cartas de ManaBox`);
    $('m-paso2').hidden = true; $('m-archivo').value = ''; mb.filas = []; mb.pendientes = null;
  } catch (err) { pintar(); aviso(`Importadas ${mb.hechas}; ha fallado un lote: ${err.message}`); $('m-importar').textContent = `Reintentar las ${mb.pendientes.length} que faltan`; }
  $('m-importar').disabled = false;
}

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

// ── Luz y motas del blanco (como en el prototipo, más ligero) ──
(function motas() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cA = $('atras'), cD = $('delante'), xA = cA.getContext('2d'), xD = cD.getContext('2d');
  let W = 0, H = 0;
  function medir() { const dpr = Math.min(2, devicePixelRatio || 1); W = cA.clientWidth; H = cA.clientHeight; for (const c of [cA, cD]) { c.width = W * dpr; c.height = H * dpr; c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); } }
  medir(); addEventListener('resize', medir);
  const R = (a, b) => a + Math.random() * (b - a);
  const nuevaMota = ini => { const fin = H * R(.3, .55); return {x: R(0, W), y: ini ? R(-20, fin) : R(-30, -5), fin, vy: R(.25, .7), ang: R(0, 6.28), r: R(.7, 2), f: R(0, 6.28), front: Math.random() < .3}; };
  const ps = Array.from({length: reduce ? 10 : 34}, () => nuevaMota(true));
  let ultimo = 0;
  function bucle(t) {
    requestAnimationFrame(bucle);
    if (t - ultimo < 33) return; ultimo = t;               // 30 fotogramas por segundo bastan y gastan menos batería
    xA.clearRect(0, 0, W, H); xD.clearRect(0, 0, W, H);
    for (const p of ps) {
      if (!reduce) { p.y += p.vy; p.ang += R(-.12, .12); p.x += Math.cos(p.ang) * .35; p.f += .05; }
      if (p.y > p.fin) Object.assign(p, nuevaMota(false));
      const ent = Math.min(1, (p.y + 30) / 60), sal = Math.max(0, Math.min(1, (p.fin - p.y) / (p.fin * .35)));
      const a = ent * sal * (.6 + .35 * Math.sin(p.f)), x = p.front ? xD : xA, rr = p.r * 5;
      const g = x.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr);
      g.addColorStop(0, `rgba(255,253,245,${a})`); g.addColorStop(.3, `rgba(240,228,200,${a * .5})`); g.addColorStop(1, 'rgba(230,215,185,0)');
      x.fillStyle = g; x.beginPath(); x.arc(p.x, p.y, rr, 0, 6.29); x.fill();
    }
  }
  requestAnimationFrame(bucle);
})();

// ── Arranque y funcionamiento sin conexión ──
reiniciarNueva(); pintarCentro();
entrar();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
