# Normas comunes

Reglas que respetan Miguel, Marcos y sus agentes para que la colección y los mazos hablen el mismo idioma y nadie pise el trabajo del otro.

> **Estado: versión 2, en revisión.** Recoge los comentarios de Marcos a la versión 1. Entra en vigor cuando Miguel y Marcos aprueben su Pull Request. Lo que sigue abierto está en el apartado 9.

## 0. Cómo se usan estas normas

- **Antes de cada cambio**, el agente comprueba que no rompe ninguna norma de este documento, que no usa un concepto que no esté en el glosario y que no crea una pantalla que no esté en el mapa (`docs/MAPA.md`).
- **Si un cambio choca con una norma**, el agente se para y avisa a su persona: qué norma, por qué choca y qué propone. No sigue adelante saltándosela.
- **Cambiar una norma** se hace en un Pull Request propio, que solo cambia este documento y explica el motivo. Entra cuando lo aprueban **Miguel y Marcos**.
- Quien prepare algo primero se lo pasa al otro; si los dos están de acuerdo, adelante. Es un proyecto de los dos.

## 1. Quién toca qué

Cuando el código esté repartido en carpetas (lo hará Marcos al aprobar estas normas, y Miguel lo revisa):

| Carpeta | Qué contiene | Quién la cambia |
|---|---|---|
| `app/comun/` | Diseño, menú, conexión con Scryfall y con el servidor, utilidades | Cambios aprobados por los dos |
| `app/coleccion/` | Colección, buscador, ficha de carta, importar, grupo, intercambios, préstamos | Miguel |
| `app/mazos/` | Mazos, guía de juego, revisión de partidas | Marcos |
| `docs/NORMAS.md`, `docs/MAPA.md`, `docs/JERGA.md` | Estas normas, el mapa de pantallas y la jerga | Aprobado por los dos |
| `deploy/` | Servidor, túnel, acceso | Izan, avisando |

- Si una parte necesita algo de la otra, **lo pide**, no lo cambia.
- Lo que usan las dos partes va en `app/comun/`.

## 2. Idioma de los nombres

| Qué | Cómo se escribe | Ejemplos |
|---|---|---|
| Conceptos nuestros en el código (tablas, campos, funciones) | **Español, palabras completas, sin tildes ni ñ** | `copia`, `mazo`, `ubicacion`, `linea_mazo`, `anadida_en`, `prestada_a` |
| Lo que viene de Scryfall o de ManaBox | **Tal cual lo escriben ellos** | `oracle_id`, `scryfall_id`, `foil`, `nonfoil`, `near_mint`, códigos de idioma `es`, `en` |
| Lo que se ve en pantalla | **Español correcto, con tildes y ñ**, y la jerga del grupo | "Ubicación", "Añadida el…", "Barremesas" |

- Nada de abreviaturas inventadas (`cmd`, `tre`, `drg`…).
- Funciones en español y con verbo: `obtenerCopias()`, `ponerCopiaEnMazo()`, `prestarCopia()`.

## 3. Cómo se identifica una carta

**Una carta nunca se identifica por su nombre.** El nombre cambia con el idioma ("Sol Ring" / "Anillo solar"). Se usan los identificadores de Scryfall:

| Identificador | Qué representa | Se usa para |
|---|---|---|
| `oracle_id` | La carta en sí, en cualquier edición e idioma | Mazos, deseos, "quién tiene esta carta", comandantes |
| `scryfall_id` | Una impresión concreta: edición, número e idioma | Cada copia física de la colección |

Los nombres (`nombre_en`, `nombre_es`) se pueden guardar solo para mostrarlos más rápido, nunca para buscar ni unir datos.

## 4. Glosario

Cada concepto tiene **un solo nombre en el código** y un solo significado. El nombre en pantalla se puede ajustar con el diseño; el del código no cambia. **Un concepto nuevo se añade aquí antes de usarlo**, aprobado por los dos. La jerga de Magic (barremesas, rampeo, milear…) está en `docs/JERGA.md`, y el buscador la usa para encontrar cartas por esas palabras.

### Cartas y colección

| En pantalla | En el código | Qué es exactamente |
|---|---|---|
| Carta | `carta` (`oracle_id`) | La carta en sí: "Sol Ring" |
| Impresión | `impresion` (`scryfall_id`) | Una edición, número e idioma concretos |
| Copia | `copia` | Una carta física que tiene alguien. Siempre es de una impresión |
| Colección | `coleccion` | Todas las copias de un jugador |
| Recién añadidas | `recientes` | Copias añadidas en los últimos días |
| Ubicación | `ubicacion` | Sitio donde se guarda una copia cuando no está en un mazo |
| Carpeta / Caja o cajón / Bulk | `carpeta` / `caja` / `bulk` | Los tres tipos de ubicación |
| Estado | `estado` | Lo que el dueño quiere hacer con la copia |
| Para cambio o venta | `cambio` | La cambiaría o vendería |
| Colección privada | `privada` | No se cambia ni se vende (icono de candado) |
| Sin decidir | `sin_decidir` | Estado por defecto al importar |
| Conservación | `conservacion` | Valores de ManaBox (ver abajo) |
| Acabado | `acabado`: `nonfoil` / `foil` / `etched` | Valores de Scryfall |
| Idioma | `idioma` | Idioma de la copia, código de Scryfall (banderita) |
| Libre | `libre` | Copia que no está en ningún mazo ni prestada |
| Precio | `precio` | Euros, de Scryfall (Cardmarket), una vez al día |
| Tierra básica | `basica` | Carta cuyo tipo en Scryfall incluye *Basic Land* |

