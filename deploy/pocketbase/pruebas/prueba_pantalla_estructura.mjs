// Prueba en un navegador de la estructura de la web: santuario, botón de sonido e iconos. Ver navegador.mjs.
//   node deploy/pocketbase/pruebas/prueba_pantalla_estructura.mjs [carpeta para las capturas]
import {abrir, acaba, comprueba, espera, sinBrillo} from './navegador.mjs';

const fotos = process.argv[2], app = await abrir();
if (fotos) await app.foto(fotos + '/santuario.png');

const iconos = await app.evalua(() => [...document.querySelectorAll('#botones .op')].map(a => {
  const c = a.querySelector('.ico'), i = c.querySelector('img'), s = getComputedStyle(i), n = i.naturalWidth / i.naturalHeight;
  return {sec: a.hash, caja: [c.offsetWidth, c.offsetHeight], img: [i.offsetWidth, i.offsetHeight], n, encaja: s.objectFit};
}));
comprueba(iconos.length === 5, 'el santuario tiene sus cinco secciones', iconos.length);
comprueba(iconos.every(i => i.caja[0] === 48 && i.caja[1] === 48), 'el hueco de cada icono es cuadrado', iconos);
comprueba(iconos.every(i => i.encaja === 'cover' || Math.abs(i.img[0] / i.img[1] - i.n) < .05), 'ningún icono sale aplastado', iconos);

// La portada está en la raíz y las secciones se abren dentro de ella
comprueba(await app.evalua('location.pathname') === '/', 'el santuario se abre en la raíz');
await app.evalua(() => document.querySelector('#botones .op[href="#col"]').click()); await espera(900);
comprueba(await app.evalua("location.pathname === '/' && document.getElementById('p-col').classList.contains('activa')"), '«Mi colección» entra en su menú sin salir de la web');
await app.seccion('maz');
comprueba(await app.evalua("!document.querySelector('#p-maz a:not(.volver)')"), '«Mis mazos» no enlaza a la app antigua');
await app.seccion('menu');

// El botón de sonido va en la cabecera, con el del perfil, y se desplaza con ella
const sitio = () => app.evalua(() => {
  const p = document.querySelector('.pantalla.activa'), t = e => Math.round(e.getBoundingClientRect().top), s = document.getElementById('sonido'), u = p.querySelector('.perfil');
  return {s: t(s), u: t(u), dcha: Math.round(p.getBoundingClientRect().right - s.getBoundingClientRect().right), max: p.scrollHeight - p.clientHeight};
});
await app.tamano(390, 420);
for (const k of ['menu', 'par', 'gru']) {
  await app.seccion(k);
  await app.evalua(() => { const p = document.querySelector('.pantalla.activa'); if (p.scrollHeight - p.clientHeight < 100) p.insertAdjacentHTML('beforeend', '<div style="flex:none;height:600px"></div>'); p.scrollTop = 0; });
  const a = await sitio(); await app.evalua(() => { document.querySelector('.pantalla.activa').scrollTop = 90; }); const b = await sitio();
  comprueba(a.s === a.u && a.dcha === 20, `${k}: el sonido está a la altura del perfil`, a);
  comprueba(b.s === b.u && b.s === a.s - 90, `${k}: y se desplaza con la cabecera`, {a, b});
}
await app.evalua(() => { document.querySelector('.pantalla.activa').scrollTop = 0; document.getElementById('sonido').click(); });
for (let i = 0; i < 60 && await app.evalua(() => document.getElementById('sonido').getAttribute('aria-label') !== 'Silenciar'); i++) await espera(100);   // carga los sonidos
comprueba(await app.evalua(() => document.getElementById('sonido').getAttribute('aria-label') === 'Silenciar'), 'sigue activando el sonido');

await app.tamano(390, 780); await app.seccion('menu');
let mal = await app.evalua(sinBrillo); comprueba(!mal.length, 'santuario: todos los botones brillan', mal);
await app.seccion('gru'); mal = await app.evalua(sinBrillo); comprueba(!mal.length, 'grupo: todos los botones brillan', mal);
if (fotos) await app.foto(fotos + '/grupo.png');

await app.evalua(() => document.getElementById('m-salir').click()); await espera(700);
comprueba(await app.evalua(() => document.getElementById('p-entrar').classList.contains('activa') && !sesion), 'cerrar sesión lleva a «Entrar»');
mal = await app.evalua(sinBrillo); comprueba(!mal.length, 'entrar: todos los botones brillan', mal);
if (fotos) await app.foto(fotos + '/entrar.png');
await acaba(app);
