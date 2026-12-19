# Asistente de Los Cartones Mágicos (OpenClaw)

Rama `izan/agente`. Un agente de OpenClaw que resuelve dudas de cualquier carta (también con una foto), de las reglas, de las novedades de Magic, de las colecciones del grupo y de cómo se usa la app, y que recomienda cartas para los mazos según la sinergia con el comandante (EDHREC) y lo que ya tiene el grupo. Está hecho a partir del asistente de Sorobàn (`agenda_ai.pb.js` y `workspace-agenda/`).

```
App (asistente.js) ──► PocketBase /api/cm/asistente ──► OpenClaw /v1/chat/completions ──► agente cartones-asistente
   sesión, foto           comprueba la cuenta, límite,        tools = las de PocketBase          sin herramientas propias
   ◄── realtime ──        ejecuta las herramientas y           ◄── tool_calls ──
   (pasos en vivo)        guarda cada paso en assistant_runs
```

## Cómo funciona

- **Herramientas:** todas las define y ejecuta PocketBase (`deploy/pocketbase/pb_hooks/asistente.js`) y se le pasan a OpenClaw en cada pregunta (`tools` de `/v1/chat/completions`). OpenClaw devuelve `tool_calls`, PocketBase las ejecuta y le devuelve el resultado, hasta 8 vueltas. Son `buscar_carta`, `reglas_carta`, `buscar_cartas` (Scryfall), `quien_tiene`, `ver_coleccion`, `ver_mazos` y `jugadores` (datos de **todo** el grupo), `sinergias_comandante` (EDHREC), `buscar_web` (Brave) y `leer_web` (solo webs de Magic conocidas, por https). El agente no tiene ninguna herramienta propia de OpenClaw ni ninguna clave.
- **Ver lo que va haciendo:** cada paso y el texto, a medida que el agente lo escribe, se guardan en la tabla `assistant_runs`, y la app los recibe al momento por el **realtime de PocketBase** (SSE), o consultando cada 2 s si el realtime falla. Como `$http.send` de PocketBase espera la respuesta entera, el stream de OpenClaw lo lee `curl` (está en la imagen de Docker) y PocketBase va guardando lo nuevo unas cuantas veces por segundo.
- **Respuestas largas:** el túnel de Cloudflare corta las peticiones a los 100 s, pero PocketBase sigue trabajando y la respuesta llega igual por el run. Si se cierra la app a medias, al volver a abrir el asistente se ve la respuesta.
- **Conversación:** se guarda en el servidor (`assistant_runs`), así que se ve igual en el móvil y en el PC. «Nueva conversación» cambia el código de conversación y OpenClaw empieza otra sesión (`user = cm-<usuario>-<código>`).
- **Foto:** el móvil la reduce a 1280 px y la manda como `image_url`. Guarda solo una miniatura para la conversación.
- **Datos de Scryfall:** `card_cache` guarda 24 h los datos de cada impresión (como pide Scryfall), para filtrar y valorar colecciones enteras sin pedir carta a carta. Se respetan sus límites (2/s y 10/s, 30 s tras un 429), compartidos entre todas las preguntas.
- **Privacidad:** el asistente ve las colecciones de todos (es un grupo de amigos; `NORMAS.md` ya prevé que las copias se vean, las privadas con candado). Lo que no da nunca son correos ni claves. Cada conversación solo la ve quien la hizo.

## Qué hay

