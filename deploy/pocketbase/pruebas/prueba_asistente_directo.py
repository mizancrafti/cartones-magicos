#!/usr/bin/env python3
"""Prueba de la respuesta en directo del asistente: el texto llega a la app a medida que el agente lo escribe.

No sale a internet: levanta un OpenClaw FALSO que escribe la respuesta palabra a palabra (SSE). PocketBase tiene
que arrancar apuntando a él (necesita `curl`, que ya está en su imagen de Docker):

    OPENCLAW_URL=http://127.0.0.1:18799 OPENCLAW_TOKEN=token-de-prueba ASISTENTE_MAX_POR_MINUTO=60 \\
      pocketbase serve --http=127.0.0.1:8090 --dir=/tmp/pb_prueba --migrationsDir=pb_migrations --hooksDir=pb_hooks

    PB=http://127.0.0.1:8090 SU_CORREO=admin@prueba.local SU_CLAVE=... python3 prueba_asistente_directo.py

Necesita un superusuario para crear el usuario de prueba. Nunca contra el PocketBase de verdad.
"""
import json, os, random, sys, threading, time, urllib.parse, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PB = os.environ.get("PB", "http://127.0.0.1:8090").rstrip("/")
SU = (os.environ.get("SU_CORREO", "admin@prueba.local"), os.environ.get("SU_CLAVE", "claveprueba123"))
PUERTO = int(os.environ.get("FALSO_PUERTO", "18799"))
CLAVE = "clave12345"
RUTA = "/api/cm/asistente"
PAUSA = 0.25
TEXTO = "La **pila** es dónde esperan los hechizos 🔥 y las habilidades: se resuelve primero el último que entró, ¡así de fácil, señor mago!"
fallos, recibidas = [], []


class Falso(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def manda(self, obj):
        self.wfile.write(("data: " + (obj if isinstance(obj, str) else json.dumps(obj, ensure_ascii=False)) + "\n\n").encode())
        self.wfile.flush()

    def trozo(self, delta, fin=None):
        self.manda({"object": "chat.completion.chunk", "choices": [{"index": 0, "delta": delta, "finish_reason": fin}]})

    def escribe(self, texto):
        for p in texto.split(" "):
            self.trozo({"content": p + " "}); time.sleep(PAUSA)

    def do_POST(self):
        cuerpo = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        recibidas.append((dict(self.headers), cuerpo))
        msgs = cuerpo["messages"]
        mensaje = json.loads(msgs[0]["content"])["mensaje"]
        if mensaje == "FALLA UNA VEZ" and len(recibidas) == 1:
            self.send_response(500); self.send_header("Content-Length", "2"); self.end_headers(); self.wfile.write(b"{}"); return
        self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.end_headers()
        self.trozo({"role": "assistant"})
        if mensaje == "HERRAMIENTA" and msgs[-1]["role"] == "user":
            self.escribe("Voy a mirarlo.")
            self.trozo({"tool_calls": [{"index": 0, "id": "call_1", "type": "function", "function": {"name": "quien_tiene", "arguments": ""}}]})
            for a in ('{"car', 'ta": "', '"}'):          # los argumentos llegan partidos
                self.trozo({"tool_calls": [{"index": 0, "function": {"arguments": a}}]})
            self.trozo({}, "tool_calls"); return self.manda("[DONE]")
        if mensaje == "ERROR A MEDIAS":
            self.escribe("Esto se va a"); self.manda({"error": {"message": "se ha roto", "type": "api_error"}}); return self.manda("[DONE]")
        if mensaje == "CORTE A MEDIAS":                  # se cierra la conexión sin terminar
            return self.escribe("Esto se va a")
        self.escribe(TEXTO)
        self.trozo({}, "stop"); self.manda("[DONE]")


srv = ThreadingHTTPServer((os.environ.get("FALSO_ESCUCHA", "127.0.0.1"), PUERTO), Falso)
threading.Thread(target=srv.serve_forever, daemon=True).start()


def pide(metodo, ruta, cuerpo=None, token=None):
    h = {"Content-Type": "application/json", **({"Authorization": token} if token else {})}
    r = urllib.request.Request(PB + ruta, method=metodo, headers=h, data=json.dumps(cuerpo).encode() if cuerpo is not None else None)
    try:
        with urllib.request.urlopen(r, timeout=60) as x:
            t = x.read(); return x.status, (json.loads(t) if t else {})
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read())
        except Exception:
            return e.code, {}


def comprueba(cond, texto):
    print(("  ok    " if cond else "  FALLA ") + texto)
    if not cond:
        fallos.append(texto)


s, j = pide("POST", "/api/collections/_superusers/auth-with-password", {"identity": SU[0], "password": SU[1]})
if s != 200:
    sys.exit(f"No entro como superusuario ({s}): {j}")
su, correo = j["token"], "directo@prueba.local"
s, j = pide("GET", "/api/collections/users/records?filter=" + urllib.parse.quote(f"email='{correo}'"), token=su)
if not j.get("items"):
    pide("POST", "/api/collections/users/records", {"email": correo, "verified": True, "password": CLAVE, "passwordConfirm": CLAVE, "display_name": "Directo"}, su)
s, j = pide("POST", "/api/collections/users/auth-with-password", {"identity": correo, "password": CLAVE})
tok = j["token"]


