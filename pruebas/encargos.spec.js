// Pedir temas, preguntas y explicaciones al ordenador, desde la app. El ordenador es de mentira: aquí contesta la prueba. Todo inventado.
const { test, expect } = require('@playwright/test'), fs = require('fs'), path = require('path');
const { construir } = require('../herramientas/construir'), { servir } = require('../herramientas/servir'), { huella } = require('../herramientas/comun');
const { arrancar, CLAVE } = require('./google-falso'), { tema, copia } = require('./inventado');
const PUB = path.join(__dirname, 'test-sitio', 'enc-' + process.pid); let s, U, g, abiertos, fallos;
const publicar = L => { fs.rmSync(path.join(PUB, 'temas'), { recursive: true, force: true }); fs.mkdirSync(path.join(PUB, 'temas')); for (const t of L) fs.writeFileSync(path.join(PUB, 'temas', t.id + '.json'), JSON.stringify(t)); fs.writeFileSync(path.join(PUB, 'temas/indice.json'), JSON.stringify(L.map(t => ({ id: t.id, titulo: t.title, huella: huella(t) })))); };
test.beforeEach(async () => { g = await arrancar(); fs.mkdirSync(path.dirname(PUB), { recursive: true }); construir(PUB); g.retocar(PUB); publicar([tema()]); s = await servir(0, PUB); U = `http://localhost:${s.address().port}/`; abiertos = []; fallos = []; });
test.afterEach(async () => { for (const c of abiertos) await c.close(); s.closeAllConnections(); s.close(); g.cerrar(); fs.rmSync(PUB, { recursive: true, force: true }); expect(fallos).toEqual([]); });
const pc = (accion, datos = {}) => JSON.parse(JSON.stringify(g.script.doPost(JSON.stringify({ accion, clave: CLAVE, ...datos }))));
const encender = () => pc('turno'), apagar = () => g.script.props.set('LATIDO', '0'), trabajo = () => pc('turno').trabajos[0];
const red = p => p.evaluate(() => Encargos.mirar());
async function aparato(browser, info, conectado = true) {
  const c = await browser.newContext(info.project.use); abiertos.push(c); const p = await c.newPage(); p.on('pageerror', e => fallos.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) fallos.push(m.text()); });
  await p.goto(U); await expect(p.locator('#lib .item')).toHaveCount(1); if (!conectado) return p;
  await p.locator('[aria-label=Ajustes]').click(); await p.fill('#codigo', g.codigo); await p.click('#codigof [data-act=send]'); await expect(p.locator('#drivet')).toContainText('Todo copiado', { timeout: 10000 }); await p.locator('nav [data-v=home]').click(); return p;
}
const pedir = async (p, q) => { await p.fill('#q', q); await p.click('#newTopic [data-act=send]'); };
const cabe = async p => expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const foto = (p, n, info) => process.env.FOTOS ? p.screenshot({ path: path.join(process.env.FOTOS, `${n}-${info.project.name}.png`) }) : null;

