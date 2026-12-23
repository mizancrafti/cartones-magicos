#!/usr/bin/env python3
"""Prueba de las importaciones en el servidor (tabla `imports` + pb_hooks/importar.js).

Se ejecuta contra un PocketBase de PRUEBAS, nunca contra el de verdad:

    PB=http://127.0.0.1:8090 SU_CORREO=admin@prueba.local SU_CLAVE=... python3 prueba_importar.py

Necesita un superusuario (para preparar los datos y lanzar la tarea sin esperar al minuto)
y crea dos usuarios de prueba verificados. Solo usa cartas inventadas o conocidas, nada de colecciones reales.
"""
import json, os, sys, time, urllib.request, urllib.error

PB = os.environ.get("PB", "http://127.0.0.1:8090").rstrip("/")
SU = (os.environ.get("SU_CORREO", "admin@prueba.local"), os.environ.get("SU_CLAVE", "claveprueba123"))
CLAVE = "clave12345"
fallos = []


def pide(metodo, ruta, cuerpo=None, token=None, base=PB, cab=None):
    h = {"Content-Type": "application/json", **(cab or {})}
    if token:
        h["Authorization"] = token
    r = urllib.request.Request(base + ruta, method=metodo, headers=h,
                               data=json.dumps(cuerpo).encode() if cuerpo is not None else None)
    try:
        with urllib.request.urlopen(r, timeout=180) as x:
            t = x.read()
            return x.status, (json.loads(t) if t else {})
    except urllib.error.HTTPError as e:
        t = e.read()
        try:
            return e.code, json.loads(t)
        except Exception:
            return e.code, {"raw": t.decode(errors="replace")}


def comprueba(cond, texto):
    print(("  ok    " if cond else "  FALLA ") + texto)
    if not cond:
        fallos.append(texto)


def scry(ruta):
    s, j = pide("GET", ruta, base="https://api.scryfall.com", cab={"Accept": "application/json", "User-Agent": "CartonesMagicos/1.0 (pruebas)"})
    time.sleep(0.15)
    return j


# ── Preparación ──
s, j = pide("POST", "/api/collections/_superusers/auth-with-password", {"identity": SU[0], "password": SU[1]})
if s != 200:
    sys.exit(f"No entro como superusuario ({s}): {j}")
su = j["token"]


def usuario(correo):
    s, j = pide("GET", "/api/collections/users/records?filter=" + urllib.request.quote(f"email='{correo}'"), token=su)
    if j.get("items"):
        uid = j["items"][0]["id"]
        pide("PATCH", f"/api/collections/users/records/{uid}", {"verified": True, "password": CLAVE, "passwordConfirm": CLAVE}, token=su)
    else:
        s, j = pide("POST", "/api/collections/users/records", {"email": correo, "password": CLAVE, "passwordConfirm": CLAVE, "verified": True}, token=su)
        uid = j["id"]
    for col in ("copies", "imports", "locations"):
        s, j = pide("GET", f"/api/collections/{col}/records?perPage=500&filter=" + urllib.request.quote(f"owner='{uid}'"), token=su)
        for r in j.get("items", []):
            pide("DELETE", f"/api/collections/{col}/records/{r['id']}", token=su)
    s, j = pide("POST", "/api/collections/users/auth-with-password", {"identity": correo, "password": CLAVE})
    return uid, j["token"]


yo, tok = usuario("importa-servidor@prueba.local")
otro, tok_otro = usuario("otro-servidor@prueba.local")
_, carpeta = pide("POST", "/api/collections/locations/records", {"owner": yo, "kind": "binder", "name": "Carpeta buena"}, token=tok)
_, bulk = pide("POST", "/api/collections/locations/records", {"owner": yo, "kind": "bulk", "name": "Caja de bulk"}, token=tok)
_, ajena = pide("POST", "/api/collections/locations/records", {"owner": otro, "kind": "binder", "name": "Carpeta del otro"}, token=tok_otro)


def procesa():
    s, j = pide("POST", "/api/cm/importaciones/procesar", {}, token=su)
    return s, j


def importacion(iid):
    return pide("GET", f"/api/collections/imports/records/{iid}", token=tok)[1]


