const { test } = require('node:test'), assert = require('node:assert/strict');
const { Nucleo, dibuja } = require('../herramientas/comun'), { tema, copia } = require('./inventado');
test('un tema bueno pasa y uno roto dice por qué', () => {
  assert.deepEqual(Nucleo.fallosTema(tema(), dibuja), []);
  const m = tema(); m.lessons[0].cards[0].vis = [{ t: 'plot', x: [0, 1], items: [{ k: 'fn', f: 'alert(1)' }] }]; m.lessons[1].quiz[0].answer = 9;
  const f = Nucleo.fallosTema(m, dibuja); assert.equal(f.length, 2); assert.match(f[0], /imagen/); assert.match(f[1], /pregunta 1/);
  assert.ok(Nucleo.fallosTema({ ...tema(), id: '../malo' }, dibuja).length); assert.ok(Nucleo.fallosTema(null, dibuja).length);
});
test('las preguntas mal formadas no pasan', () => {
  for (const q of [{ q: 'a', options: ['x', 'x', 'y'], answer: 0 }, { q: 'a', options: ['x', 'y', 'z'] }, { t: 'num', q: 'a', answer: 'hola' }, { t: 'num', q: 'a', answer: null }, { t: 'order', q: 'a', items: ['x', 'y'] }, { options: ['x', 'y', 'z'], answer: 0 }]) assert.equal(Nucleo.pregunta(q, dibuja), null);
});
test('unir progresos no pierde nada y manda lo reciente', () => {
  const a = { done: [0, 1], answered: 8, correct: 6, at: 10, review: { '0-0': { box: 1 }, '1-0': { box: 0 } }, saved: ['0-0'], extra: { '0-0': 'nota' }, pos: { 2: { c: 1 } } };
  const b = { done: [0, 2], answered: 9, correct: 5, at: 20, review: { '0-0': { box: 3 } }, saved: ['2-1'] };
  for (const u of [Nucleo.unirProgreso(a, b), Nucleo.unirProgreso(b, a)]) {
    assert.deepEqual(u.done, [0, 1, 2]); assert.equal(u.review['0-0'].box, 3); assert.equal(u.review['1-0'].box, 0);
    assert.deepEqual([u.answered, u.correct], [9, 5]); assert.deepEqual(u.saved, ['2-1']); assert.equal(u.extra['0-0'], 'nota');
  }
  const p = copia().temas[0].progress; assert.deepEqual(Nucleo.unirProgreso(p, p).done, p.done);
});
test('traer dos veces la misma copia no infla los días', () => {
  const d = copia().dias; assert.deepEqual(Nucleo.unirDias(d, d), d);
});
test('las copias ajenas o rotas se rechazan', () => {
  assert.equal(Nucleo.leerCopia(copia(), dibuja).temas.length, 1); assert.equal(Nucleo.leerCopia(tema(), dibuja).temas.length, 1);
  assert.throws(() => Nucleo.leerCopia({ hola: 1 }, dibuja), /no es de Bocado/); assert.throws(() => Nucleo.leerCopia({ ...copia(), version: 2 }, dibuja), /más nueva/);
  assert.throws(() => Nucleo.leerCopia(copia({ progress: { done: 'x' } }), dibuja), /progreso/);
});
