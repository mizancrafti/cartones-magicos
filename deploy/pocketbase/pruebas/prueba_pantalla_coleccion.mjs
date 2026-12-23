// Prueba en un navegador de Mi colección: botón de añadir, cabeceras fijas y brillo de los botones. Ver navegador.mjs.
//   node deploy/pocketbase/pruebas/prueba_pantalla_coleccion.mjs [carpeta para las capturas]
import {abrir, acaba, comprueba, espera, sinBrillo} from './navegador.mjs';

// 60 cartas de mentira, ya en la caché del móvil para no preguntar a Scryfall
const copies = [], cartas = {};
for (let i = 0; i < 60; i++) {
  const id = `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`, col = i < 30 ? ['W'] : ['U'];
  copies.push({id: 'c' + i, scryfall_id: id, oracle_id: id, lang: 'es', finish: i % 7 ? 'nonfoil' : 'foil', status: 'undecided', location_id: '', deck_id: '', name_en: 'Card ' + i, name_es: 'Carta ' + i});
  cartas[id] = {v: 4, t: Date.now(), n: 'Card ' + i, pn: 'Carta ' + i, o: id, s: 'tst', sn: 'Prueba', cn: String(i), l: 'es', tl: 'Criatura', te: i % 30 < 15 ? 'Creature' : 'Instant', col, ci: col, cmc: 1, pm: [], tx: '', img: '', mini: '', fin: ['nonfoil'], eur: 1};
}
const fotos = process.argv[2], app = await abrir({datos: {copies}, guardado: {cm_cartas: JSON.stringify(cartas)}});
await app.seccion('col');
// Mi colección empieza por «Mis sitios» (carpetas, cajas y bulk); las cartas se ven al entrar en uno
comprueba(await app.evalua("!$('lista-sitios').closest('[hidden]') && !!document.querySelector('.sitio[data-s=\"todo\"]') && !!$('b-nuevo-sitio')"), 'al entrar salen tus sitios y el botón para crear uno');
comprueba(await app.evalua("!!$('pentagono').closest('[hidden]')"), 'el pentágono no sale hasta entrar en un sitio');
if (fotos) await app.foto(fotos + '/coleccion-sitios.png');
await app.evalua("document.querySelector('.sitio[data-s=\"todo\"]').click()"); await espera(200);
if (fotos) await app.foto(fotos + '/coleccion.png');
comprueba(await app.evalua("document.querySelectorAll('#secciones .carta').length") === 60, 'se pintan las 60 cartas');

const mide = () => app.evalua(() => {
  const p = document.getElementById('p-col'), c = p.getBoundingClientRect(), r = e => e.getBoundingClientRect(), f = r(document.getElementById('b-anadir'));
  const h = [...document.querySelectorAll('#secciones h3')].filter(x => r(x.parentNode).top < c.top && r(x.parentNode).bottom > c.top + 80)[0];
  const enBoton = document.elementFromPoint(f.left + f.width / 2, f.top + f.height / 2);
  return {fab: [Math.round(c.bottom - f.bottom), Math.round(c.right - f.right)], seToca: !!enBoton && !!enBoton.closest('#b-anadir'), h3: h ? Math.round(r(h).top - c.top) : null, t: h && h.textContent};
});
const antes = await mide();
comprueba(antes.fab[0] === 24 && antes.fab[1] === 20 && antes.seToca, 'el botón de añadir está abajo a la derecha', antes);
for (const y of [900, 1800, 3000]) {   // en mitad de una sección: en el borde entre dos no hay cabecera pegada
  await app.evalua(`document.getElementById('p-col').scrollTop=${y}`); await espera(120);
  const m = await mide();
  comprueba(m.fab[0] === 24 && m.fab[1] === 20 && m.seToca, `a ${y} px sigue pegado a la pantalla`, m);
  comprueba(m.h3 !== null && m.h3 <= 0 && m.h3 >= -1, `a ${y} px «${m.t}» está pegado arriba, sin hueco`, m);
  if (fotos && y === 1800) await app.foto(fotos + '/coleccion-bajada.png');
}
await app.evalua(() => { document.getElementById('p-col').scrollTop = 0; });
let mal = await app.evalua(sinBrillo); comprueba(!mal.length, 'todos los botones brillan', mal);
comprueba(await app.evalua(() => [...document.querySelectorAll('.carta')].every(c => { const s = getComputedStyle(c, '::after'); return s.boxShadow === 'none' || s.content === 'none'; })), 'las cartas no llevan el brillo de los botones');
comprueba(await app.evalua(() => { const s = getComputedStyle(document.querySelector('.carta.foil'), '::after'); return s.content !== 'none' && s.zIndex === '1' && s.backgroundImage.includes('gradient'); }), 'las foil conservan su arcoíris');
for (const modo of ['una', 'lista', 'manabox']) {
  await app.evalua(`$('b-anadir').click();$('a-modo').querySelector('[data-v="${modo}"]').click();` + (modo === 'una' ? "$('a-paso2').hidden=false;pintarPaso2()" : modo === 'manabox' ? "$('m-paso2').hidden=false;pintarMB()" : '')); await espera(150);
  mal = await app.evalua(sinBrillo); comprueba(!mal.length, `añadir (${modo}): todos los botones brillan`, mal);
  if (fotos) await app.foto(`${fotos}/anadir-${modo}.png`);
}
await app.evalua("cerrarHojas();document.querySelector('#secciones .carta').click()"); await espera(150);
await app.evalua("document.querySelector('#f-copias li').click()"); await espera(150);
mal = await app.evalua(sinBrillo); comprueba(!mal.length, 'ficha: todos los botones brillan', mal);
if (fotos) await app.foto(fotos + '/ficha.png');
await app.seccion('menu');
comprueba(await app.evalua("!$('b-anadir').checkVisibility({visibilityProperty:true})"), 'en el santuario no sale el botón de añadir');
await app.evalua(() => { const b = $('buscar-menu'); b.value = 'carta 7'; b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter'})); }); await espera(600);
comprueba(await app.evalua("location.hash==='#col'&&document.querySelectorAll('#secciones .carta').length") === 1, 'el buscador del santuario busca en la colección');
await app.evalua("$('m-salir').click()"); await espera(600);
comprueba(await app.evalua('copias.length') === 0, 'cerrar sesión vacía la colección');
await acaba(app);