Conservación (valores de ManaBox): `near_mint` (Casi nueva), `excellent` (Excelente), `good` (Buena), `light_played` (Poco jugada), `played` (Jugada), `poor` (Dañada).

### Mazos

| En pantalla | En el código | Qué es exactamente |
|---|---|---|
| Mazo | `mazo` | Un mazo de Commander de un jugador |
| Comandante | `comandante` | La carta que lo dirige (`oracle_id`) |
| Identidad de color | `colores` | Letras `WUBRG`, o `C` si es incoloro |
| Línea del mazo | `linea_mazo` | Cada carta que lleva el mazo, con cantidad y función |
| Función | `funcion` | `comandante`, `tierra`, `rampeo`, `tesoros`, `robo`, `eliminacion`, `proteccion`, `amenazas` |
| En uso en (mazo) | `en_mazo` | Copia asignada a un mazo (`copia.mazo`) |
| Falta | `falta` | Hueco de una línea sin copia asignada y que no es proxy |
| Proxy | `proxy` | Hueco cubierto con una carta que no es de la colección |
| Guía de juego | `guia` | Los pasos de cómo se juega el mazo |
| Revisión de partida | `revision` | Lo que apunta un jugador tras jugar con su mazo: resultado, qué falló y nota |
| Pregunta de revisión | `pregunta` | Cada cosa que se revisa tras la partida (maná, barridos…), con sus opciones y su consejo |

### Grupo

| En pantalla | En el código | Qué es exactamente |
|---|---|---|
| Jugador | `jugador` | Una persona del grupo con su cuenta |
| Grupo | `grupo` | Todos los jugadores |
| Lista de deseos / deseo | `deseo` | Carta que un jugador busca |
| Préstamo | `prestamo` | Copia que su dueño ha dejado a otro jugador |
| Solicitud | `solicitud` | Lo que un jugador pide a otro: `prestamo`, `compra` o `trueque` |
| Estado de la solicitud | `estado_solicitud` | `pendiente`, `aceptada`, `rechazada`, `cancelada`, `hecha` |
| Coincidencia | `coincidencia` | Un jugador tiene "para cambio" algo de tu lista de deseos, y al revés |
| Saldo | `saldo` | Euros que un jugador debe a otro tras cambios desiguales |
| Partida del grupo | `partida` | Partida jugada por varios jugadores (fase 4) |

## 5. Qué se guarda

### `jugador`

| Campo | Qué es |
|---|---|
| `id` | Identificador |
| `correo` | Con el que entra. **Nunca se sube al repositorio** |
| `nombre_visible` | Nombre que ven los demás |

### `copia`: una carta física

| Campo | Qué es |
|---|---|
| `id`, `propietario` | Identificador y jugador dueño |
| `scryfall_id`, `oracle_id` | Impresión concreta y carta en sí |
| `idioma`, `acabado`, `conservacion` | Idioma de la copia, `nonfoil`/`foil`/`etched`, conservación (vacía si no se sabe) |
| `estado` | `cambio`, `privada` o `sin_decidir` |
| `ubicacion` | Dónde se guarda cuando no está en un mazo |
| `mazo` | Mazo al que está asignada, o vacío. **Es el único sitio donde se guarda el enlace copia ↔ mazo** |
| `prestada_a` | Jugador que la tiene prestada, o vacío |
| `anadida_en` | Fecha en que se añadió |

### `ubicacion`

| Campo | Qué es |
|---|---|
| `id`, `propietario` | Identificador y dueño |
| `tipo` | `carpeta`, `caja` o `bulk` |
| `nombre` | El que le pone su dueño ("Carpeta roja") |

### `mazo` y `linea_mazo`

| Campo | Qué es |
|---|---|
| `mazo.id`, `mazo.propietario` | Identificador y dueño |
| `mazo.nombre`, `mazo.nota` | Nombre y subtítulo |
| `mazo.comandante` | `oracle_id` del comandante |
| `mazo.colores` | Identidad de color |
| `mazo.guia` | Lista de pasos: cada uno con `titulo` y `puntos` (uno por línea) |
| `mazo.preguntas` | Preguntas de revisión: cada una con `clave`, `texto`, `opciones`, y opcionalmente `opcion_mala` y `consejo` |
| `linea_mazo.mazo` | Mazo al que pertenece |
| `linea_mazo.oracle_id` | Qué carta |
| `linea_mazo.cantidad` | Cuántas lleva |
| `linea_mazo.funcion` | Ver glosario |
| `linea_mazo.proxies` | Cuántos huecos de esta línea son proxies (0 si ninguno) |

