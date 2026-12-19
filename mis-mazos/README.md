# Mis mazos

Cuaderno de mazos de Commander (Magic: The Gathering) que se instala como app (PWA):

- **Biblioteca:** tus mazos.
- **Lista:** las cartas de cada mazo.
- **Partida:** cómo se juega el mazo, qué revisar en cada partida y un registro de partidas con su resumen.

Funciona sin conexión. Los datos se guardan **solo en el dispositivo** (localStorage), y desde la Biblioteca puedes exportar e importar una copia de seguridad en un archivo `.json`.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Toda la app: HTML, CSS y JavaScript, sin dependencias |
| `manifest.webmanifest` | Nombre, colores e iconos para instalarla |
| `sw.js` | Service worker: guarda la app para que abra sin conexión |
| `icons/` | Iconos: 192, 512, maskable, Apple y SVG |

No necesita compilación ni `npm`: se sube la carpeta tal cual.

## Probarla en el ordenador

```bash
python3 -m http.server 8765 --directory .
```

Abre http://localhost:8765. Chrome o Edge ofrecen «Instalar» en la barra de direcciones.

## Instalarla en el teléfono

La instalación y el modo sin conexión **solo funcionan con HTTPS**. Una IP local (`http://192.168…`) no vale. Primero hay que subirla a un hosting gratuito con HTTPS; GitHub Pages es lo más sencillo:

1. Crea una cuenta en https://github.com y un repositorio público, por ejemplo `mis-mazos`.
2. Sube el contenido de esta carpeta: con «Add file → Upload files» basta, sin necesidad de usar git.
3. En el repositorio, ve a **Settings → Pages → Deploy from a branch → `main` / `(root)`** y guarda.
4. Al cabo de un minuto la app estará en `https://TU-USUARIO.github.io/mis-mazos/`.

En el teléfono:

- **Android (Chrome):** abre la dirección y pulsa **Instalar app** dentro de la app, o ⋮ → «Instalar aplicación».
- **iPhone (Safari):** botón Compartir → **Añadir a pantalla de inicio**.

## Actualizar la app

Cambia `index.html` y sube **también** `sw.js` con la `VERSION` cambiada (por ejemplo `mis-mazos-v2`). Si no, los teléfonos seguirán con la versión guardada.

## Publicarla en tiendas (algún día)

| Tienda | Cómo | Coste |
|---|---|---|
| **Google Play** | https://www.pwabuilder.com genera un paquete Android (TWA) a partir de la dirección HTTPS. Hay que subir el archivo `.well-known/assetlinks.json` que te da | Cuenta de desarrollador: 25 $, pago único |
| **App Store (iPhone)** | PWABuilder o Capacitor generan un proyecto de Xcode. Hace falta un Mac | Apple Developer: 99 $ al año. Apple suele rechazar apps que son «solo una web»; conviene añadir algo propio antes |
| **Solo web** | Ya está publicada con GitHub Pages | Gratis |

**Antes de publicar:** es una app de fans. La [*Fan Content Policy*](https://company.wizards.com/en/legal/fancontentpolicy) de Wizards of the Coast permite usar sus cartas y su arte en contenido de fans, con estas condiciones:

- tiene que ser **gratuita**;
- **no puede usar logos ni marcas** de Wizards;
- tiene que llevar su **aviso oficial**, que ya está en el pie de la Biblioteca.

Las imágenes de cartas de Scryfall se pueden mostrar sin recortar el artista ni el copyright, sin deformarlas y sin marcas encima (ver [normas de Scryfall](https://scryfall.com/docs/api)). Las normas para el proyecto están en `CLAUDE.md`.
