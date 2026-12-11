# Mapa de la app

Qué secciones y pantallas tiene la app, cómo se llaman y de quién es cada una. **No es diseño:** no dice cómo se ven ni dónde va cada botón, solo qué existe y con qué nombre, para que Miguel, Marcos y sus agentes trabajen sobre lo mismo sin inventar ni duplicar pantallas.

Forma parte de las normas (`docs/NORMAS.md`) y se cambia igual: aprobado por los dos.

## Reglas

- **Una pantalla nueva se añade a este mapa antes de hacerla**, con su nombre, su sección y su responsable. Si un agente necesita una pantalla que no está aquí, para y la propone.
- **Nombres:** como en las normas. En el código, en español, completos y sin tildes (`ficha_carta`); en pantalla, en español correcto ("Ficha de carta"), que el diseño puede ajustar.
- **Rutas:** cada pantalla se abre con `#<codigo>` y, si es de un elemento concreto, `#<codigo>/<id>`; las pestañas, `#<codigo>/<id>/<pestana>`. Ejemplo: `#mazo/3f2a/guia`.
- **Cada pantalla tiene un responsable.** Para cambiar una pantalla del otro, se le pide.
- Lo que no está decidido aparece como **"por decidir"**: nadie lo da por hecho.

## Estructura general

La app arranca en el **menú principal**, con cinco secciones, el buscador y el perfil.

| Sección | En el código | Responsable |
|---|---|---|
| Mi colección | `coleccion` | Miguel |
| Mis mazos | `mazos` | Marcos |
| Mis listas | `listas` | Miguel |
| Partidas | `partidas` | Miguel (las revisiones de cada mazo son de Marcos, dentro de Mis mazos) |
| Grupo | `grupo` | Miguel |

## Pantallas

### Comunes

| Pantalla | En el código | Qué hace | Responsable | Fase |
|---|---|---|---|---|
| Menú principal | `inicio` | Las cinco secciones, el buscador y el acceso al perfil | Los dos | 1 |
| Buscador de cartas | `buscador` | Busca entre todas las cartas de Magic; con el interruptor "Solo las que tengo" busca en tu colección. Entiende la jerga (`docs/JERGA.md`). Sin filtro ni texto no muestra nada | Miguel | 1 |
| Selector de carta | `selector_carta` | El cuadro de autocompletado (escribes "raf…" y sale Rafiq). No es una pantalla: es una pieza común que usan el buscador, añadir carta y la lista del mazo | Los dos (base: el de *Mis mazos*) | 1 |
| Perfil y ajustes | `perfil` | Tu cuenta, tu nombre visible y exportar tus datos | Los dos | 1 |

### Mi colección (`coleccion`)

| Pantalla | En el código | Qué hace | Responsable | Fase |
|---|---|---|---|---|
| Colección | `coleccion` | Tus cartas agrupadas por nombre, en cuadrícula o lista, con filtros (color, tipo, rareza, coste, precio, edición, ubicación, estado) | Miguel | 1 |
| Recién añadidas | `recientes` | Lo último que has añadido o importado | Miguel | 1 |
| Ficha de carta | `ficha_carta` | Todo de una carta: tus copias (edición, foil, idioma, conservación, ubicación, estado), en qué mazos está, préstamos, quién del grupo la tiene y su precio. Se abre desde cualquier sitio | Miguel | 1 |
| Añadir carta | `anadir_carta` | Formulario para añadir copias a mano | Miguel | 1 |
| Editar copia | `editar_copia` | Cambiar edición, número, idioma, acabado, conservación, ubicación o estado de una copia, o borrarla | Miguel | 1 |
| Importar | `importar` | Subir el CSV de ManaBox y ver qué entra y qué no se reconoce | Miguel | 1 |
| Ubicaciones | `ubicaciones` | Crear, renombrar y borrar tus carpetas, cajas y bulk | Miguel | 1 |
| Escáner | `escaner` | Reconocer cartas con la cámara | Miguel | 5 |