def copias():
    s, j = pide("GET", "/api/collections/copies/records?perPage=500", token=tok)
    return j.get("items", [])


print("\n1. Reglas de la tabla")
s, j = pide("POST", "/api/collections/imports/records", {"owner": otro, "kind": "list", "source": "1 Sol Ring", "options": {}}, token=tok)
comprueba(s >= 400, f"no se puede crear una importación a nombre de otro ({s})")
s, j = pide("POST", "/api/collections/imports/records", {"owner": yo, "kind": "list", "source": "1 Sol Ring", "options": {}, "state": "done"}, token=tok)
comprueba(s >= 400, f"no se puede crear una importación ya 'terminada' ({s})")
s, j = pide("POST", "/api/collections/imports/records", {"owner": yo, "kind": "list", "source": "1 Sol Ring", "options": {}}, token=None)
comprueba(s >= 400, f"sin entrar no se puede crear ({s})")

print("\n2. Lista pegada (Moxfield / a mano)")
lista = "\n".join([
    "Commander",
    "1 Sol Ring (CMM) 410 *F*",
    "2x Forest",
    "1 Anillo solar",
    "1 Carta Que No Existe De Ninguna Manera",
    "1 Fable of the Mirror-Breaker / Reflection of Kiki-Jiki",
    "// un comentario",
    "1 Lightning Bolt (ZZZ) 9999",
])
s, imp = pide("POST", "/api/collections/imports/records", {"owner": yo, "kind": "list", "source": lista,
              "options": {"lang": "es", "status": "trade", "location_id": carpeta["id"]}}, token=tok)
comprueba(s == 200 and imp.get("state") == "pending", f"se crea pendiente ({s}, {imp.get('state')})")
s, j = pide("PATCH", f"/api/collections/imports/records/{imp.get('id')}", {"state": "done"}, token=tok)
comprueba(s >= 400, f"el usuario no puede cambiarle el estado ({s})")
s, j = pide("GET", f"/api/collections/imports/records/{imp.get('id')}", token=tok_otro)
comprueba(s == 404, f"otro usuario no la ve ({s})")
t = time.time()
s, j = procesa()
comprueba(s == 200, f"la tarea se lanza ({s}) {j if s != 200 else ''}")
imp = importacion(imp["id"])
print(f"     ({time.time() - t:.1f} s) resultado: {json.dumps(imp.get('result'), ensure_ascii=False)}")
comprueba(imp.get("state") == "done", f"termina ({imp.get('state')})")
res = imp.get("result") or {}
comprueba(res.get("added") == 6, f"añade 6 copias ({res.get('added')})")
comprueba(any("No Existe" in x for x in res.get("not_found", [])), "apunta la carta inventada como no encontrada")
comprueba(res.get("other_edition") == 1, f"Lightning Bolt de una edición que no existe entra como 'otra edición' ({res.get('other_edition')})")
cs = copias()
comprueba(len(cs) == 6, f"hay 6 copias en la colección ({len(cs)})")
comprueba(all(c["lang"] == "es" and c["status"] == "trade" and c["location_id"] == carpeta["id"] for c in cs), "idioma, estado y ubicación elegidos")
sol = [c for c in cs if c["name_en"] == "Sol Ring"]
comprueba(len(sol) == 2, f"Sol Ring dos veces: la de la lista y 'Anillo solar' ({len(sol)})")
comprueba(any(c["finish"] == "foil" for c in sol), "la *F* entra como foil")
comprueba(len({c["oracle_id"] for c in sol}) == 1, "las dos con el mismo oracle_id")
comprueba(sum(1 for c in cs if c["name_en"] == "Forest") == 2, "2x Forest son dos copias")
comprueba(any(c["name_en"].startswith("Fable of the Mirror-Breaker") for c in cs), "carta de dos caras con ' / '")
s, j = procesa()
comprueba(len(copias()) == 6, "volver a lanzar la tarea no duplica nada")

