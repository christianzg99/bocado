# Formato de un tema

Un archivo `temas/<id>.json`. El `id` es corto, en minúsculas, sin tildes y con guiones (`historia-japon`). Compruébalo con `node herramientas/revisar.js temas/<id>.json`.

```json
{
  "id": "historia-japon",
  "title": "Historia de Japón",
  "query": "lo que escribió él al pedirlo, tal cual",
  "area": "Historia",
  "level": "basico | intermedio | avanzado",
  "summary": "Una frase sobre lo que aprenderá.",
  "web": true,
  "createdAt": 1798576391052,
  "lessons": [{
    "title": "máx. 60 caracteres", "goal": "qué sabrá al terminar", "minutes": 5,
    "cards": [{ "title": "corto", "body": "50 a 80 palabras", "vis": [bloque] }],
    "quiz": [pregunta],
    "src": [{ "t": "Título de la fuente", "u": "https://…" }]
  }]
}
```

- `query` hace que su pedido desaparezca de la app cuando llega el tema: cópialo igual.
- `web: true` si hay fechas, cifras, estudios o hechos que comprobar. Entonces cada lección lleva `src`.
- `createdAt`: milisegundos (`Date.now()`).
- `vis` es `null` si ninguna imagen ayuda de verdad.

## Preguntas

- Tipo test: `{"lvl":1,"q":"","options":["","","",""],"answer":0,"why":""}`. 3 o 4 opciones; `answer` es la posición de la buena, desde 0.
- Completar: igual, con `"t":"fill"` y un hueco `___` en `q`.
- Calcular: `{"t":"num","lvl":2,"q":"","answer":12.5,"tol":0.1,"unit":"%","why":""}`. Número positivo; la pregunta dice la unidad y los decimales; `tol` es el error admitido por redondeo.
- Ordenar: `{"t":"order","lvl":1,"q":"Ordena…","items":["primero","segundo","tercero"],"why":""}`. De 3 a 5, ya en su orden, y solo si es indiscutible.
- `lvl`: 1 recordar, 2 aplicar, 3 razonar con un caso nuevo o descubrir un error.
- Cualquiera puede llevar `vis`, para preguntas de leer una gráfica. La imagen no debe decir la respuesta.

## Imágenes (`vis`)

Una lista de 1 o 2 bloques. Se ven en un móvil, a 340 px de ancho y sobre fondo oscuro: textos muy cortos. Todo bloque admite `cap` (pie). Colores: `ac` lima, `bl` azul, `tl` turquesa, `or` naranja, `rd` rojo, `mu` gris.

- `{"t":"formula","tex":"\\sigma^2=\\frac{\\sum (x_i-\\mu)^2}{n}"}`: LaTeX de KaTeX. Coma decimal: `2{,}5`.
- `{"t":"plot","x":[0,12],"y":[0,0.3],"items":[…],"xt":[0,4,8],"yt":true,"xl":"eje x","yl":"eje y","h":180}`: gráfica con ejes. `y` es opcional; `xt` y `yt` admiten `[[valor,"rótulo"]]` o `false`. Elementos:
  - `{"k":"fn","f":"normal(x,0,1)","c":"ac","fill":[-1,1],"label":"","at":0,"dash":true}`: curva. Funciones: normal(x,m,s) cdf(x,m,s) binom(x,n,p) poisson(x,l) expo(x,l) beta(x,a,b) unif(x,a,b) student(x,v) logistic(x) exp ln log sqrt abs sin cos tan min max pi e
  - `{"k":"bars","f":"binom(x,10,0.5)"}` o `{"k":"bars","d":[[1,4],[2,7]],"hi":[2]}`
  - `{"k":"pts","d":[[1,2]],"r":4}`, `{"k":"line","d":[[0,0],[5,9]],"label":""}`, `{"k":"v","x":3,"label":""}`, `{"k":"h","y":3,"label":""}`, `{"k":"rect","x":[0,2],"y":[0,1],"s":""}`, `{"k":"int","a":2,"b":6,"m":4,"at":1,"label":""}`, `{"k":"arrow","a":[0,1],"b":[4,1],"both":true,"label":""}`, `{"k":"txt","x":1,"y":2,"s":""}`
- `{"t":"bars","d":[["Lun",4],["Mar",7]],"unit":" km","hi":[1],"horiz":false}`: barras por categoría.
- `{"t":"pie","d":[["Agua",71],["Tierra",29]]}`: sectores.
- `{"t":"table","head":["A","B"],"rows":[["1","2"]],"hi":[0]}`: máx. 3 columnas y 5 filas.
- `{"t":"nums","rows":[{"d":[3,5,7],"hi":[1],"note":"Mediana = 5"}]}`: números en fila.
- `{"t":"flow","steps":[["Paso","detalle"]]}`: proceso, máx. 5.
- `{"t":"tree","root":"Pregunta","kids":[{"e":"si…","s":"Opción","kids":["detalle"]}]}`: máx. 3 ramas.
- `{"t":"net","nodes":[["a","Causa",50,15,"or"],["b","Efecto",50,85]],"edges":[["a","b","provoca"]],"h":160}`: cajas con flechas; x, y de 0 a 100.
- `{"t":"venn","a":"A","b":"B","ab":"A∩B","hi":"x"}`: `hi` con a, b y x (intersección).
- `{"t":"time","d":[["1492","qué pasó"]]}`: línea de tiempo, máx. 5.
- `{"t":"cmp","d":[["Uno","rasgo"],["Otro","rasgo"]]}`: dos columnas enfrentadas.
- `{"t":"dots","n":100,"hi":20,"title":"20 de cada 100"}`: personas.
- `{"t":"box","min":2,"q1":5,"med":8,"q3":11,"max":17}`: diagrama de caja.
- `{"t":"row","b":[bloque,bloque]}`: dos gráficas pequeñas, cada una con `title`.
- `{"t":"svg","code":"<svg viewBox='0 0 340 200'>…</svg>"}`: dibujo propio, para lo que no quepa arriba: objetos, mecanismos, mapas esquemáticos. Comillas simples; sin scripts ni imágenes; trazos de 2-3 px en #C6F432, #8FA9FF, #5EE3C1, #FF8A4C y #F2F2F0; letra `sans-serif` de 12 o más, sin pisarse.
