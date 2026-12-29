---
name: mas-preguntas
description: Añade preguntas nuevas a las lecciones hechas de un tema de Bocado, a la dificultad que se pida. Úsala con /mas-preguntas y el id del tema.
---

# Añadir preguntas a un tema

Te llegan el `id`, la dificultad (suave, media o exigente), las lecciones que ha hecho y, a veces, las preguntas que se le resisten (`lección-pregunta`, contando desde 0).

1. Lee `temas/<id>.json` y `docs/formato-tema.md`.
2. Escribe 2 preguntas nuevas por cada lección indicada, 15 como mucho en total, con al menos tres tipos distintos. Suave: niveles 1 y 2. Media: sobre todo 2. Exigente: casi todas de nivel 3, con casos nuevos que obliguen a razonar.
3. Ataca desde otro ángulo los conceptos de las que se le resisten. No repitas ninguna que ya exista.
4. Mismas reglas que en `nuevo-tema`: la buena no es la más larga, los cálculos se hacen con código y los hechos nuevos se comprueban.
5. **Añádelas al final** del `quiz` de su lección. No muevas, cambies ni quites las que hay: su progreso depende del orden.
6. `node herramientas/revisar.js temas/<id>.json`, commit solo con `temas/` y sube, como en `nuevo-tema`.

No escribas en ningún archivo ni en el commit qué ha fallado ni qué ha hecho: es su progreso y el repositorio es público.
