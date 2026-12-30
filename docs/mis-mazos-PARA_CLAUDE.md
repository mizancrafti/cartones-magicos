# Mis mazos: contexto para Claude

Este archivo explica el proyecto a otra sesión de Claude que no ha visto cómo se hizo. Lo entrega Marcos para estudiar cómo unirlo con **Cartones Mágicos** (la PWA de colección para el grupo que planifica Miguel).

## Qué es

**Mis mazos** es un cuaderno de mazos de Commander (Magic: The Gathering) para una persona. Es una app web instalable (PWA) y además se empaqueta como APK de Android con Capacitor. Tiene tres partes:

- **Biblioteca:** los mazos del usuario, mostrados como cajas con sus colores, número de cartas y partidas jugadas.
- **Lista** de cada mazo:
  - cartas agrupadas por función;
  - curva de maná, contador X/100 y precio;
  - botones − / + / ✕ y buscador;
  - «Añadir carta» con autocompletado de Scryfall en inglés y español.
- **Partida** de cada mazo:
  - una guía de cómo se juega, en 4 pasos editables, más avisos de «cuidado»;
  - un formulario para apuntar cada partida: resultado y preguntas de revisión con respuestas en chips;
  - un resumen con barras por respuesta y consejos que aparecen cuando una respuesta «mala» se repite 2 o más veces.

Hoy no tiene servidor, ni cuentas, ni colección, ni intercambios. Todo se guarda en el dispositivo.

## Archivos

```
mis-mazos-app/              PWA, el código fuente de verdad
  index.html                TODA la app: HTML + CSS + JS sin frameworks (~720 líneas)
  manifest.webmanifest      nombre, colores, iconos
  sw.js                     service worker: caché de la app para uso sin conexión (cambiar VERSION al publicar)
  icons/                    iconos 192/512/maskable/Apple/SVG
  README.md                 cómo probarla, publicarla en GitHub Pages y llevarla a tiendas
mis-mazos-android/          proyecto Capacitor 9 que empaqueta la PWA como APK
  capacitor.config.ts       appId es.mismazos.app, fondo oscuro
  package.json              @capacitor/core, cli, android, app, filesystem, share (v9)
  android/                  proyecto Gradle (AGP 9.4, compileSdk 37, minSdk 26)
  README.md                 cómo recompilar e instalar
```

La carpeta `www/` del proyecto Android no se incluye: es una copia de `mis-mazos-app/` que se hace antes de `npx cap sync android`. Faltan también `node_modules/` (se recupera con `npm install`) y `android/local.properties` (la ruta del SDK de cada uno).

## Cómo está hecho

- **Sin frameworks ni compilación.** Un solo `index.html` con todo dentro; los datos están en arrays y se pintan con `map().join('')`. Todo el texto que viene de fuera pasa por `esc()`.
- **Rutas con el hash:** `#biblioteca`, `#<id>-lista`, `#<id>-partida`. La función `route()` las interpreta y `render()` pinta la vista.
- **Estado:** un solo objeto `state` guardado en `localStorage` con la clave `mis-mazos-datos`.
  - Cada cambio pasa por `change(fn, msg)`, que guarda una instantánea para deshacer, persiste, vuelve a pintar y muestra un aviso con «Deshacer».
  - El modo oscuro/claro se guarda en la clave `mis-mazos-mode`.
- **Copia de seguridad:** exportar e importar el `state` como JSON.
  - En el navegador se descarga el archivo.
  - En el APK se escribe con `Filesystem` y se abre el menú de compartir de Android con `Share`.
- **Dentro del APK** (`NATIVE`, que detecta `Capacitor.isNativePlatform()`):
  - el botón atrás de Android se gestiona con `@capacitor/app` (`goBack()`);
  - no se registra el service worker.

### Modelo de datos

