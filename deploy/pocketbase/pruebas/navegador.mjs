// Abre la app de verdad en Chromium, con un servidor de datos falso, para las pruebas de pantalla (prueba_pantalla_*.mjs).
// Sin dependencias: Node 22 o más y Chromium (si no está en el PATH como «chromium», su ruta en CHROMIUM). No sale a internet.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';

const APP = path.resolve(import.meta.dirname, '../../../app');
const TIPO = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json'};
const USUARIO = {id: 'u1', email: 'prueba@prueba.local', display_name: 'Ana'};
export const espera = ms => new Promise(r => setTimeout(r, ms));

// datos: {copies: [...], locations: [...]…}, lo que devuelve cada tabla
export async function abrir({ancho = 390, alto = 780, datos = {}, guardado = {}} = {}) {
  const servidor = http.createServer((q, r) => {
    const ruta = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (ruta.startsWith('/api/')) {
      const tabla = (ruta.match(/collections\/(\w+)\/records$/) || [])[1];
      r.writeHead(ruta === '/api/realtime' ? 404 : 200, {'Content-Type': 'application/json'});
      return r.end(JSON.stringify(ruta.endsWith('auth-refresh') ? {token: 't', record: USUARIO} : {items: datos[tabla] || [], totalPages: 1}));
    }
    const f = path.join(APP, ruta.endsWith('/') ? ruta + 'index.html' : ruta);
    if (!f.startsWith(APP) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, {'Content-Type': TIPO[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
  });
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-navegador-'));
  const chrome = spawn(process.env.CHROMIUM || 'chromium', ['--headless=new', '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${perfil}`,
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
  const dir = await new Promise((ok, mal) => {
    let t = ''; chrome.on('error', mal);
    chrome.stderr.on('data', d => { t += d; const m = t.match(/DevTools listening on (\S+)/); if (m) ok(m[1]); });
    chrome.on('exit', () => mal(new Error('Chromium no arranca:\n' + t)));
  });
  const ws = new WebSocket(dir), pend = new Map(), errores = [];
  await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });
  let n = 0, sesion;
  ws.onmessage = m => {
    const j = JSON.parse(m.data);
    if (j.method === 'Runtime.exceptionThrown') errores.push(j.params.exceptionDetails.exception?.description || j.params.exceptionDetails.text);
    const p = pend.get(j.id); if (!p) return; pend.delete(j.id);
    j.error ? p.mal(new Error(j.error.message)) : p.ok(j.result);
  };
  const cdp = (method, params = {}) => new Promise((ok, mal) => { pend.set(++n, {ok, mal}); ws.send(JSON.stringify({id: n, method, params, sessionId: sesion})); });
  const {targetId} = await cdp('Target.createTarget', {url: 'about:blank'});
  sesion = (await cdp('Target.attachToTarget', {targetId, flatten: true})).sessionId;
  await cdp('Runtime.enable'); await cdp('Page.enable');
  const tamano = (w, h) => cdp('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 2, mobile: true});
  await tamano(ancho, alto); await cdp('Emulation.setTouchEmulationEnabled', {enabled: true});
  await cdp('Page.addScriptToEvaluateOnNewDocument', {source: `if(location.port&&!localStorage.cm_sesion){const g=${JSON.stringify({cm_sesion: JSON.stringify({token: 't', user: USUARIO}), ...guardado})};for(const k in g)localStorage[k]=g[k]}`});
  const evalua = async f => {
    const r = await cdp('Runtime.evaluate', {expression: typeof f === 'string' ? f : `(${f})()`, awaitPromise: true, returnByValue: true});
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  await cdp('Page.navigate', {url: base + '/coleccion/'});
  for (let i = 0; i < 100 && !await evalua("!!document.querySelector('.pantalla.activa')"); i++) await espera(50);
  await espera(400);
  const punto = (x, y) => [{x, y}];
  return {
    evalua, errores, tamano: async (w, h) => { await tamano(w, h); await espera(200); },
    seccion: async k => { await evalua(`location.hash='#${k}'`); await espera(700); },
    // arrastra el dedo de (x, y1) a (x, y2); ms es lo que se para antes de soltar y mira, lo que se comprueba sin haber soltado
    arrastra: async (x, y1, y2, ms = 120, mira) => {
      await cdp('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: punto(x, y1)});
      const pasos = ms ? 8 : 2;   // sin pararse = gesto rápido
      for (let i = 1; i <= pasos; i++) { await cdp('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: punto(x, y1 + (y2 - y1) * i / pasos)}); await espera(16); }
      await espera(ms); const visto = mira && await evalua(mira);
      await cdp('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await espera(450); return visto;
    },
    foto: async archivo => fs.writeFileSync(archivo, Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64')),
    cerrar: async () => {
      servidor.closeAllConnections(); servidor.close();
      const fin = new Promise(r => chrome.once('exit', r)); cdp('Browser.close').catch(() => {}); await fin; ws.close();
      fs.rmSync(perfil, {recursive: true, force: true, maxRetries: 5});
    },
  };
}

let fallos = 0;
export const comprueba = (c, t, detalle = '') => { console.log((c ? '  ok    ' : '  FALLA ') + t + (c || detalle === '' ? '' : '  → ' + JSON.stringify(detalle))); if (!c) fallos++; };
export const acaba = async (...apps) => { for (const a of apps) { comprueba(!a.errores.length, 'la app no da errores de JavaScript', a.errores); await a.cerrar(); } console.log(fallos ? `\nFALLAN ${fallos}` : '\nTODO BIEN'); process.exit(fallos ? 1 : 0); };
// Botones a la vista sin el brillo dorado alrededor. No cuentan los que son texto, filas de una lista o cartas.
export const sinBrillo = `[...document.querySelectorAll('button,.volver,.enlace-boton,.archivo')].filter(b=>b.checkVisibility({visibilityProperty:true})
  &&!b.matches('#sonido,.enlace,.menu button,.carta,.ed,.sugerencias button,.pestanas button:not(.sel),.aviso-toast button'))
  .filter(b=>{const s=getComputedStyle(b,'::after');return s.content==='none'||!/214, 180, 110/.test(s.boxShadow)}).map(b=>b.id||b.className||b.textContent)`;