print("\n3. CSV de ManaBox, repartido por precio")
ring = scry("/cards/ltr/246")          # The One Ring: cara
forest = scry("/cards/one/271")         # bosque: barato
bolt = scry("/cards/clu/141")
cab = "Name,Set code,Set name,Collector number,Foil,Rarity,Quantity,ManaBox ID,Scryfall ID,Purchase price,Misprint,Altered,Condition,Language,Purchase price currency,Proxy"
filas = [
    f'"{ring["name"]}",ltr,"x",246,normal,mythic,1,1,{ring["id"]},0,false,false,near_mint,en,EUR,false',
    f'Forest,one,"x",271,normal,common,2,2,{forest["id"]},0,false,false,excellent,es,EUR,false',
    f'"{bolt["name"]}",clu,"x",141,foil,uncommon,1,3,{bolt["id"]},0,false,false,played,en,EUR,true',
    f'Inventada,xxx,"x",1,normal,common,1,4,00000000-0000-0000-0000-000000000000,0,false,false,near_mint,en,EUR,false',
]
s, imp = pide("POST", "/api/collections/imports/records", {"owner": yo, "kind": "manabox", "source": cab + "\n" + "\n".join(filas) + "\n",
              "options": {"status": "private", "mode": "reparto", "location_expensive": carpeta["id"], "location_cheap": bulk["id"]}}, token=tok)
comprueba(s == 200, f"se crea ({s}) {imp if s != 200 else ''}")
procesa()
imp = importacion(imp["id"])
res = imp.get("result") or {}
print(f"     resultado: {json.dumps(res, ensure_ascii=False)}")
comprueba(imp.get("state") == "done", f"termina ({imp.get('state')})")
comprueba(res.get("added") == 3, f"añade 3 copias ({res.get('added')})")
comprueba(res.get("proxies") == 1, f"se salta el proxy ({res.get('proxies')})")
comprueba(res.get("unknown") == 1, f"apunta la que Scryfall no conoce ({res.get('unknown')})")
nuevas = [c for c in copias() if c["status"] == "private"]
anillo = [c for c in nuevas if c["scryfall_id"] == ring["id"]]
bosques = [c for c in nuevas if c["scryfall_id"] == forest["id"]]
comprueba(len(anillo) == 1 and anillo[0]["location_id"] == carpeta["id"] and anillo[0]["condition"] == "near_mint", "The One Ring a la carpeta, near mint")
comprueba(len(bosques) == 2 and all(c["location_id"] == bulk["id"] and c["lang"] == "es" and c["condition"] == "excellent" for c in bosques), "los 2 bosques al bulk, en español, excellent")

print("\n4. Ubicación de otro usuario")
s, imp = pide("POST", "/api/collections/imports/records", {"owner": yo, "kind": "list", "source": "1 Island",
              "options": {"lang": "en", "status": "undecided", "location_id": ajena["id"]}}, token=tok)
procesa()
imp = importacion(imp["id"])
isla = [c for c in copias() if c["name_en"] == "Island"]
comprueba(imp.get("state") == "done" and len(isla) == 1 and not isla[0]["location_id"], "la carta entra, pero sin la ubicación ajena")

print("\n5. Lista sin preguntas: idioma según el nombre, sin sitio y colección personal")
s, imp = pide("POST", "/api/collections/imports/records", {"owner": yo, "kind": "list", "source": "1 Anillo solar\n1 Counterspell",
              "options": {"lang": "auto", "status": "private", "location_id": ""}}, token=tok)
procesa()
imp = importacion(imp["id"])
nuevas = [c for c in copias() if c["status"] == "private" and c["name_en"] in ("Sol Ring", "Counterspell")]
anillo = [c for c in nuevas if c["name_en"] == "Sol Ring"]; contra = [c for c in nuevas if c["name_en"] == "Counterspell"]
comprueba(imp.get("state") == "done" and len(anillo) == 1 and len(contra) == 1, f"entran las dos ({imp.get('state')}, {len(nuevas)})")
comprueba(anillo and anillo[0]["lang"] == "es" and anillo[0]["name_es"] == "Anillo solar", "«Anillo solar», escrita en español: copia en español")
comprueba(contra and contra[0]["lang"] == "en", "«Counterspell», escrita en inglés: copia en inglés")
comprueba(all(not c["location_id"] for c in nuevas), "sin sitio: quedan en «Por ordenar»")

print("\n" + ("TODO BIEN" if not fallos else f"{len(fallos)} FALLOS"))
sys.exit(1 if fallos else 0)
