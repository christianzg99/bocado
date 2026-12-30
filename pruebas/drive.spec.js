// El mismo progreso en varios dispositivos, con el script de verdad y un Drive de mentira. Datos inventados.
const { test, expect } = require('@playwright/test'), fs = require('fs'), path = require('path');
const { construir } = require('../herramientas/construir'), { servir } = require('../herramientas/servir'), { huella } = require('../herramientas/comun'), Nucleo = require('../app/nucleo');
const { arrancar } = require('./google-falso'), { tema, copia } = require('./inventado');
const PUB = path.join(__dirname, 'test-sitio', 'drive-' + process.pid), ID = 'prueba-mareas'; let s, U, g, abiertos, fallos;
test.beforeEach(async () => {
  g = await arrancar(); fs.mkdirSync(path.dirname(PUB), { recursive: true }); construir(PUB); g.retocar(PUB);
  fs.rmSync(path.join(PUB, 'temas'), { recursive: true, force: true }); fs.mkdirSync(path.join(PUB, 'temas')); const t = tema(); fs.writeFileSync(path.join(PUB, 'temas', ID + '.json'), JSON.stringify(t)); fs.writeFileSync(path.join(PUB, 'temas/indice.json'), JSON.stringify([{ id: ID, titulo: t.title, huella: huella(t) }]));
  s = await servir(0, PUB); U = `http://localhost:${s.address().port}/`; abiertos = []; fallos = [];
});
test.afterEach(async () => { for (const c of abiertos) await c.close(); s.closeAllConnections(); s.close(); g.cerrar(); fs.rmSync(PUB, { recursive: true, force: true }); expect(fallos).toEqual([]); expect(g.estado.previas).toBe(0); });
const mirar = p => { p.on('pageerror', e => fallos.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) fallos.push(m.text()); }); return p; };
async function aparato(browser, info) { const c = await browser.newContext(info.project.use); abiertos.push(c); const p = mirar(await c.newPage()); await p.goto(U); await expect(p.locator('#lib .item')).toHaveCount(1); return p; }
const ir = (p, v) => p.evaluate(v => { const b = document.createElement('button'); b.dataset.act = 'go'; b.dataset.v = v; document.body.append(b); b.click(); b.remove(); }, v);
const conectar = async (p, codigo = g.codigo) => { await ir(p, 'settings'); await p.fill('#codigo', codigo); await p.click('#codigof [data-act=send]'); };
const copiado = async p => { await ir(p, 'settings'); await expect(p.locator('#drivet')).toContainText('Todo copiado', { timeout: 10000 }); };
const red = p => p.evaluate(() => dispatchEvent(new Event('online')));
const leer = p => p.evaluate(() => Almacen.leer().then(g => ({ progreso: g.progreso, dias: g.dias, sincro: g.meta.sincro })));
const igualQueDrive = async p => { const l = await leer(p), d = g.script.datos(); return !!d && Nucleo.igual({ progreso: l.progreso, dias: l.dias }, { progreso: d.progreso, dias: d.dias }); };
const traer = async p => { await ir(p, 'settings'); await p.setInputFiles('#archivo', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(copia())) }); await expect(p.locator('.note')).toContainText('Traído'); };
async function leccion(p, n) { // hace la lección n (desde 1) con todo bien; sigue si estaba a medias
  await p.bringToFront(); await ir(p, 'home'); await p.locator('#lib .item').click(); await p.locator('li [data-act=lesson]').nth(n - 1).click(); await expect(p.locator('.stage')).toBeVisible();
  while (await p.locator('[data-act=next]').count()) await p.click('[data-act=next]');
  while (!await p.locator('h1', { hasText: '4 de 4' }).count()) {
    if (await p.locator('.numf').count()) { await p.fill('.numf input', '2,5'); await p.click('.numf .btn'); }
    else if (await p.locator('[data-act=ord]').count()) { for (const t of ['uno', 'dos', 'tres']) await p.locator('[data-act=ord]', { hasText: t }).click(); await p.click('[data-act=ordok]'); }
    else await p.locator('[data-act=pick]').filter({ hasText: /Buena|marea/ }).click();
    await p.click('[data-act=qnext]');
  }
  await expect(p.locator('h1')).toContainText('4 de 4');
}
const suma = d => Object.values(d.dias).reduce((a, x) => a + x.lessons, 0);