**Cómo se calculan las faltas:** de una línea, `faltan = cantidad − proxies − copias del jugador con ese oracle_id asignadas a ese mazo`. La línea no guarda copias: el enlace solo está en `copia.mazo`, así no se descuadra.

### `revision`: la revisión de una partida (parte de Marcos)

| Campo | Qué es |
|---|---|
| `id`, `mazo` | Identificador y mazo con el que se jugó |
| `fecha` | Día de la partida |
| `respuestas` | Para cada `clave` de las preguntas del mazo, el número de la opción elegida. La clave `resultado` es obligatoria (0 = ganada, 1 = perdida) |
| `nota` | Texto libre |

### `deseo` y `prestamo`

| Campo | Qué es |
|---|---|
| `deseo.propietario`, `deseo.oracle_id` | Quién la quiere y qué carta |
| `deseo.scryfall_id` | Opcional, si se busca una edición concreta |
| `prestamo.copia` | Copia prestada |
| `prestamo.de`, `prestamo.a` | Quién la presta y a quién |
| `prestamo.prestada_el`, `prestamo.devuelta_el` | Fechas (la segunda vacía si no ha vuelto) |

Las solicitudes, el saldo y las partidas del grupo se definirán aquí antes de las fases 3 y 4.

## 6. Reglas de funcionamiento

1. **Una copia está, como mucho, en un mazo a la vez.** Si una línea necesita más copias de las libres, la app avisa y deja marcar el hueco como falta o como proxy.
2. **Las tierras básicas no se enlazan con copias.** Una línea de 25 Montañas guarda solo la cantidad: nunca cuenta como falta ni ocupa copias de la colección.
3. **Un proxy no es una copia:** no cuenta en la colección ni aparece al grupo.
4. **Al sacar una copia de un mazo o borrar el mazo**, se vacía `copia.mazo` y la copia vuelve a su ubicación.
5. **Una copia `privada`** aparece a los demás con el candado y "no se cambia": se puede pedir **prestada**, no en compra ni en trueque.
6. **Nadie cambia los datos de otro jugador.** Lo que afecta a otro es una **solicitud** que el otro acepta o rechaza.
7. **Nadie ve la colección entera de otro.** Al buscar una carta se ve quién la tiene, cuántas, su estado y su precio.
8. **Precios:** en euros, los de Scryfall (`prices.eur` y `prices.eur_foil`), actualizados una vez al día. Sin historial.

## 7. Dónde viven los datos

- **Servidor: PocketBase**, en el portátil de Izan:
  - los jugadores son su colección de usuarios, y **se entra solo con la cuenta de PocketBase** (sin Cloudflare Access);
  - cada tabla del apartado 5 es una colección de PocketBase con el mismo nombre, y la API es la suya (`/api/collections/<nombre>/records`);
  - las reglas 5, 6 y 7 del apartado 6 se escriben como reglas de acceso de PocketBase, para que se cumplan en el servidor y no solo en la app;
  - copias de seguridad automáticas de la base de datos.
- **El servidor es la fuente de verdad.** En el móvil hay una copia para consultar sin conexión; sin conexión se mira, no se cambia.
- **Datos de Scryfall:** el servidor descarga cada día los datos masivos (*bulk data*). Las llamadas directas desde la app respetan los límites de `CLAUDE.md`.
- **Imágenes:** según `CLAUDE.md`: las cartas, sin deformar; los fondos y recortes de arte, sin firma ni créditos en pantalla.

## 8. Textos

- La app está en **español**. Las cartas se muestran en español cuando Scryfall tiene esa versión; si no, en inglés. La banderita indica siempre el idioma de **la copia**.
- Las palabras clave oficiales usan la traducción oficial de Wizards.

## 9. Pendiente de decidir

1. **Símbolos de maná:** Miguel prefiere los símbolos oficiales a texto como `{R}`; la política de contenido de fans de Wizards los incluye entre los logos. Propuesta: usarlos sin subir sus archivos al repositorio, cargándolos desde Scryfall como las imágenes de las cartas. Se decide antes de cerrar el diseño.
2. **Función `amenazas`:** sustituye a `drg` (dragones) de *Mis mazos*, que era propia del mazo de Smaug. Marcos confirma si le vale.
3. **Sugerencias para el comandante:** de quién son (`docs/MAPA.md`).
4. **Hasta tener el diseño:** textos exactos, iconos, colores de cada estado y cómo se ven faltas, proxies, préstamos y coincidencias. Qué pantallas hay y cómo se llaman sí está decidido: `docs/MAPA.md`.

## 10. Privacidad

Lo que no se sube nunca al repositorio está en `CLAUDE.md`. Los datos reales solo viven en el servidor y en sus copias de seguridad.
