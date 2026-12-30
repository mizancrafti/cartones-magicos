// Base de la web: sesión, servidor, cuentas, menú del usuario, hojas y avisos. La usan todas las secciones.
// Se carga después de santuario.js y antes que las secciones (coleccion.js…).
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ── Enganches de las secciones: cada una añade aquí lo que tiene que hacer en cada momento ──
const AL_ENTRAR = [];    // con la sesión ya comprobada, al abrir la app o entrar
const AL_MOSTRAR = [];   // al cambiar de pantalla; recibe cuál ('menu', 'col'…)
const AL_SALIR = [];     // al cerrar sesión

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
  if (r.status === 401) { guardarSesion(null); ir('entrar'); }
  if (!r.ok) { const e = new Error(j.message || ('Error ' + r.status)); e.status = r.status; e.campos = j.data || {}; throw e; }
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

// ── Pantallas ──
// La navegación es la del santuario (santuario.js: mostrar, ir, ruta). Aquí solo: sin sesión no se pasa de «entrar»,
// y al cambiar de pantalla se cierran los paneles y el menú del usuario.
window.puedeEntrar = () => !!sesion;
window.alMostrar = m => { cerrarHojas(); $('menu').hidden = true; AL_MOSTRAR.forEach(f => f(m)); };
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

// Qué tiene de malo el nombre de usuario, según el servidor ('' si el error es de otra cosa)
function errorDeNombre(e) {
  const n = (e.campos || {}).display_name;
  return !n ? '' : n.code === 'validation_not_unique' ? 'Ese nombre de usuario ya está cogido. Prueba con otro.' : 'El nombre de usuario tiene que tener de 2 a 40 caracteres, sin @.';
}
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
    err.textContent = errorDeNombre(e2) || (e2.status === 400 ? 'No se ha podido crear: puede que ese correo ya tenga cuenta o que la contraseña sea muy corta.' : 'No se puede conectar con el servidor.');
    err.hidden = false;
  }
});

// Menú del usuario: la inicial abre "Actualizar" y "Cerrar sesión"
// la inicial está en la cabecera de todas las pantallas
document.addEventListener('click', e => { if (!e.target.closest('.perfil')) return; e.stopPropagation(); $('menu').hidden = !$('menu').hidden; }, true);
document.addEventListener('click', e => { if (!e.target.closest('#menu')) $('menu').hidden = true; });
$('m-salir').addEventListener('click', () => { guardarSesion(null); AL_SALIR.forEach(f => f()); history.replaceState(null, '', location.pathname); ir('entrar'); });
$('m-actualizar').addEventListener('click', () => { $('menu').hidden = true; location.reload(); });

// Nombre de usuario: el del menú y la inicial, y la hoja para cambiarlo
function pintarNombre() {
  const u = sesion.user || {}, nombre = u.display_name || u.name || (u.email || '').split('@')[0];
  document.querySelectorAll('.perfil').forEach(b => b.textContent = (nombre[0] || '·').toUpperCase()); $('m-nombre').textContent = nombre;
}
$('m-cambiar-nombre').addEventListener('click', () => {
  $('menu').hidden = true; $('n-error').hidden = true; $('n-nombre').value = (sesion.user || {}).display_name || '';
  abrirHoja('h-nombre'); $('n-nombre').focus();
});
$('f-nombre').addEventListener('submit', async e => {
  e.preventDefault(); $('n-error').hidden = true;
  try {
    const u = await api('PATCH', 'collections/users/records/' + sesion.user.id, {display_name: $('n-nombre').value.trim()});
    guardarSesion({...sesion, user: {...sesion.user, ...u}}); pintarNombre(); cerrarHojas(); aviso('Nombre de usuario cambiado');
  } catch (err) {
    $('n-error').textContent = errorDeNombre(err) || (err.status ? 'No se ha podido cambiar.' : 'No se puede conectar con el servidor.'); $('n-error').hidden = false;
  }
});

async function entrar() {
  if (!sesion) return ir('entrar');
  try { const j = await api('POST', 'collections/users/auth-refresh'); guardarSesion({token: j.token, user: j.record}); }
  catch (e) { if (!sesion) return; }
  pintarNombre();
  ruta();   // el santuario, o la sección de la dirección (#col…)
  AL_ENTRAR.forEach(f => f());
}

// ── Hojas (paneles que suben desde abajo) ──
function abrirHoja(id) { document.querySelectorAll('.hoja').forEach(h => h.hidden = h.id !== id); $('velo-hoja').hidden = false; }
function cerrarHojas() { document.querySelectorAll('.hoja').forEach(h => h.hidden = true); $('velo-hoja').hidden = true; }
$('velo-hoja').addEventListener('click', cerrarHojas);

// ── Arranque y funcionamiento sin conexión ──
document.addEventListener('DOMContentLoaded', entrar);   // cuando ya se han cargado las secciones
// El service worker abre la app al momento con lo guardado. Si al abrirla hay una versión nueva, se recarga sola en unos segundos.
if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller, abierta = Date.now();
  let recargada = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habia || recargada) return;   // primera vez: no hace falta
    if (Date.now() - abierta < 20000 && !document.querySelector('.hoja:not([hidden])')) { recargada = true; location.reload(); }
    else aviso('Hay una versión nueva de la app: se verá la próxima vez que la abras');
  });
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // La web estaba en /coleccion/: quita el service worker que se quedó allí
  navigator.serviceWorker.getRegistrations().then(rs => rs.filter(r => r.scope.endsWith('/coleccion/')).forEach(r => r.unregister())).catch(() => {});
}
