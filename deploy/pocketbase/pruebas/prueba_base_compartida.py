#!/usr/bin/env python3
"""Prueba de dos PocketBase sobre la misma carpeta de datos (apps de pruebas con la base compartida).

Contra dos PocketBase de USAR Y TIRAR que compartan pb_data, nunca contra los de verdad:

    PB=http://127.0.0.1:18090 PB2=http://127.0.0.1:18091 SU_CORREO=... SU_CLAVE=... python3 prueba_base_compartida.py
"""
import json, os, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

A, B = os.environ["PB"].rstrip("/"), os.environ["PB2"].rstrip("/")
SU = (os.environ["SU_CORREO"], os.environ["SU_CLAVE"])
marca = str(int(time.time()))
fallos = []


def pide(base, metodo, ruta, cuerpo=None, token=None):
    h = {"Content-Type": "application/json", **({"Authorization": token} if token else {})}
    r = urllib.request.Request(base + ruta, method=metodo, headers=h, data=json.dumps(cuerpo).encode() if cuerpo is not None else None)
    try:
        with urllib.request.urlopen(r, timeout=180) as x:
            t = x.read()
            return x.status, (json.loads(t) if t else {})
    except urllib.error.HTTPError as e:
        return e.code, {"error": e.read().decode(errors="replace")[:300]}


def comprueba(cond, texto):
    print(("  ok    " if cond else "  FALLA ") + texto)
    if not cond:
        fallos.append(texto)


def cuantas(base, coleccion, filtro):
    s, j = pide(base, "GET", f"/api/collections/{coleccion}/records?perPage=1&filter=" + urllib.request.quote(filtro), token=su)
    return j.get("totalItems", f"error {s}")


s, j = pide(A, "POST", "/api/collections/_superusers/auth-with-password", {"identity": SU[0], "password": SU[1]})
if s != 200:
    sys.exit(f"No entro como superusuario ({s}): {j}")
su = j["token"]

print("Cuentas y datos")
correo, clave = f"u{marca}@prueba.local", "clave12345"
s, u = pide(A, "POST", "/api/collections/users/records", {"email": correo, "password": clave, "passwordConfirm": clave, "verified": True, "name": "Prueba"}, su)
comprueba(s == 200, f"crear usuario en A ({s} {u.get('error', '')})")
s, j = pide(B, "POST", "/api/collections/users/auth-with-password", {"identity": correo, "password": clave})
comprueba(s == 200, f"ese usuario entra por B ({s})")
tok = j.get("token")
s, _ = pide(A, "POST", "/api/collections/users/auth-refresh", token=tok)
comprueba(s == 200, f"la sesión abierta en B vale en A ({s})")

copia = lambda n: {"owner": u["id"], "scryfall_id": "00000000-0000-4000-8000-000000000001", "oracle_id": "00000000-0000-4000-8000-000000000002", "lang": "en", "finish": "nonfoil", "status": "undecided", "name_en": n}
with ThreadPoolExecutor(16) as ex:
    rs = list(ex.map(lambda i: pide(A if i % 2 else B, "POST", "/api/collections/copies/records", copia(f"c{marca}"), su), range(400)))
malas = [r for r in rs if r[0] != 200]
comprueba(not malas, f"400 escrituras a la vez por los dos lados, sin errores ({len(malas)} malas {malas[:1]})")
na, nb = (cuantas(x, "copies", f"name_en='c{marca}'") for x in (A, B))
comprueba(na == nb == 400, f"los dos ven las 400 (A={na} B={nb})")

print("Importaciones: cada una, una sola vez")
N = 12
for i in range(N):
    s, j = pide(A if i % 2 else B, "POST", "/api/collections/imports/records", {"owner": u["id"], "kind": "list", "source": "1 Sol Ring", "options": {"lang": "en"}}, tok)
    if s != 200:
        comprueba(False, f"crear importación ({s} {j})")
fin = time.time() + 120
while time.time() < fin and cuantas(A, "imports", f"owner='{u['id']}' && state!='done' && state!='error'"):
    with ThreadPoolExecutor(2) as ex:
        list(ex.map(lambda x: pide(x, "POST", "/api/cm/importaciones/procesar", {}, su), (A, B)))
hechas, cartas = cuantas(A, "imports", f"owner='{u['id']}' && state='done'"), cuantas(B, "copies", f"owner='{u['id']}' && name_en='Sol Ring'")
comprueba(hechas == N, f"{N} importaciones terminadas ({hechas})")
comprueba(cartas == N, f"{N} cartas creadas, ninguna repetida ({cartas})")

print("Cambios de tablas")
s, c = pide(A, "POST", "/api/collections", {"name": "t" + marca, "type": "base", "fields": [{"name": "x", "type": "text"}]}, su)
time.sleep(3)
s2, _ = pide(B, "POST", f"/api/collections/t{marca}/records", {"x": "1"}, su)
comprueba(s == 200 and s2 == 200, f"una tabla nueva creada en A se puede usar en B ({s} {s2})")

pide(A, "DELETE", f"/api/collections/users/records/{u['id']}", token=su)
if c.get("id"):
    pide(A, "DELETE", "/api/collections/" + c["id"], token=su)
print()
if fallos:
    print(f"FALLAN {len(fallos)}:")
    for f in fallos:
        print("  - " + f)
    sys.exit(1)
print("TODO BIEN")
