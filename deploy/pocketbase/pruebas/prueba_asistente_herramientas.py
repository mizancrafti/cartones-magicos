#!/usr/bin/env python3
"""Prueba de las herramientas del asistente (pb_hooks/asistente.js): datos de todo el grupo, Scryfall, EDHREC,
Brave, pasos en vivo, foto de una carta y límites del bucle.

No sale a internet: levanta en este equipo un servidor FALSO que hace de OpenClaw, Scryfall, EDHREC y Brave.
PocketBase tiene que arrancar apuntando a él:

    F=http://127.0.0.1:18799
    OPENCLAW_URL=$F OPENCLAW_TOKEN=token-de-prueba ASISTENTE_MAX_POR_MINUTO=60 \\
    CM_SCRYFALL_URL=$F/scryfall CM_EDHREC_URL=$F/edhrec CM_BRAVE_URL=$F/brave BRAVE_API_KEY=brave-de-prueba \\
      pocketbase serve --http=127.0.0.1:8090 --dir=/tmp/pb_prueba --migrationsDir=pb_migrations --hooksDir=pb_hooks

    PB=http://127.0.0.1:8090 SU_CORREO=admin@prueba.local SU_CLAVE=... python3 prueba_asistente_herramientas.py

El OpenClaw falso se maneja con el mensaje: «HERRAMIENTA <nombre> <argumentos JSON>» hace que el agente pida
esa herramienta y, cuando recibe el resultado, contesta «FIN:<resultado>». «BUCLE» pide herramientas sin parar.
"""
import base64, json, os, sys, threading, time, urllib.parse, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PB = os.environ.get("PB", "http://127.0.0.1:8090").rstrip("/")
SU = (os.environ.get("SU_CORREO", "admin@prueba.local"), os.environ.get("SU_CLAVE", "claveprueba123"))
PUERTO = int(os.environ.get("FALSO_PUERTO", "18799"))
CLAVE = "clave12345"
fallos = []

# ── Cartas inventadas para el Scryfall falso (identificadores con forma de UUID) ──
SOL = {"id": "11111111-1111-4111-8111-111111111111", "oracle_id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "name": "Sol Ring",
       "printed_name": "Anillo solar", "lang": "en", "type_line": "Artifact", "mana_cost": "{1}", "cmc": 1, "colors": [],
       "color_identity": [], "oracle_text": "{T}: Add {C}{C}.", "set": "cmm", "set_name": "Commander Masters", "collector_number": "410",
       "legalities": {"commander": "legal"}, "prices": {"eur": "1.50", "eur_foil": "6.00"}, "rarity": "uncommon"}
ATRAXA = {"id": "22222222-2222-4222-8222-222222222222", "oracle_id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "name": "Atraxa, Praetors' Voice",
          "lang": "en", "type_line": "Legendary Creature — Phyrexian Angel Horror", "mana_cost": "{G}{W}{U}{B}", "cmc": 4,
          "colors": ["W", "U", "B", "G"], "color_identity": ["W", "U", "B", "G"], "oracle_text": "Flying, vigilance, deathtouch, lifelink\nAt the beginning of your end step, proliferate.",
          "set": "c16", "set_name": "Commander 2016", "collector_number": "28", "legalities": {"commander": "legal"},
          "prices": {"eur": "12.00", "eur_foil": None}, "rarity": "mythic"}
DORAL = {"id": "33333333-3333-4333-8333-333333333333", "oracle_id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc", "name": "Doubling Season",
         "lang": "en", "type_line": "Enchantment", "mana_cost": "{4}{G}", "cmc": 5, "colors": ["G"], "color_identity": ["G"],
         "oracle_text": "If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.",
         "set": "2xm", "set_name": "Double Masters", "collector_number": "149", "legalities": {"commander": "legal"},
         "prices": {"eur": "40.00", "eur_foil": "70.00"}, "rarity": "mythic"}
CARTAS = [SOL, ATRAXA, DORAL]
REGLAS = {SOL["id"]: [{"published_at": "2024-01-01", "comment": "Sol Ring produce dos manás incoloros."}]}

recibidas = {"openclaw": [], "scryfall": [], "edhrec": [], "brave": []}


