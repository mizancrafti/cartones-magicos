#!/bin/sh
# Baja los cambios de la rama de pruebas y reinicia PocketBase si hay tablas nuevas.
# Pensado para el temporizador de systemd, como la app oficial.
set -e
cd "$(dirname "$0")/../.."
antes=$(git rev-parse HEAD)
git pull --ff-only -q
if [ "$antes" != "$(git rev-parse HEAD)" ] && git diff --name-only "$antes" HEAD | grep -q '^deploy/pocketbase/'; then
  cd deploy/pruebas && docker compose up -d --build pb
fi
