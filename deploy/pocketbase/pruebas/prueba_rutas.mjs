// Qué se abre en cada dirección: la web nueva en la raíz, y Mis mazos guardada en el repositorio pero sin publicar.
//   node deploy/pocketbase/pruebas/prueba_rutas.mjs [direcciones]   p. ej. http://localhost:8089 http://localhost:8088
// Sin direcciones mira solo los archivos; con ellas, también lo que responde cada servidor (nginx).
import fs from 'node:fs';
import path from 'node:path';
const RAIZ = path.resolve(import.meta.dirname, '../../..'), APP = path.join(RAIZ, 'app');
let fallos = 0;
const comprueba = (c, t, d = '') => { console.log((c ? '  ok    ' : '  FALLA ') + t + (c || d === '' ? '' : '  → ' + JSON.stringify(d))); if (!c) fallos++; };
const lee = (...f) => { try { return fs.readFileSync(path.join(...f), 'utf8'); } catch { return ''; } };
const esMazos = t => /<title>\s*Mis mazos/i.test(t), esSantuario = t => t.includes('id="p-menu"') && t.includes('Mi santuario');

const inicio = lee(APP, 'index.html');
comprueba(esSantuario(inicio), 'app/index.html es el santuario');
comprueba(esMazos(lee(RAIZ, 'mis-mazos/index.html')), 'Mis mazos sigue en el repositorio, en mis-mazos/');
for (const f of ['manifest.webmanifest', 'sw.js', 'icons/icon-192.png']) comprueba(fs.existsSync(path.join(RAIZ, 'mis-mazos', f)), `mis-mazos/${f} está, para poder abrirla en local`);
const html = fs.readdirSync(APP, {recursive: true}).filter(f => f.endsWith('.html'));
comprueba(!html.some(f => esMazos(lee(APP, f))), 'dentro de app/ (lo que se publica) no está Mis mazos', html);

// Lo que carga la portada y lo que guarda el service worker tienen que existir
const carga = [...inicio.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]).filter(u => !u.startsWith('//'));
const sw = lee(APP, 'sw.js'), shell = [...(sw.match(/const SHELL = \[([\s\S]*?)\];/) || ['', ''])[1].matchAll(/'\.\/([^']*)'/g)].map(m => m[1]);
const faltan = [...carga, ...shell].filter(u => u && !fs.existsSync(path.join(APP, u.split('?')[0])));
comprueba(carga.length > 5 && shell.length > 5 && !faltan.length, 'existe todo lo que cargan la portada y el service worker', faltan);
const sinGuardar = carga.filter(u => /\.(js|css)(\?|$)/.test(u) && !shell.includes(u));
comprueba(!sinGuardar.length, 'el service worker guarda todo el código de la portada', sinGuardar);
comprueba(!/href="\/?index\.html"/.test(lee(APP, 'comun/santuario.js')), 'el santuario ya no enlaza a la app antigua de mazos');
comprueba(/unregister\(\)/.test(lee(APP, 'coleccion/sw.js')), 'quien tenía la app en /coleccion/ se pasa a la raíz');

// El asistente (rama izan/agente) necesita más tiempo del normal y el realtime sin búfer
const nginx = lee(RAIZ, 'deploy/pruebas/nginx.conf.template');
if (inicio.includes('coleccion/asistente.js')) comprueba(/location = \/api\/cm\/asistente \{[^}]*proxy_read_timeout 300s/.test(nginx) && /location \/api\/realtime \{[^}]*proxy_buffering off/.test(nginx), 'nginx deja tiempo al asistente y no retiene el realtime');
comprueba(!/<<<<<<<|>>>>>>>|\$\{INICIO\}/.test(nginx), 'nginx abre la raíz sin depender de INICIO');

for (const base of process.argv.slice(2)) {
  const pide = async u => { const r = await fetch(base + u, {redirect: 'manual'}); return {cod: r.status, a: r.headers.get('location'), tipo: r.headers.get('content-type') || '', cache: r.headers.get('cache-control') || '', t: await r.text()}; };
  let r = await pide('/'); comprueba(r.cod === 200 && esSantuario(r.t), `${base}/ abre el santuario, sin redirigir`, [r.cod, r.a]);
  for (const u of ['/coleccion', '/coleccion/', '/coleccion/index.html']) { r = await pide(u); comprueba(r.cod === 302 && r.a === '/', `${base}${u} lleva a la raíz`, [r.cod, r.a]); }
  for (const u of ['/mis-mazos/', '/mis-mazos/index.html', '/mazos', '/index.html']) { r = await pide(u); comprueba(!esMazos(r.t), `${base}${u} no enseña Mis mazos`, r.cod); }
  r = await pide('/api/health'); comprueba(r.cod === 200 && r.tipo.includes('json'), `${base}/api/ llega a PocketBase`, [r.cod, r.tipo]);
  for (const u of ['/_/', '/_']) { r = await pide(u); comprueba(r.cod === 404, `${base}${u}: el panel de PocketBase no se publica`, r.cod); }
  const malos = [];
  for (const u of new Set([...carga, ...shell, 'sw.js', 'coleccion/sw.js'])) { r = await pide('/' + u); if (r.cod !== 200 || (u && !u.endsWith('.html') && r.tipo.includes('text/html')) || (/\.(js|css)(\?|$)/.test(u) && r.cache !== 'private, no-cache')) malos.push([u, r.cod, r.tipo, r.cache]); }
  comprueba(!malos.length, `${base}: se sirve todo lo que carga la app, y el código sin caché`, malos);
}
console.log(fallos ? `\nFALLAN ${fallos}` : '\nTODO BIEN'); process.exit(fallos ? 1 : 0);