def busca(nombre):
    n = nombre.lower().strip()
    for c in CARTAS:
        if n in (c["name"].lower(), c.get("printed_name", "").lower()) or c["name"].lower().startswith(n):
            return c
    return None


class Falso(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def responde(self, estado, obj):
        r = json.dumps(obj).encode()
        self.send_response(estado); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(r))); self.end_headers(); self.wfile.write(r)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = urllib.parse.parse_qs(u.query)
        if u.path.startswith("/scryfall/"):
            recibidas["scryfall"].append((self.path, dict(self.headers)))
            if u.path == "/scryfall/cards/named":
                c = busca(q.get("fuzzy", q.get("exact", [""]))[0])
                return self.responde(200, c) if c else self.responde(404, {"object": "error", "details": "No encontrada"})
            if u.path.endswith("/rulings"):
                cid = u.path.split("/")[3]
                return self.responde(200, {"data": REGLAS.get(cid, [])})
            if u.path == "/scryfall/cards/search":   # como Scryfall: 404 si no hay resultados
                consulta = q.get("q", [""])[0].lower()
                if "oracleid:" in consulta:
                    hay = [c for c in CARTAS if c["oracle_id"] in consulta and c.get("printed_name")]
                elif "c:g" in consulta:
                    hay = [DORAL]
                else:
                    hay = [c for c in CARTAS if c["name"].lower() in consulta or c.get("printed_name", "-").lower() in consulta]
                return self.responde(200, {"total_cards": len(hay), "has_more": False, "data": hay}) if hay else self.responde(404, {"object": "error"})
            return self.responde(404, {"object": "error"})
        if u.path.startswith("/edhrec/pages/commanders/"):
            recibidas["edhrec"].append(self.path)
            if "atraxa-praetors-voice" not in u.path:
                return self.responde(404, {})
            vistas = [{"name": "Doubling Season", "synergy": 0.42, "inclusion": 31000, "num_decks": 31000, "potential_decks": 50000},
                      {"name": "Sol Ring", "synergy": 0.01, "inclusion": 49000, "num_decks": 49000, "potential_decks": 50000}]
            return self.responde(200, {"header": "Atraxa, Praetors' Voice (Commander)", "num_decks_avg": 50000,
                                       "panels": {"taglinks": [{"value": "Superfriends", "count": 9000}, {"value": "+1/+1 Counters", "count": 8000}]},
                                       "container": {"json_dict": {"cardlists": [
                                           {"header": "High Synergy Cards", "tag": "highsynergycards", "cardviews": vistas[:1]},
                                           {"header": "Top Cards", "tag": "topcards", "cardviews": vistas}]}}})
        if u.path.startswith("/brave/res/v1/web/search"):
            recibidas["brave"].append((self.path, dict(self.headers)))
            return self.responde(200, {"web": {"results": [{"title": "Banned and Restricted Announcement", "url": "https://magic.wizards.com/en/news/announcements/bans",
                                                             "description": "Cambios en la lista de baneos.", "age": "3 days ago"}]}})
        self.responde(404, {})

    def do_POST(self):
        cuerpo = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        if self.path == "/scryfall/cards/collection":
            recibidas["scryfall"].append((self.path, cuerpo))
            datos, no = [], []
            for ident in cuerpo.get("identifiers", []):
                c = next((x for x in CARTAS if ident.get("id") == x["id"] or ident.get("oracle_id") == x["oracle_id"]
                          or (ident.get("name") or "").lower() == x["name"].lower()), None)
                (datos.append(c) if c else no.append(ident))
            return self.responde(200, {"data": datos, "not_found": no})
        if self.path == "/v1/chat/completions":
            recibidas["openclaw"].append(cuerpo)
            msgs = cuerpo.get("messages") or []
            primero = msgs[0] if msgs else {}
            contenido = primero.get("content")
            texto = contenido if isinstance(contenido, str) else next((p.get("text", "") for p in (contenido or []) if p.get("type") == "text"), "")
            try:
                mensaje = json.loads(texto).get("mensaje", "")
            except Exception:
                mensaje = ""
            if "LENTO" in mensaje:
                time.sleep(1.0)
            ultimo = msgs[-1] if msgs else {}
            if mensaje == "BUCLE" or (mensaje.startswith("HERRAMIENTA") and ultimo.get("role") == "user"):
                partes = mensaje.split(" ", 2)
                nombre = partes[1] if len(partes) > 1 else "jugadores"
                args = partes[2] if len(partes) > 2 else "{}"
                return self.responde(200, {"choices": [{"finish_reason": "tool_calls", "message": {"role": "assistant", "content": "",
                    "tool_calls": [{"id": f"call_{len(msgs)}", "type": "function", "function": {"name": nombre, "arguments": args}}]}}]})
            if ultimo.get("role") == "tool":
                return self.responde(200, {"choices": [{"finish_reason": "stop", "message": {"role": "assistant", "content": "FIN:" + ultimo.get("content", "")}}]})
            return self.responde(200, {"choices": [{"finish_reason": "stop", "message": {"role": "assistant", "content": "Respuesta normal."}}]})
        self.responde(404, {})


