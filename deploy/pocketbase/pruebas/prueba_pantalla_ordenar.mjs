// Prueba en un navegador de: Ordenar colección (por precio y por lo jugada que está), elegir varias cartas y moverlas,
// la colección personal, «Por ordenar» y meter listas sin preguntas de una sola carta. Ver navegador.mjs.
//   node deploy/pocketbase/pruebas/prueba_pantalla_ordenar.mjs [carpeta para las capturas]
import {abrir, acaba, comprueba, espera} from './navegador.mjs';

const locations = [
  {id: 'L1', owner: 'u1', kind: 'binder', name: 'Carpesano'},
  {id: 'L2', owner: 'u1', kind: 'bulk', name: 'Bulk del armario'},
];
// cartas de mentira, ya en la caché del móvil: precio normal (eur), foil (ef) y puesto en EDHREC (er)
const cartas = {}, copies = [];
const carta = (i, {eur = null, ef = null, er = null, col = ['G'], te = 'Creature'} = {}) => {
  const id = `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`;
  cartas[id] = {v: 4, t: Date.now(), n: 'Card ' + i, pn: 'Carta ' + i, o: 'o' + i, s: 'tst', sn: 'Prueba', cn: String(i), l: 'en', tl: 'Criatura', te, col, ci: col, cmc: 2, pm: [], tx: '', img: '', mini: '', fin: ['nonfoil', 'foil'], eur, ef, er};
  return id;
};
const copia = (id, i, extra = {}) => copies.push({id: 'c' + i, owner: 'u1', scryfall_id: id, oracle_id: 'o' + i, lang: 'en', finish: 'nonfoil', condition: '', status: 'undecided', location_id: '', deck_id: '', name_en: 'Card ' + i, name_es: '', ...extra});
copia(carta(1, {eur: 2}), 1);                                   // cara → carpesano
copia(carta(2, {eur: 0.1, er: 50}), 2);                         // barata pero muy jugada → carpesano (si se marca)
copia(carta(3, {eur: 0.2, er: 9000}), 3);                       // barata y poco jugada → bulk
copia(carta(4, {eur: 0.5, ef: 3}), 4, {finish: 'foil'});        // foil: cuenta el precio de la foil → carpesano
copia(carta(5, {eur: 0.1}), 5, {status: 'private'});            // colección personal: no se mueve
copia(carta(6, {eur: 0.1}), 6, {deck_id: 'd1'});                // en un mazo: no se mueve
copia(carta(7, {}), 7);                                         // sin precio: se queda donde está
copia(carta(8, {eur: 5}), 8, {location_id: 'L2'});              // ya colocada en el bulk

const fotos = process.argv[2], app = await abrir({datos: {copies, locations}, guardado: {cm_cartas: JSON.stringify(cartas)}});
await app.seccion('col'); await espera(300);

console.log('\nMis sitios');
const sitios = await app.evalua("[...document.querySelectorAll('.sitio')].map(b=>b.dataset.s+'|'+b.innerText.replace(/\\s+/g,' '))");
comprueba(sitios.some(s => s.startsWith('sin|') && s.includes('Por ordenar') && s.includes('7 cartas')), 'las 7 cartas sin sitio salen en «Por ordenar»', sitios);
comprueba(sitios.some(s => s.startsWith('personal|') && s.includes('Colección privada') && s.includes('1 carta')), 'hay una única «Colección privada», con las cartas que no se cambian', sitios);
await app.evalua("document.querySelector('.sitio[data-s=\"personal\"]').click()"); await espera(200);
comprueba(await app.evalua("filtrar().map(c=>c.id).join()") === 'c5', 'dentro de la colección privada están sus cartas');
await app.evalua("$('b-sitios').click()"); await espera(200);
if (fotos) await app.foto(fotos + '/ordenar-sitios.png');
const tapado = await app.evalua(() => { const p = document.getElementById('p-col'); p.scrollTop = p.scrollHeight; const r = $('b-ordenar').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); p.scrollTop = 0; return !(e && e.closest('#b-ordenar')); });
comprueba(!tapado, 'bajando del todo, el botón «Ordenar colección» no queda tapado por «Añadir cartas»');

console.log('\nOrdenar colección: el reparto');
const plan = o => app.evalua(`(()=>{const p=planOrdenar(${JSON.stringify(o)});return {carpeta:p.carpeta.map(c=>c.id).sort().join(),bulk:p.bulk.map(c=>c.id).sort().join(),personal:p.personal,mazo:p.mazo,sinPrecio:p.sinPrecio}})()`);
let p = await plan({ambito: 'por-ordenar', limite: 1, jugadas: true, carpeta: 'L1', bulk: 'L2'});
comprueba(p.carpeta === 'c1,c2,c4', 'al carpesano: la cara, la barata muy jugada y la foil que vale más', p);
comprueba(p.bulk === 'c3', 'al bulk: la barata y poco jugada', p);
comprueba(p.personal === 1 && p.mazo === 1 && p.sinPrecio === 1, 'no se tocan la privada, la del mazo ni la que no tiene precio', p);
p = await plan({ambito: 'por-ordenar', limite: 1, jugadas: false, carpeta: 'L1', bulk: 'L2'});
comprueba(p.carpeta === 'c1,c4' && p.bulk === 'c2,c3', 'sin contar las muy jugadas, la barata va al bulk', p);
p = await plan({ambito: 'todo', limite: 5, jugadas: false, carpeta: 'L1', bulk: 'L2'});
comprueba(p.carpeta === 'c8' && p.bulk === 'c1,c2,c3,c4', 'límite de 5 € con toda la colección: lo de menos al bulk y la de 5 € sale del bulk al carpesano', p);
p = await plan({ambito: 'todo', limite: 1, jugadas: true, carpeta: 'L1', bulk: 'L2'});
comprueba(p.carpeta === 'c1,c2,c4,c8', 'con «toda la colección», también saca del bulk la que vale 5 €', p);