| Archivo | Qué es |
|---|---|
| `agente/AGENTS.md` | Instrucciones: herramientas, cómo responder (cartas, quién tiene qué, recomendaciones de mazos, partidas, fotos, noticias) y el **manual de la app**. Por debajo de 20.000 caracteres. |
| `agente/SOUL.md`, `IDENTITY.md`, `USER.md`, `TOOLS.md`, `HEARTBEAT.md` | Personalidad, nombre, quién lo usa, herramientas y sin tareas periódicas. |
| `agente/openclaw.agente.json` | Lo que hay que añadir a `~/.openclaw/openclaw.json`. |
| `deploy/pocketbase/pb_hooks/asistente.js` y `asistente.pb.js` | Herramientas, bucle con OpenClaw, pasos y foto. |
| `deploy/pocketbase/pb_migrations/1765900005_asistente.js` | Tablas `assistant_runs` y `card_cache`. |
| `deploy/pruebas/nginx.conf.template` | 300 s para `/api/cm/asistente` y realtime sin búfer. |
| `app/coleccion/asistente.js` y `.css` | El chat: menú de la inicial → «Asistente», y en la ficha de una carta «Preguntar al asistente por esta carta». |
| `deploy/pocketbase/pruebas/prueba_asistente.py` | Puente: cuentas, límites, errores (con un OpenClaw falso). |
| `deploy/pocketbase/pruebas/prueba_asistente_herramientas.py` | Herramientas, datos del grupo, pasos en vivo por realtime, foto (con OpenClaw, Scryfall, EDHREC y Brave falsos). |
| `deploy/pocketbase/pruebas/prueba_asistente_directo.py` | La respuesta en directo, trozo a trozo, y qué pasa si se corta (con un OpenClaw falso). |
| `deploy/pocketbase/pruebas/prueba_asistente_app.mjs` | Cómo pinta la app la respuesta en directo (con Node, sin servidor). |
| `deploy/pocketbase/pruebas/prueba_manual_agente.py` | Workspace: tamaño, seguridad, que explique todas las herramientas y que el manual nombre todos los botones. |

## Ponerlo en marcha (Izan)

1. **Workspace:** la carpeta `agente/` del repositorio en el portátil (en el ejemplo, `~/git/cartones/cartones-izan/agente`). Cada `git pull` lo actualiza. El `.gitignore` deja fuera lo que OpenClaw escriba.
2. **OpenClaw:** junta `openclaw.agente.json` con tu `~/.openclaw/openclaw.json` (`agents.entries`; si tu versión usa `agents.list`, es lo mismo con `"id": "cartones-asistente"`). Reinicia y comprueba con `openclaw agents list`.
3. **Fotos:** Nemotron 3 Ultra no ve imágenes. Pon un modelo con visión en `agents.defaults.imageModel` (por ejemplo `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`, del mismo proveedor de NVIDIA) o en `openclaw models set-image`. Sin él, OpenClaw no podrá describir la foto.
4. **`.env`** de la app de pruebas (ver `deploy/pruebas/.env.ejemplo`): `OPENCLAW_TOKEN`, `OPENCLAW_URL`, `OPENCLAW_AGENT=cartones-asistente` y `BRAVE_API_KEY` (la búsqueda la hace PocketBase, no OpenClaw). Después, `docker compose up -d --build`. Comprueba nginx con `docker compose exec web nginx -t` (aquí no he podido probar la plantilla con nginx de verdad).
5. **Que PocketBase (en Docker) llegue a OpenClaw:** ver «Pendiente».
6. **Probar:** las pruebas de arriba (las instrucciones están al principio de cada archivo) y luego unas preguntas de verdad desde el móvil.

## Pendiente

- **Docker → OpenClaw.** PocketBase llama a `host.docker.internal:18789` (ya en `docker-compose.yml`): el gateway tiene que escuchar también en la IP del puente de Docker, sin abrirse a la red. Lo decide Izan.
- **Probar con OpenClaw de verdad el ir y venir de herramientas.** En cada vuelta PocketBase reenvía la pregunta, las `tool_calls` y los resultados de esa pregunta (como en la API de OpenAI). Las preguntas anteriores las recuerda OpenClaw por la sesión (`user`). Comprobar que no duplica la pregunta en el historial de la sesión.
- **Mazos y partidas:** hoy los mazos están en el móvil de cada uno (app de Marcos) y las partidas aún no existen. `ver_mazos` lo dice; cuando haya una tabla `decks` en PocketBase, la lee sola. Para partidas, una herramienta nueva cuando exista la tabla.
- **EDHREC** no tiene API oficial: se usan sus páginas JSON públicas (`json.edhrec.com`), con poco uso y para un grupo privado. Si un día cambian, `sinergias_comandante` dará error y el resto seguirá funcionando.
- **Normas:** «asistente», `assistant_runs` y `card_cache` no están en el glosario de `docs/NORMAS.md`, y el chat toca `app/coleccion/` (de Miguel). Antes de juntarlo en `main`: PR de normas aprobado por Miguel y Marcos.
