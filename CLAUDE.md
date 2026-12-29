# Bocado

Nota del proyecto: [[bocado]]

App personal de Christian para aprender de lo que quiera en lecciones de 4 a 6 minutos: tarjetas que se pasan como historias, un quiz, repaso espaciado y retos. Nació como artefacto en el chat de Claude (diciembre de 2026) y aquí es una web instalable que funciona sin internet.

## Para quién es

- Christian, en España: todo en español de España, fechas dd/mm/aaaa.
- Sabe algo de Python, pero de webs nada. Explícale cada cambio en una frase y sin jerga.
- La usa sobre todo en el iPhone, desde la pantalla de inicio. Tema oscuro siempre.

## Lo que ya ha decidido (no lo cambies sin preguntarle)

- Es de uso personal y **no usa sus datos** para elegir ni escribir temas: aprende de lo que quiera, cuando quiera.
- Da un tema y se prepara **el curso entero de golpe**; los temas se acumulan y hay estadísticas propias.
- Tarjetas a pantalla completa como las historias de Instagram, **sin tiempo por pantalla**: tocar a la derecha avanza, a la izquierda vuelve.
- Colores: oscuro y verde lima. Probó un color por tema y no le gustó.
- **Primero el texto y luego la imagen.** La imagen es la gráfica, fórmula o esquema exacto de lo que explica la tarjeta. Nunca iconos ni dibujos genéricos: si ninguna ayuda, la tarjeta va sin imagen.

## Cómo está hecho

HTML, CSS y JavaScript normales, sin instalar nada ni `type="module"`. Solo se publica `sitio/`, que genera `construir.js`.

- `app/`: la app.
  - `app.js`: pantallas y lógica. `render()` pinta lo que diga `S`; los clics van por `data-act` y llegan a `onTap()`.
  - `nucleo.js`: reglas sin pantalla que comparten app, herramientas y pruebas: qué es un tema o una pregunta válida, unir progresos y leer copias. Si cambia una regla, aquí.
  - `almacen.js`: guardado en IndexedDB (`temas`, `progreso`, `dias`, `meta`). El contenido va aparte del progreso.
  - `vis.js`: dibuja las imágenes a partir de datos (`Vis.render`); devuelve '' si algo no se puede dibujar. `katex/` pone las fórmulas.
  - `ideas.js`: banco de ideas de «Sugiéreme» y «Sorpréndeme»; funcionan sin internet. Amplíalo cuando se quede corto.
  - `sw.js`: permite abrirla sin internet. Guarda la app entera; una versión nueva se descarga y espera a que él toque «Actualizar».
- `temas/<id>.json`: un archivo por tema. Formato en `docs/formato-tema.md`.
- `herramientas/`: `revisar.js` (valida temas), `construir.js` (crea `sitio/`, el índice de temas y la versión), `servir.js` (la abre en el ordenador).
- `.github/workflows/publicar.yml`: publica `main` en GitHub Pages. En una rama `claude/**` que **solo** añade o cambia temas válidos, los une a `main` y publica sin preguntar; si trae algo más, no toca nada.
- `privado/`: copias con su progreso. **Nunca entra en Git.**

### Cómo llega un tema al iPhone

1. En la app escribe un tema. Se guarda como pedido, también sin internet.
2. «Abrir Claude Code» abre `claude.ai/code/new` con este repositorio y `/nuevo-tema …` ya escrito.
3. La sesión crea `temas/<id>.json`, lo revisa y sube su rama. GitHub la une y publica.
4. Al abrir la app con internet, `bajarTemas()` compara `temas/indice.json` con lo que hay en el dispositivo y baja lo nuevo.

«No lo entiendo» abre el chat de Claude con la pregunta escrita; no hay claves de API ni se gastan fuera de su suscripción. No añadas ninguna clave a la app: el repositorio es público.

## Datos: lo que no se puede romper

- El progreso solo está en cada dispositivo. No va al repositorio, ni en ejemplos, ni en pruebas, ni en mensajes de commit.
- El progreso señala cada pregunta por su sitio (`lección-pregunta`, desde 0). En un tema ya publicado **no muevas ni quites lecciones o preguntas**: se añade al final. `revisar.js` lo comprueba. No cambies el `id` de un tema.
- `progress.at` es cuándo cambió por última vez; `Nucleo.unirProgreso()` manda lo más reciente y conserva lo que solo está en el otro lado.
- No cambies el formato guardado sin una migración que conserve lo que hay (`Almacen.abrir`, versión de la base) y su prueba.
- Todo texto que venga de un tema o de una copia pasa por `esc()` antes de llegar a la pantalla.
- Al traer una copia se guarda antes cómo estaba todo (`meta.antes`) y se puede deshacer.

## Errores que ya se pagaron

- Copia siempre las listas que vienen de lo guardado antes de cambiarlas (`[...o.r]`). Una lista de solo lectura hizo que «Comprobar» no hiciera nada, y costó tres intentos encontrarlo.
- No uses `<form>`: hay ventanas que bloquean el envío sin avisar. Botones con `data-act="send"`.
- Los toques se resuelven al levantar el dedo (`touchend`), no con el `click`: en el iPhone se perdían. Mientras hay un dedo puesto no se redibuja (`held()`).
- Los errores salen en pantalla (`oops`). No los escondas.
- No des nada por arreglado sin reproducir antes el fallo y ver después que ya no pasa.

## Reglas

- Antes de un cambio grande, enséñale el plan y espera su sí. Un tema pedido no es un cambio grande: hazlo entero.
- Antes de cada commit: `node herramientas/revisar.js` y `cd pruebas && npm test` (usa el Chrome del ordenador y datos inventados; la primera vez, `npm install`). Si solo cambian temas, basta con `revisar.js`. Si añades algo, añade su prueba.
- Prueba cada cambio en 390×844 y 1440×900 antes de decirle que está. Para verla: `node herramientas/servir.js`.
- Commit con el mensaje en español y `git push`.
- No inventes datos suyos: si falta uno, pregúntaselo.

## Lo siguiente

Está en `docs/siguientes-pasos.md`.
