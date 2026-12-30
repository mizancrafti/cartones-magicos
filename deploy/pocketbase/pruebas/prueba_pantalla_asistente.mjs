// Prueba en un navegador del panel del asistente: se arrastra por la barra de arriba y cabe con el teclado abierto. Ver navegador.mjs.
//   node deploy/pocketbase/pruebas/prueba_pantalla_asistente.mjs [carpeta para las capturas]
import {abrir, acaba, comprueba, espera} from './navegador.mjs';

const fotos = process.argv[2], app = await abrir();
const abre = async () => { await app.evalua('abrirAsistente(null)'); await espera(500); };
const mide = `(() => { const h = $('h-asistente'), r = h.getBoundingClientRect(), a = h.querySelector('.asa').getBoundingClientRect();
  return {abierta: !h.hidden, velo: !$('velo-hoja').hidden, top: Math.round(r.top), alto: Math.round(r.height), asa: Math.round(a.top + a.height / 2)}; })()`;

await abre(); const ini = await app.evalua(mide);
if (fotos) await app.foto(fotos + '/asistente.png');
const dedo = await app.arrastra(195, ini.asa, ini.asa + 60, 250, mide); let m = await app.evalua(mide);
comprueba(Math.abs(dedo.top - ini.top - 60) <= 2, 'el panel sigue al dedo', {ini, dedo});
comprueba(m.abierta && m.top === ini.top, 'si lo bajas poco, vuelve a su sitio', m);
await app.arrastra(195, ini.asa, ini.asa - 90, 250); m = await app.evalua(mide);
comprueba(m.abierta && m.top === 0 && m.alto === 780, 'si lo subes, ocupa toda la pantalla', m);
if (fotos) await app.foto(fotos + '/asistente-entero.png');
await app.arrastra(195, m.asa, m.asa + 150, 250); m = await app.evalua(mide);
comprueba(m.abierta && m.top === ini.top, 'desde arriba, al bajarlo vuelve al tamaño normal', m);
await app.arrastra(195, m.asa, m.asa + 300, 250); m = await app.evalua(mide);
comprueba(!m.abierta && !m.velo, 'si lo bajas bastante, se cierra', m);
await abre(); m = await app.evalua(mide);
comprueba(m.abierta && m.top === ini.top && m.alto === ini.alto, 'al abrirlo otra vez sale en su sitio', m);
await app.arrastra(195, m.asa, m.asa + 70, 0); m = await app.evalua(mide);
comprueba(!m.abierta && !m.velo, 'un gesto rápido hacia abajo también lo cierra', m);
await app.seccion('col'); await app.evalua("$('b-anadir').click()"); await espera(200);
const y = await app.evalua("(r => r.top + r.height / 2)($('h-anadir').querySelector('.asa').getBoundingClientRect())");
await app.arrastra(195, y, y + 300, 250);
comprueba(await app.evalua("$('h-anadir').hidden && $('velo-hoja').hidden"), 'los demás paneles también se cierran arrastrando');

// Las dos entradas: el menú de la inicial y la ficha de una carta
await app.evalua("cerrarHojas(); $('m-asistente').click()"); await espera(200);
comprueba(await app.evalua("!$('h-asistente').hidden && $('as-carta').hidden"), 'el menú de la inicial abre el asistente');
await app.evalua(`cerrarHojas(); copias = [{id: 'c1', scryfall_id: 's1', oracle_id: 'o1', lang: 'en', finish: 'nonfoil', status: 'undecided', name_en: 'Sol Ring'}]; abrirFicha('o1'); $('f-preguntar').click()`); await espera(200);
comprueba(await app.evalua("!$('h-asistente').hidden && $('h-ficha').hidden && AS.carta.oracle_id === 'o1' && $('as-carta-nombre').textContent === 'Sol Ring'"), 'desde la ficha, el asistente sabe de qué carta hablas');
await app.evalua('cerrarHojas()');

// Teclado: con resizes-content Android encoge la página; aquí se encoge la ventana, que es lo mismo
comprueba(/interactive-widget=resizes-content/.test(await app.evalua("document.querySelector('meta[name=viewport]').content")), 'la página pide encogerse con el teclado');
const cabe = `(() => { const r = id => $(id).getBoundingClientRect(), h = r('h-asistente'), f = r('as-form'), l = r('as-log');
  return {alto: innerHeight, app: r('app').height, top: h.top, form: Math.round(f.bottom), log: Math.round(l.height), choca: l.bottom > f.top + 1}; })()`;
for (const [alto, runs] of [[420, 0], [330, 0], [420, 6]]) {
  await app.tamano(390, 780); await abre();
  await app.evalua(`AS.runs = Array.from({length: ${runs}}, (_, i) => ({id: 'r' + i, question: 'Pregunta ' + i, state: 'done', steps: [], reply: 'Respuesta larga. '.repeat(20)})); asPintar()`);
  await app.evalua("$('as-log').scrollTop = 1e6"); await app.tamano(390, alto); await espera(150);
  const c = await app.evalua(cabe);
  comprueba(c.app === alto && c.top >= 0 && c.form <= alto && c.log >= 90 && !c.choca, `con el teclado (quedan ${alto} px, ${runs} mensajes) se ven el cuadro de texto y la conversación`, c);
  if (runs) comprueba(await app.evalua("(l => l.scrollHeight - l.scrollTop - l.clientHeight < 3)($('as-log'))"), 'y se sigue viendo el último mensaje');
  if (fotos) await app.foto(`${fotos}/teclado-${alto}-${runs}.png`);
}
await acaba(app);
