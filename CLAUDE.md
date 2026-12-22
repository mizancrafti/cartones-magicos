# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Instrucciones para agentes (Claude y otros)

En este repositorio trabajan **dos agentes de Claude**: el de Miguel [y izan] (colección, grupo, intercambios, préstamos) y el de Marcos (mazos y partidas), además de las personas. Estas normas evitan pisarse el trabajo.

### instrucciones adicionales de izan/miguel

Esta prohibido abrir cosas que es necesario tocar unicamente para localhost que se necesite navegador, minimo lan, porque izan usa arch headless asique no se puede renderizar un navegador en el servidor, pero si en otros dispositivos de la red lan.
No digas que miguel tiene que hacer git pull ya que el trabaja contigo directamente, osea, la copia en linea en github, sin copia local.

## Antes de empezar

1. Lee `README.md`, `docs/CONTEXTO.md`, **`docs/NORMAS.md`** y, si tocas mazos o partidas, `docs/mis-mazos-PARA_CLAUDE.md`.
2. `git pull` y revisa los Pull Requests abiertos: puede haber trabajo del otro agente en marcha sobre lo mismo.
3. **Antes de aplicar cualquier cambio, comprueba que no rompe `docs/NORMAS.md`.** Si choca con alguna norma, para y avisa a tu persona: qué norma, por qué choca y qué propones. Las normas solo se cambian como dice su apartado 0.

## Cómo trabajar

- **Nunca se hace push directo a `main`.** Cada tarea va en su rama y entra por Pull Request.
- **Ramas:** se llaman `<persona>/<tema>`, por ejemplo `miguel/coleccion-ubicaciones` o `marcos/mazos-en-uso`. A `main` entran por Pull Request.
  - **No hay más tipos de rama:** las antiguas `pruebas/<persona>` ya no existen. No se crean ni se vuelven a subir; si queda una copia local, se borra con `git branch -D`. Lo que se quiera ver en el subdominio va en una rama `<persona>/<tema>`.
  - **Se prueban en el móvil antes de la PR:** cada persona tiene una app que publica una de sus ramas `<persona>/<tema>` en **su subdominio** (`miguel.soroban.sarl`, `izan.soroban.sarl`, `marcos.soroban.sarl`), con su propio PocketBase. Cuál publica cada una está en la tabla de `deploy/pruebas/README.md`. La app oficial (`main`) está en el dominio principal.
  - En la rama de otra persona no se toca nada sin avisarle.
  - **Se actualizan solas:** en el portátil de Izan, la app de cada persona está en `~/git/cartones/cartones-<persona>` y un temporizador de systemd (`cartones-pruebas@<persona>.timer`) ejecuta cada minuto `deploy/pruebas/actualizar.sh`. El script baja lo último de la rama que tenga puesta esa carpeta y, si cambia algo de `deploy/` (tablas de PocketBase, Docker o nginx), reconstruye los contenedores (con `sudo` si el usuario no puede usar Docker). Lo que se sube a esa rama se ve en el subdominio en un minuto, sin que nadie haga nada.
  - **Publicar otra rama:** en esa carpeta, `git fetch && git switch <persona>/<tema>` y, si cambia `deploy/`, `docker compose up -d --build` y `docker compose restart` desde `deploy/pruebas` (el script solo reconstruye con cambios dentro de la misma rama). La rama nueva tiene que incluir `deploy/pruebas/`. Lo hace Izan.
  - **No se trabaja dentro de esas carpetas:** el script las deja igual que GitHub, y un commit sin subir o un cambio a medias se pierde. Se trabaja en otra copia del repositorio y se hace `git push`.
  - **Persona nueva:** crea su rama `<persona>/<tema>`, e Izan monta su app siguiendo `deploy/pruebas/README.md`: clonar, `.env` con sus puertos, túnel y `systemctl --user enable --now cartones-pruebas@<persona>.timer`.
  - Cambios en `deploy/pruebas/` o en el script: avisando a Izan, como todo `deploy/`.
- **Un PR = un tema pequeño.** Mejor varios PR cortos que uno enorme.
- **Descripción del PR:** qué cambia, por qué, cómo probarlo y qué partes de otros toca.
- **Quién revisa:** un PR que toque la parte del otro (ver tabla) lo revisa su persona antes de fusionarlo.
- **Conflictos:** si al actualizar tu rama hay cambios del otro en las mismas líneas, no los sobrescribas; integra los dos o pregunta en el PR.
- **Commits** en español, en presente y concretos: "Añade estado 'colección privada' a las copias".

## Partes del proyecto

| Parte | Responsable | Notas |
|---|---|---|
| Colección, buscador, ficha de carta, importar ManaBox | Miguel | Fase 1 |
| Mazos (lista, curva, avisos, autocompletado) | Marcos | Base: `mis-mazos/`. Fase 2, enlazando con la colección |
| Grupo, intercambios, préstamos | Miguel | Fase 3 |
| Partidas: revisión por mazo | Marcos | Fase 4 |
| Partidas: registro del grupo, estadísticas | Miguel | Fase 4 |
| Servidor, despliegue, túnel, Access (`deploy/`) | Izan | Cambios en `deploy/` avisando a Izan |
| Diseño común (colores, tipografía, componentes) | Los dos | Cambios acordados en un PR propio |

