# Contexto del proyecto: Cartones Mágicos

## Equipo
- **Miguel:** idea y decisiones. No programa: Claude escribe el código.
- **Izan:** servidor, DNS y túnel.
- **Marcos:** app de mazos *Mis mazos* (base de este repositorio). Aporta la parte de mazos y pruebas.

## La idea: dos mitades de la misma app
- **Colección, grupo, intercambios y préstamos** (lo planificado por Miguel).
- **Mazos y revisión de partidas** (*Mis mazos*, de Marcos; hay que adaptarla).

## Para qué
Saber qué cartas tiene cada uno, cuántas, dónde están (mazo, carpeta, caja, bulk) y en qué mazos se usan; facilitar cambios y préstamos dentro del grupo (6-7 personas, Android e iPhone). Formato: Commander. Modelo de facilidad de uso: Hearthstone. Que huela a jugador, no a especulador.

## Decisiones tomadas
- Uso privado del grupo, sin cobrar (normas de Scryfall y política de contenido de fans de Wizards).
- PWA en web (HTML + JS), aprovechando el código de Marcos. Una sola app para Android, iPhone y PC.
- Servidor propio del equipo. Publicada con túnel de Cloudflare en un subdominio de `soroban.sarl` (o el raíz).
- Entrada con Cloudflare Access (correo + código), gratis hasta 50 usuarios.
- Sin conexión: de momento solo consultar; editar requiere conexión.
- El servidor descargará cada día los datos masivos de Scryfall.
- Copias de seguridad también fuera del servidor (por decidir dónde).
- Cerrar cada fase y usarla antes de empezar la siguiente.

## Funciones previstas
- **Colección:** detalle por copia (edición, foil, idioma con banderita); se ve agrupada por nombre. Cada copia tiene **ubicación** (mazo, carpeta, caja/cajón, bulk, con nombres propios) y **estado** (para cambio o venta / colección privada con icono de candado / sin decidir). Vista en cuadrícula o lista. Imágenes en español cuando existan. "Recién añadidas" para lo importado o escaneado.
- **Buscador único** con "Solo las que tengo" y filtros (color, tipo, rareza, edición, ubicación, estado).
- **Ficha de carta** como centro: copias, ubicación, mazos donde está, préstamos, quién del grupo la tiene, precio.
- **Mazos (Commander):** "En uso en (mazo)", aviso si no hay copia libre, proxies, faltantes con quién las tiene, sugerencias para el comandante.
- **Grupo:** nadie ve la colección entera de otro; al buscar se ve quién tiene la carta (las privadas, con candado) y su precio de Cardmarket. Solicitudes de compra o trueque, lista de deseos, coincidencias, saldo en euros entre amigos (la app no mueve dinero).
- **Préstamos:** qué, a quién y cuándo; listas de lo dejado y lo prestado.
- **Partidas:** registro del grupo (jugadores, mazos, ganador, notas como "Sol Ring en turno 1") y la revisión por partida de *Mis mazos*.
- **Importar CSV de ManaBox.** Escáner al final.
- **No tendrá:** gráficas de precios, compraventa con dinero, publicidad ni otros formatos.

## Estilo
Aire de las cartas de los 90 (pergamino, piedra, madera, colores de maná apagados, títulos con serifa tipo Cinzel) con orden de app actual. Modo oscuro de serie y claro de pergamino. Sin logos, reverso oficial ni fuentes de Wizards. Precios discretos.

## Fases
0. **Prueba:** publicar *Mis mazos* tal cual con túnel y Access; probar en iPhone y Android.
1. **Colección:** ubicaciones, estados, banderas, buscador, ficha, importar CSV de ManaBox, cuentas, servidor con datos de Scryfall.
2. **Mazos** (a partir de *Mis mazos*, enlazados a la colección) + grupo básico.
3. **Intercambios + préstamos.**
4. **Partidas + sugerencias.**
5. **Escáner.**

## Pendiente
- Fase 0: limpiar `soroban.sarl`, publicar `app/` y probar (ver `deploy/README.md`).
- Hablar con Marcos: él entiende que la política de fans de Wizards no permite imágenes de cartas; el plan las muestra desde Scryfall. Revisar las condiciones antes de la fase 1.
- Después de la prueba: boceto visual y plan detallado de la fase 1.
