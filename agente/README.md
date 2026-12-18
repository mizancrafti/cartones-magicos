# Asistente de Los Cartones Mágicos (OpenClaw)

Rama `izan/agente`. Un agente de OpenClaw que resuelve dudas de cualquier carta, de las reglas y de las novedades de Magic, y de cómo se usa la app. Está hecho a partir del asistente de Sorobàn (`agenda_ai.pb.js` y `workspace-agenda/`).

```
App (asistente.js) ──► PocketBase /api/cm/asistente ──► OpenClaw /v1/chat/completions ──► agente cartones-asistente
   sesión del usuario      comprueba la cuenta, límite,      solo en el portátil,            solo web_fetch y web_search
                           pone la clave (del .env)          nunca por el túnel
```

## Qué hay

| Archivo | Qué es |
|---|---|
| `agente/AGENTS.md` | Instrucciones: cómo buscar en Scryfall, reglas, baneos, formato de respuesta y el **manual de la app**. Por debajo de 20.000 caracteres. |
| `agente/SOUL.md`, `IDENTITY.md`, `USER.md`, `TOOLS.md`, `HEARTBEAT.md` | Personalidad, nombre, quién lo usa, herramientas y sin tareas periódicas. |
| `agente/openclaw.agente.json` | Lo que hay que añadir a `~/.openclaw/openclaw.json`. |
| `deploy/pocketbase/pb_hooks/asistente.pb.js` | El puente (adaptado de `agenda_ai.pb.js`). |
| `app/coleccion/asistente.js` y `.css` | El chat: menú de la inicial → «Asistente», y en la ficha de una carta «Preguntar al asistente por esta carta». |
| `deploy/pocketbase/pruebas/prueba_asistente.py` | Prueba del puente con un OpenClaw falso. |
| `deploy/pocketbase/pruebas/prueba_manual_agente.py` | Prueba del workspace (tamaño, seguridad, que el manual nombre todos los botones de la app). |

Diferencias con Sorobàn: este agente **sí consulta la web** (Scryfall, reglas, noticias), porque estar al día lo necesita, pero no tiene `read`, `exec`, `write` ni nada más; contesta en Markdown (no en JSON), porque no hace cambios en la app; y cada usuario tiene su conversación (`cm-<id>`), que «Nueva conversación» reinicia.

## Ponerlo en marcha (Izan)

1. **Workspace:** el del agente es la propia carpeta `agente/` del repositorio en el portátil (en el ejemplo, `~/git/cartones-izan/agente`; cámbialo si lo clonas en otro sitio). No hace falta copiar nada: cada `git pull` lo actualiza. El `.gitignore` de la carpeta deja fuera lo que OpenClaw escriba (`memory/`, `MEMORY.md`).
2. **Configuración de OpenClaw:** junta `openclaw.agente.json` con tu `~/.openclaw/openclaw.json`. Está con `agents.entries` (versiones nuevas); si tu versión usa `agents.list`, es lo mismo con `"id": "cartones-asistente"` dentro. Si ya tienes `chatCompletions` activado por Sorobàn, no hay que tocar el gateway. Reinicia OpenClaw y comprueba con `openclaw agents list`.
3. **`web_search`** necesita un proveedor de búsqueda configurado en OpenClaw. Sin él, el agente sigue funcionando con Scryfall (`web_fetch`), pero no encontrará noticias.
4. **Clave en el `.env`** de la app de pruebas (`deploy/pruebas/.env`, ver `.env.ejemplo`): `OPENCLAW_TOKEN`, `OPENCLAW_URL`, `OPENCLAW_AGENT=cartones-asistente`. Después, `docker compose up -d` para que PocketBase las lea.
5. **Que PocketBase (en Docker) llegue a OpenClaw:** ver «Pendiente» abajo.
6. **Probar:** `python3 deploy/pocketbase/pruebas/prueba_manual_agente.py` y, contra un PocketBase de pruebas, `prueba_asistente.py` (las instrucciones están al principio del archivo).

## Pendiente

- **Docker → OpenClaw.** En Sorobàn PocketBase corre fuera de Docker y llega a `127.0.0.1:18789`. Aquí PocketBase está en un contenedor y llama a `host.docker.internal:18789` (ya está en `docker-compose.yml`), así que el gateway tiene que escuchar también en la IP del puente de Docker, y no en `0.0.0.0` hacia la red. Lo decide Izan según cómo tenga el gateway.
- **Normas:** «asistente» no está en el glosario de `docs/NORMAS.md` ni en la tabla de quién toca qué, y el chat toca `app/coleccion/` (de Miguel). Antes de juntarlo en `main`: PR de normas aprobado por Miguel y Marcos.