console.log('\nOrdenar colección: la pantalla');
await app.evalua("$('b-ordenar').click()"); await espera(250);
comprueba(await app.evalua("!$('h-ordenar').hidden"), 'el botón «Ordenar colección» abre su hoja');
comprueba(await app.evalua("$('o-limite').value") === '1', 'el límite empieza en 1 €');
let txt = await app.evalua("$('o-resumen').innerText");
comprueba(txt.includes('3') && txt.includes('Carpesano') && txt.includes('1') && txt.includes('Bulk del armario'), 'antes de mover nada, dice cuántas van a cada sitio', txt);
await app.evalua("$('o-limite').value='5';$('o-limite').dispatchEvent(new Event('input'))"); await espera(150);
comprueba(await app.evalua("$('o-resumen').innerText") !== txt, 'al cambiar el límite, cambia el resumen');
await app.evalua("$('o-limite').value='1';$('o-limite').dispatchEvent(new Event('input'))"); await espera(150);
if (fotos) await app.foto(fotos + '/ordenar-hoja.png');
await app.evalua("$('o-hacer').click()"); await espera(800);
const ubis = await app.evalua("Object.fromEntries(copias.map(c=>[c.id,c.location_id]))");
comprueba(ubis.c1 === 'L1' && ubis.c2 === 'L1' && ubis.c4 === 'L1' && ubis.c3 === 'L2', 'al confirmar, las cartas pasan a su sitio', ubis);
comprueba(ubis.c5 === '' && ubis.c6 === '' && ubis.c7 === '', 'y las demás se quedan como estaban', ubis);
comprueba(await app.evalua("$('h-ordenar').hidden"), 'la hoja se cierra al terminar');

console.log('\nElegir varias cartas');
await app.evalua("document.querySelector('.sitio[data-s=\"todo\"]').click()"); await espera(250);
const pulsa = async (o, largo) => app.evalua(`(async()=>{const b=document.querySelector('.carta[data-o="${o}"]');const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:x,clientY:y,pointerType:'touch'}));await new Promise(f=>setTimeout(f,${largo ? 650 : 60}));
  b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:x,clientY:y,pointerType:'touch'}));b.click();})()`);
await pulsa('o1', true); await espera(150);
comprueba(await app.evalua("!$('barra-sel').hidden && $('h-ficha').hidden"), 'mantener pulsada una carta entra en modo selección (sin abrir la ficha)');
await pulsa('o3', false); await espera(150);
comprueba(await app.evalua("$('sel-num').textContent").then(t => t.includes('2')), 'tocar otra la añade: 2 elegidas');
comprueba(await app.evalua("$('b-anadir').checkVisibility({visibilityProperty:true})") === false, 'mientras eliges, el botón de añadir se esconde');
if (fotos) await app.foto(fotos + '/ordenar-seleccion.png');
await app.evalua("$('sel-mover').click()"); await espera(200);
comprueba(await app.evalua("!$('h-mover').hidden"), '«Mover a…» abre la lista de sitios');
await app.evalua("document.querySelector('#mover-lista [data-s=\"L2\"]').click()"); await espera(600);
const tras = await app.evalua("Object.fromEntries(copias.map(c=>[c.id,c.location_id]))");
comprueba(tras.c1 === 'L2' && tras.c3 === 'L2', 'las dos elegidas pasan al bulk', tras);
comprueba(await app.evalua("$('barra-sel').hidden"), 'al moverlas se sale del modo selección');
await pulsa('o2', true); await espera(100);
await app.evalua("$('sel-personal').click()"); await espera(500);
comprueba(await app.evalua("copias.find(c=>c.id==='c2').status") === 'private', '«Privada» las pasa a la colección privada');

console.log('\nMeter una lista sin preguntas de una sola carta');
await app.evalua("$('b-anadir').click();$('a-modo').querySelector('[data-v=\"lista\"]').click()"); await espera(200);
comprueba(await app.evalua("!$('l-mas').open"), 'idioma, colección personal y sitio van plegados en «Más opciones»');
await app.evalua("window.__imp=null;crearImportacion=async(k,s,o)=>{window.__imp={k,s,o}};$('l-texto').value='1 Anillo solar\\n1 Counterspell';$('l-texto').dispatchEvent(new Event('input'))"); await espera(400);
await app.evalua("$('l-guardar').click()"); await espera(300);
let imp = await app.evalua('window.__imp');
comprueba(imp && imp.o.lang === 'auto' && imp.o.status === 'undecided' && imp.o.location_id === '', 'sin tocar nada: idioma según el nombre, sin decidir y a «Por ordenar»', imp);
await app.evalua("$('b-anadir').click();$('a-modo').querySelector('[data-v=\"lista\"]').click();$('l-mas').open=true;$('l-personal').checked=true;$('l-texto').value='1 Sol Ring';$('l-texto').dispatchEvent(new Event('input'))"); await espera(400);
if (fotos) await app.foto(fotos + '/ordenar-lista.png');
await app.evalua("$('l-guardar').click()"); await espera(300);
imp = await app.evalua('window.__imp');
comprueba(imp && imp.o.status === 'private', '«Son de mi colección privada» las mete como privadas', imp);
await app.evalua("$('b-anadir').click();$('a-modo').querySelector('[data-v=\"manabox\"]').click();$('m-paso2').hidden=false;pintarMB()"); await espera(200);
comprueba(await app.evalua("!document.querySelector('#m-est') && !document.querySelector('#m-modo')"), 'ManaBox ya no pregunta estado ni reparto (eso es «Ordenar colección»)');
await acaba(app);
