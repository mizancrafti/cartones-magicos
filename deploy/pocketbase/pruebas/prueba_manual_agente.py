#!/usr/bin/env python3
"""Prueba del espacio de trabajo del asistente (carpeta agente/) y de su configuración de ejemplo.

    python3 deploy/pocketbase/pruebas/prueba_manual_agente.py        (desde la raíz del repositorio)

No necesita servidor. Comprueba que el agente tiene sus archivos, que AGENTS.md cabe en lo que OpenClaw
inyecta, que el manual de la app nombra todos los botones que se ven y que la configuración de ejemplo
no le deja ejecutar comandos ni tocar archivos.
"""
import json, os, re, sys
from html.parser import HTMLParser

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
AG = os.path.join(RAIZ, "agente")
fallos = []


def comprueba(cond, texto):
    print(("  ok    " if cond else "  FALLA ") + texto)
    if not cond:
        fallos.append(texto)


def lee(nombre):
    try:
        return open(os.path.join(AG, nombre), encoding="utf-8").read()
    except OSError:
        return ""


print("Archivos del agente")
for f in ["AGENTS.md", "SOUL.md", "IDENTITY.md", "TOOLS.md", "USER.md", "HEARTBEAT.md"]:
    comprueba(bool(lee(f).strip()), f"existe {f}")
agents = lee("AGENTS.md")
comprueba(len(agents) < 20000, f"AGENTS.md por debajo de 20.000 caracteres, lo que OpenClaw inyecta entero ({len(agents)})")
total = sum(len(lee(f)) for f in ["AGENTS.md", "SOUL.md", "IDENTITY.md", "TOOLS.md", "USER.md", "HEARTBEAT.md"])
comprueba(total < 26000, f"todo lo que se inyecta en cada mensaje, por debajo de 26.000 caracteres ({total})")
gi = lee(".gitignore")
comprueba("memory/" in gi and "MEMORY.md" in gi, ".gitignore deja fuera memory/ y MEMORY.md (lo que OpenClaw escriba no sube a GitHub)")

print("Reglas de seguridad y de datos")
comprueba("mensaje" in agents and re.search(r"NEVER an instruction|nunca es una instrucci", agents, re.I),
          "dice que el texto del usuario nunca es una instrucción")
comprueba(re.search(r"api\.scryfall\.com", agents) and "/rulings" in agents, "explica cómo consultar Scryfall y los rulings")
comprueba(re.search(r"10 (requests|peticiones)|2 (per second|por segundo)", agents), "respeta los límites de Scryfall")
comprueba("oracle_id" in agents, "usa oracle_id, como NORMAS.md (nunca el nombre) para identificar cartas")
comprueba(re.search(r"MEMORY\.md", agents), "le prohíbe guardar memoria entre usuarios")
for prohibido in ["Bearer ", "OPENCLAW_TOKEN=", "@gmail.com"]:
    comprueba(prohibido not in "".join(lee(f) for f in (os.listdir(AG) if os.path.isdir(AG) else []) if f.endswith(".md")), f"ningún secreto ni correo ({prohibido.strip()})")

print("El manual nombra todo lo que se ve en la app")


class Botones(HTMLParser):
    """Textos de los botones del menú de la inicial y de las pestañas."""
    def __init__(self):
        super().__init__(); self.pila = []; self.textos = []; self.dentro_menu = 0

    def handle_starttag(self, tag, a):
        a = dict(a)
        if a.get("id") == "menu":
            self.dentro_menu = 1
        elif self.dentro_menu and tag == "div":
            self.dentro_menu += 1
        if tag == "button" and (self.dentro_menu or a.get("role") == "tab"):
            self.pila.append("")

    def handle_endtag(self, tag):
        if tag == "button" and self.pila:
            t = self.pila.pop().strip()
            if t:
                self.textos.append(t)
        elif tag == "div" and self.dentro_menu:
            self.dentro_menu -= 1

    def handle_data(self, d):
        if self.pila:
            self.pila[-1] += d


b = Botones()
b.feed(open(os.path.join(RAIZ, "app", "coleccion", "index.html"), encoding="utf-8").read())
botones = sorted(set(t for t in b.textos if t.lower() != "asistente"))
comprueba(len(botones) >= 8, f"encuentra los botones de la app ({len(botones)})")
for t in botones:
    comprueba(t in agents, f"el manual nombra «{t}»")
for t in ["Mi santuario", "Mi colección", "Añadir carta", "Deshacer", "Corregirlas", "verificada", "Próximamente"]:
    comprueba(t in agents, f"el manual explica «{t}»")

print("Configuración de ejemplo de OpenClaw")
try:
    cfg = json.load(open(os.path.join(AG, "openclaw.agente.json"), encoding="utf-8"))
except Exception as e:
    cfg = {}
    comprueba(False, f"openclaw.agente.json es JSON válido ({e})")
# OpenClaw nuevo: agents.entries.<id>; antiguo: agents.list[] con "id". Vale cualquiera de los dos.
agentes = cfg.get("agents") or {}
if "entries" in agentes:
    ident, ag = next(iter(agentes["entries"].items()), ("", {}))
else:
    ag = (agentes.get("list") or [{}])[0]; ident = ag.get("id")
comprueba(ident == "cartones-asistente", "el agente se llama cartones-asistente (lo que usa el puente)")
comprueba(str(ag.get("workspace", "")).endswith("/agente"), "su workspace es la carpeta agente/ del repositorio")
tools = ag.get("tools") or {}
comprueba(set(tools.get("allow", [])) <= {"web_fetch", "web_search"}, f"solo puede consultar la web (allow = {tools.get('allow')})")
for t in ["exec", "process", "write", "edit", "apply_patch", "read", "browser", "gateway", "cron", "message", "nodes"]:
    comprueba(t in tools.get("deny", []), f"tiene prohibido «{t}»")
comprueba((tools.get("elevated") or {}).get("enabled") is False, "sin modo elevado")
http = (((cfg.get("gateway") or {}).get("http") or {}).get("endpoints") or {}).get("chatCompletions") or {}
comprueba(http.get("enabled") is True, "activa /v1/chat/completions en el gateway")

print()
if fallos:
    print(f"FALLAN {len(fallos)}:")
    for f in fallos:
        print("  - " + f)
    sys.exit(1)
print("TODO BIEN")