### Mis mazos (`mazos`)

| Pantalla | En el código | Qué hace | Responsable | Fase |
|---|---|---|---|---|
| Biblioteca de mazos | `mazos` | Tus mazos, ordenados como quieras: por bracket, fecha, más jugados o favoritos | Marcos | 2 |
| Mazo | `mazo` | Un mazo, con tres pestañas: | Marcos | 2 |
| · Lista | `mazo/<id>/lista` | Las cartas por función, curva de maná, avisos (color, prohibida, repetida), faltas y proxies, y quién del grupo tiene lo que falta | Marcos | 2 |
| · Guía | `mazo/<id>/guia` | Cómo se juega el mazo, paso a paso | Marcos | 2 |
| · Partidas | `mazo/<id>/partidas` | Apuntar la revisión de una partida, resumen de victorias y consejos cuando un fallo se repite | Marcos | 2 |
| Editar mazo | `editar_mazo` | Nombre, comandante, nota, guía y preguntas de revisión | Marcos | 2 |
| Sugerencias | `sugerencias` | Cartas que encajan con el comandante, primero las que ya tienes | **Por decidir** | 4 |

### Mis listas (`listas`)

| Pantalla | En el código | Qué hace | Responsable | Fase |
|---|---|---|---|---|
| Lista de deseos | `deseos` | Las cartas que buscas | Miguel | 3 |
| Préstamos | `prestamos` | Lo que has dejado y lo que te han dejado | Miguel | 3 |
| Solicitudes | `solicitudes` | Lo que te piden y lo que pides: préstamos, compras y trueques | Miguel | 3 |
| Coincidencias | `coincidencias` | Quién tiene "para cambio" lo que buscas, y al revés | Miguel | 3 |
| Saldo | `saldo` | Lo que debes y te deben tras los cambios | Miguel | 3 |

### Partidas (`partidas`)

| Pantalla | En el código | Qué hace | Responsable | Fase |
|---|---|---|---|---|
| Partidas del grupo | `partidas` | El registro de las partidas jugadas por el grupo | Miguel | 4 |
| Apuntar partida | `nueva_partida` | Jugadores, mazos, ganador y notas rápidas ("Sol Ring en turno 1") | Miguel | 4 |
| Estadísticas | `estadisticas` | Victorias por jugador y por mazo, mulligans y demás datos | Miguel | 4 |

Por decidir en la fase 4: si al apuntar una partida del grupo se abre también la revisión del mazo de cada jugador (la de Marcos), para no apuntar dos veces lo mismo.

### Grupo (`grupo`)

| Pantalla | En el código | Qué hace | Responsable | Fase |
|---|---|---|---|---|
| Jugadores | `jugadores` | Los miembros del grupo | Miguel | 2 |
| Jugador | `jugador` | Lo que un jugador comparte: sus mazos y sus cartas "para cambio". Nunca su colección entera | Miguel | 2 |
| Quién la tiene | `quien_tiene` | Qué jugadores tienen una carta, cuántas, su estado y su precio | Miguel | 2 |

## Dónde se tocan las dos partes

Puntos donde una pantalla de Miguel enlaza con una de Marcos, o al revés. Cada parte solo abre la pantalla de la otra; no la cambia.

| Desde | Hacia | Para qué |
|---|---|---|
| Ficha de carta (`ficha_carta`) | Mazo (`mazo/<id>/lista`) | Ver los mazos en los que está una copia |
| Lista del mazo (`mazo/<id>/lista`) | Ficha de carta (`ficha_carta`) | Ver una carta del mazo |
| Lista del mazo (`mazo/<id>/lista`) | Quién la tiene (`quien_tiene`) | Ver quién del grupo tiene una carta que falta |
| Lista del mazo (`mazo/<id>/lista`) | Copias de la colección | Asignar una copia libre a un hueco del mazo (cambia `copia.mazo`, según las normas) |
| Jugador (`jugador`) | Biblioteca de mazos (`mazos`) | Ver los mazos de otro jugador |