test('una lección en un dispositivo aparece en el otro, y al revés', async ({ browser }, info) => {
  const a = await aparato(browser, info), b = await aparato(browser, info); await conectar(a); await copiado(a); await conectar(b); await copiado(b);
  await leccion(a, 1); await copiado(a); await red(b); await expect.poll(() => igualQueDrive(b)).toBe(true); expect((await leer(b)).progreso[ID].done).toEqual([0]);
  await ir(b, 'home'); await expect(b.locator('#lib')).toContainText('33 %'); await leccion(b, 2); await copiado(b); await red(a); await expect.poll(async () => ((await leer(a)).progreso[ID] || {}).done).toEqual([0, 1]);
  expect(g.script.datos().progreso[ID]).toMatchObject({ answered: 8, correct: 8 }); expect(suma(g.script.datos())).toBe(2); expect(g.script.nombres().filter(n => /^\d/.test(n))).toHaveLength(1);
  expect(JSON.stringify(g.script.datos())).not.toContain('KKKK');
});
test('los dos sin conexión el mismo día: no se pierde nada y las cuentas suman', async ({ browser }, info) => {
  const a = await aparato(browser, info), b = await aparato(browser, info); await traer(a); await conectar(a); await copiado(a); await conectar(b); await copiado(b); await expect.poll(() => igualQueDrive(b)).toBe(true);
  g.estado.modo = 'corte'; await Promise.all([leccion(a, 2), leccion(b, 3)]); await ir(a, 'settings'); await expect(a.locator('#drivet')).toContainText('Sin conexión', { timeout: 10000 });
  await ir(a, 'review'); g.estado.modo = 'bien'; await Promise.all([red(a), red(b)]); // a la vez
  for (const p of [a, b, a, b]) { await red(p); await p.waitForTimeout(250); await copiado(p); }
  await expect.poll(async () => await igualQueDrive(a) && await igualQueDrive(b)).toBe(true);
  const d = g.script.datos(), p = d.progreso[ID]; expect(p.done).toEqual([0, 1, 2]); expect([p.answered, p.correct]).toEqual([12, 11]); expect(suma(d)).toBe(3); expect(Object.keys(p.review).sort()).toEqual(['0-0', '0-1', ...[1, 2].flatMap(l => [0, 1, 2, 3].map(q => `${l}-${q}`))]);
});
for (const modo of ['perdida', 'sinllegar']) test(`se corta la conexión (${modo}): no se cuenta dos veces`, async ({ browser }, info) => {
  const a = await aparato(browser, info), b = await aparato(browser, info); await conectar(a); await copiado(a); await conectar(b); await copiado(b);
  g.estado.modo = modo; await leccion(a, 1); await expect.poll(() => g.estado.modo, { timeout: 10000 }).toBe('bien'); await ir(a, 'settings'); await expect(a.locator('#drivet')).toContainText('Sin conexión', { timeout: 10000 });
  if (modo === 'perdida') { await leccion(b, 2); await copiado(b); } // y entre medias el otro sigue
  await a.reload(); await copiado(a); await expect.poll(() => igualQueDrive(a)).toBe(true);
  expect(g.script.datos().progreso[ID].answered).toBe(modo === 'perdida' ? 8 : 4); expect(suma(g.script.datos())).toBe(modo === 'perdida' ? 2 : 1);
});
test('clave mala, Drive dañado y versión más nueva: avisa y no toca nada', async ({ browser }, info) => {
  const a = await aparato(browser, info); await conectar(a, 'hola'); await expect(a.locator('.note')).toContainText('no es de Bocado'); await expect(a.locator('#codigo')).toHaveValue('');
  await conectar(a, g.codigo.slice(0, -1) + 'X'); await expect(a.locator('.note')).toContainText('clave'); await expect(a.locator('#codigo')).toHaveValue('');
  await traer(a); await conectar(a); await copiado(a); const antes = await leer(a), f = [...g.script.archivos.values()].find(x => x.name === 'datos.json');
  for (const [texto, dice] of [['{"formato":1,"progreso":{"x', 'dañado'], [JSON.stringify({ formato: 2, progreso: {}, dias: {} }), 'más nueva']]) {
    f.texto = texto; await a.click('[data-act=copiarya]'); await expect(a.locator('#drivet')).toContainText(dice); await ir(a, 'home'); await expect(a.locator('[role=alert]')).toContainText('no se está copiando'); await ir(a, 'settings');
    expect(f.texto).toBe(texto); expect((await leer(a)).progreso).toEqual(antes.progreso);
  }
  await a.click('[data-act=askdel]'); await a.click('[data-act=descon]'); await expect(a.locator('#codigo')).toBeVisible(); expect((await leer(a)).progreso).toEqual(antes.progreso); expect(await a.evaluate(() => Almacen.leer().then(g => g.meta.drive))).toBe(null);
});
test('volver a la copia de otro día en todos los dispositivos, y deshacerlo', async ({ browser }, info) => {
  g.script.hoy.v = new Date('2026-03-01T10:00:00Z'); const a = await aparato(browser, info), b = await aparato(browser, info); await traer(a); await conectar(a); await copiado(a); await conectar(b); await copiado(b);
  g.script.hoy.v = new Date('2026-03-02T10:00:00Z'); await leccion(a, 2); await copiado(a); await red(b); await expect.poll(async () => (await leer(b)).progreso[ID].done).toEqual([0, 1]);
  await a.click('[data-act=vercopias]'); await a.getByRole('button', { name: '01/03/2026', exact: true }).click(); await expect(a.locator('#drive')).toContainText('Tiene 1 lección hecha'); await a.click('[data-act=volversi]'); await expect(a.locator('.note')).toContainText('Todo está como en la copia');
  await expect.poll(() => g.script.datos().progreso[ID].done).toEqual([0]); await copiado(a); await red(b); await expect.poll(async () => (await leer(b)).progreso[ID].done).toEqual([0]);
  await b.waitForTimeout(1500); expect(g.script.datos().progreso[ID].done).toEqual([0]); expect(g.script.nombres().filter(n => /^antes-de-recuperar/.test(n))).toHaveLength(1);
  await a.click('[data-act=deshacer]'); await expect.poll(() => g.script.datos().progreso[ID].done).toEqual([0, 1]); await copiado(a); await red(b); await expect.poll(async () => (await leer(b)).progreso[ID].done).toEqual([0, 1]); expect(g.script.datos().progreso[ID].answered).toBe(8);
});
test('si llega algo a mitad de una lección, la lección sigue igual y no se pierde nada', async ({ browser }, info) => {
  const a = await aparato(browser, info), b = await aparato(browser, info); await conectar(a); await copiado(a); await conectar(b); await copiado(b);
  await ir(b, 'home'); await b.locator('#lib .item').click(); await b.locator('li [data-act=lesson]').nth(1).click(); await b.click('[data-act=next]'); await expect(b.locator('h1')).toContainText('Campana');
  await leccion(a, 1); await copiado(a); await red(b); await expect.poll(async () => ((await leer(b)).progreso[ID] || {}).done).toEqual([0]); await expect(b.locator('h1')).toContainText('Campana');
  await b.click('[data-act=star]'); await b.locator('[aria-label="Cerrar lección"]').click(); await expect(b.locator('#app')).toContainText('a medias'); await copiado(b); await expect.poll(() => igualQueDrive(b)).toBe(true);
  expect(g.script.datos().progreso[ID]).toMatchObject({ done: [0], saved: ['1-1'], answered: 4 });
});
test('dos ventanas del mismo dispositivo no se pisan', async ({ browser }, info) => {
  const a = await aparato(browser, info), b = mirar(await a.context().newPage()); await b.goto(U); await expect(b.locator('#lib .item')).toHaveCount(1); await conectar(a); await copiado(a); await b.reload();
  await ir(b, 'home'); await b.locator('#lib .item').click(); await b.locator('li [data-act=lesson]').nth(1).click(); await leccion(a, 1); await b.bringToFront(); await b.click('[data-act=star]'); await b.locator('[aria-label="Cerrar lección"]').click();
  await copiado(a); await copiado(b); await expect.poll(() => igualQueDrive(a), { timeout: 10000 }).toBe(true); expect(g.script.datos().progreso[ID]).toMatchObject({ done: [0], saved: ['1-0'], answered: 4 }); expect(suma(g.script.datos())).toBe(1);
});
test('sin conectar no se llama a Google, y Ajustes cabe en la pantalla', async ({ browser }, info) => {
  const a = await aparato(browser, info); await leccion(a, 1); await ir(a, 'settings'); await a.waitForTimeout(1500); expect(g.estado.pedidas).toEqual([]);
  const cabe = () => a.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth); expect(await cabe()).toBe(true); await a.screenshot({ path: info.outputPath('sin.png'), fullPage: true });
  await conectar(a); await copiado(a); await a.click('[data-act=vercopias]'); await expect(a.locator('[data-act=vercopia]')).toHaveCount(1); expect(await cabe()).toBe(true); await a.screenshot({ path: info.outputPath('con.png'), fullPage: true });
});
test('el tope de repaso vale para los dos: lo hecho en uno cuenta en el otro', async ({ browser }, info) => {
  const a = await aparato(browser, info), b = await aparato(browser, info), c = copia(); c.temas[0].progress.done = [0, 1, 2]; for (const l of [0, 1, 2]) for (const q of [0, 1, 2, 3]) c.temas[0].progress.review[l + '-' + q] = { box: 0, due: '2026-03-01', miss: false };
  await ir(a, 'settings'); await a.setInputFiles('#archivo', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(c)) }); await expect(a.locator('.note')).toContainText('Traído'); await conectar(a); await copiado(a); await conectar(b); await copiado(b);
  await ir(b, 'home'); await expect(b.locator('#app')).toContainText('Tienes 5 preguntas'); await a.bringToFront(); await ir(a, 'review'); await a.click('[data-act=review]');
  for (let i = 0; i < 5; i++) { if (await a.locator('.numf').count()) { await a.fill('.numf input', '2,5'); await a.click('.numf .btn'); } else if (await a.locator('[data-act=ord]').count()) { for (const t of ['uno', 'dos', 'tres']) await a.locator('[data-act=ord]', { hasText: t }).click(); await a.click('[data-act=ordok]'); } else await a.locator('[data-act=pick]').first().click(); await a.click('[data-act=rvnext]'); }
  await copiado(a); await red(b); await expect(b.locator('#app')).not.toContainText('para repasar hoy', { timeout: 10000 }); await ir(b, 'review'); await expect(b.locator('#app')).toContainText('Repaso de hoy hecho');
  if (process.env.FOTOS) { await b.screenshot({ path: path.join(process.env.FOTOS, `rep-${info.project.name}.png`) }); }
});