srv = ThreadingHTTPServer((os.environ.get("FALSO_ESCUCHA", "127.0.0.1"), PUERTO), Falso)
threading.Thread(target=srv.serve_forever, daemon=True).start()


def pide(metodo, ruta, cuerpo=None, token=None, timeout=120):
    h = {"Content-Type": "application/json"}
    if token:
        h["Authorization"] = token
    r = urllib.request.Request(PB + ruta, method=metodo, headers=h, data=json.dumps(cuerpo).encode() if cuerpo is not None else None)
    try:
        with urllib.request.urlopen(r, timeout=timeout) as x:
            t = x.read()
            return x.status, (json.loads(t) if t else {})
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
su = j["token"]


def usuario(correo, nombre):
    s, j = pide("GET", "/api/collections/users/records?filter=" + urllib.parse.quote(f"email='{correo}'"), token=su)
    datos = {"verified": True, "password": CLAVE, "passwordConfirm": CLAVE, "display_name": nombre}
    if j.get("items"):
        uid = j["items"][0]["id"]; pide("PATCH", f"/api/collections/users/records/{uid}", datos, token=su)
    else:
        s, j = pide("POST", "/api/collections/users/records", {"email": correo, **datos}, token=su); uid = j["id"]
    s, j = pide("POST", "/api/collections/users/auth-with-password", {"identity": correo, "password": CLAVE})
    return j["token"], uid


tok_ana, id_ana = usuario("ana.herr@prueba.local", "Ana")
tok_carla, id_carla = usuario("carla.herr@prueba.local", "Carla")
for uid in (id_ana, id_carla):     # colecciones limpias en cada pasada
    s, j = pide("GET", "/api/collections/copies/records?perPage=500&filter=" + urllib.parse.quote(f"owner='{uid}'"), token=su)
    for c in j.get("items", []):
        pide("DELETE", f"/api/collections/copies/records/{c['id']}", token=su)


def copia(uid, carta, **extra):
    d = {"owner": uid, "scryfall_id": carta["id"], "oracle_id": carta["oracle_id"], "lang": "en", "finish": "nonfoil",
         "status": "undecided", "name_en": carta["name"], **extra}
    s, j = pide("POST", "/api/collections/copies/records", d, token=su)
    if s != 200:
        sys.exit(f"No puedo crear la copia ({s}): {j}")


copia(id_ana, SOL); copia(id_ana, SOL, finish="foil", status="trade")
copia(id_carla, SOL, status="private"); copia(id_carla, ATRAXA); copia(id_carla, DORAL, finish="foil")
RUTA = "/api/cm/asistente"


def herramienta(nombre, args, token=tok_ana, **cuerpo):
    recibidas["openclaw"].clear()
    s, j = pide("POST", RUTA, {"message": f"HERRAMIENTA {nombre} {json.dumps(args) if not isinstance(args, str) else args}", **cuerpo}, token)
    texto = j.get("reply", "")
    try:
        return s, j, json.loads(texto[4:]) if texto.startswith("FIN:") else None
    except Exception:
        return s, j, texto[4:]


print("El agente recibe las herramientas")
recibidas["openclaw"].clear()
s, j = pide("POST", RUTA, {"message": "hola"}, tok_ana)
comprueba(s == 200 and j.get("reply") == "Respuesta normal." and j.get("run"), f"pregunta sin herramientas (da {s} {j})")
herr = {t["function"]["name"] for t in (recibidas["openclaw"][0].get("tools") or [])} if recibidas["openclaw"] else set()
for n in ["buscar_carta", "reglas_carta", "buscar_cartas", "quien_tiene", "ver_coleccion", "ver_mazos", "jugadores",
          "sinergias_comandante", "buscar_web", "leer_web"]:
    comprueba(n in herr, f"le ofrece la herramienta {n}")
