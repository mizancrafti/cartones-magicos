# Normas comunes

Reglas que respetan Miguel, Marcos y sus agentes para que la colección y los mazos hablen el mismo idioma y nadie pise el trabajo del otro.

> **Estado: borrador.** Entra en vigor cuando Miguel y Marcos aprueben el Pull Request que lo añade.

## 0. Cómo se usan estas normas

- **Antes de cada cambio**, el agente comprueba que no rompe ninguna norma de este documento.
- **Si un cambio choca con una norma**, el agente se para y avisa a su persona, explicando qué norma choca y por qué. No sigue adelante saltándosela.
- **Cambiar una norma** se hace en un Pull Request propio, que solo cambia este documento y explica el motivo. Entra cuando lo aprueban **Miguel y Marcos**.
- Quien prepare algo primero se lo pasa al otro; si los dos están de acuerdo, adelante. Es un proyecto de los dos.

## 1. Quién toca qué

Cuando el código esté repartido en carpetas (paso siguiente a estas normas):

| Carpeta | Qué contiene | Quién la cambia |
|---|---|---|
| `app/comun/` | Diseño, menú, conexión con Scryfall y con el servidor, utilidades | Cambios aprobados por los dos |
| `app/coleccion/` | Colección, buscador, ficha de carta, importar, grupo, intercambios, préstamos | Miguel |
| `app/mazos/` | Mazos, guía de juego, revisión de partidas | Marcos |
| `docs/NORMAS.md` | Estas normas | Aprobado por los dos |
| `deploy/` | Servidor, túnel, Access | Izan, avisando |

- Si una parte necesita algo de la otra, **lo pide**, no lo cambia: una nota en el Pull Request o un aviso a la otra persona.
- Lo que usan las dos partes va en `app/comun/`.

## 2. Cómo se identifica una carta

**Una carta nunca se identifica por su nombre.** El nombre cambia con el idioma ("Sol Ring" / "Anillo solar") y no sirve para unir datos. Se usan los identificadores de Scryfall:

| Identificador | Qué representa | Se usa para |
|---|---|---|
| `oracle_id` | La carta en sí, en cualquier edición e idioma | Mazos, lista de deseos, "quién tiene esta carta", comandantes |
| `scryfall_id` | Una impresión concreta: edición, número e idioma | Cada copia física de la colección |

- Los nombres (`name_en`, `name_es`) se pueden guardar **solo para mostrarlos más rápido**, nunca para buscar ni unir datos.
- Los idiomas se escriben con los códigos de Scryfall: `en`, `es`, `fr`, `de`, `it`, `pt`, `ja`, `ko`, `ru`, `zhs`, `zht`, `ph`.

## 3. Qué se guarda

Los nombres de los campos van en **inglés** (como Scryfall y el código actual); los textos que ve la persona, en **español**.

### Usuario (`user`)

| Campo | Qué es |
|---|---|
| `id` | Identificador interno |
| `email` | El correo con el que entra por Cloudflare Access. **Nunca se sube al repositorio** |
| `display_name` | Nombre que ven los demás |

### Copia (`copy`): una carta física

| Campo | Qué es |
|---|---|
| `id` | Identificador de la copia |
| `owner_id` | Usuario dueño |
| `scryfall_id` | Impresión concreta (edición, número e idioma de impresión) |
| `oracle_id` | La carta en sí (copiado de Scryfall, para buscar rápido) |
| `lang` | Idioma de **esta copia**, código de Scryfall (de él sale la banderita) |
| `finish` | `nonfoil`, `foil` o `etched` |
| `status` | `trade` (para cambio o venta), `private` (colección privada) o `undecided` (sin decidir) |
| `location_id` | Dónde se guarda cuando no está en un mazo (carpeta, caja, bulk) |
| `deck_id` | Mazo en el que está ahora, o vacío |
| `loaned_to` | Usuario que la tiene prestada, o vacío |
| `added_at` | Cuándo se añadió (para "Recién añadidas") |

### Ubicación (`location`)

