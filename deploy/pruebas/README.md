# Apps de pruebas: una por persona

Cada persona tiene una app que publica sola una de sus ramas (`<persona>/<tema>`) en **su subdominio**, para probar en el móvil lo que está haciendo antes de juntarlo con la app oficial. La oficial (`main`) sigue en el dominio principal.

| | Rama | Dirección | Carpeta en el portátil | Puertos (web / PocketBase) |
|---|---|---|---|---|
| Oficial | `main` | `soroban.sarl` | `~/git/cartones/cartones-magicos` | 8088 / 8097 |
| Miguel | `miguel/coleccion` | `miguel.soroban.sarl` | `~/git/cartones/cartones-miguel` | 8089 / 8091 |
| Izan | `izan/agente` | `izan.soroban.sarl` | `~/git/cartones/cartones-izan` | 8094 / 8095 |
| Marcos | la suya, `marcos/<tema>` | `marcos.soroban.sarl` | `~/git/cartones/cartones-marcos` | 8092 / 8093 |

> Para publicar otra rama, en la carpeta de esa persona: `git fetch && git switch <persona>/<tema>`. Si cambia algo de `deploy/`, además `docker compose up -d --build` y `docker compose restart` desde `deploy/pruebas`.

Cada app tiene **su propio PocketBase**. Las de Miguel e Izan usan la **misma base de datos que la oficial** (ver «Base compartida»): lo que se borra ahí se borra de verdad.

## Poner en marcha una (una vez por persona)

```bash
git clone -b miguel/coleccion https://github.com/mizancrafti/cartones-magicos.git ~/git/cartones/cartones-miguel
cd ~/git/cartones/cartones-miguel/deploy/pruebas
cp .env.ejemplo .env           # PERSONA y los puertos de la tabla
docker compose up -d --build
curl -I http://localhost:8089                 # 200: el santuario
curl http://localhost:8089/api/health         # {"code":200,...}
```

1. **Administrador de PocketBase:** abrir `http://localhost:8091/_/` en el portátil, o `http://IP-del-portátil:8091/_/` desde otro equipo de casa (con `PB_ESCUCHA=0.0.0.0` en el `.env`), y crearlo. El panel no sale por el túnel. Ojo: si el portátil se conecta a redes ajenas (wifi pública), pon `PB_ESCUCHA=127.0.0.1` o usa una contraseña de administrador fuerte.
2. **Usuarios de prueba:** en el panel, colección `users` → crear el de la persona (correo, contraseña y `display_name`). La contraseña, por privado; nunca en el repositorio.
3. **Túnel:** `miguel.soroban.sarl` → `http://localhost:8089`.
4. **Actualización automática**, con systemd de usuario (sin `sudo`), una vez:

   ```bash
   mkdir -p ~/.config/systemd/user
   cp ~/git/cartones/cartones-miguel/deploy/pruebas/systemd/cartones-pruebas@.* ~/.config/systemd/user/
   systemctl --user daemon-reload
   systemctl --user enable --now cartones-pruebas@miguel.timer
   loginctl enable-linger "$USER"      # para que funcione aunque no tengas la sesión abierta
   ```

   Para Marcos, lo mismo con `cartones-pruebas@marcos.timer` (la plantilla vale para todos; los archivos solo se copian una vez).
   - Ver si va: `systemctl --user list-timers | grep cartones` y `journalctl --user -u cartones-pruebas@miguel -n 20`.
   - Qué hace `actualizar.sh`: cada minuto mira la rama; si hay cambios, deja la carpeta igual que la rama (sin tocar `.env` ni `pb_data`) y, si cambió algo de `deploy/` (tablas de PocketBase, docker-compose o nginx), reconstruye y reinicia los contenedores. Los cambios de `app/` se ven al momento, sin reiniciar nada.
   - Usa el usuario del portátil, que tiene que poder usar Docker: estando en el grupo `docker` o, si no, con `sudo` sin contraseña (el script prueba primero sin `sudo`).
   - Como deja la carpeta igual que la rama, lo que se cambie ahí sin subirlo a GitHub se pierde.

## Qué hay

- `docker-compose.yml`: PocketBase y nginx; los puertos salen del `.env`.
- `nginx.conf.template`: sirve `app/` (la portada en la raíz; `/coleccion/`, la dirección antigua, redirige a ella), pasa `/api/` a PocketBase (misma dirección, sin CORS) y no publica el panel `/_/`.
- `../pocketbase/Dockerfile`: PocketBase 0.40.6 (`linux_amd64`; en ARM, cambiar a `linux_arm64`).
- `../pocketbase/pb_migrations/`: las tablas, con los nombres de `docs/NORMAS.md`. Cada usuario solo ve y cambia lo suyo (probado, también en lotes).
- `pb_data/` y `.env` no se suben a GitHub.
- **Base compartida (oficial, Miguel e Izan):** en las apps de Miguel e Izan, `deploy/pruebas/pb_data` es un enlace a `~/git/cartones/datos-compartidos/pb_data`; la oficial usa esa carpeta con `PB_DATOS`, en `deploy/.env`. Cada app sigue con su PocketBase, pero los datos son los mismos: lo que se cambia o se borra en una se ve en las otras (al recargar; el tiempo real no pasa de una a otra).
  - Una migración nueva de cualquiera de las ramas cambia las tablas para todas, también la oficial: antes hay que avisar y hacer copia de la base.
  - Las tareas del servidor que no deban hacerse dos veces se reservan en la base, no con `$app.store()` (ver `reservar` en `importar.js`). Prueba: `deploy/pocketbase/pruebas/prueba_base_compartida.py`.
  - Las tres apps tienen que usar la misma versión de PocketBase (`deploy/pocketbase/Dockerfile`).