comprueba(recibidas["openclaw"] and recibidas["openclaw"][0].get("tool_choice") == "auto", "tool_choice = auto")

print("Datos de todo el grupo")
s, j, r = herramienta("jugadores", {})
nombres = sorted(x.get("nombre") for x in (r or {}).get("jugadores", []))
comprueba("Ana" in nombres and "Carla" in nombres, f"jugadores: ve a todo el grupo ({nombres})")
comprueba(all("email" not in json.dumps(x) and "@" not in json.dumps(x) for x in (r or {}).get("jugadores", [])), "jugadores: sin correos")
s, j, r = herramienta("quien_tiene", {"carta": "Anillo solar"})
duenos = {x["jugador"]: x for x in (r or {}).get("tienen", [])}
comprueba(r and r.get("carta", {}).get("oracle_id") == SOL["oracle_id"], f"quien_tiene: entiende el nombre en español ({r and r.get('carta')})")
comprueba(duenos.get("Ana", {}).get("copias") == 2 and duenos.get("Carla", {}).get("copias") == 1, f"quien_tiene: Ana 2 y Carla 1 ({duenos})")
comprueba(duenos.get("Carla", {}).get("privadas") == 1 and duenos.get("Ana", {}).get("para_cambio") == 1, "quien_tiene: dice cuáles son privadas y cuáles para cambio")
comprueba(duenos.get("Ana", {}).get("foil") == 1, "quien_tiene: cuenta las foil")
s, j, r = herramienta("ver_coleccion", {"jugador": "Carla"})
comprueba(r and r.get("jugador") == "Carla" and r.get("copias") == 3 and r.get("cartas_distintas") == 3, f"ver_coleccion de otra persona ({r and {k: r.get(k) for k in ('jugador', 'copias', 'cartas_distintas')}})")
comprueba(r and abs(r.get("valor_eur", 0) - (1.5 + 12 + 70)) < 0.01, f"ver_coleccion: valor con precio foil cuando es foil ({r and r.get('valor_eur')})")
comprueba(r and r.get("cartas") and r["cartas"][0]["nombre"] == "Doubling Season", "ver_coleccion: ordena de más cara a más barata")
s, j, r = herramienta("ver_coleccion", {"jugador": "yo", "colores": "G", "tipo": "enchantment"})
comprueba(r and r.get("jugador") == "Ana" and r.get("copias") == 0, f"ver_coleccion: «yo» es quien pregunta y filtra por color y tipo ({r and r.get('copias')})")
s, j, r = herramienta("ver_coleccion", {"jugador": "Carla", "colores": "WUBG"})
comprueba(r and [c["nombre"] for c in r.get("cartas", [])] == ["Doubling Season", "Atraxa, Praetors' Voice", "Sol Ring"] if r else False,
          "ver_coleccion: colores = cabe en esa identidad de color (incoloras incluidas)")
cache = pide("GET", "/api/collections/card_cache/records?perPage=50", token=su)[1].get("items", [])
comprueba(len(cache) >= 3 and all(c.get("type_line") for c in cache), f"guarda los datos de Scryfall en card_cache ({len(cache)})")
antes = len(recibidas["scryfall"])
herramienta("ver_coleccion", {"jugador": "Carla"})
comprueba(len(recibidas["scryfall"]) == antes, "con los datos en card_cache, no vuelve a preguntar a Scryfall (caché de 24 h)")
s, j, r = herramienta("ver_mazos", {})
comprueba(isinstance(r, dict) and "aviso" in r, f"ver_mazos: sin mazos en el servidor, lo dice en vez de fallar ({r})")
s, j, r = herramienta("quien_tiene", {"carta": "Carta que no existe"})
comprueba(isinstance(r, dict) and r.get("error"), f"una carta que no existe da un error que el agente entiende ({r})")

