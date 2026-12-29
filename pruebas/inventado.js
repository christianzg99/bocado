// Temas y copias inventados para las pruebas. Nunca uses aquí los datos de verdad.
const tema = (id = 'prueba-mareas', title = 'Las mareas') => ({
  id, title, area: 'Ciencia', level: 'basico', summary: 'Un tema inventado.', web: false, createdAt: 1, query: 'mareas',
  lessons: [1, 2, 3].map(n => ({
    title: `Lección inventada ${n}`, goal: 'Probar', minutes: 4,
    cards: [
      { title: `Fórmula ${n}`, body: 'Texto de prueba con «comillas» y <b>marcas</b>.', vis: [{ t: 'formula', tex: '\\sigma^2=\\frac{\\sum (x_i-\\mu)^2}{n}' }] },
      { title: 'Campana', body: 'Otro texto.', vis: [{ t: 'plot', x: [-3, 3], items: [{ k: 'fn', f: 'normal(x,0,1)', fill: [-1, 1] }] }] },
      { title: 'Sin imagen', body: 'Aquí no hay imagen.', vis: null }
    ],
    quiz: [
      { lvl: 1, q: '¿Cuál es la buena?', options: ['Buena', 'Mala', 'Regular', 'Peor'], answer: 0, why: 'Porque sí.' },
      { t: 'num', lvl: 2, q: '¿Cuánto es 5 entre 2? Da un decimal.', answer: 2.5, tol: 0.01, unit: '', why: 'La mitad de 5.' },
      { t: 'order', lvl: 3, q: 'Ordena.', items: ['uno', 'dos', 'tres'], why: 'Así se cuenta.' },
      { t: 'fill', lvl: 2, q: 'La ___ sube.', options: ['marea', 'mesa', 'silla'], answer: 0, why: 'Sube.' }
    ],
    src: [{ t: 'Fuente inventada', u: 'https://example.org/' }]
  }))
});
const copia = (cambios = {}) => ({
  app: 'bocado', version: 1, fecha: '2026-01-01',
  temas: [{ ...tema(), progress: { done: [0], answered: 4, correct: 3, at: 1000, review: { '0-0': { box: 0, due: '2020-01-01', miss: true }, '0-1': { box: 1, due: '2099-01-01', miss: false } }, saved: ['0-1'], pos: { 1: { c: 1, ph: 'quiz', r: [true], qs: [0, 1, 2, 3], ms: 60000 } } }, ...cambios }],
  dias: { '2026-01-01': { lessons: 1, minutes: 5, answered: 4, correct: 3 } }
});
module.exports = { tema, copia };
