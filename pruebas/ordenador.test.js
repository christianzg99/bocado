// El vigilante del ordenador de principio a fin, con un Google, un Claude, un GitHub y una web de mentira. Todo inventado.
const { test, beforeEach, afterEach } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), { spawn, execFileSync } = require('child_process');
const { arrancar, CLAVE, ID } = require('./google-falso'), { tema } = require('./inventado'), Nucleo = require('../app/nucleo'), { huella, RAIZ } = require('../herramientas/comun');
let g, D, web, procesos, env;
const git = (d, ...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const enGit = f => JSON.parse(git(D + '/origen.git', 'show', 'main:temas/' + f + '.json')), archivos = () => git(D + '/origen.git', 'ls-tree', '--name-only', 'main:temas').split('\n');
beforeEach(async () => {
  g = await arrancar(); D = fs.mkdtempSync(path.join(os.tmpdir(), 'bocado-prueba-')); procesos = [];
  const p = path.join(D, 'inicio'); fs.mkdirSync(p + '/temas', { recursive: true }); for (const c of ['app', 'herramientas']) fs.cpSync(path.join(RAIZ, c), path.join(p, c), { recursive: true });
  fs.writeFileSync(p + '/temas/prueba-mareas.json', JSON.stringify({ ...tema(), query: 'mareas' }, null, 1) + '\n');
  git(p, 'init', '-q', '-b', 'main'); git(p, 'config', 'user.name', 'Prueba'); git(p, 'config', 'user.email', 'prueba@ejemplo.test'); git(p, 'config', 'core.autocrlf', 'false'); git(p, 'add', '.'); git(p, 'commit', '-q', '-m', 'inicio');
  git(D, 'clone', '-q', '--bare', p, 'origen.git'); fs.mkdirSync(D + '/privado'); fs.writeFileSync(D + '/privado/clave.txt', CLAVE + '\n'); fs.writeFileSync(D + '/privado/despliegue.json', JSON.stringify({ id: ID })); fs.mkdirSync(D + '/falso');
  web = http.createServer((q, r) => { try { r.end(JSON.stringify(archivos().map(f => enGit(f.slice(0, -5))).map(t => ({ id: t.id, huella: huella(JSON.stringify(Nucleo.contenido(t))) })))); } catch { r.writeHead(500); r.end(); } }); await new Promise(r => web.listen(0, '127.0.0.1', r));
  env = { ...process.env, BOCADO_CASA: D + '/casa', BOCADO_PRIVADO: D + '/privado', BOCADO_GOOGLE: g.origen, BOCADO_WEB: `http://127.0.0.1:${web.address().port}/`, BOCADO_CLAUDE: path.join(__dirname, 'claude-falso.js'), FALSO: D + '/falso', BOCADO_ORIGEN: D + '/origen.git', BOCADO_RITMO: '100', BOCADO_LECCIONES: '3', BOCADO_SIN_FUENTES: '1', BOCADO_A_LA_VEZ: '1', ANTHROPIC_API_KEY: 'no-se-debe-usar' };
  delete env.GIT_DIR;
});
afterEach(async () => { for (const p of procesos) if (p.exitCode === null && !p.signalCode) { p.kill(); await acaba(p); } web.closeAllConnections(); web.close(); g.cerrar(); fs.rmSync(D, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });
const modo = m => fs.writeFileSync(D + '/falso/modo', m), registro = () => { try { return fs.readFileSync(D + '/falso/registro', 'utf8').trim().split('\n').map(l => JSON.parse(l)); } catch { return []; } };
const p = (accion, datos = {}) => JSON.parse(JSON.stringify(g.script.doPost(JSON.stringify({ accion, clave: CLAVE, ...datos }))));
const lanzar = () => { const h = spawn(process.execPath, [path.join(RAIZ, 'ordenador/vigilante.js')], { env, stdio: ['ignore', 'ignore', 'inherit'] }); procesos.push(h); return h; };
const acaba = h => h.exitCode !== null || h.signalCode ? h.exitCode : new Promise(r => h.on('close', r));
const hasta = async (f, ms = 25000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('no llega: ' + f + '\n' + (fs.existsSync(D + '/casa/vigilante.log') ? fs.readFileSync(D + '/casa/vigilante.log', 'utf8') : 'sin registro')); await new Promise(r => setTimeout(r, 40)); } };
const encargar = t => { p('turno'); const r = p('encargar', { trabajo: { id: 'encargo001', ...t } }); assert.equal(r.encendido, true, JSON.stringify(r)); };
const ver = (id = 'encargo001') => p('trabajos').trabajos.find(t => t.id === id), acabado = async id => hasta(() => { const t = ver(id); return t && ['hecho', 'error'].includes(t.estado) && t; });
const VOLCANES = { tipo: 'tema', q: 'volcanes', lv: 'auto' };

test('sin encargos termina solo y no gasta nada de Claude', async () => { assert.equal(await acaba(lanzar()), 0); assert.equal(p('trabajos').encendido, true); assert.equal(registro().length, 0); assert.equal(fs.existsSync(D + '/casa/repo'), false); });
test('un tema: lo escribe por lecciones, corrige lo que falla, lo repasa y sube solo su archivo', async () => {
  modo('corrige'); encargar(VOLCANES); lanzar(); const t = await acabado(); assert.deepEqual([t.estado, t.tema], ['hecho', 'volcanes']);
  const v = enGit('volcanes'), r = registro(); assert.equal(v.query, 'volcanes'); assert.equal(v.lessons.length, 3); assert.equal(JSON.stringify(v).includes('calc'), false); assert.equal(v.lessons[1].quiz[4].answer, 4);
  assert.deepEqual(r.map(x => x.que + (x.corrige ? '*' : '')), ['temario', 'leccion1', 'leccion2', 'leccion2*', 'leccion3', 'repaso']);
  for (const x of r) { assert.deepEqual(x.api, []); assert.equal(x.carpeta, 0); assert.ok(!x.dentro.startsWith(RAIZ)); assert.equal(x.modelo, 'opus'); assert.ok(['', 'WebSearch,WebFetch'].includes(x.tools)); for (const a of ['--safe-mode', '--strict-mcp-config', '--no-session-persistence']) assert.ok(x.args.includes(a)); }
  assert.equal(git(D + '/origen.git', 'diff', '--name-only', 'main~1', 'main'), 'temas/volcanes.json'); assert.deepEqual(fs.readdirSync(D + '/casa/trabajo'), []);
  const log = fs.readFileSync(D + '/casa/vigilante.log', 'utf8'); assert.ok(!log.includes(CLAVE) && !log.includes('no-se-debe-usar')); assert.match(log, /6 respuestas/);
});
test('se apaga a medias: sigue por la lección en la que iba', async () => {
  modo('para:leccion3'); encargar(VOLCANES); const h = lanzar(); await hasta(() => registro().some(x => x.que === 'leccion3')); await hasta(() => ver().paso === 'Lección 3 de 3'); h.kill(); await acaba(h); assert.equal(ver().estado, 'haciendo');
  fs.rmSync(D + '/falso/registro'); modo('bien'); lanzar(); assert.equal((await acabado()).estado, 'hecho'); assert.deepEqual(registro().map(x => x.que).filter(x => x !== 'leccion3'), ['repaso']); assert.equal(archivos().length, 2);
});
test('lo que sale en el repaso se corrige antes de publicar', async () => { modo('repaso'); encargar(VOLCANES); lanzar(); assert.equal((await acabado()).estado, 'hecho'); assert.deepEqual(enGit('volcanes').lessons.map(l => l.goal), ['Probar', 'Corregida', 'Probar']); });
for (const [m, dice] of [['malo', 'no lo he publicado'], ['limite', 'límite de uso'], ['llave', 'setup-token'], ['aviso', 'no es un tema']]) test(`${m}: no publica nada y lo dice`, async () => {
  modo(m); encargar(VOLCANES); lanzar(); const t = await acabado(); assert.equal(t.estado, 'error'); assert.ok(t.txt.includes(dice), t.txt); assert.deepEqual(archivos(), ['prueba-mareas.json']); if (m === 'malo') assert.equal(registro().filter(x => x.que === 'leccion2').length, 3);
  if (m === 'limite') { modo('bien'); p('encargar', { trabajo: { id: 'encargo001', ...VOLCANES } }); lanzar(); assert.equal((await acabado()).estado, 'hecho'); } // volver a intentarlo
});
test('cancelar lo para y no se publica', async () => {
  modo('para:leccion2'); encargar(VOLCANES); const h = lanzar(); await hasta(() => registro().some(x => x.que === 'leccion2')); p('cancelar', { id: 'encargo001' }); g.script.props.set('APP', '0'); assert.equal(await acaba(h), 0); assert.deepEqual(archivos(), ['prueba-mareas.json']); assert.equal(registro().length, 3); assert.deepEqual(fs.readdirSync(D + '/casa/trabajo'), []);
});
test('preguntas nuevas: van al final, lo publicado no se mueve y lo fallado no se escribe', async () => {
  const antes = enGit('prueba-mareas'); encargar({ tipo: 'preguntas', tema: 'prueba-mareas', dif: 'media', lecciones: [0, 2], repaso: ['0-1', '2-3'] }); lanzar(); assert.equal((await acabado()).estado, 'hecho');
  const d = enGit('prueba-mareas'); assert.deepEqual(d.lessons.map((l, i) => l.quiz.length - antes.lessons[i].quiz.length), [2, 0, 2]); d.lessons.forEach((l, i) => assert.deepEqual(l.quiz.slice(0, antes.lessons[i].quiz.length), antes.lessons[i].quiz));
  assert.ok(!git(D + '/origen.git', 'log', '-1', '-p', 'main').includes('0-1')); assert.ok(!fs.readFileSync(D + '/casa/vigilante.log', 'utf8').includes('0-1'));
});
test('una duda se contesta con Sonnet aunque haya un tema a medias, y solo trabaja un vigilante', async () => {
  modo('para:leccion1'); encargar(VOLCANES); lanzar(); await hasta(() => registro().some(x => x.que === 'leccion1')); assert.equal(await acaba(lanzar()), 0);
  encargar({ id: 'duda000001', tipo: 'duda', tema: 'prueba-mareas', clave: '0-1', pregunta: 'No entiendo esto' }); const d = await acabado('duda000001'); assert.match(d.txt, /Explicación inventada/); assert.equal(registro().find(x => x.que === 'duda').modelo, 'sonnet'); assert.equal(registro().find(x => x.que === 'duda').tools, ''); assert.equal(ver().estado, 'haciendo');
  modo('bien'); assert.equal((await acabado()).estado, 'hecho');
});
test('otro publica entre medias: lo suyo se conserva', async () => {
  modo('para:leccion3'); encargar(VOLCANES); lanzar(); await hasta(() => registro().some(x => x.que === 'leccion3'));
  const i = D + '/inicio'; fs.writeFileSync(i + '/nota.md', 'x\n'); git(i, 'add', '.'); git(i, 'commit', '-q', '-m', 'otro'); git(i, 'push', '-q', D + '/origen.git', 'main'); modo('bien'); assert.equal((await acabado()).estado, 'hecho');
  assert.ok(git(D + '/origen.git', 'ls-tree', '--name-only', 'main').includes('nota.md')); assert.ok(archivos().includes('volcanes.json'));
});
test('el publicador no deja mover lo publicado, ni salirse de temas/', () => {
  const guion = `const {abrir}=require(${JSON.stringify(path.join(RAIZ, 'ordenador/publicar.js'))}),fs=require('fs');fs.mkdirSync(process.env.BOCADO_CASA,{recursive:true});const r=abrir(process.env.BOCADO_CASA);r.alDia();const t=r.temas()[0];const prueba=(id,f)=>{try{r.publicar(id,f,'x');return 'publicado'}catch(e){return e.tipo||e.message}};
    console.log(JSON.stringify([prueba('../app/app',()=>t),prueba(t.id,()=>({...t,lessons:t.lessons.slice(1)})),prueba(t.id,()=>({...t,lessons:t.lessons.map(l=>({...l,quiz:[...l.quiz].reverse()}))})),prueba(t.id,()=>{fs.writeFileSync(process.env.BOCADO_CASA+'/repo/app/app.js','x');return {...t,summary:'otro'}})]))`;
  assert.deepEqual(JSON.parse(execFileSync(process.execPath, ['-e', guion], { env, encoding: 'utf8' })), ['mal', 'mal', 'mal', 'mal']); assert.equal(git(D + '/origen.git', 'rev-list', '--count', 'main'), '1');
});
test('las fuentes: solo se visitan webs públicas', async () => {
  const { publica } = require('../ordenador/crear');
  for (const u of ['http://example.org/', 'https://127.0.0.1/', 'https://192.168.1.1/', 'https://[::1]/', 'https://localhost/', 'https://example.org:8443/', 'https://a:b@example.org/', 'file:///C:/x', 'nada', 'https://2130706433/']) assert.equal(await publica(u), false, u);
});