def pregunta(mensaje, **extra):
    """Pregunta escuchando el realtime como la app. Devuelve (estado, respuesta, [(segundos, record)], segundos en total)."""
    recibidas.clear()
    run = "".join(random.choice("abcdefghijklmnopqrstuvwxyz0123456789") for _ in range(15))
    opciones = json.dumps({"query": {"fields": "id,state,steps,reply,error,updated"}}, separators=(",", ":"))
    tema = f"assistant_runs/{run}?options=" + urllib.parse.quote(opciones, safe="")
    eventos, listo, reloj = [], threading.Event(), [0]

    def escucha():
        evento = None
        for linea in urllib.request.urlopen(PB + "/api/realtime", timeout=40):
            linea = linea.decode().rstrip("\n")
            if linea.startswith("event:"):
                evento = linea[6:].strip()
            elif linea.startswith("data:"):
                d = json.loads(linea[5:])
                if evento == "PB_CONNECT":
                    pide("POST", "/api/realtime", {"clientId": d["clientId"], "subscriptions": [tema]}, tok); listo.set()
                elif evento == tema:
                    eventos.append((time.time() - reloj[0], d["record"]))
                    if d["record"].get("state") in ("done", "error"):
                        return
    h = threading.Thread(target=escucha, daemon=True); h.start(); listo.wait(10)
    reloj[0] = time.time()
    s, j = pide("POST", RUTA, {"message": mensaje, "run": run, **extra}, tok)
    total = time.time() - reloj[0]
    h.join(5)
    return s, j, eventos, total


def parciales(eventos):
    out = []
    for t, r in eventos:
        if r.get("state") == "working" and r.get("reply") and (not out or out[-1][1] != r["reply"]):
            out.append((t, r["reply"]))
    return out


print("El texto llega a medida que se escribe")
s, j, ev, total = pregunta("hola", miniatura="data:image/png;base64,AAAA")
p = parciales(ev)
comprueba(s == 200 and j.get("reply") == TEXTO, f"la respuesta final está entera, con tildes y emoji ({s} {j.get('reply')!r})")
comprueba(recibidas and recibidas[0][1].get("stream") is True, "pide la respuesta a OpenClaw con stream")
comprueba(recibidas and recibidas[0][0].get("Authorization") == "Bearer token-de-prueba" and recibidas[0][0].get("x-openclaw-agent-id") == "cartones-asistente", "manda la clave y el agente")
comprueba(len(p) >= 8, f"llegan muchos trozos mientras escribe ({len(p)})")
comprueba(all(TEXTO.startswith(x.strip()) for _, x in p) and all(len(a[1]) < len(b[1]) for a, b in zip(p, p[1:])), "cada trozo continúa el anterior, sin letras rotas")
comprueba(p and p[0][0] < 1.5 and total > 4, f"el primer trozo llega enseguida ({p[0][0] if p else None} s de {total:.1f} s)")
huecos = [b[0] - a[0] for a, b in zip(p, p[1:])]
comprueba(huecos and max(huecos) < 1.2, f"va fluido: nunca más de 1,2 s parado ({max(huecos) if huecos else None})")
comprueba(ev and ev[-1][1].get("state") == "done" and ev[-1][1].get("reply") == TEXTO, "acaba en «hecho» con el texto completo")
comprueba(ev and all("thumb" not in r and "question" not in r for _, r in ev), "cada aviso lleva solo lo que cambia, no la foto")

print("Con herramientas")
s, j, ev, _ = pregunta("HERRAMIENTA")
comprueba(s == 200 and j.get("reply") == TEXTO and len(recibidas) == 2, f"usa la herramienta y contesta ({s}, {len(recibidas)} vueltas)")
ll = (recibidas[-1][1]["messages"][1].get("tool_calls") or [{}])[0]
comprueba(ll.get("id") == "call_1" and ll.get("function") == {"name": "quien_tiene", "arguments": '{"carta": ""}'}, f"junta los argumentos que llegan partidos ({ll})")
comprueba(any(r.get("steps") for _, r in ev) and any(x.startswith("La **pila**") for _, x in parciales(ev)), "se ven los pasos y luego el texto en directo")
comprueba(any(x.startswith("Voy a") for _, x in parciales(ev)), "también se ve lo que dice antes de usar una herramienta")

print("Errores")
for caso in ("ERROR A MEDIAS", "CORTE A MEDIAS"):
    s, j, ev, _ = pregunta(caso)
    comprueba(s == 502 and ev and ev[-1][1].get("state") == "error" and not ev[-1][1].get("reply"), f"{caso.lower()}: avisa y no deja media respuesta como buena ({s} {ev[-1][1] if ev else None})")
    comprueba(len(recibidas) == 1, f"{caso.lower()}: con texto ya enviado no vuelve a empezar ({len(recibidas)})")
s, j, ev, _ = pregunta("FALLA UNA VEZ")
comprueba(s == 200 and j.get("reply") == TEXTO and len(recibidas) == 2, f"si OpenClaw falla antes de escribir, lo reintenta ({s}, {len(recibidas)})")

srv.shutdown()
print()
if fallos:
    print(f"FALLAN {len(fallos)}:")
    for f in fallos:
        print("  - " + f)
    sys.exit(1)
print("TODO BIEN")
