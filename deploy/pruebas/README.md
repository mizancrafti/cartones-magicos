# Apps de pruebas: una por persona

Cada persona tiene una **rama de pruebas** que se publica sola en **su subdominio**, para probar en el móvil lo que está haciendo antes de juntarlo con la app oficial. La oficial (`main`) sigue en el dominio principal.

| | Rama | Dirección | Carpeta en el portátil | Puertos (web / PocketBase) | Se abre en |
|---|---|---|---|---|---|
| Oficial | `main` | `soroban.sarl` | la actual | 8088 / — | `/` |
| Miguel | `pruebas/miguel` | `miguel.soroban.sarl` | `cartones-miguel` | 8089 / 8091 | `/coleccion/` |
| Marcos | `pruebas/marcos` | `marcos.soroban.sarl` | `cartones-marcos` | 8092 / 8093 | `/index.html` |

> Las ramas de pruebas se llaman `pruebas/<persona>` y no `<persona>` a secas porque Git no deja tener a la vez una rama `miguel` y ramas `miguel/coleccion`.

Cada app de pruebas tiene **su propio PocketBase**, con datos de prueba que no se mezclan con nada.

## Poner en marcha una (una vez por persona)

```bash
git clone -b pruebas/miguel https://github.com/mizancrafti/cartones-magicos.git cartones-miguel
cd cartones-miguel/deploy/pruebas
cp .env.ejemplo .env           # PERSONA, puertos e INICIO de la tabla
docker compose up -d --build
curl -I http://localhost:8089                 # 302 a /coleccion/
curl http://localhost:8089/api/health         # {"code":200,...}
```

1. **Administrador de PocketBase:** abrir `http://localhost:8091/_/` en el portátil y crearlo. El panel no sale por el túnel.
2. **Usuarios de prueba:** en el panel, colección `users` → crear el de la persona (correo, contraseña y `display_name`). La contraseña, por privado; nunca en el repositorio.
3. **Túnel:** `miguel.soroban.sarl` → `http://localhost:8089`.
4. **Actualización automática:** el mismo temporizador que la oficial, pero en esta carpeta y ejecutando `deploy/pruebas/actualizar.sh`: baja los cambios de la rama y, si cambian las tablas (`deploy/pocketbase/`), reinicia PocketBase para aplicarlas. Los cambios de `app/` no necesitan nada.

## Qué hay

- `docker-compose.yml`: PocketBase y nginx; los puertos y lo que se abre al entrar salen del `.env`.
- `nginx.conf.template`: sirve `app/`, pasa `/api/` a PocketBase (misma dirección, sin CORS) y no publica el panel `/_/`.
- `../pocketbase/Dockerfile`: PocketBase 0.40.6 (`linux_amd64`; en ARM, cambiar a `linux_arm64`).
- `../pocketbase/pb_migrations/`: las tablas, con los nombres de `docs/NORMAS.md`. Cada usuario solo ve y cambia lo suyo (probado, también en lotes).
- `pb_data/` y `.env` no se suben a GitHub.
