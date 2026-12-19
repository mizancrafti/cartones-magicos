# Cartones Mágicos

App web instalable (PWA) para el grupo de juego: gestionar la colección de cartas de Magic: The Gathering, los mazos de Commander, los intercambios y los préstamos entre amigos. Funciona en Android, iPhone y PC.

> Uso privado del grupo. App de fans, gratuita, sin afiliación con Wizards of the Coast. Los datos de las cartas salen de [Scryfall](https://scryfall.com).

## Estado actual

**Fase 1 (colección), en marcha.** El repositorio tiene dos apps:

- **La web** (`app/`): lo que se abre en el dominio. Es la estructura sobre la que se montan las demás secciones. Tiene la portada (*Mi santuario*), las cuentas con aprobación del administrador, el menú del usuario, los paneles y el sonido. Necesita un servidor de datos (PocketBase), que de momento solo tienen las apps de pruebas.
- **Mis mazos** (`mis-mazos/`): la app de mazos de Marcos, que guarda los datos en el dispositivo. Se conserva en el repositorio, pero ya no se publica.

Lo que se está haciendo en otras ramas, encima de esa estructura:

| Parte | Rama |
|---|---|
| Mi colección: cartas, ubicaciones, filtros, importar y exportar | `miguel/coleccion` |
| Asistente con dudas de cartas, reglas y de la app | `izan/agente` |

## Estructura

| Carpeta | Qué hay |
|---|---|
| `app/` | Lo único que se publica, en HTML, CSS y JavaScript sin frameworks. En la raíz, la portada (`index.html`), `manifest.webmanifest`, `sw.js` (service worker), `iconos/` y `sonidos/` de la web, e `icons/`, los iconos para instalarla |
| `app/comun/` | Lo que usan todas las secciones: `santuario.*` (portada, luces, sonido y navegación) y `base.*` (sesión, cuentas, menú, paneles y avisos) |
| `app/coleccion/` | *Mi colección* |
| `mis-mazos/` | La app antigua de mazos de Marcos. No se publica |
| `android/` | Proyecto Capacitor de Marcos que empaqueta `mis-mazos/` como APK |
| `deploy/` | Lo necesario para servir `app/` en el servidor con Docker y publicarlo con el túnel |
| `deploy/pocketbase/` | El servidor de datos: tablas (`pb_migrations/`), tareas (`pb_hooks/`) y pruebas automáticas |
| `deploy/pruebas/` | La app de cada persona en su subdominio, que publica sola una de sus ramas |
| `docs/` | Contexto del proyecto y la explicación técnica de *Mis mazos* escrita por Marcos |

## Fases

0. **Prueba:** publicar `app/` tal cual en un subdominio de `soroban.sarl` con el túnel y Cloudflare Access, e instalarla en iPhone y Android.
1. **Colección:** ubicaciones, estados, idioma de cada copia, buscador, ficha de carta, importar CSV de ManaBox, cuentas y servidor con los datos de Scryfall.
2. **Mazos y grupo básico:** a partir de *Mis mazos*, con las cartas enlazadas a la colección ("En uso en…", proxies, faltantes) y quién tiene cada carta.
3. **Intercambios y préstamos:** lista de deseos, coincidencias, solicitudes de compra o trueque, saldo entre amigos y préstamos.
4. **Partidas y sugerencias:** registro de partidas del grupo, la revisión por partida de *Mis mazos* y sugerencias para comandante.
5. **Escáner.**

Cada fase se cierra y se usa antes de empezar la siguiente.

## Probar en local

*Mis mazos* (no necesita servidor de datos):

```bash
cd mis-mazos && python3 -m http.server 8765
# abrir http://localhost:8765
```

La web, con su PocketBase (hace falta Docker):

```bash
cd deploy/pruebas
cp .env.ejemplo .env
docker compose up -d --build
# abrir http://localhost:8089
```

Las cuentas nuevas no pueden entrar hasta que el administrador las aprueba en el panel de PocketBase; está explicado en [`deploy/pruebas/README.md`](deploy/pruebas/README.md).

Pruebas de la web: qué se abre en cada dirección y, en un navegador y con datos falsos, la pantalla (Node 22 o más y Chromium):

```bash
node deploy/pocketbase/pruebas/prueba_rutas.mjs
node deploy/pocketbase/pruebas/prueba_pantalla_estructura.mjs
```

## Publicar

- **App oficial** (`main`): [`deploy/README.md`](deploy/README.md).
- **App de cada persona**, para probar una rama en el móvil: [`deploy/pruebas/README.md`](deploy/pruebas/README.md).

## Equipo

- **Miguel:** idea y decisiones.
- **Marcos:** parte de mazos y pruebas.
- **Izan:** servidor, DNS y túnel.

## Licencia

Ver [`LICENSE.md`](LICENSE.md).

Los datos e imágenes de las cartas pertenecen a sus dueños (Wizards of the Coast, a través de Scryfall) y no quedan cubiertos por esta licencia.

## Cómo se trabaja en el repositorio

Ver [`CLAUDE.md`](CLAUDE.md): ramas `<persona>/<tema>`, Pull Requests, partes de cada uno y qué no se sube nunca (el repositorio es público).
