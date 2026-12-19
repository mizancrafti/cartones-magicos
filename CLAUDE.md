# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Instrucciones para agentes (Claude y otros)

En este repositorio trabajan **dos agentes de Claude**: el de Miguel (colección, grupo, intercambios, préstamos) y el de Marcos (mazos y partidas), además de las personas. Estas normas evitan pisarse el trabajo.

## Antes de empezar

1. Lee `README.md`, `docs/CONTEXTO.md`, **`docs/NORMAS.md`** y, si tocas mazos o partidas, `docs/mis-mazos-PARA_CLAUDE.md`.
2. `git pull` y revisa los Pull Requests abiertos: puede haber trabajo del otro agente en marcha sobre lo mismo.
3. **Antes de aplicar cualquier cambio, comprueba que no rompe `docs/NORMAS.md`.** Si choca con alguna norma, para y avisa a tu persona: qué norma, por qué choca y qué propones. Las normas solo se cambian como dice su apartado 0.

## Cómo trabajar

- **Nunca se hace push directo a `main`.** Cada tarea va en su rama y entra por Pull Request.
- **Nombre de rama:** `<persona>/<tema>`, por ejemplo `miguel/coleccion-ubicaciones` o `marcos/mazos-en-uso`.
- **Un PR = un tema pequeño.** Mejor varios PR cortos que uno enorme.
- **Descripción del PR:** qué cambia, por qué, cómo probarlo y qué partes de otros toca.
- **Quién revisa:** un PR que toque la parte del otro (ver tabla) lo revisa su persona antes de fusionarlo.
- **Conflictos:** si al actualizar tu rama hay cambios del otro en las mismas líneas, no los sobrescribas; integra los dos o pregunta en el PR.
- **Commits** en español, en presente y concretos: "Añade estado 'colección privada' a las copias".

## Partes del proyecto

| Parte | Responsable | Notas |
|---|---|---|
| Colección, buscador, ficha de carta, importar ManaBox | Miguel | Fase 1 |
| Mazos (lista, curva, avisos, autocompletado) | Marcos | Base: `app/index.html` actual. Fase 2, enlazando con la colección |
| Grupo, intercambios, préstamos | Miguel | Fase 3 |
| Partidas: revisión por mazo | Marcos | Fase 4 |
| Partidas: registro del grupo, estadísticas | Miguel | Fase 4 |
| Servidor, despliegue, túnel, Access (`deploy/`) | Izan | Cambios en `deploy/` avisando a Izan |
| Diseño común (colores, tipografía, componentes) | Los dos | Cambios acordados en un PR propio |

## Comandos

No hay compilación, linter ni dependencias que instalar para la web: se edita `app/` y se recarga.

```bash
# Solo la web, sin servidor de datos (vale para Mis mazos; Mi colección necesita PocketBase)
cd app && python3 -m http.server 8765

# App completa (nginx + PocketBase), desde deploy/pruebas y con su .env (copiar de .env.ejemplo)
docker compose up -d --build
docker compose exec web nginx -t      # comprobar la plantilla de nginx
docker compose restart pb             # tras tocar pb_hooks/ o pb_migrations/
docker compose logs -f pb
```

- **Varias apps en el mismo equipo:** pon `COMPOSE_PROJECT_NAME=cartones-<persona>` en el `.env`. Docker Compose nombra el proyecto por la carpeta, y todas se llaman `pruebas`: sin esa línea, levantar una reemplaza los contenedores de la otra.

**Pruebas** (`deploy/pocketbase/pruebas/`): son scripts de Python sin dependencias; cada uno se ejecuta solo.

```bash
python3 deploy/pocketbase/pruebas/prueba_manual_agente.py    # no necesita servidor
```

`prueba_importar.py`, `prueba_asistente.py` y `prueba_asistente_herramientas.py` van contra un PocketBase **de usar y tirar** (crean usuarios; nunca contra uno con datos) y necesitan `PB`, `SU_CORREO` y `SU_CLAVE` de un superusuario. Las dos del asistente levantan servicios falsos en el puerto 18799, y PocketBase tiene que arrancar apuntando a ellos: las variables exactas están al principio de cada archivo.

El APK se compila según `android/README.md`.

## Arquitectura

Son dos apps independientes bajo el mismo nginx, cada una con su manifest, su service worker y su caché:

- **Mis mazos** (`app/index.html`): todo en un archivo; guarda en `localStorage`, sin servidor.
- **Mi colección** (`app/coleccion/`): la portada es el santuario; los datos están en PocketBase. Un archivo nuevo hay que añadirlo también a `SHELL` en su `sw.js`.