test('encendido: se encarga, se ve cómo va en los dos dispositivos y el tema aparece solo', async ({ browser }, info) => {
  encender(); const a = await aparato(browser, info), b = await aparato(browser, info); await pedir(a, 'Volcanes');
  await expect(a.locator('[data-encargo]')).toContainText('En cola'); await expect(a.getByText('Tema pedido')).toHaveCount(0); const t = trabajo(); expect([t.q, t.tipo]).toEqual(['Volcanes', 'tema']);
  pc('avance', { id: t.id, estado: 'haciendo', paso: 'Lección 3 de 8' }); await red(a); await red(b); for (const p of [a, b]) { await expect(p.locator('[data-encargo]')).toContainText('Lección 3 de 8'); await cabe(p); } await foto(a, 'haciendo', info);
  await a.reload(); await expect(a.locator('[data-encargo]')).toContainText('Lección 3 de 8'); await pedir(a, 'volcanes'); await a.waitForTimeout(300); expect(pc('turno').trabajos).toHaveLength(1);
  publicar([tema(), { ...tema('volcanes', 'Los volcanes'), query: 'Volcanes' }]); pc('avance', { id: t.id, estado: 'hecho', tema: 'volcanes' }); await red(a); await red(b);
  for (const p of [a, b]) { await expect(p.locator('#lib')).toContainText('Los volcanes'); await expect(p.locator('[data-encargo]')).toHaveCount(0); }
});
test('apagado: queda la tarjeta de siempre y, al encenderlo, un botón para hacerlo allí', async ({ browser }, info) => {
  const a = await aparato(browser, info); await pedir(a, 'Volcanes'); await expect(a.getByText('Tema pedido')).toBeVisible(); await expect(a.getByRole('link', { name: 'Abrir Claude Code' })).toBeVisible(); await expect(a.locator('#app')).toContainText('apagado o suspendido'); await expect(a.locator('[data-act=alpc]')).toHaveCount(0); await cabe(a); await foto(a, 'apagado', info);
  encender(); await red(a); await expect(a.locator('[data-act=alpc]')).toBeVisible(); await cabe(a); await foto(a, 'encendido', info); await a.click('[data-act=alpc]'); await expect(a.locator('[data-encargo]')).toBeVisible(); await expect(a.getByText('Tema pedido')).toHaveCount(0);
});
test('se apaga a medias: lo dice y se puede pasar a Claude Code sin tenerlo dos veces', async ({ browser }, info) => {
  encender(); const a = await aparato(browser, info); await pedir(a, 'Volcanes'); await expect(a.locator('[data-encargo]')).toBeVisible(); await expect(a.locator('[data-act=acode]')).toHaveCount(0);
  apagar(); await red(a); await expect(a.locator('[data-encargo]')).toContainText('Seguirá por donde iba'); await cabe(a); await foto(a, 'amedias', info); await a.click('[data-act=acode]');
  await expect(a.getByRole('link', { name: 'Abrir Claude Code' })).toBeVisible(); await expect(a.locator('[data-encargo]')).toHaveCount(0); expect(pc('trabajos').trabajos).toEqual([]);
});
for (const modo of ['perdida', 'sinllegar']) test(`se corta al encargar (${modo}): no se pierde ni se encarga dos veces`, async ({ browser }, info) => {
  encender(); const a = await aparato(browser, info); await a.waitForTimeout(400); g.estado.modo = modo; await pedir(a, 'Volcanes'); await expect(a.locator('.note')).toContainText('No he podido hablar'); await expect(a.getByText('Tema pedido')).toBeVisible();
  if (modo === 'sinllegar') { await red(a); await a.click('[data-act=alpc]'); } else await red(a);
  await expect(a.locator('[data-encargo]')).toHaveCount(1); await expect(a.getByText('Tema pedido')).toHaveCount(0); expect(pc('trabajos').trabajos).toHaveLength(1);
});
test('si sale mal lo explica, y se puede repetir o quitar', async ({ browser }, info) => {
  encender(); const a = await aparato(browser, info); await pedir(a, 'Volcanes'); await expect(a.locator('[data-encargo]')).toBeVisible(); const t = trabajo(); pc('avance', { id: t.id, estado: 'error', txt: 'Has llegado al límite <b>de uso</b>.' }); await red(a);
  await expect(a.locator('[data-encargo]')).toContainText('límite <b>de uso</b>'); await cabe(a); await foto(a, 'mal', info); await a.click('[data-act=reint]'); await expect(a.locator('[data-encargo]')).toContainText('En cola'); await a.click('[data-act=quitaenc]'); await expect(a.locator('[data-encargo]')).toHaveCount(0); expect(pc('trabajos').trabajos).toEqual([]);
});
test('«No lo entiendo»: contesta en la tarjeta y se guarda en la nota', async ({ browser }, info) => {
  encender(); const a = await aparato(browser, info); await a.locator('#lib .item').click(); await a.locator('[data-act=lesson]').first().click(); await a.click('[data-act=help]'); await expect(a.locator('.sheet')).toContainText('Te contesta aquí'); await foto(a, 'duda', info);
  await a.fill('#nota', 'a medio escribir'); await a.click('[data-act=duda][data-k=ejemplo]'); await expect(a.locator('.sheet')).toContainText('lo está pensando'); await expect(a.locator('#nota')).toHaveValue('a medio escribir'); const t = trabajo(); expect(t.clave).toBe('0-0'); expect(t.pregunta).toContain('Fórmula 1');
  pc('avance', { id: t.id, estado: 'hecho', txt: 'Piensa en <i>tres</i> cubos.' }); await expect(a.locator('#explica')).toContainText('<i>tres</i>', { timeout: 8000 }); await foto(a, 'explica', info); await expect(a.locator('#nota')).toHaveValue('a medio escribir');
  await a.click('[data-act=dudanota]'); await expect(a.locator('.sheet')).toHaveCount(0); await expect(a.locator('.mine')).toContainText('tres'); await expect(a.locator('[data-act=help]')).toContainText('Ver explicación');
  apagar(); await red(a); await a.click('[data-act=next]'); await a.click('[data-act=help]'); expect(await a.locator('.sheet a').first().getAttribute('href')).toContain('https://claude.ai/new?q=');
});
test('preguntas nuevas: se piden desde el tema y llegan', async ({ browser }, info) => {
  const a = await aparato(browser, info, false); await a.locator('[aria-label=Ajustes]').click(); const c = copia(); c.temas[0].progress.done = [0, 1, 2]; for (const l of [0, 1, 2]) for (const q of [0, 1, 2, 3]) c.temas[0].progress.review[l + '-' + q] ??= { box: 1, due: '2099-01-01', miss: false }; await a.setInputFiles('#archivo', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(c)) }); await expect(a.locator('.note')).toContainText('Traído');
  encender(); await a.fill('#codigo', g.codigo); await a.click('#codigof [data-act=send]'); await expect(a.locator('#drivet')).toContainText('Todo copiado', { timeout: 10000 }); await a.locator('nav [data-v=home]').click(); await a.locator('#lib .item').click();
  await a.click('[data-act=masp]'); await expect(a.locator('[data-encargo]')).toContainText('Preguntas nuevas'); await cabe(a); await foto(a, 'preguntas', info); const t = trabajo(); expect(t.lecciones).toEqual([0, 1, 2]); expect(t.repaso).toEqual(['0-0']);
  const n = tema(); n.lessons[0].quiz.push({ ...n.lessons[0].quiz[0], q: '¿Otra?' }); publicar([n]); pc('avance', { id: t.id, estado: 'hecho', tema: n.id }); await red(a); await expect(a.locator('.note')).toContainText('Ya tienes preguntas nuevas'); await expect(a.locator('[data-encargo]')).toHaveCount(0);
});
test('sin conectar a Drive, todo va como antes', async ({ browser }, info) => {
  encender(); const a = await aparato(browser, info, false); await pedir(a, 'Volcanes'); await expect(a.getByRole('link', { name: 'Abrir Claude Code' })).toBeVisible(); await a.waitForTimeout(300); expect(g.estado.pedidas).toEqual([]); expect(pc('trabajos').trabajos).toEqual([]);
});
