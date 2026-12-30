// Service worker de la web (santuario y sus secciones): se abre al momento y sin conexión (los datos se consultan; cambiar requiere conexión).
// Cambia VERSION cada vez que publiques una versión nueva: así se bajan de nuevo la página, los estilos, el código y los iconos.
// Al abrir la app con una versión nueva, base.js recarga la página sola en unos segundos.
const VERSION = 'cartones-v28';
// Los sonidos (4 MB) van aparte y no se borran al cambiar de versión. Si cambias un sonido, sube este número.
const SONIDOS = 'cm-sonidos-v2';
// Todo lo que carga index.html, con la misma dirección exacta
const SHELL = ['./', './index.html', './comun/santuario.css', './comun/santuario.js', './comun/base.css', './comun/base.js', './coleccion/coleccion.css', './coleccion/coleccion.js', './coleccion/asistente.css', './coleccion/asistente.js', './manifest.webmanifest',
  // Todos los iconos (si añades uno a iconos/, ponlo también aquí)
  './iconos/actualizar.webp', './iconos/ajustes.webp', './iconos/anadir.webp', './iconos/artefacto.webp',
  './iconos/batalla.webp', './iconos/bulk.webp', './iconos/buscar.webp', './iconos/caja.webp',
  './iconos/cambio.webp', './iconos/carpeta.webp', './iconos/cerrar.webp', './iconos/chafardear.webp',
  './iconos/coleccion.webp', './iconos/comandante.webp', './iconos/confirmar.webp', './iconos/conjuro.webp',
  './iconos/criatura.webp', './iconos/deseos.webp', './iconos/deshacer.webp', './iconos/editar.webp',
  './iconos/encantamiento.webp', './iconos/escanear.webp', './iconos/favorito.webp', './iconos/filtrar.webp',
  './iconos/foil.webp', './iconos/girar.webp', './iconos/grupo.webp', './iconos/importar.webp',
  './iconos/instantaneo.webp', './iconos/linterna.webp', './iconos/listas.webp', './iconos/mazos.webp',
  './iconos/menos.webp', './iconos/mensajes.webp', './iconos/opciones.webp', './iconos/ordenar.webp',
  './iconos/partidas.webp', './iconos/planeswalker.webp', './iconos/precio.webp', './iconos/prestamo.webp',
  './iconos/privada.webp', './iconos/quitar.webp', './iconos/salir.webp', './iconos/seccion-col.webp',
  './iconos/seccion-gru.webp', './iconos/seccion-lis.webp', './iconos/seccion-maz.webp', './iconos/seccion-par.webp',
  './iconos/silencio.webp', './iconos/sonido.webp', './iconos/tierra.webp', './iconos/volver.webp'];
const MP3 = ['boton', 'ambiente', 'coro', 'blanco', 'azul', 'negro', 'rojo', 'verde'].map(k => `./sonidos/${k}.mp3`);

self.addEventListener('install', e => {
  e.waitUntil(Promise.all([
    caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))),
    caches.open(SONIDOS).then(c => Promise.all(MP3.map(u => c.match(u).then(r => r || c.add(u).catch(() => {}))))),
  ]).then(() => self.skipWaiting()));
});
// Borra también lo guardado por las apps de antes (Mis mazos en la raíz y esta en /coleccion/); los datos de Mis mazos no están aquí y no se tocan
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (/^(cartones|coleccion|mis-mazos)-/.test(k) && k !== VERSION) || (k.startsWith('cm-sonidos-') && k !== SONIDOS))
    .map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Lo guardado primero (es instantáneo, también con mala cobertura); lo que no esté, de la red, y se guarda.
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.pathname.startsWith('/api/')) return;      // los datos siempre del servidor
  if (url.origin !== location.origin && !/^(fonts\.(googleapis|gstatic)\.com|svgs\.scryfall\.io)$/.test(url.hostname)) return;   // fuentes y símbolos de maná
  if (req.mode === 'navigate' && !/^\/(index\.html)?$/.test(url.pathname)) return;   // /coleccion/, la dirección de antes: nginx la manda a la raíz
  const cache = url.pathname.includes('/sonidos/') ? SONIDOS : VERSION;
  const clave = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith(caches.open(cache).then(c => c.match(clave, {ignoreSearch: req.mode === 'navigate'}).then(r => r || fetch(req).then(res => {
    if (res.ok || res.type === 'opaque') c.put(clave, res.clone());
    return res;
  }))));
});
