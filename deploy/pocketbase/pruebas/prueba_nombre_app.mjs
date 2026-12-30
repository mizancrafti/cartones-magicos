// Prueba de «Cambiar nombre de usuario» en la app (app/comun/base.js), con el servidor simulado.
// No necesita servidor ni dependencias:   node deploy/pocketbase/pruebas/prueba_nombre_app.mjs
import fs from 'node:fs';
import vm from 'node:vm';

const codigo = ['comun/base.js', 'coleccion/coleccion.js'].map(f => fs.readFileSync(new URL('../../../app/' + f, import.meta.url), 'utf8').replace("'use strict';", '')).join('\n');
const nodos = {}, guardado = {cm_sesion: JSON.stringify({token: 't', user: {id: 'u1', email: 'correo.privado@prueba.local', display_name: 'Ana'}})};
const nodo = () => ({oyentes: {}, hidden: true, value: '', textContent: '', style: {}, dataset: {}, classList: {add() {}, remove() {}, toggle() {}}, addEventListener(n, f) { this.oyentes[n] = f; },
  focus() {}, select() {}, querySelector: () => nodo(), querySelectorAll: () => [], appendChild() {}, setAttribute() {}, closest: () => null});
const $ = id => (nodos[id] ||= Object.assign(nodo(), {id})), perfil = nodo();
let respuesta, pedidos = [];
const ctx = vm.createContext({
  document: {getElementById: $, querySelectorAll: s => s === '.perfil' ? [perfil] : s === '.hoja' ? [$('h-nombre'), $('h-anadir')] : [], querySelector: () => nodo(), addEventListener() {}, createElement: nodo, body: nodo()},
  localStorage: {getItem: k => guardado[k] ?? null, setItem: (k, v) => { guardado[k] = v; }, removeItem: k => { delete guardado[k]; }},
  fetch: async (u, o) => { if (o.method !== 'PATCH') return {ok: true, status: 200, json: async () => ({items: [], totalPages: 1, ...(u.endsWith('auth-refresh') ? JSON.parse(guardado.cm_sesion) : {}), record: JSON.parse(guardado.cm_sesion).user})}; pedidos.push([u, JSON.parse(o.body)]); return {ok: respuesta[0] < 400, status: respuesta[0], json: async () => respuesta[1]}; },
  ir() {}, ruta() {}, mostrar() {}, addEventListener() {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, location: {hash: '', pathname: '/'}, history: {replaceState() {}}, navigator: {}, console, URL, Blob,
});
ctx.window = ctx;
vm.runInContext(codigo, ctx);
await new Promise(r => setTimeout(r, 50));   // deja que la app termine de arrancar
let fallos = 0;
const comprueba = (c, t) => { console.log((c ? '  ok    ' : '  FALLA ') + t); if (!c) fallos++; };
const guardar = async (nombre, r) => { respuesta = r; $('n-nombre').value = nombre; await $('f-nombre').oyentes.submit({preventDefault() {}}); };

$('menu').hidden = false; $('m-cambiar-nombre').oyentes.click();
comprueba(!$('h-nombre').hidden && $('menu').hidden && $('n-nombre').value === 'Ana', 'el botón abre la hoja con el nombre actual y cierra el menú');
await guardar('Beto', [400, {data: {display_name: {code: 'validation_not_unique'}}}]);
comprueba(!$('n-error').hidden && /cogido/.test($('n-error').textContent) && !$('h-nombre').hidden, 'si está cogido lo dice y no se cierra');
comprueba(JSON.parse(guardado.cm_sesion).user.display_name === 'Ana', 'y el nombre no cambia');
await guardar('x@y', [400, {data: {display_name: {code: 'validation_invalid_format'}}}]);
comprueba(/2 a 40/.test($('n-error').textContent), 'si no es válido explica cómo tiene que ser');
await guardar('  Berta ', [200, {id: 'u1', display_name: 'Berta'}]);
const [ruta, cuerpo] = pedidos.at(-1), s = JSON.parse(guardado.cm_sesion);
comprueba(ruta === '/api/collections/users/records/u1' && JSON.stringify(cuerpo) === '{"display_name":"Berta"}', 'solo manda el nombre, sin espacios, a la cuenta propia');
comprueba(s.user.display_name === 'Berta' && s.user.email && s.token === 't', 'se guarda en la sesión sin perder lo demás');
comprueba($('m-nombre').textContent === 'Berta' && perfil.textContent === 'B' && $('h-nombre').hidden, 'el menú y la inicial cambian al momento y la hoja se cierra');
console.log(fallos ? `\nFALLAN ${fallos}` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
