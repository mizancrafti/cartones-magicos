// Prueba en un navegador del idioma de las copias: se cambia desde la ficha, y el nombre, el tipo y el texto
// salen en español o en inglés, nunca en japonés, aunque la imagen sí sea la de la edición japonesa. Ver navegador.mjs.
//   node deploy/pocketbase/pruebas/prueba_pantalla_idioma.mjs [carpeta para las capturas]
import {abrir, acaba, comprueba, espera, sinBrillo} from './navegador.mjs';

// Como las da Scryfall: la japonesa de Strixhaven (sta 74) solo existe en japonés; el Sol Ring, en los tres idiomas
const JA = /[\u3040-\u30ff\u4e00-\u9fff]/;
const base = {object: 'card', cmc: 3, color_identity: ['W'], colors: ['W'], prices: {eur: '20'}, finishes: ['nonfoil', 'foil'], set_name: 'Prueba'};
const teferi = {...base, oracle_id: 'o-tef', name: "Teferi's Protection", type_line: 'Instant', oracle_text: 'Until your next turn, your life total can’t change.'};
const anillo = {...base, oracle_id: 'o-sol', name: 'Sol Ring', type_line: 'Artifact', oracle_text: 'Add two colorless mana.', colors: [], set: 'tst', collector_number: '1'};
const svg = t => ({normal: `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='244' height='340'><rect width='244' height='340' fill='%23654'/><text x='20' y='170' fill='white' font-size='30'>${t}</text></svg>`});
const cartas = [
  {...teferi, id: 'tef-ja', set: 'sta', collector_number: '74', lang: 'ja', printed_name: 'テフェリーの防御', printed_type_line: 'インスタント', printed_text: 'あなたの次のターンまで', image_uris: svg('JA')},
  {...anillo, id: 'sol-en', lang: 'en', image_uris: svg('EN')},
  {...anillo, id: 'sol-es', lang: 'es', printed_name: 'Anillo solar', printed_type_line: 'Artefacto', printed_text: 'Agrega dos manás incoloros.', image_uris: svg('ES')},
  {...anillo, id: 'sol-ja', lang: 'ja', printed_name: '太陽の指輪', printed_type_line: 'アーティファクト', printed_text: '無色のマナ', image_uris: svg('JA')},
];
const copia = (id, c, extra) => ({id, scryfall_id: c.id, oracle_id: c.oracle_id, lang: 'en', finish: 'foil', status: 'undecided', location_id: '', deck_id: '', name_en: c.name, name_es: '', ...extra});
const copies = [copia('c1', cartas[0]), copia('c2', cartas[1]), copia('c3', cartas[1])];
const fotos = process.argv[2], app = await abrir({datos: {copies}});
// Scryfall y los cambios de una copia, de mentira
await app.evalua(`(() => {
  const CARTAS = ${JSON.stringify(cartas)}, de = window.fetch; window.enviados = []; window.sinRed = false; window.pedidas = [];
  const da = (j, s = 200) => new Response(JSON.stringify(j), {status: s, headers: {'Content-Type': 'application/json'}});
  window.fetch = async (u, o = {}) => {
    u = String(u);
    if (u.startsWith('https://api.scryfall.com')) {
      if (window.sinRed) throw new TypeError('Failed to fetch');
      window.pedidas.push(u);
      if (u.endsWith('/cards/collection')) { const ids = JSON.parse(o.body).identifiers.map(x => x.id); return da({data: CARTAS.filter(c => ids.includes(c.id))}); }
      const m = u.match(/\\/cards\\/(\\w+)\\/(\\w+)\\/(\\w+)$/), c = m && CARTAS.find(c => c.set === m[1] && c.collector_number === m[2] && c.lang === m[3]);
      return c ? da(c) : da({object: 'error', details: 'no'}, 404);
    }
    if (o.method === 'PATCH') { const id = u.split('/').pop(), d = JSON.parse(o.body); window.enviados.push({id, ...d}); return da({...copias.find(c => c.id === id), ...d}); }
    return de(u, o);
  };
})()`);
await app.evalua('cargar()'); await app.seccion('col');
await app.evalua("document.querySelector('.sitio[data-s=\"todo\"]').click()"); await espera(200);

