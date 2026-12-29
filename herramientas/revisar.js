// Revisa los temas: node herramientas/revisar.js [temas/uno.json …]. Sin nada, todos. Sale con error si algo falla.
const { fs, path, RAIZ, TEMAS, Nucleo, dibuja, archivos, leerJSON } = require('./comun');
const { execFileSync } = require('child_process');
const lista = process.argv.slice(2).length ? process.argv.slice(2).map(f => path.resolve(f)) : archivos().map(f => path.join(TEMAS, f));
// El progreso señala cada pregunta por su sitio (lección-pregunta): lo publicado no se puede mover ni quitar, solo añadir al final.
function movidas(ruta, t) {
  let antes; try { antes = JSON.parse(execFileSync('git', ['show', (process.env.BASE || 'HEAD') + ':' + path.relative(RAIZ, ruta).split(path.sep).join('/')], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e8 })); } catch { return []; }
  const f = []; if (t.lessons.length < antes.lessons.length) f.push('hay menos lecciones que antes: el progreso guardado se descolocaría');
  antes.lessons.forEach((l, i) => { const n = t.lessons[i]; if (n && n.quiz.length < l.quiz.length) f.push(`lección ${i + 1}: hay menos preguntas que antes; añade al final, no quites`); else if (n) l.quiz.forEach((q, k) => { if ((n.quiz[k].t || 'choice') !== (q.t || 'choice')) f.push(`lección ${i + 1}, pregunta ${k + 1}: ha cambiado de tipo; parece movida de sitio`); }); });
  return f;
}
let mal = 0; const titulos = new Map();
for (const ruta of lista) {
  const nombre = path.basename(ruta); let t, f = [], avisos = [];
  try { t = leerJSON(ruta); } catch (e) { console.log(`MAL  ${nombre}\n     no es un JSON válido: ${e.message}`); mal++; continue; }
  f = Nucleo.fallosTema(t, dibuja);
  if (t.id + '.json' !== nombre) f.push(`el archivo debe llamarse ${t.id}.json`);
  for (const k of ['progress', 'pos', 'saved']) if (k in t) f.push(`sobra «${k}»: el progreso no va en el repositorio`);
  if (!f.length) {
    f.push(...movidas(ruta, t));
    const k = t.title.toLowerCase(); if (titulos.has(k)) f.push('mismo título que ' + titulos.get(k)); titulos.set(k, nombre);
    const test = t.lessons.flatMap(l => l.quiz).filter(q => q.options), largas = test.filter(q => { const n = q.options.map(o => o.length), m = Math.max(...n); return n[q.answer] === m && n.filter(x => x === m).length === 1; }).length;
    if (test.length > 7 && largas / test.length > .35) avisos.push(`la correcta es la opción más larga en ${largas} de ${test.length}: da pistas`);
    const cortas = t.lessons.flatMap(l => l.cards).filter(c => c.body.split(/\s+/).length > 110).length; if (cortas) avisos.push(`${cortas} tarjetas pasan de 110 palabras`);
    if (t.web && !t.lessons.some(l => l.src && l.src.length)) avisos.push('dice que conviene comprobarlo en internet, pero no tiene fuentes');
  }
  const kb = Math.round(fs.statSync(ruta).size / 1024);
  if (f.length) { mal++; console.log(`MAL  ${nombre}\n     ${f.slice(0, 12).join('\n     ')}${f.length > 12 ? `\n     …y ${f.length - 12} más` : ''}`); }
  else console.log(`bien ${nombre} · ${t.title} · ${t.lessons.length} lecciones · ${kb} KB${avisos.map(a => '\n     aviso: ' + a).join('')}`);
}
process.exit(mal ? 1 : 0);
