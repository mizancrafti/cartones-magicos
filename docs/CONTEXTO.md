# Contexto del proyecto: Cartones Mágicos

## Equipo
- **Miguel:** idea y decisiones. No programa: Claude escribe el código.
- **Izan:** servidor, DNS y túnel.
- **Marcos:** app de mazos *Mis mazos* (base de este repositorio). Aporta la parte de mazos y pruebas.

## La idea: dos mitades de la misma app
- **Colección, grupo, intercambios y préstamos** (lo planificado por Miguel).
- **Mazos y revisión de partidas** (*Mis mazos*, de Marcos; hay que adaptarla).

## Para qué
Saber qué cartas tiene cada uno, cuántas, dónde están (mazo, carpeta, caja, bulk) y en qué mazos se usan; facilitar cambios y préstamos dentro del grupo (6-7 personas, Android e iPhone). Formato: Commander. Modelo de facilidad de uso: Hearthstone. Que huela a jugador, no a especulador.

## Decisiones tomadas
- Uso privado del grupo, sin cobrar (normas de Scryfall y política de contenido de fans de Wizards).
- PWA en web (HTML + JS), aprovechando el código de Marcos. Una sola app para Android, iPhone y PC.
- Servidor propio del equipo. Publicada con túnel de Cloudflare en un subdominio de `soroban.sarl` (o el raíz).
- **Meter muchas cartas y ordenarlas (23/12/2026, Miguel):** pegar una lista o importar ManaBox no pregunta idioma, calidad ni sitio para todas: entran en «Por ordenar» y luego **Ordenar colección** las reparte entre carpesano y bulk por un límite de precio que elige cada uno, guardando en el carpesano las baratas muy jugadas si se quiere. Se pueden tener varios carpesanos y varios bulks; colección privada, una. Se eligen varias cartas manteniendo pulsada una.
- **La web en la raíz (19/12/2026):** el santuario es lo que se abre en el dominio, y *Mi colección* y las demás secciones se abren dentro de él. *Mis mazos* queda guardada en `mis-mazos/`, sin publicar.
- **Una sola base de datos (20/12/2026):** la app oficial tiene su PocketBase, con la misma base que las apps de Miguel e Izan.
- **Apps de pruebas (propuesta de Izan, 18/12/2026):** una por persona, en su subdominio (`miguel.soroban.sarl`, `marcos.soroban.sarl`), desde una de sus ramas `<persona>/<tema>` y con su propio PocketBase. La oficial, desde `main`, en el dominio principal. Instrucciones en `deploy/pruebas/README.md`.
- Entrada con Cloudflare Access (correo + código), gratis hasta 50 usuarios.
- Sin conexión: de momento solo consultar; editar requiere conexión.
- El servidor descargará cada día los datos masivos de Scryfall.
- Copias de seguridad también fuera del servidor (por decidir dónde).
- Cerrar cada fase y usarla antes de empezar la siguiente.

## Funciones previstas
- **Colección:** detalle por copia (edición, foil, idioma con banderita); se ve agrupada por nombre. Cada copia tiene **ubicación** (mazo, carpeta, caja/cajón, bulk, con nombres propios) y **estado** (para cambio o venta / colección privada con icono de candado / sin decidir). Vista en cuadrícula o lista. Imágenes en español cuando existan. "Recién añadidas" para lo importado o escaneado.
- **Buscador único** con "Solo las que tengo" y filtros (color, tipo, rareza, edición, ubicación, estado).
- **Ficha de carta** como centro: copias, ubicación, mazos donde está, préstamos, quién del grupo la tiene, precio.
- **Mazos (Commander):** "En uso en (mazo)", aviso si no hay copia libre, proxies, faltantes con quién las tiene, sugerencias para el comandante.
- **Grupo:** nadie ve la colección entera de otro; al buscar se ve quién tiene la carta (las privadas, con candado) y su precio de Cardmarket. Solicitudes de compra o trueque, lista de deseos, coincidencias, saldo en euros entre amigos (la app no mueve dinero).
- **Préstamos:** qué, a quién y cuándo; listas de lo dejado y lo prestado.
- **Partidas:** registro del grupo (jugadores, mazos, ganador, notas como "Sol Ring en turno 1") y la revisión por partida de *Mis mazos*.
- **Importar CSV de ManaBox.** Escáner al final.
- **No tendrá:** gráficas de precios, compraventa con dinero, publicidad ni otros formatos.

## Estilo
Aire de las cartas de los 90 (pergamino, piedra, madera, colores de maná apagados, títulos con serifa tipo Cinzel) con orden de app actual. Modo oscuro de serie y claro de pergamino. Sin logos, reverso oficial ni fuentes de Wizards. Precios discretos.

## Fases
0. **Prueba:** publicar *Mis mazos* tal cual con túnel y Access; probar en iPhone y Android.
1. **Colección:** ubicaciones, estados, banderas, buscador, ficha, importar CSV de ManaBox, cuentas, servidor con datos de Scryfall.
2. **Mazos** (a partir de *Mis mazos*, enlazados a la colección) + grupo básico.
3. **Intercambios + préstamos.**
4. **Partidas + sugerencias.**
5. **Escáner.**

## Pendiente
- **Asistente de OpenClaw (rama `izan/agente`, 18/12):** chat en la app que resuelve dudas de cartas (también con foto), reglas y novedades de Magic, ve las colecciones de todo el grupo (quién tiene qué) y recomienda cartas para los mazos con EDHREC y lo que ya tiene el grupo. App → PocketBase (`/api/cm/asistente`, que ejecuta todas las herramientas y enseña los pasos en vivo por realtime) → OpenClaw en el portátil de Izan; las claves nunca salen del servidor. Detalles en `agente/README.md`. Antes de juntarlo en `main`: añadir «asistente», `assistant_runs` y `card_cache` a `docs/NORMAS.md` (PR aprobado por los dos).
- Fase 0: limpiar `soroban.sarl`, publicar `app/` y probar (ver `deploy/README.md`).
- **Imágenes de cartas (revisado):** se pueden mostrar. Lo que decía *Mis mazos* era demasiado estricto.
  - La Fan Content Policy incluye el arte en el contenido de fans permitido; su FAQ contesta «Yes!» a usar el arte de Wizards.
  - Scryfall da sus imágenes gratis para software de Magic, con condiciones: ver «Normas técnicas» en `CLAUDE.md`.
  - Siguen prohibidos los logos y las marcas de Wizards.
- **Aviso de fans:** tiene que ser el texto oficial en inglés. Ya está en el pie de la Biblioteca.
- **Por revisar antes de la fase 1:**
  - **Símbolos de maná.** La política lista una imagen «Mana_Symbols» entre los logos que no se pueden usar, aunque Scryfall y otros sitios de fans los muestran. Decidir si usamos la fuente de la comunidad o escribimos `{R}` como texto.
  - **Entrada con correo.** La política no permite exigir registro por correo para acceder al contenido de fans, pero su FAQ acepta pedir login para un grupo privado. Cloudflare Access encaja en este último caso.
- Después de la prueba: boceto visual y plan detallado de la fase 1.