```
navegador ─► túnel de Cloudflare ─► nginx ─┬─ app/ (estático, montado: los cambios se ven sin reiniciar)
                                           └─ /api/ ─► PocketBase ─► Scryfall, EDHREC, Brave, OpenClaw
```

- El panel `/_/` de PocketBase no se publica: solo se abre por su puerto (`PUERTO_PB`).
- **Cuentas:** el registro es abierto, pero nadie entra hasta que el administrador marca `verified` en el panel.
- **Tablas:** solo se cambian con una migración nueva en `pb_migrations/`. Las reglas de acceso (cada usuario ve lo suyo) están ahí, no en la app.
- **Hooks** (`pb_hooks/`): PocketBase solo carga los `*.pb.js`, y cada función registrada corre aislada. Por eso la lógica está en el `.js` de al lado y se carga con `require()` dentro de cada función. Es JavaScript de PocketBase (`$http`, `$app`, `$os`), no Node: no hay `fetch` ni paquetes.
- **Importaciones:** la app solo crea un registro en `imports`; un cron de cada minuto lo procesa en el servidor, todo o nada.
- **Asistente:** `POST /api/cm/asistente` llama a OpenClaw, que devuelve `tool_calls`; las herramientas las define y ejecuta `asistente.js`, hasta 8 vueltas. Cada paso se guarda en `assistant_runs` y la app lo recibe por realtime, así que la respuesta llega aunque el túnel corte la petición a los 100 s. Sin `OPENCLAW_TOKEN` responde que no está configurado y el resto funciona igual. Detalles en `agente/README.md`.
- **`agente/`** es el espacio de trabajo del agente de OpenClaw: `AGENTS.md` son sus instrucciones, no las de este repositorio. Si cambias los botones de la app o las herramientas, actualiza su manual; lo comprueba `prueba_manual_agente.py`.

## Normas técnicas

- PWA en **HTML, CSS y JavaScript sin frameworks ni paso de compilación**, mientras no se acuerde otra cosa en un PR.
- Al publicar una versión nueva, sube `VERSION` en el `sw.js` de la app que cambie (`app/sw.js` o `app/coleccion/sw.js`).
- Todo texto que venga de fuera (Scryfall, usuarios) pasa por `esc()` antes de pintarse.
- Datos de cartas: Scryfall ([normas](https://scryfall.com/docs/api), [límites](https://scryfall.com/docs/api/rate-limits)).
  - **Límites:** `/cards/search`, `/cards/named`, `/cards/random` y `/cards/collection`, **2 por segundo**; el resto (por ejemplo `/cards/autocomplete`), 10 por segundo. Un `429` bloquea el acceso 30 segundos y no se puede ignorar. En la app los aplica `sf()`.
  - **Cabeceras:** `Accept` siempre. En el navegador se deja el `User-Agent` del propio navegador, como pide Scryfall; un script o el servidor manda uno propio, por ejemplo `CartonesMagicos/1.0`.
  - **Caché:** Scryfall pide guardar los datos al menos 24 horas, y los precios solo cambian una vez al día. Para muchas búsquedas, los datos masivos (*bulk data*).
  - **Uso:** nada de cobrar ni de exigir algo a cambio de los datos (cuentas gratuitas sí), y la app tiene que aportar algo más que repetir los datos de Scryfall.
- **Imágenes de cartas:** se pueden mostrar las de Scryfall, pero **sin recortar ni tapar el nombre del artista ni el copyright**, sin deformarlas, sin cambiarles el color y sin marcas de agua ni logos encima. Si se usa solo el recorte del arte (`art_crop`), hay que mostrar el artista y el copyright en la misma pantalla.
- App de fans gratuita: sin logos ni marcas de Wizards of the Coast (el logo de Magic, el símbolo del planeswalker…), y con el aviso oficial de la [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy), en inglés y tal cual: *"[Nombre] is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC."* Hoy está en el pie de la Biblioteca.

## Repositorio público: nunca subir

- Correos del grupo, listas de acceso, tokens, claves, `.env`, `credentials.json` ni configuraciones de Cloudflare con identificadores.
- Datos reales de colecciones o copias de seguridad de usuarios.
- Claves de firma de Android (`*.jks`, `*.keystore`).

Si algo de esto se sube por error, avisa enseguida: borrarlo en un commit nuevo no basta, porque queda en el historial y hay que cambiar la clave.

## Documentación

Si cambias una decisión o terminas una fase, actualiza `docs/CONTEXTO.md` en el mismo PR.