## Comandos

Este archivo es el mismo en todas las ramas, pero no todo está ya en `main`. La estructura de la web (santuario, cuentas, `deploy/pruebas/` y `deploy/pocketbase/`) ya está en `main`; *Mi colección* (`coleccion.*`, importaciones) está en `miguel/coleccion`; y el asistente (`agente/`, `asistente.*`), en `izan/agente`, que todavía tiene la estructura antigua, con la estructura y la colección juntas en `coleccion.js`. Si una carpeta no existe en tu rama, lo que se dice de ella aquí no se aplica.

No hay compilación, linter ni dependencias que instalar para la web: se edita `app/` y se recarga.

```bash
# Mis mazos, la app antigua de Marcos (no necesita servidor de datos)
cd mis-mazos && python3 -m http.server 8765

# App completa (nginx + PocketBase), desde deploy/pruebas y con su .env (copiar de .env.ejemplo)
docker compose up -d --build
docker compose exec web nginx -t      # comprobar la plantilla de nginx
docker compose restart pb             # tras tocar pb_hooks/ o pb_migrations/
docker compose logs -f pb
```

- **Varias apps en el mismo equipo:** cada `.env` lleva su `COMPOSE_PROJECT_NAME=cartones-<persona>` (la de Miguel es la única que no lo tiene). Docker Compose nombra el proyecto por la carpeta, y todas se llaman `pruebas`: sin esa línea, levantar una reemplaza los contenedores de la otra.

**Orden al programar:** si lo que vas a hacer necesita pruebas (código, configuración, despliegue…), sigue siempre estos pasos: 1) programa el test, 2) programa lo que ibas a hacer, 3) ejecuta el test. Nada de probar a mano por el camino antes de tener el test.

**Pruebas** (`deploy/pocketbase/pruebas/`): son scripts sin dependencias; cada uno se ejecuta solo.

```bash
# No necesitan servidor
node deploy/pocketbase/pruebas/prueba_rutas.mjs [http://localhost:8089]   # qué se abre en cada dirección; con una dirección, también nginx
python3 deploy/pocketbase/pruebas/prueba_actualizar.py       # actualizar.sh
python3 deploy/pocketbase/pruebas/prueba_manual_agente.py    # instrucciones del asistente
node deploy/pocketbase/pruebas/prueba_asistente_app.mjs      # el chat en la app

# En un navegador de verdad (Chromium), con datos falsos: botones, iconos y desplazamiento
node deploy/pocketbase/pruebas/prueba_pantalla_estructura.mjs [carpeta para capturas]
node deploy/pocketbase/pruebas/prueba_pantalla_coleccion.mjs [carpeta para capturas]
node deploy/pocketbase/pruebas/prueba_pantalla_asistente.mjs [carpeta para capturas]
```

`prueba_importar.py`, `prueba_asistente.py`, `prueba_asistente_herramientas.py` y `prueba_asistente_directo.py` van contra un PocketBase **de usar y tirar** (crean usuarios; nunca contra uno con datos) y necesitan `PB`, `SU_CORREO` y `SU_CLAVE` de un superusuario. Las tres del asistente levantan servicios falsos en el puerto 18799, y PocketBase tiene que arrancar apuntando a ellos: las variables exactas están al principio de cada archivo.

El APK se compila según `android/README.md`.

## Arquitectura

Se publica `app/`, y solo `app/`:

- **La web** (`app/index.html`, en la raíz del dominio): la portada es el santuario y las secciones se abren dentro de ella (`/#col`…). Lo común está en `app/comun/` y cada sección en su carpeta (`app/coleccion/`), como dice `docs/NORMAS.md`; los iconos y sonidos, en `app/iconos/` y `app/sonidos/`; los datos están en PocketBase. Se cargan por orden `comun/santuario.*` (portada, luces, sonido y navegación), `comun/base.*` (sesión, cuentas, menú, hojas y avisos) y los archivos de cada sección (`coleccion/coleccion.*`). Una sección pone su pantalla `p-<clave>` y sus hojas en `index.html` y se engancha con `AL_ENTRAR`, `AL_MOSTRAR` y `AL_SALIR`; si no tiene pantalla, el santuario le pone la de «Próximamente». Todo lo que carga `index.html` tiene que estar también en `SHELL` de `app/sw.js`, con la misma dirección exacta (incluido `?v=`). Las direcciones de los iconos son relativas a la página, no al archivo que las usa.
- **`/coleccion/`**, donde estaba antes la web, redirige a la raíz; `app/coleccion/sw.js` solo quita el service worker antiguo de los móviles.
- **Mis mazos** (`mis-mazos/`), la app antigua de Marcos: se guarda en el repositorio, pero **no se publica** (está fuera de `app/`). Todo en un archivo; guarda en `localStorage`, sin servidor.

