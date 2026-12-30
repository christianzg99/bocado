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
// ---- el mismo progreso en dos dispositivos
const doc = () => { const c = copia(); return { progreso: { [c.temas[0].id]: c.temas[0].progress }, dias: c.dias }; };
const ID = 'prueba-mareas', D = '2026-01-01';
const cambia = (d, fn) => { const c = structuredClone(d); fn(c.progreso[ID], c); return c; };
test('dos dispositivos sin conexión: no se pierde ningún repaso y las cuentas suman', () => {
  const base = doc();
  const movil = cambia(base, (p, d) => { p.review['0-0'] = { box: 1, due: '2030-01-01', miss: false }; p.answered += 1; p.correct += 1; p.at = 2000; d.dias[D].answered += 1; d.dias[D].lessons += 1; });
  const pc = cambia(base, (p, d) => { p.review['0-1'] = { box: 2, due: '2031-01-01', miss: false }; p.answered += 2; p.at = 3000; p.done = [0, 1]; d.dias[D].answered += 2; d.dias[D].lessons += 1; });
  for (const [a, b] of [[movil, pc], [pc, movil]]) {
    const u = Nucleo.unirTres(base, a, b), p = u.progreso[ID];
    assert.equal(p.review['0-0'].box, 1); assert.equal(p.review['0-1'].box, 2); assert.deepEqual(p.done, [0, 1]);
    assert.deepEqual([p.answered, p.correct, u.dias[D].answered, u.dias[D].lessons], [7, 4, 7, 3]);
  }
  // lo que había antes no servía para esto
  const viejo = Nucleo.unirProgreso(movil.progreso[ID], pc.progreso[ID]); assert.equal(viejo.review['0-0'].box, 0); assert.equal(Nucleo.unirDias(movil.dias, pc.dias)[D].lessons, 2);
});
test('unir a tres: sin cambios míos vale lo de Drive, y si me falta algo no se borra', () => {
  const base = doc(), nuevo = cambia(base, p => { p.saved = []; p.extra = { '0-0': 'hola' }; });
  assert.ok(Nucleo.igual(Nucleo.unirTres(base, base, nuevo), nuevo)); assert.ok(Nucleo.igual(Nucleo.unirTres(base, nuevo, base), nuevo));
  assert.ok(Nucleo.igual(Nucleo.unirTres(base, { progreso: {}, dias: {} }, base), base)); assert.ok(Nucleo.igual(Nucleo.unirTres(null, { progreso: {}, dias: {} }, base), base));
  const vacio = cambia(base, p => { p.review = {}; p.done = []; p.answered = 0; p.correct = 0; p.at = 9999; });
  const u = Nucleo.unirTres(base, vacio, base).progreso[ID]; assert.deepEqual(u.review, base.progreso[ID].review); assert.deepEqual([u.done, u.answered, u.correct], [[0], 4, 3]);
});
test('al volver a una copia antigua, lo quitado no reaparece desde otro dispositivo, pero lo nuevo sí', () => {
  const base = cambia(doc(), p => { p.done = [0, 1]; }), copiaVieja = doc();
  assert.ok(Nucleo.igual(Nucleo.unirTres(base, base, copiaVieja), copiaVieja));
  assert.deepEqual(Nucleo.unirTres(base, cambia(base, p => { p.done = [0, 1, 2]; }), copiaVieja).progreso[ID].done, [0, 2]);
});
test('lo que llega de Drive se revisa', () => {
  const j = { formato: 1, envios: {}, ...doc() }; assert.equal(Nucleo.revisarNube(j), '');
  assert.equal(Nucleo.revisarNube({ ...j, formato: 2 }), 'nuevo');
  for (const m of [null, [], {}, { ...j, dias: { hoy: {} } }, { ...j, dias: { [D]: { minutes: '<b>' } } }, { ...j, progreso: { '../x': {} } }, cambia(j, p => { p.saved = 'x'; }), cambia(j, p => { p.extra = { '0-0': 3 }; }), cambia(j, p => { p.pos = { 0: { qs: 'x' } }; }), cambia(j, p => { p.correct = 99; })]) assert.equal(Nucleo.revisarNube(m), 'roto');
});
test('repaso de hoy: con mucho acumulado salen todas por turnos y nunca las de ayer', () => {
  const dia = n => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10), toca = Array.from({ length: 63 }, (_, i) => ({ id: 'tema|' + i + '-0', due: dia(0), miss: i % 4 === 0 }));
  let r = null, vistas = new Set(), ayer = [];
  for (let n = 1; n <= 40; n++) { // no contesta ninguna, y cada día llegan 2 más
    toca.push({ id: 'otro|' + n + '-0', due: dia(n), miss: true }, { id: 'otro|' + n + '-1', due: dia(n), miss: false });
    r = Nucleo.repasoDeHoy(toca, r, dia(n), 0); assert.equal(new Set(r.ids).size, 5); assert.ok(!r.ids.some(x => ayer.includes(x))); assert.deepEqual(Nucleo.repasoDeHoy(toca, r, dia(n), 0), r); r.ids.forEach(x => vistas.add(x)); ayer = r.ids;
  }
  assert.ok(toca.slice(0, 63).every(x => vistas.has(x.id)));
  const quedan = toca.filter(x => x.id !== r.ids[0]), s = Nucleo.repasoDeHoy(quedan, r, dia(40), 1); assert.deepEqual(s.ids, r.ids.slice(1)); assert.deepEqual(Nucleo.repasoDeHoy(quedan, r, dia(40), 5).ids, []); // contestada una, no entra otra
  assert.equal(Nucleo.repasoDeHoy(toca.slice(0, 3), Nucleo.repasoDeHoy(toca.slice(0, 3), null, dia(1), 0), dia(2), 0).ids.length, 3); // si hay pocas, se repiten
});
