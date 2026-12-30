// El script de Google, con un Drive de mentira en memoria.
const { test } = require('node:test'), assert = require('node:assert/strict'), { crearScript, CLAVE } = require('./google-falso');
const doc = (n = 1, dias = { '2026-01-01': { lessons: n } }) => JSON.stringify({ formato: 1, progreso: { 'tema-a': { done: [n] } }, dias, envios: {} });
const con = s => (accion, d = {}) => s.doPost(JSON.stringify({ accion, clave: CLAVE, ...d }));
test('sin la clave no hace nada, y no hay acciones de más', () => {
  const s = crearScript();
  for (const clave of [undefined, '', 'X'.repeat(43), 5]) assert.equal(s.doPost(JSON.stringify({ accion: 'leer', clave })).error, 'clave');
  assert.equal(s.doPost('no es json').error, 'peticion'); assert.equal(s.accesos.length, 0);
  for (const a of ['foto', 'constructor', 'borrar']) assert.equal(con(s)(a).error, 'accion');
});
test('guarda solo si nadie ha cambiado nada, y no deja que desaparezca un tema o un día', () => {
  const s = crearScript(), p = con(s); assert.equal(p('leer').datos, null);
  const a = p('guardar', { datos: doc(1), esperado: null }); assert.ok(a.version); assert.equal(p('leer', { tengo: a.version }).igual, true);
  const b = p('guardar', { datos: doc(2), esperado: null }); assert.equal(b.distinto, true); assert.equal(b.datos, doc(1));
  const menos = JSON.stringify({ formato: 1, progreso: {}, dias: {} }); assert.equal(p('guardar', { datos: menos, esperado: a.version }).error, 'faltan'); assert.equal(s.uno('datos.json'), doc(1));
  assert.ok(p('guardar', { datos: menos, esperado: a.version, recuperar: true }).version); assert.ok(s.nombres().some(n => /^antes-de-recuperar/.test(n)));
  for (const malo of ['x', '[]', '{"formato":1,"progreso":[],"dias":{}}', undefined]) assert.equal(p('guardar', { datos: malo }).error, 'datos');
});
test('copias: una por día, las 30 últimas y la última de cada mes; no se lee ningún otro archivo', () => {
  const s = crearScript(), p = con(s); let v = null;
  for (let i = 0; i < 100; i++) { s.hoy.v = new Date(Date.UTC(2026, 0, 1 + i, 10)); v = p('guardar', { datos: doc(i), esperado: v }).version; if (i % 9 === 0) v = p('guardar', { datos: doc(i + 1000), esperado: v }).version; }
  const L = p('copias').copias.map(c => c.nombre); assert.equal(L[0], '2026-04-10'); assert.equal(L[29], '2026-03-12'); assert.deepEqual(L.slice(30), ['2026-02-28', '2026-01-31']);
  const datos = [...s.archivos].find(([, f]) => f.name === 'datos.json')[0]; assert.equal(p('copia', { id: datos }).error, 'copia');
});