```
navegador ─► túnel de Cloudflare ─► nginx ─┬─ app/ (estático, montado: los cambios se ven sin reiniciar)
                                           └─ /api/ ─► PocketBase ─► Scryfall, EDHREC, Brave, OpenClaw
```

- El panel `/_/` de PocketBase no se publica: solo se abre por su puerto (`PUERTO_PB`).
- **Caché:** nginx sirve `.js` y `.css` con `private, no-cache`. No lo cambies por `no-cache` a secas: Cloudflare lo convierte en 4 horas y las versiones nuevas tardan en llegar.
- **Cuentas:** el registro es abierto, pero nadie entra hasta que el administrador marca `verified` en el panel.
- **Base de datos compartida:** la app oficial y las de Miguel e Izan usan la misma. Lo que se borra o se migra desde una app de pruebas cambia los datos de verdad: antes de subir una migración, avisar y hacer copia. Detalles en `deploy/README.md`.
- **Tablas:** solo se cambian con una migración nueva en `pb_migrations/`. Las reglas de acceso (cada usuario ve lo suyo) están ahí, no en la app.
- **Hooks** (`pb_hooks/`): PocketBase solo carga los `*.pb.js`, y cada función registrada corre aislada. Por eso la lógica está en el `.js` de al lado y se carga con `require()` dentro de cada función. Es JavaScript de PocketBase (`$http`, `$app`, `$os`), no Node: no hay `fetch` ni paquetes.
- **Importaciones:** la app solo crea un registro en `imports`; un cron de cada minuto lo procesa en el servidor, todo o nada.
- **Asistente:** `POST /api/cm/asistente` llama a OpenClaw, que devuelve `tool_calls`; las herramientas las define y ejecuta `asistente.js`, hasta 8 vueltas. Cada paso se guarda en `assistant_runs` y la app lo recibe por realtime, también el texto a medida que se escribe (el stream de OpenClaw lo lee `curl`, porque `$http.send` espera la respuesta entera), así que la respuesta llega aunque el túnel corte la petición a los 100 s. Sin `OPENCLAW_TOKEN` responde que no está configurado y el resto funciona igual. Detalles en `agente/README.md`.
- **`agente/`** es el espacio de trabajo del agente de OpenClaw: `AGENTS.md` son sus instrucciones, no las de este repositorio. Si cambias los botones de la app o las herramientas, actualiza su manual; lo comprueba `prueba_manual_agente.py`.

## Normas técnicas

- PWA en **HTML, CSS y JavaScript sin frameworks ni paso de compilación**, mientras no se acuerde otra cosa en un PR.
- Al publicar una versión nueva, sube `VERSION` en `app/sw.js`.
- Todo texto que venga de fuera (Scryfall, usuarios) pasa por `esc()` antes de pintarse.
- Datos de cartas: Scryfall ([normas](https://scryfall.com/docs/api), [límites](https://scryfall.com/docs/api/rate-limits)).
  - **Límites:** `/cards/search`, `/cards/named`, `/cards/random` y `/cards/collection`, **2 por segundo**; el resto (por ejemplo `/cards/autocomplete`), 10 por segundo. Un `429` bloquea el acceso 30 segundos y no se puede ignorar. En la app los aplica `sf()`.
  - **Cabeceras:** `Accept` siempre. En el navegador se deja el `User-Agent` del propio navegador, como pide Scryfall; un script o el servidor manda uno propio, por ejemplo `CartonesMagicos/1.0`.
  - **Caché:** Scryfall pide guardar los datos al menos 24 horas, y los precios solo cambian una vez al día. Para muchas búsquedas, los datos masivos (*bulk data*).
  - **Uso:** nada de cobrar ni de exigir algo a cambio de los datos (cuentas gratuitas sí), y la app tiene que aportar algo más que repetir los datos de Scryfall.
- **Imágenes de cartas:** se pueden mostrar las de Scryfall, pero **sin recortar ni tapar el nombre del artista ni el copyright**, sin deformarlas, sin cambiarles el color y sin marcas de agua ni logos encima. Si se usa solo el recorte del arte (`art_crop`), hay que mostrar el artista y el copyright en la misma pantalla.
- App de fans gratuita: sin logos ni marcas de Wizards of the Coast (el logo de Magic, el símbolo del planeswalker…), y con el aviso oficial de la [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy), en inglés y tal cual: *"[Nombre] is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC."* Está en el pie del santuario.

## Repositorio público: nunca subir

- Correos del grupo, listas de acceso, tokens, claves, `.env`, `credentials.json` ni configuraciones de Cloudflare con identificadores.
- Datos reales de colecciones o copias de seguridad de usuarios.
- Claves de firma de Android (`*.jks`, `*.keystore`).

Si algo de esto se sube por error, avisa enseguida: borrarlo en un commit nuevo no basta, porque queda en el historial y hay que cambiar la clave.

## Documentación

Si cambias una decisión o terminas una fase, actualiza `docs/CONTEXTO.md` en el mismo PR.