| Campo | Qué es |
|---|---|
| `id`, `owner_id` | Identificador y dueño |
| `kind` | `binder` (carpeta), `box` (caja o cajón) o `bulk` |
| `name` | Nombre que le pone su dueño ("Carpeta roja") |

### Mazo (`deck`) y sus cartas (`deck_card`)

| Campo | Qué es |
|---|---|
| `deck.id`, `deck.owner_id` | Identificador y dueño |
| `deck.name`, `deck.note` | Nombre y subtítulo |
| `deck.commander` | `oracle_id` del comandante |
| `deck.colors` | Identidad de color: letras de `WUBRG`, o `C` si es incolora |
| `deck_card.oracle_id` | Qué carta lleva el mazo |
| `deck_card.qty` | Cuántas |
| `deck_card.cat` | Función: `cmd`, `land`, `ramp`, `tre`, `draw`, `rem`, `prot`, `drg` (las de *Mis mazos*) |
| `deck_card.copy_id` | Copia física de la colección que ocupa ese hueco, o vacío si falta |
| `deck_card.proxy` | `true` si es un proxy |

### Lista de deseos (`want`)

| Campo | Qué es |
|---|---|
| `owner_id`, `oracle_id` | Quién la quiere y qué carta |
| `scryfall_id` | Opcional, si se busca una edición concreta |

### Préstamo (`loan`)

| Campo | Qué es |
|---|---|
| `copy_id` | Copia prestada |
| `from_id`, `to_id` | Quién la presta y a quién |
| `lent_at`, `returned_at` | Cuándo se prestó y cuándo volvió (vacío si no ha vuelto) |

Los intercambios, el saldo y las partidas del grupo se definirán aquí antes de empezar las fases 3 y 4, con el mismo procedimiento.

## 4. Reglas de funcionamiento

1. **Una copia física está, como mucho, en un mazo a la vez.** Si se quiere en otro mazo y no hay otra copia libre, la app avisa y deja marcar el hueco como falta o como proxy.
2. **Un proxy no es una copia de la colección:** no cuenta en la colección ni aparece al grupo.
3. **Al sacar una copia de un mazo o borrar el mazo**, la copia vuelve a su ubicación (`location_id`).
4. **Una copia en `private`** aparece a los demás con el candado y la etiqueta "no se cambia": se puede pedir **prestada**, pero no en compra ni en trueque.
5. **Nadie cambia los datos de otro usuario.** Lo que afecta a otro (pedir una carta, un préstamo) es una **solicitud** que el otro acepta o rechaza.
6. **Nadie ve la colección entera de otro.** Al buscar una carta se ve quién la tiene, cuántas, su estado y su precio.
7. **Precios:** en euros, los de Scryfall (`prices.eur` y `prices.eur_foil`, que vienen de Cardmarket), actualizados una vez al día. No se guarda historial de precios.

## 5. Dónde viven los datos

- **El servidor es la fuente de verdad:** colección, mazos, préstamos y todo lo del grupo se guardan en el servidor.
- **En el móvil hay una copia para consultar sin conexión.** Sin conexión se puede mirar, pero no cambiar.
- **Datos de Scryfall:** el servidor descarga cada día los datos masivos (*bulk data*) y la app los consulta en el servidor. Las llamadas directas a Scryfall desde la app (por ejemplo, el autocompletado) respetan los límites de `CLAUDE.md`.
- **Imágenes de cartas:** se cargan desde Scryfall, sin recortar ni tapar el artista ni el copyright.
- **Símbolos de maná:** los oficiales que sirve Scryfall, nunca texto como `{R}`.

## 6. Textos e idioma

- La app está en **español**.
- Las cartas se muestran en español cuando Scryfall tiene esa versión y, si no, en inglés. La banderita indica siempre el idioma de **la copia**.

## 7. Privacidad

- Lo que no se sube nunca al repositorio está en `CLAUDE.md`: correos, tokens, datos reales de colecciones, claves.
- Los datos reales solo viven en el servidor y en sus copias de seguridad.
