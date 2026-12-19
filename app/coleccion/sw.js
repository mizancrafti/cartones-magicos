// Service worker de la web (santuario y sus secciones): la app se abre aunque no haya conexión (los datos se consultan; cambiar requiere conexión).
// Cambia VERSION cada vez que publiques una versión nueva.
const VERSION = 'coleccion-v24';
const SHELL = ['./', './index.html', './santuario.css', './santuario.js', './base.css', './base.js', './coleccion.css', './coleccion.js', './manifest.webmanifest'];
// los sonidos y los iconos se guardan la primera vez que se usan

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('coleccion-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.pathname.startsWith('/api/')) return;      // los datos siempre del servidor
  if (url.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;
  // Primero la red, para recibir las actualizaciones; sin conexión, la copia guardada
  e.respondWith(fetch(req).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req.mode === 'navigate' ? './index.html' : req, cp)); }
    return r;
  }).catch(() => caches.match(req.mode === 'navigate' ? './index.html' : req)));
});