```js
state = {
  v: 2, rev: 0, n: 1000,            // n = contador para ids nuevos
  decks: [{
    id: 'smaug', name, cmd,         // cmd = nombre del comandante en inglés
    colors: 'R',                    // identidad de color: 'WUBRG', o 'C' si es incolora
    note,                           // subtítulo libre
    cards: [{ id, en, es, cat, q, eur, cmc, type?, src }],
      // cat: 'cmd' | 'land' | 'ramp' | 'tre' | 'draw' | 'rem' | 'prot' | 'drg'
      // (comandante, tierras, rampa, motor de tesoros, robo, removal, protección, criaturas y amenazas)
      // src: 'v' sale en el vídeo · 's' sugerida · 'u' añadida por el usuario (hoy no se muestra)
    guide: [{ t: 'título del paso', b: 'puntos, uno por línea' }],   // 4 pasos
    warn: 'avisos de cuidado, uno por línea',
    checks: [{ k, l, o: ['opción', …], bad?: índice, tip?: 'consejo' }],
      // preguntas de revisión; si la opción «bad» se repite 2 o más veces, sale el consejo «tip»
    games: [{ id, date: 'd/m/aaaa', ans: { <k>: índiceOpción }, note }]
  }]
}
```

### Scryfall (funciones `sf`, `suggest`, `cardInfo`, `guessCat`, `deckWarnings`, `attachAC`)

- **Autocompletado:** `GET /cards/autocomplete?q=` para inglés, en paralelo con `GET /cards/search?include_multilingual=true&q=<texto> lang:es` para buscar por nombre en español.
  - Los resultados se ordenan: coincidencia exacta, luego los que empiezan igual, luego el resto.
  - Se espera 280 ms después de la última tecla y se cancela la petición anterior con `AbortController`.
  - `sf()` respeta los límites de Scryfall: 2 peticiones por segundo para `search` y `named`, y 10 para el resto. Si recibe un `429`, espera 30 segundos.
- **Al elegir una carta:**
  - `GET /cards/named?exact=` da el texto Oracle, el tipo, el valor de maná, la identidad de color y la legalidad;
  - en paralelo, el precio más barato (`unique=prints&order=eur&dir=asc`) y el nombre en español (`lang:es`).
- `guessCat()` adivina la categoría a partir del tipo y el texto; el usuario puede cambiarla.
- `deckWarnings()` avisa si la carta está fuera de la identidad del mazo, si no es legal en Commander o si ya está en el mazo (excepto básicas y cartas «any number»).
- Al crear un mazo, elegir el comandante marca sus colores y avisa si no puede ser comandante.
- Las respuestas se guardan en memoria (`sfCache`) mientras la app está abierta.
- Sin conexión, la lista lo indica y los datos se escriben a mano.

## Limitaciones conocidas

- No hay tests: se ha probado a mano en el navegador.
- El APK compila y lleva la versión actual de la app, pero aún no se ha probado en un teléfono real.
- Los datos viven en un solo dispositivo. Si se desinstala el APK, se pierden si no hay copia.
- Las cartas del mazo son solo texto: no están enlazadas a copias físicas de una colección.
- No muestra imágenes de cartas.
- El autocompletado depende de Scryfall y necesita internet.

## Cómo encajaría en Cartones Mágicos

| Cartones Mágicos | Qué se puede aprovechar de Mis mazos |
|---|---|
| Fase 2, Mazos | Pantalla de lista, contador y curva, autocompletado ES/EN, `guessCat`, `deckWarnings`, creación de mazo a partir del comandante. Falta: «En uso en…» (cartas enlazadas a copias de la colección), proxies y faltantes con quién las tiene |
| Fase 4, Partidas | La guía de juego por mazo y la revisión por partida con consejos son nuevas en su plan. Su registro (jugadores, ganador, estadísticas) es del grupo; esto es para mejorar el mazo. Se complementan |
| Diseño | Ya usa modo oscuro de serie con un botón para el claro, Cinzel en los títulos y botones grandes en el móvil, como pide su documento |
| Infraestructura | La PWA (manifest y service worker) sirve para probar ya el túnel, el HTTPS y la instalación en iPhone |

**Cambios necesarios para pasar al modelo de grupo:**
- de `localStorage` a la base de datos del servidor, con copia local solo para consultar;
- `cards` que apunten a copias de la colección;
- `games` con varios jugadores;
- cuentas de usuario (se ha sugerido Cloudflare Access con los correos del grupo).

## Ejecutar

```bash
cd mis-mazos && python3 -m http.server 8765    # abrir http://localhost:8765
```

APK (necesita JDK 21 y Android SDK con platform `android-37.0` y build-tools 37.0.0):

```bash
cd android && npm install && mkdir -p www && cp -r ../mis-mazos/* www/
echo "sdk.dir=$HOME/Android/Sdk" > android/local.properties
npx cap sync android && cd android && ./gradlew assembleDebug
```