print("Scryfall")
s, j, r = herramienta("buscar_carta", {"nombre": "sol ring"})
comprueba(r and r.get("nombre") == "Sol Ring" and r.get("nombre_es") == "Anillo solar" and r.get("eur") == 1.5, f"buscar_carta: datos y precio ({r and {k: r.get(k) for k in ('nombre', 'nombre_es', 'eur')}})")
comprueba(r and r.get("commander") == "legal" and "{T}" in r.get("texto", ""), "buscar_carta: legalidad en Commander y texto")
comprueba(r and set(x["jugador"] for x in r.get("en_el_grupo", [])) == {"Ana", "Carla"}, "buscar_carta: dice quién del grupo la tiene")
ua = next((h for p, h in recibidas["scryfall"] if isinstance(h, dict) and "User-Agent" in h), {})
comprueba(ua.get("User-Agent", "").startswith("CartonesMagicos"), "manda su propio User-Agent a Scryfall (CLAUDE.md)")
s, j, r = herramienta("reglas_carta", {"carta": "Sol Ring"})
comprueba(r and r.get("rulings") and "incoloros" in r["rulings"][0]["texto"], f"reglas_carta: rulings oficiales ({r})")
s, j, r = herramienta("buscar_cartas", {"consulta": "c:g t:enchantment f:commander"})
comprueba(r and r.get("cartas") and r["cartas"][0]["nombre"] == "Doubling Season", "buscar_cartas: búsqueda con la sintaxis de Scryfall")
comprueba(r and r["cartas"][0].get("en_el_grupo") == ["Carla"], "buscar_cartas: marca quién del grupo tiene cada una")

print("EDHREC, web")
s, j, r = herramienta("sinergias_comandante", {"comandante": "Atraxa"})
comprueba(r and any("atraxa-praetors-voice" in p for p in recibidas["edhrec"]), f"sinergias: busca el nombre en Scryfall y pide la página de EDHREC ({recibidas['edhrec'][-1:] })")
listas = {l["titulo"]: l for l in (r or {}).get("listas", [])}
comprueba("High Synergy Cards" in listas and listas["High Synergy Cards"]["cartas"][0]["nombre"] == "Doubling Season", "sinergias: cartas de más sinergia")
comprueba(listas.get("High Synergy Cards", {}).get("cartas", [{}])[0].get("en_el_grupo") == ["Carla"], "sinergias: marca quién del grupo la tiene (por oracle_id, no por nombre)")
comprueba(r and "Superfriends" in json.dumps(r.get("temas", [])), "sinergias: temas del comandante")
s, j, r = herramienta("buscar_web", {"consulta": "último anuncio de baneos commander"})
comprueba(r and r.get("resultados") and r["resultados"][0]["url"].startswith("https://magic.wizards.com"), f"buscar_web: resultados de Brave ({r})")
h = recibidas["brave"][-1][1] if recibidas["brave"] else {}
comprueba(h.get("X-Subscription-Token") == "brave-de-prueba", "buscar_web: la clave de Brave la pone el servidor")
for url in ["http://127.0.0.1:8090/_/", "https://192.168.1.10/", "https://evil.example.com/", "file:///etc/passwd"]:
    s, j, r = herramienta("leer_web", {"url": url})
    comprueba(isinstance(r, dict) and r.get("error") and "no permitida" in r["error"], f"leer_web rechaza {url}")

print("Errores del agente")
s, j, r = herramienta("quien_tiene", "{roto")
comprueba(s == 200 and isinstance(r, dict) and r.get("error"), f"argumentos rotos: devuelve un error a la herramienta y sigue ({s} {r})")
s, j, r = herramienta("borrar_todo", {})
comprueba(s == 200 and isinstance(r, dict) and "desconocida" in r.get("error", ""), "herramienta desconocida: error y sigue")
recibidas["openclaw"].clear()
s, j = pide("POST", RUTA, {"message": "BUCLE"}, tok_ana)
comprueba(s == 200 and j.get("reply") and len(recibidas["openclaw"]) <= 9, f"un agente en bucle se para solo ({len(recibidas['openclaw'])} vueltas, {s})")
comprueba(recibidas["openclaw"] and recibidas["openclaw"][-1].get("tool_choice") == "none", "en la última vuelta le obliga a contestar sin herramientas")

print("Pasos en vivo (realtime de PocketBase)")
run = "".join(__import__("random").choice("abcdefghijklmnopqrstuvwxyz0123456789") for _ in range(15))
eventos = []


