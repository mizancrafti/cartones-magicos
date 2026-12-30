# Publicar la app (fase 0: prueba)

Objetivo: servir `app/` desde el servidor, publicarla en un subdominio de `soroban.sarl` con el túnel de Cloudflare, protegerla con Cloudflare Access e instalarla en iPhone y Android.

El nombre del subdominio es libre; aquí se usa `prueba.soroban.sarl`. También vale el dominio raíz.

## 0. Limpiar `soroban.sarl`

Sorobàn ya funciona en `appsoroban.es`. Antes de reutilizar `soroban.sarl`:

1. Comprobar que nada de Sorobàn sigue usando `soroban.sarl`.
2. Borrar los registros DNS de `soroban.sarl` que apuntaban a Sorobàn.
3. Borrar la ruta (public hostname) de `soroban.sarl` en el túnel. **Solo esa ruta:** no el túnel entero, si es el mismo que usa `appsoroban.es`.

## 1. Servir la app en el servidor

```bash
git clone https://github.com/mizancrafti/cartones-magicos.git
cd cartones-magicos/deploy
cp .env.ejemplo .env                   # PB_DATOS: la carpeta con la base de datos
docker compose up -d --build
curl -I http://localhost:8088          # debe responder 200
curl http://localhost:8088/api/health  # {"code":200,...}
```

nginx sirve `../app` en `127.0.0.1:8088` (solo accesible desde el propio servidor; el túnel es la única entrada) y pasa `/api/` a PocketBase. El panel de PocketBase solo se abre desde el servidor, en `http://localhost:8097/_/`.

Para actualizar después de un cambio en el repositorio: `git pull`. Los cambios de `app/` se ven sin reiniciar, porque la carpeta está montada. Si cambia algo de `deploy/`, hay que hacerlo a mano (la app oficial no reconstruye sola): `docker compose up -d --build && docker compose restart`.

## 2. Publicarla con el túnel

Añadir una ruta al túnel existente:

- **Desde el panel de Cloudflare** (túnel gestionado en remoto): Zero Trust → Networks → Tunnels → el túnel → Public hostname → Add: subdominio `prueba`, dominio `soroban.sarl`, servicio `HTTP` y `localhost:8088`.
- **Con `config.yml`** (túnel gestionado en local): añadir en `ingress`, antes de la regla final `http_status:404`:

  ```yaml
  - hostname: prueba.soroban.sarl
    service: http://localhost:8088
  ```

  y ejecutar `cloudflared tunnel route dns <nombre-del-túnel> prueba.soroban.sarl`. Después, reiniciar cloudflared.

## 3. Protegerla con Cloudflare Access

Zero Trust → Access → Applications → Add an application → Self-hosted:

- **Dominio:** `prueba.soroban.sarl`.
- **Política:** Allow, con la regla *Emails* y los correos del grupo.
- **Método de entrada:** One-time PIN (llega un código al correo; no hacen falta contraseñas).
- **Session duration:** la más larga que se pueda, para que la app instalada no pida el código a menudo.

El plan gratuito de Zero Trust admite hasta 50 usuarios.

**PWA detrás de Access:** el enlace al manifest de `app/index.html` lleva `crossorigin="use-credentials"`, para que el navegador mande la cookie de Access al pedir el manifest; sin eso, Android no ofrece "Instalar" porque recibe la página de login en vez del manifest. Si aun así falla, se puede añadir en Access una política *Bypass* solo para `/manifest.webmanifest` y `/icons/*`.

## 4. Qué probar

| Prueba | Android (Chrome) | iPhone (Safari) |
|---|---|---|
| Entrar con el código del correo | | |
| Instalar: ⋮ → "Instalar aplicación" / Compartir → "Añadir a pantalla de inicio" | | |
| Abrir la app instalada: ¿pide entrar otra vez? | | |
| Crear un mazo y añadir cartas (autocompletado de Scryfall) | | |
| Cerrar la app, poner el modo avión y volver a abrirla | | |
| Al día siguiente: ¿sigue dentro o pide el código? | | |

Apuntad los resultados en la tabla y pasádselos a Claude.

## Datos en esta fase

La web guarda los datos en PocketBase. **La app oficial usa la misma base de datos que las apps de Miguel e Izan** (`PB_DATOS`, `~/git/cartones/datos-compartidos/pb_data`): son las mismas cuentas y las mismas cartas, y lo que se cambia en una se ve en las otras al recargar.

- **Desde las apps de pruebas se tocan los datos de verdad.** Una migración de cualquier rama publicada cambia las tablas también para la oficial: antes de subirla, avisar y hacer copia de la base.
- Las tres tienen que usar la misma versión de PocketBase (`pocketbase/Dockerfile`).

 *Mis mazos*, que era lo que se publicaba en esta fase, guardaba los datos **en cada dispositivo** (localStorage) y ya no se publica.
