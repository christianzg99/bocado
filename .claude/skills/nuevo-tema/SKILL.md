---
name: nuevo-tema
description: Crea un tema completo de Bocado (temario, lecciones, preguntas e imágenes) y lo publica. Úsala con /nuevo-tema y el tema, o cuando Christian pida aprender algo en Bocado.
---

# Crear un tema

Te llega un tema y, a veces, un nivel. Hazlo entero sin preguntar, salvo que el tema se pueda entender de dos formas muy distintas.

1. **Mira lo que ya hay.** Lee el título, el nivel y los títulos de las lecciones de cada archivo de `temas/`. No repitas lo que cubren: dalo por sabido y construye encima. Si el nivel es «el que me encaje», pon básico cuando el tema sea nuevo y uno más si continúa otro. Lee `docs/formato-tema.md`.
2. **Temario.** De 6 a 10 lecciones de 4 a 6 minutos, de lo sencillo a lo complejo, sin repetirse entre sí y sin lecciones de repaso.
3. **Comprueba.** Si hay fechas, cifras, nombres, estudios o cualquier hecho, búscalo en internet, prefiere fuentes fiables y guárdalas en `src` de su lección. Lo que no puedas confirmar no se pone. Si no puedes buscar, dilo al final: no lo hagas pasar por comprobado.
4. **Escribe cada lección.** 5 tarjetas con título corto y 50 a 80 palabras, claras y directas, con un ejemplo concreto cuando ayude. Con tus palabras, sin copiar frases de las fuentes.
5. **Imágenes.** La de cada tarjeta es exactamente lo que explica: la gráfica de esa distribución, esa fórmula, ese proceso, esa línea de tiempo, ese mecanismo con sus partes. Usa los números de la tarjeta; si son inventados, dilo en `cap` con «(cifras de ejemplo)». Nada decorativo, sin logotipos, personajes ni retratos. Si ninguna ayuda, `null`.
6. **Preguntas.** 5 por lección: una de nivel 1, dos de nivel 2 y dos de nivel 3, con al menos dos tipos distintos. La opción buena no es la más larga ni la más detallada; los errores son de los que alguien cometería de verdad. No menciones letras ni posiciones: se barajan. Haz cada cálculo con código, no de cabeza.
7. **Guarda** `temas/<id>.json`, con `query` igual a lo que pidió. Hazlo por lecciones, con un script que escriba el JSON, para no pelearte con las barras de LaTeX.
8. **Revisa** con `node herramientas/revisar.js temas/<id>.json` hasta que salga «bien» y sin avisos. Después relee el tema entero buscando errores y contradicciones, también con los otros temas. Si puedes abrir un navegador, mira las imágenes con `node herramientas/servir.js`.
9. **Publica.** El commit solo puede llevar archivos de `temas/`. En la nube, súbelo a la rama de la sesión (`claude/…`): se une y se publica solo. En el ordenador, a `main`.

Al terminar, dile en una o dos frases qué ha quedado (título, lecciones, nivel, si está comprobado) y que le aparecerá al abrir Bocado con internet, en un par de minutos.