def escucha():
    r = urllib.request.urlopen(urllib.request.Request(PB + "/api/realtime"), timeout=30)
    cliente = None
    evento = None
    for linea in r:
        linea = linea.decode().rstrip("\n")
        if linea.startswith("event:"):
            evento = linea[6:]
        elif linea.startswith("data:"):
            d = json.loads(linea[5:])
            if evento == "PB_CONNECT":
                cliente = d["clientId"]
                pide("POST", "/api/realtime", {"clientId": cliente, "subscriptions": [f"assistant_runs/{run}"]}, tok_ana)
                listo.set()
            else:
                eventos.append(d)
                if (d.get("record") or {}).get("state") in ("done", "error"):
                    return


listo = threading.Event()
t = threading.Thread(target=escucha, daemon=True); t.start()
listo.wait(10)
time.sleep(0.3)
# «LENTO» dentro de los argumentos: el OpenClaw falso tarda 1 s en cada vuelta y da tiempo a ver los pasos
s, j = pide("POST", RUTA, {"message": 'HERRAMIENTA quien_tiene {"carta": "Sol Ring", "nota": "LENTO"}', "run": run}, tok_ana)
s2, j2 = pide("POST", RUTA, {"message": "LENTO HERRAMIENTA", "run": run}, tok_ana)
t.join(10)
comprueba(j.get("run") == run, f"usa el identificador que manda la app ({j.get('run')})")
estados = [(e.get("record") or {}).get("state") for e in eventos]
pasos = [len((e.get("record") or {}).get("steps") or []) for e in eventos]
comprueba("working" in estados and estados[-1:] == ["done"], f"llegan por realtime el «trabajando» y el «hecho» ({estados})")
comprueba(any(p > 0 for p, st in zip(pasos, estados) if st == "working"), f"los pasos llegan mientras trabaja ({list(zip(estados, pasos))})")
comprueba(s2 == 409, f"un mismo run no se puede reutilizar ({s2})")
s, rec = pide("GET", f"/api/collections/assistant_runs/records/{run}", token=tok_ana)
comprueba(s == 200 and rec.get("state") == "done" and rec.get("reply") and rec.get("question"), "el run guarda pregunta, pasos y respuesta")
comprueba(any("Sol Ring" in p.get("texto", "") for p in rec.get("steps", [])), f"los pasos se entienden ({rec.get('steps')})")
s, _ = pide("GET", f"/api/collections/assistant_runs/records/{run}", token=tok_carla)
comprueba(s == 404, f"la conversación de Ana no la ve Carla ({s})")
s, _ = pide("POST", "/api/collections/assistant_runs/records", {"owner": id_ana, "question": "x"}, tok_ana)
comprueba(s in (400, 403), f"los runs solo los crea el servidor ({s})")

print("Foto de una carta")
png = base64.b64encode(bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000" "1f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082")).decode()
recibidas["openclaw"].clear()
s, j = pide("POST", RUTA, {"message": "¿Qué carta es esta?", "imagen": "data:image/png;base64," + png}, tok_ana)
cont = recibidas["openclaw"][0]["messages"][0]["content"] if recibidas["openclaw"] else None
comprueba(s == 200 and isinstance(cont, list) and any(p.get("type") == "image_url" and p["image_url"]["url"].startswith("data:image/png;base64,") for p in cont),
          f"la foto llega a OpenClaw como image_url ({s})")
s, j = pide("POST", RUTA, {"message": "foto", "imagen": "data:text/html;base64,PGgxPg=="}, tok_ana)
comprueba(s == 400 and j.get("error") == "imagen_no_valida", f"algo que no es una imagen se rechaza ({s} {j})")
s, j = pide("POST", RUTA, {"message": "foto", "imagen": "data:image/jpeg;base64," + "A" * 4_000_000}, tok_ana)
comprueba(s in (400, 413) and (j.get("error") in ("imagen_demasiado_grande", None)), f"una foto de más de 2,5 MB se rechaza ({s} {j.get('error')})")

srv.shutdown()
print()
if fallos:
    print(f"FALLAN {len(fallos)}:")
    for f in fallos:
        print("  - " + f)
    sys.exit(1)
print("TODO BIEN")
