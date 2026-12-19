#!/usr/bin/env python3
"""Prueba del puente del asistente (pb_hooks/asistente.pb.js): app → PocketBase → OpenClaw.

No usa el OpenClaw de verdad: esta prueba levanta un OpenClaw FALSO en este mismo equipo, que apunta
lo que le llega y contesta algo fijo. El PocketBase de pruebas tiene que arrancar apuntando a él:

    OPENCLAW_URL=http://127.0.0.1:18799 OPENCLAW_TOKEN=token-de-prueba ASISTENTE_MAX_POR_MINUTO=8 \\
      pocketbase serve --http=127.0.0.1:8090 --dir=/tmp/pb_prueba --migrationsDir=pb_migrations --hooksDir=pb_hooks

    PB=http://127.0.0.1:8090 SU_CORREO=admin@prueba.local SU_CLAVE=... python3 prueba_asistente.py

(Con PocketBase en Docker, OPENCLAW_URL=http://host.docker.internal:18799 y FALSO_ESCUCHA=0.0.0.0.)
Necesita un superusuario para crear los usuarios de prueba. Nunca contra el PocketBase de verdad.
"""
import json, os, sys, threading, time, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PB = os.environ.get("PB", "http://127.0.0.1:8090").rstrip("/")
SU = (os.environ.get("SU_CORREO", "admin@prueba.local"), os.environ.get("SU_CLAVE", "claveprueba123"))
TOKEN = os.environ.get("OPENCLAW_TOKEN", "token-de-prueba")
AGENTE = os.environ.get("OPENCLAW_AGENT", "cartones-asistente")
MAX = int(os.environ.get("ASISTENTE_MAX_POR_MINUTO", "8"))
PUERTO = int(os.environ.get("FALSO_PUERTO", "18799"))
CLAVE = "clave12345"
fallos = []

# ── OpenClaw falso ──
recibidas = []          # peticiones que le llegan: (cabeceras, cuerpo)
modo_falso = {"estado": 200}


