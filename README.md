# Cartones Mágicos

App web instalable (PWA) para el grupo de juego: gestionar la colección de cartas de Magic: The Gathering, los mazos de Commander, los intercambios y los préstamos entre amigos. Funciona en Android, iPhone y PC.

> Uso privado del grupo. App de fans, gratuita, sin afiliación con Wizards of the Coast. Los datos de las cartas salen de [Scryfall](https://scryfall.com).

## Estado actual

**Fase 0 (prueba).** El repositorio contiene, tal cual, la app de mazos de Marcos (*Mis mazos*). Sirve para comprobar que el servidor, el túnel de Cloudflare, Cloudflare Access y la instalación en iPhone y Android funcionan antes de empezar a programar Cartones Mágicos sobre esta base.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `app/` | La PWA: `index.html` (toda la app, HTML + CSS + JS sin frameworks), `manifest.webmanifest`, `sw.js` (service worker) e iconos. Es lo que se publica |
| `android/` | Proyecto Capacitor de Marcos que empaqueta `app/` como APK. No hace falta para la PWA |
| `deploy/` | Lo necesario para servir `app/` en el servidor con Docker y publicarlo con el túnel |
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

```bash
cd app && python3 -m http.server 8765
# abrir http://localhost:8765
```

## Publicar

Ver [`deploy/README.md`](deploy/README.md).

## Equipo

- **Miguel:** idea y decisiones.
- **Marcos:** parte de mazos y pruebas.
- **Izan:** servidor, DNS y túnel.

## Licencia

Ver [`LICENSE.md`](LICENSE.md).

Los datos e imágenes de las cartas pertenecen a sus dueños (Wizards of the Coast, a través de Scryfall) y no quedan cubiertos por esta licencia.

## Cómo se trabaja en el repositorio

Ver [`CLAUDE.md`](CLAUDE.md): ramas por persona, Pull Requests, partes de cada uno y qué no se sube nunca (el repositorio es público).
