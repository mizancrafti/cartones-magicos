#!/bin/sh
# Actualiza una app de pruebas con lo último de la rama que tiene puesta (<persona>/<tema>).
# Lo lanza cada minuto el temporizador de systemd (deploy/pruebas/systemd/).
# - Cambios en app/: no hace falta nada, nginx sirve los archivos directamente.
# - Cambios en deploy/ (tablas y tareas de PocketBase, docker-compose, nginx): reconstruye y reinicia lo que haga falta.
set -eu
cd "$(dirname "$0")/../.."
exec 9>.actualizando.lock; flock -n 9 || exit 0      # que no se pisen dos ejecuciones

rama=$(git rev-parse --abbrev-ref HEAD)
antes=$(git rev-parse HEAD)
git fetch -q origin "$rama"
ahora=$(git rev-parse "origin/$rama")
[ "$antes" = "$ahora" ] && exit 0

# Esta carpeta solo sirve la web: se deja igual que la rama (.env y pb_data no se tocan: git los ignora)
git reset -q --hard "origin/$rama"
echo "$(date '+%F %T') $rama: $antes -> $ahora"

cambios=$(git diff --name-only "$antes" "$ahora")
if echo "$cambios" | grep -q '^deploy/'; then
  # Docker directamente si el usuario puede usarlo (grupo docker) y, si no, con sudo sin contraseña
  if docker info >/dev/null 2>&1; then docker="docker"; else docker="sudo -n docker"; fi
  cd deploy/pruebas
  $docker compose up -d --build
  # Migraciones y hooks nuevos: PocketBase solo los lee al arrancar
  if echo "$cambios" | grep -q '^deploy/pocketbase/'; then $docker compose restart pb; fi
  # La plantilla de nginx también se lee solo al arrancar
  if echo "$cambios" | grep -q '^deploy/pruebas/nginx.conf.template$'; then $docker compose restart web; fi
  echo "$(date '+%F %T') contenedores actualizados"
fi
