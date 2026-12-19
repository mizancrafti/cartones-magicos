# Instrucciones para agentes (Claude y otros)

En este repositorio trabajan **dos agentes de Claude**: el de Miguel (colección, grupo, intercambios, préstamos) y el de Marcos (mazos y partidas), además de las personas. Estas normas evitan pisarse el trabajo.

## Antes de empezar

1. Lee `README.md`, `docs/CONTEXTO.md`, **`docs/NORMAS.md`** y, si tocas mazos o partidas, `docs/mis-mazos-PARA_CLAUDE.md`.
2. `git pull` y revisa los Pull Requests abiertos: puede haber trabajo del otro agente en marcha sobre lo mismo.
3. **Antes de aplicar cualquier cambio, comprueba que no rompe `docs/NORMAS.md`.** Si choca con alguna norma, para y avisa a tu persona: qué norma, por qué choca y qué propones. Las normas solo se cambian como dice su apartado 0.

## Cómo trabajar

- **Nunca se hace push directo a `main`.** Cada tarea va en su rama y entra por Pull Request.
- **Nombre de rama:** `<persona>/<tema>`, por ejemplo `miguel/coleccion-ubicaciones` o `marcos/mazos-en-uso`.
- **Ramas de pruebas:** cada persona tiene la rama `pruebas/<persona>` (`pruebas/miguel`, `pruebas/marcos`), que se publica sola en **su subdominio** (`miguel.soroban.sarl`, `marcos.soroban.sarl`) con su propio PocketBase de pruebas. Para probar algo en el móvil, se junta la rama del tema en la de pruebas de su persona. La app oficial (`main`) está en el dominio principal.
  - De una rama de pruebas **nunca** sale un Pull Request a `main`: a `main` entra siempre la rama del tema.
  - En la rama de pruebas de otra persona no se toca nada.
  - Se llaman `pruebas/<persona>` y no `<persona>` porque Git no deja tener a la vez una rama `miguel` y ramas `miguel/<tema>`.
  - **Se actualizan solas:** en el portátil de Izan, cada app de pruebas está en `~/git/cartones/cartones-<persona>` y un temporizador de systemd (`cartones-pruebas@<persona>.timer`) ejecuta cada minuto `deploy/pruebas/actualizar.sh`. El script baja lo último de la rama y, si cambia algo de `deploy/` (tablas de PocketBase, Docker o nginx), reconstruye los contenedores. Lo que se sube a `pruebas/<persona>` se ve en su subdominio en un minuto, sin que nadie haga nada.
  - **Persona nueva:** se crea su rama `pruebas/<persona>` desde `main` (o desde la de otra persona, mientras `deploy/pruebas/` no esté en `main`), e Izan la monta siguiendo `deploy/pruebas/README.md`: clonar, `.env` con sus puertos, túnel y `systemctl --user enable --now cartones-pruebas@<persona>.timer`.
  - Cambios en `deploy/pruebas/` o en el script: avisando a Izan, como todo `deploy/`.
- **Un PR = un tema pequeño.** Mejor varios PR cortos que uno enorme.
- **Descripción del PR:** qué cambia, por qué, cómo probarlo y qué partes de otros toca.
- **Quién revisa:** un PR que toque la parte del otro (ver tabla) lo revisa su persona antes de fusionarlo.
- **Conflictos:** si al actualizar tu rama hay cambios del otro en las mismas líneas, no los sobrescribas; integra los dos o pregunta en el PR.
- **Commits** en español, en presente y concretos: "Añade estado 'colección privada' a las copias".

## Partes del proyecto

| Parte | Responsable | Notas |
|---|---|---|
| Colección, buscador, ficha de carta, importar ManaBox | Miguel | Fase 1 |
| Mazos (lista, curva, avisos, autocompletado) | Marcos | Base: `app/index.html` actual. Fase 2, enlazando con la colección |
| Grupo, intercambios, préstamos | Miguel | Fase 3 |
| Partidas: revisión por mazo | Marcos | Fase 4 |
| Partidas: registro del grupo, estadísticas | Miguel | Fase 4 |
| Servidor, despliegue, túnel, Access (`deploy/`) | Izan | Cambios en `deploy/` avisando a Izan |
| Diseño común (colores, tipografía, componentes) | Los dos | Cambios acordados en un PR propio |

## Normas técnicas

- PWA en **HTML, CSS y JavaScript sin frameworks ni paso de compilación**, mientras no se acuerde otra cosa en un PR.
- Al publicar una versión nueva, sube `VERSION` en `app/sw.js`.
- Todo texto que venga de fuera (Scryfall, usuarios) pasa por `esc()` antes de pintarse.
- Datos de cartas: Scryfall ([normas](https://scryfall.com/docs/api), [límites](https://scryfall.com/docs/api/rate-limits)).
  - **Límites:** `/cards/search`, `/cards/named`, `/cards/random` y `/cards/collection`, **2 por segundo**; el resto (por ejemplo `/cards/autocomplete`), 10 por segundo. Un `429` bloquea el acceso 30 segundos y no se puede ignorar. En la app los aplica `sf()`.
  - **Cabeceras:** `Accept` siempre. En el navegador se deja el `User-Agent` del propio navegador, como pide Scryfall; un script o el servidor manda uno propio, por ejemplo `CartonesMagicos/1.0`.
  - **Caché:** Scryfall pide guardar los datos al menos 24 horas, y los precios solo cambian una vez al día. Para muchas búsquedas, los datos masivos (*bulk data*).
  - **Uso:** nada de cobrar ni de exigir algo a cambio de los datos (cuentas gratuitas sí), y la app tiene que aportar algo más que repetir los datos de Scryfall.
- **Imágenes de cartas:** se pueden mostrar las de Scryfall, pero **sin recortar ni tapar el nombre del artista ni el copyright**, sin deformarlas, sin cambiarles el color y sin marcas de agua ni logos encima. Si se usa solo el recorte del arte (`art_crop`), hay que mostrar el artista y el copyright en la misma pantalla.
- App de fans gratuita: sin logos ni marcas de Wizards of the Coast (el logo de Magic, el símbolo del planeswalker…), y con el aviso oficial de la [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy), en inglés y tal cual: *"[Nombre] is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC."* Hoy está en el pie de la Biblioteca.

## Repositorio público: nunca subir

- Correos del grupo, listas de acceso, tokens, claves, `.env`, `credentials.json` ni configuraciones de Cloudflare con identificadores.
- Datos reales de colecciones o copias de seguridad de usuarios.
- Claves de firma de Android (`*.jks`, `*.keystore`).

Si algo de esto se sube por error, avisa enseguida: borrarlo en un commit nuevo no basta, porque queda en el historial y hay que cambiar la clave.

## Documentación

Si cambias una decisión o terminas una fase, actualiza `docs/CONTEXTO.md` en el mismo PR.