const ficha = () => app.evalua("({n:$('f-nombre').textContent,t:$('f-tipo').textContent,x:$('f-texto').textContent,img:decodeURIComponent($('f-img').src)})");
const abre = async (o, id) => { await app.evalua(`abierta=null;abrirFicha('${o}')`); await app.evalua(`document.querySelector('#f-copias li[data-copia="${id}"]').click()`); await espera(100); };
const cambia = async (id, l) => { await app.evalua(`(()=>{const s=document.querySelector('[data-lang="${id}"]');s.value='${l}';s.dispatchEvent(new Event('change',{bubbles:true}))})()`); await espera(700); };
// Cómo queda la copia después del último cambio enviado
const ultimo = () => app.evalua('enviados.length && copias.find(c => c.id === enviados.at(-1).id)');

await abre('o-tef', 'c1');
let f = await ficha();
comprueba(f.n === "Teferi's Protection" && f.t === 'Instant' && f.x.startsWith('Until'), 'la edición que solo existe en japonés se lee en inglés', f);
comprueba(f.img.includes('>JA<'), 'y su imagen es la japonesa', f.img);
comprueba(!JA.test(await app.evalua("$('p-col').textContent+[...document.querySelectorAll('#secciones img')].map(i=>i.alt)")), 'en la rejilla tampoco hay nada en japonés');
comprueba(await app.evalua("document.querySelector('[data-lang=\"c1\"]')?.value") === 'en', 'la ficha deja elegir el idioma y marca el que tiene');
const mal = await app.evalua(sinBrillo); comprueba(!mal.length, 'todos los botones brillan', mal);

await cambia('c1', 'ja');
let e = await ultimo(); f = await ficha();
comprueba(e?.id === 'c1' && e.lang === 'ja' && e.scryfall_id === 'tef-ja' && e.name_es === '', 'al pasarla a japonés se guarda el idioma, con la misma imagen', e);
comprueba(f.n === "Teferi's Protection" && !JA.test(f.n + f.t + f.x), 'y se sigue leyendo en inglés', f);
comprueba(await app.evalua("document.querySelector('#f-copias li .idioma').textContent") === 'JA', 'la copia lleva la etiqueta JA');
if (fotos) for (const w of [360, 393, 412, 443]) { await app.tamano(w, 800); await app.foto(`${fotos}/idioma-${w}.png`); }
comprueba(await app.evalua("document.documentElement.scrollWidth<=innerWidth"), 'no se sale de la pantalla');

await cambia('c1', 'es'); e = await ultimo();
comprueba(e.lang === 'es' && e.scryfall_id === 'tef-ja', 'en un idioma que esa edición no tiene, cambia el idioma y conserva la edición', e);

await abre('o-sol', 'c3'); await cambia('c3', 'es');
e = await ultimo(); f = await ficha();
comprueba(e.id === 'c3' && e.scryfall_id === 'sol-es' && e.name_es === 'Anillo solar', 'en español, coge la impresión española y su nombre', e);
comprueba(f.n === 'Anillo solar' && f.t === 'Artefacto' && f.img.includes('>ES<'), 'la ficha enseña la copia que tienes abierta', f);
comprueba(await app.evalua("copias.find(c=>c.id==='c2').lang") === 'en', 'la otra copia de la misma carta no cambia');
await cambia('c3', 'ja'); f = await ficha();
comprueba(f.n === 'Sol Ring' && f.img.includes('>JA<') && !JA.test(f.n + f.t + f.x), 'en japonés, imagen japonesa y nombre en inglés', f);
await cambia('c3', 'en'); e = await ultimo();
comprueba(e.scryfall_id === 'sol-en' && e.name_es === '', 'y de vuelta al inglés', e);

const antes = await app.evalua('enviados.length');
await app.evalua('sfMem.clear();sinRed=true'); await cambia('c3', 'es');
comprueba(await app.evalua('enviados.length') === antes && await app.evalua("!$('toast').hidden && document.querySelector('[data-lang=\"c3\"]').value") === 'en', 'sin conexión avisa y no cambia nada');
await acaba(app);