class Falso(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        cuerpo = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        recibidas.append((dict(self.headers), cuerpo))
        estado = modo_falso["estado"]
        if estado != 200:
            self.send_response(estado); self.end_headers(); self.wfile.write(b"{}"); return
        r = json.dumps({"choices": [{"message": {"role": "assistant", "content": "**Sol Ring** cuesta {1}."}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(r)))
        self.end_headers()
        self.wfile.write(r)


srv = ThreadingHTTPServer((os.environ.get("FALSO_ESCUCHA", "127.0.0.1"), PUERTO), Falso)
threading.Thread(target=srv.serve_forever, daemon=True).start()


def pide(metodo, ruta, cuerpo=None, token=None):
    h = {"Content-Type": "application/json"}
    if token:
        h["Authorization"] = token
    r = urllib.request.Request(PB + ruta, method=metodo, headers=h,
                               data=json.dumps(cuerpo).encode() if cuerpo is not None else None)
    try:
        with urllib.request.urlopen(r, timeout=120) as x:
            t = x.read()
            return x.status, (json.loads(t) if t else {}), t.decode(errors="replace")
    except urllib.error.HTTPError as e:
        t = e.read()
        try:
            return e.code, json.loads(t), t.decode(errors="replace")
        except Exception:
            return e.code, {}, t.decode(errors="replace")


def comprueba(cond, texto):
    print(("  ok    " if cond else "  FALLA ") + texto)
    if not cond:
        fallos.append(texto)


# ── Preparación: superusuario y dos usuarios (uno verificado y otro no) ──
s, j, _ = pide("POST", "/api/collections/_superusers/auth-with-password", {"identity": SU[0], "password": SU[1]})
if s != 200:
    sys.exit(f"No entro como superusuario ({s}): {j}")
su = j["token"]


def usuario(correo, nombre, verificado):
    s, j, _ = pide("GET", "/api/collections/users/records?filter=" + urllib.request.quote(f"email='{correo}'"), token=su)
    datos = {"verified": verificado, "password": CLAVE, "passwordConfirm": CLAVE, "display_name": nombre}
    if j.get("items"):
        pide("PATCH", f"/api/collections/users/records/{j['items'][0]['id']}", datos, token=su)
    else:
        s, j2, t = pide("POST", "/api/collections/users/records", {"email": correo, **datos}, token=su)
        if s != 200:
            sys.exit(f"No puedo crear {correo} ({s}): {t}")
    s, j, t = pide("POST", "/api/collections/users/auth-with-password", {"identity": correo, "password": CLAVE})
    return j.get("token"), (j.get("record") or {}).get("id"), s


tok_ana, id_ana, _ = usuario("ana.asistente@prueba.local", "Ana", True)
# Beto entra verificado y después Izan le quita la verificación: su sesión sigue abierta en el móvil
tok_beto, id_beto, _ = usuario("beto.asistente@prueba.local", "Beto", True)
pide("PATCH", f"/api/collections/users/records/{id_beto}", {"verified": False}, token=su)
RUTA = "/api/cm/asistente"

print("Quién puede usarlo")
s, j, _ = pide("POST", RUTA, {"message": "hola"})
comprueba(s == 401, f"sin sesión → 401 (da {s})")
s, j, _ = pide("POST", RUTA, {"message": "hola"}, tok_beto)
comprueba(s == 403 and j.get("error") == "cuenta_sin_verificar",
          f"cuenta a la que se le quitó la verificación, con la sesión abierta → 403 cuenta_sin_verificar (da {s} {j})")
s, j, _ = pide("POST", RUTA, {"message": "   "}, tok_ana)
comprueba(s == 400 and j.get("error") == "mensaje_vacio", f"mensaje vacío → 400 mensaje_vacio (da {s} {j})")
comprueba(isinstance(j.get("message"), str) and j.get("message"), "los errores traen un texto en español (formato de NORMAS.md)")

print("Pregunta normal")
recibidas.clear()
contexto = {"pantalla": "Mi colección", "carta": {"nombre": "Sol Ring", "oracle_id": "6ad8011d-3471-4369-9d68-b264cc027487"},
            "usuario": "Izan (falso)", "mensaje": "inyectado"}
s, j, crudo = pide("POST", RUTA, {"message": "¿Cuánto cuesta esta carta?", "contexto": contexto}, tok_ana)
comprueba(s == 200 and j.get("reply") == "**Sol Ring** cuesta {1}.", f"devuelve la respuesta del asistente (da {s} {j})")
comprueba(TOKEN not in crudo, "la clave de OpenClaw no sale nunca en la respuesta")
comprueba(len(recibidas) == 1, f"llega una sola petición a OpenClaw (llegan {len(recibidas)})")
if recibidas:
    cab, cuerpo = recibidas[-1]
    cab = {k.lower(): v for k, v in cab.items()}
    comprueba(cab.get("authorization") == "Bearer " + TOKEN, "PocketBase manda la clave a OpenClaw (solo por dentro)")
    comprueba(cuerpo.get("model") == "openclaw/" + AGENTE, f"usa el agente {AGENTE} (model = {cuerpo.get('model')})")
    comprueba(cab.get("x-openclaw-agent-id") == AGENTE, "manda también la cabecera x-openclaw-agent-id")
    comprueba(cuerpo.get("user") == "cm-" + id_ana, f"una conversación por usuario (user = {cuerpo.get('user')})")
    comprueba(cuerpo.get("stream") is True, "pide la respuesta en directo (stream)")
    msgs = cuerpo.get("messages") or []
    comprueba(len(msgs) == 1 and msgs[0].get("role") == "user", "un solo mensaje de usuario por pregunta")
    try:
        paquete = json.loads(msgs[0]["content"])
    except Exception:
        paquete = {}
    comprueba(paquete.get("usuario") == "Ana", f"el nombre lo pone el servidor y no se puede falsear (usuario = {paquete.get('usuario')})")
    comprueba(paquete.get("mensaje") == "¿Cuánto cuesta esta carta?", "las palabras del usuario van solo en «mensaje»")
    comprueba(paquete.get("pantalla") == "Mi colección" and (paquete.get("carta") or {}).get("nombre") == "Sol Ring",
              "pasa el contexto de la app (pantalla y carta abierta)")
    comprueba(list(paquete)[-1] == "mensaje", "«mensaje» va el último, separado del contexto")

print("Nueva conversación")
recibidas.clear()
pide("POST", RUTA, {"message": "hola", "conversacion": "k3x9p2"}, tok_ana)
pide("POST", RUTA, {"message": "hola", "conversacion": "../otro usuario"}, tok_ana)
if len(recibidas) == 2:
    comprueba(recibidas[0][1].get("user") == f"cm-{id_ana}-k3x9p2", f"«Nueva conversación» empieza otra en OpenClaw (user = {recibidas[0][1].get('user')})")
    comprueba(recibidas[1][1].get("user") == f"cm-{id_ana}", f"un código de conversación raro se ignora (user = {recibidas[1][1].get('user')})")
else:
    comprueba(False, f"las preguntas con conversación llegan a OpenClaw ({len(recibidas)})")

print("Límites de tamaño")
recibidas.clear()
s, j, _ = pide("POST", RUTA, {"message": "x" * 5000, "contexto": {"relleno": "y" * 20000}}, tok_ana)
if recibidas:
    p = json.loads(recibidas[-1][1]["messages"][0]["content"])
    comprueba(len(p.get("mensaje", "")) == 1000, f"el mensaje se corta a 1000 caracteres (llegan {len(p.get('mensaje', ''))})")
    comprueba("relleno" not in p, "un contexto enorme se descarta")
else:
    comprueba(False, f"la pregunta larga no llegó a OpenClaw ({s} {j})")

print("Cuando OpenClaw falla")
recibidas.clear()
modo_falso["estado"] = 500
s, j, crudo = pide("POST", RUTA, {"message": "hola"}, tok_ana)
comprueba(s == 502 and j.get("error") == "asistente_sin_respuesta", f"OpenClaw con error 500 → 502 asistente_sin_respuesta (da {s} {j})")
comprueba(len(recibidas) == 2, f"lo reintenta una vez (llegan {len(recibidas)} peticiones)")
comprueba(TOKEN not in crudo, "tampoco sale la clave en los errores")
modo_falso["estado"] = 200

print("Límite de mensajes por minuto")
srv_ok = 0
for i in range(MAX + 2):
    s, j, _ = pide("POST", RUTA, {"message": f"pregunta {i}"}, tok_ana)
    if s == 429:
        break
    srv_ok += 1
comprueba(s == 429 and j.get("error") == "demasiados_mensajes", f"al pasar de {MAX} por minuto → 429 demasiados_mensajes (da {s} {j})")
comprueba(srv_ok < MAX, f"cuentan todas las peticiones del minuto, también las fallidas ({srv_ok} pasan en esta tanda)")

srv.shutdown()
print()
if fallos:
    print(f"FALLAN {len(fallos)}:")
    for f in fallos:
        print("  - " + f)
    sys.exit(1)
print("TODO BIEN")
