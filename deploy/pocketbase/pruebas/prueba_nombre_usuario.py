#!/usr/bin/env python3
"""Prueba del nombre de usuario: registro, que no se repita y que el asistente lo use siempre en vez del correo.

Contra un PocketBase de USAR Y TIRAR que apunte a este OpenClaw falso (como en prueba_asistente.py):

    PB=... SU_CORREO=... SU_CLAVE=... python3 prueba_nombre_usuario.py antes     # sin la migración 1765900006
    PB=... SU_CORREO=... SU_CLAVE=... python3 prueba_nombre_usuario.py           # reiniciado ya con ella
"""
import json, os, sys, threading, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PB = os.environ["PB"].rstrip("/")
CLAVE = "clave12345"
fallos, recibidas = [], []


class Falso(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        recibidas.append(json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0)))))
        r = json.dumps({"choices": [{"message": {"role": "assistant", "content": "hola"}}]}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(r)))
        self.end_headers(); self.wfile.write(r)


def pide(metodo, ruta, cuerpo=None, token=None):
    h = {"Content-Type": "application/json", **({"Authorization": token} if token else {})}
    r = urllib.request.Request(PB + ruta, method=metodo, headers=h, data=json.dumps(cuerpo).encode() if cuerpo is not None else None)
    try:
        with urllib.request.urlopen(r, timeout=60) as x:
            t = x.read(); return x.status, (json.loads(t) if t else {})
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def comprueba(cond, texto):
    print(("  ok    " if cond else "  FALLA ") + texto)
    if not cond:
        fallos.append(texto)


def alta(correo, token=None, **datos):
    return pide("POST", "/api/collections/users/records", {"email": correo + "@prueba.local", "password": CLAVE, "passwordConfirm": CLAVE, **datos}, token)


s, j = pide("POST", "/api/collections/_superusers/auth-with-password", {"identity": os.environ["SU_CORREO"], "password": os.environ["SU_CLAVE"]})
if s != 200:
    sys.exit(f"No entro como superusuario ({s})")
su = j["token"]
if sys.argv[1:] == ["antes"]:
    for correo, datos in [("correo.uno", {"name": "Veterana"}), ("correo.dos", {"display_name": "Repe"}), ("correo.tres", {"display_name": "repe"}), ("correo.cuatro", {})]:
        assert alta(correo, su, verified=True, **datos)[0] == 200
    sys.exit()

srv = ThreadingHTTPServer((os.environ.get("FALSO_ESCUCHA", "127.0.0.1"), int(os.environ.get("FALSO_PUERTO", "18799"))), Falso)
threading.Thread(target=srv.serve_forever, daemon=True).start()
ver = lambda correo: pide("GET", "/api/collections/users/records?filter=" + urllib.request.quote(f"email='{correo}@prueba.local'"), token=su)[1]["items"][0]

print("Cuentas que ya existían")
comprueba(ver("correo.uno")["display_name"] == "Veterana", "quien solo tenía «name» lo conserva como nombre de usuario")
dos, tres = ver("correo.dos")["display_name"], ver("correo.tres")["display_name"]
comprueba(dos.lower() != tres.lower() and dos.lower().startswith("repe") and tres.lower().startswith("repe"), f"dos iguales dejan de serlo ({dos}, {tres})")

print("Registro (como lo hace la app, sin sesión)")
comprueba(alta("nueva", display_name="Planeswalker_7")[0] == 200, "se registra con nombre de usuario")
for nombre, por in [("planeswalker_7", "ya está cogido, aunque cambien las mayúsculas"), ("yo@correo.com", "parece un correo"), ("a", "es demasiado corto")]:
    s, j = alta("otra", display_name=nombre)
    comprueba(s == 400 and list(j.get("data", {})) == ["display_name"], f"«{nombre}» no vale: {por} ({s} {j.get('data')})")

print("Lo que recibe el asistente")
pide("PATCH", "/api/collections/users/records/" + ver("nueva")["id"], {"verified": True}, su)
for correo, espera in [("nueva", "Planeswalker_7"), ("correo.uno", "Veterana"), ("correo.cuatro", "jugador")]:
    tok = pide("POST", "/api/collections/users/auth-with-password", {"identity": correo + "@prueba.local", "password": CLAVE})[1].get("token")
    recibidas.clear(); s, _ = pide("POST", "/api/cm/asistente", {"message": "hola"}, tok)
    texto = json.dumps(recibidas)
    usuario = json.loads(recibidas[0]["messages"][-1]["content"])["usuario"] if recibidas else None
    comprueba(s == 200 and usuario == espera and correo not in texto, f"a {correo} lo llama «{usuario}», sin rastro del correo")

print("Cambiar el nombre (menú de la inicial)")
nueva, uno = ver("nueva")["id"], ver("correo.uno")["id"]
cambia = lambda quien, nombre: pide("PATCH", "/api/collections/users/records/" + quien, {"display_name": nombre}, tok)
tok = pide("POST", "/api/collections/users/auth-with-password", {"identity": "nueva@prueba.local", "password": CLAVE})[1]["token"]
comprueba(cambia(nueva, "Liliana")[0] == 200 and ver("nueva")["display_name"] == "Liliana", "cada uno cambia el suyo")
comprueba(cambia(nueva, "LILIANA")[0] == 200, "puede cambiar solo las mayúsculas del suyo")
comprueba(cambia(nueva, "veterana")[0] == 400, "no puede coger el de otro")
comprueba(cambia(uno, "Robado")[0] == 404 and ver("correo.uno")["display_name"] == "Veterana", "no puede cambiar el de otro")
recibidas.clear(); pide("POST", "/api/cm/asistente", {"message": "hola"}, tok)
comprueba(recibidas and json.loads(recibidas[0]["messages"][-1]["content"])["usuario"] == "LILIANA", "el asistente usa el nuevo desde la siguiente pregunta")
js = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "pb_hooks", "asistente.js"), encoding="utf-8").read()
comprueba(".email()" not in js, "el asistente no lee el correo de nadie")

print("\nTODO BIEN" if not fallos else f"\nFALLAN {len(fallos)}")
sys.exit(bool(fallos))
