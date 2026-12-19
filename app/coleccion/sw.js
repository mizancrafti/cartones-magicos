// La web se servía en /coleccion/ y ahora está en la raíz. Este service worker sustituye al que se quedó instalado en los móviles:
// borra lo que guardó, se quita y pasa las ventanas abiertas a la raíz. Se puede borrar cuando ya nadie abra /coleccion/.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('coleccion-')) await caches.delete(k);
  const ventanas = await self.clients.matchAll({type: 'window'});
  await self.registration.unregister();
  await Promise.all(ventanas.map(v => v.navigate('/' + new URL(v.url).hash).catch(() => {})));
})()));
