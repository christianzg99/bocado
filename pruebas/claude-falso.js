// Hace de Claude Code en las pruebas: mira qué se le pide y contesta con cosas inventadas.
// En la carpeta FALSO: «modo» dice cómo portarse y «registro» guarda cada llamada.
const fs = require('fs'), path = require('path'), D = process.env.FALSO, modo = () => { try { return fs.readFileSync(path.join(D, 'modo'), 'utf8').trim(); } catch { return 'bien'; } };
let e = ''; process.stdin.setEncoding('utf8').on('data', x => e += x).on('end', async () => {
  const a = process.argv.slice(2), arg = k => a[a.indexOf(k) + 1], m = modo();
  const que = /Haz solo el temario/.test(e) ? 'temario' : /Escribe SOLO la lección (\d+)/.test(e) ? 'leccion' + RegExp.$1 : /Repasa este tema/.test(e) ? 'repaso' : /preguntas nuevas para cada una/.test(e) ? 'preguntas' : 'duda';
  const corrige = /El programa ha encontrado/.test(e), repasada = /al repasarla han salido/.test(e);
  fs.appendFileSync(path.join(D, 'registro'), JSON.stringify({ que, corrige, repasada, modelo: arg('--model'), tools: arg('--tools'), carpeta: fs.readdirSync(process.cwd()).length, dentro: process.cwd(), api: Object.keys(process.env).filter(k => /^ANTHROPIC_/i.test(k)), sistema: fs.readFileSync(arg('--system-prompt-file'), 'utf8').length, args: a.filter(x => /^--/.test(x)) }) + '\n');
  const fin = t => { process.stdout.write(JSON.stringify({ type: 'result', is_error: false, result: t, duration_ms: 5, usage: { input_tokens: 10, output_tokens: 20 } })); };
  const mal = t => { process.stdout.write(JSON.stringify({ type: 'result', is_error: true, result: t })); process.exitCode = 1; };
  if (m === 'limite') return mal('You\'ve hit your session limit · resets 3pm'); if (m === 'llave') return mal('Failed to authenticate. OAuth token has expired');
  if (/^para:/.test(m) && que === m.slice(5)) { while (modo() === m) await new Promise(r => setTimeout(r, 50)); }
  const cuerpo = 'Esto es un texto inventado para probar, '.repeat(9).trim();
  const num = (q, answer, calc) => ({ t: 'num', lvl: 2, q, answer, calc, tol: 0.01, unit: '', why: 'Es la cuenta.' });
  const test = (q, answer = 0) => ({ t: 'test', lvl: 1, q, options: ['Uno a', 'Dos b', 'Tres c', 'Cuatro d'], answer, why: 'Porque sí.' });
  const leccion = n => ({ title: 'L' + n, goal: 'Probar', minutes: 5, cards: [1, 2, 3, 4, 5].map(i => ({ title: 'T' + i, body: cuerpo, vis: null })), quiz: [test('¿Primera ' + n + '?'), test('¿Segunda ' + n + '?', 1), test('¿Tercera ' + n + '?', 2), test('¿Cuarta ' + n + '?', 3), num('¿Cuánto es ' + n + ' más 2?', n + 2, n + '+2')], src: [] });
  if (que === 'duda') return fin(m === 'vacio' ? '' : 'Explicación inventada <b>muy</b> clara.');
  if (que === 'temario') return fin(m === 'aviso' ? '{"aviso":"Eso no es un tema."}' : 'Aquí va:\n' + JSON.stringify({ id: 'volcanes', title: 'Los volcanes', area: 'Ciencia', level: 'basico', summary: 'De prueba', web: false, lessons: [1, 2, 3].map(n => ({ title: 'Lección número ' + n, goal: 'Probar', minutes: 5, puntos: ['a'] })) }));
  if (que === 'repaso') return fin(JSON.stringify({ fallos: m === 'repaso' ? [{ leccion: 2, que: 'La segunda está mal' }] : [] }));
  if (que === 'preguntas') { const ls = [...e.matchAll(/"(\d+)":\[\]/g)].map(x => x[1]); return fin(JSON.stringify({ preguntas: Object.fromEntries([...new Set(ls)].map(i => [i, [test('¿Nueva uno ' + i + '?'), num('¿Nueva dos ' + i + '?', 4, '2+2')]])) })); }
  const n = Number(que.slice(7)), l = leccion(n);
  if (n === 2 && (m === 'malo' || (m === 'corrige' && !corrige))) l.quiz[4].answer = 99;
  if (repasada) l.goal = 'Corregida';
  fin(JSON.stringify(l));
});
