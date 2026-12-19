// Prueba del chat del asistente en la app (app/coleccion/asistente.js): cómo pinta la respuesta en directo.
// No necesita servidor ni dependencias:   node deploy/pocketbase/pruebas/prueba_asistente_app.mjs
import fs from 'node:fs';
import vm from 'node:vm';

const codigo = fs.readFileSync(new URL('../../../app/coleccion/asistente.js', import.meta.url), 'utf8');
const nodos = {};
const nodo = () => ({addEventListener() {}, style: {}, innerHTML: '', value: '', scrollHeight: 1000, scrollTop: 0, clientHeight: 300, querySelector: () => null});
const ctx = vm.createContext({
  document: {querySelectorAll: () => []},
  $: id => (nodos[id] ||= nodo()), window: {}, sesion: {user: {id: 'u'}, token: 't'}, localStorage: {getItem() {}, setItem() {}},
  esc: s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), requestAnimationFrame: f => f(), setTimeout: () => 0, clearTimeout() {},
  EventSource: class { addEventListener(n, f) { (ctx.oyentes ||= {})[n] = f; } close() {} }, fetch: async (u, o) => { ctx.pedido = JSON.parse(o.body); },
  api: async () => ({}), crypto, console,
});
vm.runInContext(codigo + ';globalThis.T = {AS, asBurbujas, asSeguir, asPintar, asFundir};', ctx);
const {AS, asBurbujas, asSeguir, asPintar, asFundir} = ctx.T;
let fallos = 0;
const comprueba = (c, t) => { console.log((c ? '  ok    ' : '  FALLA ') + t); if (!c) fallos++; };

const r = {id: 'abcdefghijklmno', question: 'hola', state: 'working', steps: [{texto: 'Busco en internet', hecho: true}], reply: 'La **pila** y el **Sol Ri'};
const limpia = t => t.replace(/<span class="as-nueva"[^>]*>(.*?)<\/span>/g, '$1');
let h = limpia(asBurbujas(r));
comprueba(h.includes('La <b>pila</b>') && h.includes('Busco en internet'), 'mientras trabaja se ven los pasos y el texto');
comprueba(h.includes('<b>Sol Ri</b>') && !h.includes('**'), 'una negrita a medio escribir no enseña los asteriscos');
comprueba(!asBurbujas({...r, reply: 'uno **dos **'}).includes('**'), 'tampoco si el trozo acaba justo en los asteriscos');
comprueba(asBurbujas({...r, reply: ''}).includes('pensando'), 'sin texto todavía, siguen los puntos de espera');
comprueba(!asBurbujas({...r, reply: '<img src=x onerror=1>'}).includes('<img src=x'), 'el texto en directo también se escapa');

AS.cargada = true; AS.runs = [{id: 'x', question: 'vieja', state: 'done', reply: 'v'}, r]; asPintar();
asSeguir(r);
ctx.oyentes.PB_CONNECT({data: '{"clientId":"c"}'});
const tema = ctx.pedido.subscriptions[0];
comprueba(tema.startsWith('assistant_runs/' + r.id) && !decodeURIComponent(tema).includes('thumb') && ctx.oyentes[tema], 'escucha el run sin pedir la foto en cada aviso');
const avisa = rec => ctx.oyentes[tema]({data: JSON.stringify({record: {id: r.id, state: 'working', steps: [], ...rec}})});
avisa({reply: 'uno dos', updated: '2026-12-19 10:00:02.000Z'});
avisa({reply: 'uno', updated: '2026-12-19 10:00:01.000Z'});
comprueba(r.reply === 'uno dos', 'un aviso atrasado no borra texto ya escrito');
const log = nodos['as-log']; log.scrollTop = 100;
avisa({reply: 'uno dos tres', updated: '2026-12-19 10:00:03.000Z'});
comprueba(log.scrollTop === 100, 'si has subido a leer, no te baja a la fuerza');
log.scrollTop = 690;
avisa({reply: 'uno dos tres cuatro', updated: '2026-12-19 10:00:04.000Z'});
comprueba(log.scrollTop === 1000, 'si estás abajo, acompaña al texto');
avisa({state: 'done', reply: 'uno dos tres cuatro.', updated: '2026-12-19 10:00:05.000Z'});
comprueba(!AS.esperando && limpia(log.innerHTML).includes('cuatro.') && !log.innerHTML.includes('pensando'), 'al terminar queda la respuesta final');

// Las palabras nuevas aparecen con un fundido; las que ya estaban no se vuelven a animar
const sinSpan = t => t.replace(/<span class="as-nueva"[^>]*>|<\/span>/g, ''), cuantas = t => (t.match(/as-nueva/g) || []).length;
const retraso = (t, palabra) => +t.match(new RegExp('animation-delay:(-?\\d+)ms">' + palabra))[1];
const v = {}, h1 = '<p>uno <b>dos</b> &#38; tres</p>', h2 = '<p>uno <b>dos</b> &#38; tres cuatro cinco</p>';
const f1 = asFundir(h1, v, 1000), f2 = asFundir(h2, v, 1100), f3 = asFundir(h2, v, 9000);
comprueba(cuantas(f1) >= 4 && sinSpan(f1) === h1 && sinSpan(f2) === h2, 'el fundido no cambia ni el texto ni el formato');
comprueba(retraso(f2, 'uno') < 0 && retraso(f2, 'cuatro') >= 0 && retraso(f2, 'cinco') > retraso(f2, 'cuatro'), 'las nuevas entran en orden y las anteriores siguen donde iban');
comprueba(f3 === h2, 'cuando ya se han visto, no se animan más');
comprueba(!asFundir('<p>otra cosa</p>', v, 9100).includes('cuatro') && cuantas(asFundir('<p>otra cosa</p>', v, 9100)) === 2, 'si el texto cambia entero, se anima el nuevo');
const hecha = asBurbujas({id: 'z', question: 'q', state: 'done', reply: 'La respuesta', steps: [{texto: 'Busco', hecho: true}]});
comprueba(hecha.indexOf('Lo que he hecho') < hecha.indexOf('La respuesta') && hecha.includes('Lo que he hecho'), '«Lo que he hecho» va encima del mensaje');
comprueba(!hecha.includes('as-nueva'), 'una conversación ya guardada se abre sin animación');

// Sin conexión solo funciona lo que está en SHELL, con la misma dirección exacta (incluido ?v=)
const lee = f => fs.readFileSync(new URL('../../../app/coleccion/' + f, import.meta.url), 'utf8');
const usados = [...lee('index.html').matchAll(/<(?:script src|link rel="stylesheet" href)="(?!https:)([^"]+)"/g)].map(m => './' + m[1]);
const shell = lee('sw.js').match(/const SHELL = \[(.*?)\]/s)[1];
comprueba(usados.length >= 6 && usados.every(u => shell.includes(`'${u}'`)), 'todo lo que carga la página está en SHELL de sw.js');

console.log(fallos ? `\nFALLAN ${fallos}` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
