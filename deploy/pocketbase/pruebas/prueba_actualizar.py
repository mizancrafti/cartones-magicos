#!/usr/bin/env python3
"""Prueba de deploy/pruebas/actualizar.sh: qué hace con cada tipo de cambio y cómo llama a Docker.

    python3 deploy/pocketbase/pruebas/prueba_actualizar.py        (desde cualquier sitio)

No toca nada de verdad: usa repositorios temporales y un `docker` y un `sudo` falsos que solo apuntan cómo los llaman.
"""
import os, shutil, subprocess, sys, tempfile

GUION = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "pruebas", "actualizar.sh"))
fallos = []


def comprueba(cond, texto):
    print(("  ok    " if cond else "  FALLA ") + texto)
    if not cond:
        fallos.append(texto)


def git(carpeta, *args):
    return subprocess.run(["git", "-c", "user.name=p", "-c", "user.email=p@p", "-C", carpeta, *args], check=True, capture_output=True, text=True).stdout


def escribe(ruta, texto, modo=0o644):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "w") as f:
        f.write(texto)
    os.chmod(ruta, modo)


def caso(cambio, puede_docker):
    """Publica un cambio en `cambio`, ejecuta el guion y devuelve (código, llamadas a docker, carpeta al día, .env intacto)."""
    t = tempfile.mkdtemp()
    try:
        origen, copia, bin_, reg = (os.path.join(t, x) for x in ("origen", "copia", "bin", "registro"))
        subprocess.run(["git", "init", "-q", "-b", "pruebas/x", origen], check=True)
        os.makedirs(origen + "/deploy/pruebas"); shutil.copy(GUION, origen + "/deploy/pruebas/actualizar.sh")
        escribe(origen + "/.gitignore", ".env\n.actualizando.lock\n"); escribe(origen + "/app/a.js", "1")
        git(origen, "add", "-A"); git(origen, "commit", "-qm", "uno")
        subprocess.run(["git", "clone", "-q", origen, copia], check=True)
        escribe(copia + "/deploy/pruebas/.env", "PERSONA=x\n")
        if cambio:
            escribe(os.path.join(origen, cambio), "nuevo"); git(origen, "add", "-A"); git(origen, "commit", "-qm", "dos")
        permiso = "" if puede_docker else '[ -n "$CON_SUDO" ] || { echo "permission denied" >&2; exit 1; }\n'
        escribe(bin_ + "/docker", f'#!/bin/sh\n{permiso}[ "$1" = compose ] && echo "${{CON_SUDO:+sudo }}$*" >> {reg}\nexit 0\n', 0o755)
        escribe(bin_ + "/sudo", '#!/bin/sh\n[ "$1" = -n ] || exit 9\nshift\nCON_SUDO=1 exec "$@"\n', 0o755)
        r = subprocess.run(["sh", copia + "/deploy/pruebas/actualizar.sh"], env={**os.environ, "PATH": bin_ + ":" + os.environ["PATH"]}, capture_output=True, text=True)
        llamadas = open(reg).read().splitlines() if os.path.exists(reg) else []
        return r.returncode, llamadas, git(copia, "rev-parse", "HEAD") == git(origen, "rev-parse", "HEAD"), os.path.exists(copia + "/deploy/pruebas/.env")
    finally:
        shutil.rmtree(t)


print("Permisos de Docker")
c, ll, _, _ = caso("deploy/pruebas/docker-compose.yml", True)
comprueba(c == 0 and ll == ["compose up -d --build"], f"si el usuario puede usar docker, sin sudo ({c} {ll})")
c, ll, _, _ = caso("deploy/pruebas/docker-compose.yml", False)
comprueba(c == 0 and ll == ["sudo compose up -d --build"], f"si no puede, con sudo ({c} {ll})")

print("Qué se reinicia")
c, ll, dia, env = caso("app/b.js", False)
comprueba(c == 0 and ll == [] and dia and env, f"un cambio de app/ no toca Docker y conserva el .env ({c} {ll})")
c, ll, _, _ = caso("deploy/pocketbase/pb_hooks/x.js", False)
comprueba(c == 0 and ll == ["sudo compose up -d --build", "sudo compose restart pb"], f"hooks o migraciones: reinicia PocketBase ({ll})")
c, ll, _, _ = caso("deploy/pruebas/nginx.conf.template", False)
comprueba(c == 0 and ll == ["sudo compose up -d --build", "sudo compose restart web"], f"plantilla de nginx: reinicia la web ({ll})")
c, ll, _, _ = caso(None, False)
comprueba(c == 0 and ll == [], "sin cambios no hace nada")

print()
if fallos:
    print(f"FALLAN {len(fallos)}:")
    for f in fallos:
        print("  - " + f)
    sys.exit(1)
print("TODO BIEN")
