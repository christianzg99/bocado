const { test, expect } = require('@playwright/test'), fs = require('fs'), path = require('path');
const { construir } = require('../herramientas/construir'), { servir } = require('../herramientas/servir'), { tema, copia } = require('./inventado');
const { huella } = require('../herramientas/comun');
let s, URL_;
const PUB = path.join(__dirname, 'test-sitio', 'app-' + process.pid);
const publicar = L => { // solo temas inventados
  fs.rmSync(path.join(PUB, 'temas'), { recursive: true, force: true }); fs.mkdirSync(path.join(PUB, 'temas'));
  for (const t of L) fs.writeFileSync(path.join(PUB, 'temas', t.id + '.json'), JSON.stringify(t));
  fs.writeFileSync(path.join(PUB, 'temas/indice.json'), JSON.stringify(L.map(t => ({ id: t.id, titulo: t.title, huella: huella(t) }))));
};
test.beforeAll(async () => { fs.mkdirSync(path.dirname(PUB), { recursive: true }); construir(PUB); s = await servir(0, PUB); URL_ = `http://localhost:${s.address().port}/`; });
test.afterAll(() => { s.close(); fs.rmSync(PUB, { recursive: true, force: true }); });

let fallos;
test.beforeEach(async ({ page }) => { publicar([]); fallos = []; page.on('pageerror', e => fallos.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) fallos.push(m.text()); }); });
test.afterEach(() => expect(fallos).toEqual([]));

const abrir = async page => { await page.goto(URL_); await expect(page.locator('#newTopic')).toBeVisible(); };
const ajustes = page => page.locator('[aria-label=Ajustes]').click();
const traer = async (page, j) => { await ajustes(page); await page.setInputFiles('#archivo', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(typeof j === 'string' ? j : JSON.stringify(j)) }); };
const progreso = (page, id = 'prueba-mareas') => page.evaluate(id => new Promise(r => { const p = indexedDB.open('bocado'); p.onsuccess = () => { const q = p.result.transaction('progreso').objectStore('progreso').get(id); q.onsuccess = () => { p.result.close(); r(q.result); }; }; }), id);
async function responder(page, bien = true) { // cualquier tipo de pregunta
  if (await page.locator('.numf').count()) { await page.fill('.numf input', bien ? '2,5' : '9'); await page.click('.numf .btn'); }
  else if (await page.locator('[data-act=ord]').count()) { for (const t of bien ? ['uno', 'dos', 'tres'] : ['tres', 'dos', 'uno']) await page.locator('[data-act=ord]', { hasText: t }).click(); await page.click('[data-act=ordok]'); }
  else { const o = page.locator('[data-act=pick]'); await (bien ? o.filter({ hasText: /Buena|marea/ }) : o.filter({ hasNotText: /Buena|marea/ }).first()).click(); }
  await expect(page.locator('.why')).toContainText(bien ? 'Correcto' : 'Casi');
}

test('una lección entera: tarjetas, preguntas, cierre y vuelta', async ({ page }) => {
  publicar([tema()]); await abrir(page); await page.locator('#lib .item').click();
  await page.getByRole('button', { name: 'Empezar lección 1' }).click();
  await expect(page.locator('.katex').first()).toBeVisible(); await expect(page.locator('.body')).toContainText('<b>marcas</b>');
  await page.click('[data-act=next]'); await expect(page.locator('.fig .vs')).toBeVisible();
  await page.locator('[aria-label="Cerrar lección"]').click(); await expect(page.locator('#app')).toContainText('a medias');
  await page.getByRole('button', { name: 'Continuar lección 1' }).click(); await expect(page.locator('h1')).toContainText('Campana');
  await page.click('[data-act=next]'); await expect(page.locator('.fig')).toHaveCount(0); await page.click('[data-act=next]');
  await responder(page); await page.click('[data-act=qnext]'); await page.reload(); await page.waitForTimeout(300);
  await page.locator('[data-act=lesson]').first().click(); await expect(page.locator('.stage')).toContainText('Pregunta 2 de 4');
  await responder(page, false); for (let i = 0; i < 2; i++) { await page.click('[data-act=qnext]'); await responder(page); }
  await page.click('[data-act=qnext]'); await expect(page.locator('h1')).toContainText('3 de 4');
  await expect(page.locator('.src a')).toHaveAttribute('href', 'https://example.org/');
  const p = await progreso(page); expect(p.done).toEqual([0]); expect([p.answered, p.correct]).toEqual([4, 3]); expect(Object.values(p.review).filter(r => r.miss).length).toBe(1);
});

test('sin internet se abre, se estudia y se guarda', async ({ page, context }) => {
  publicar([tema()]); await abrir(page); await expect(page.locator('#lib .item')).toHaveCount(1);
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(400); await page.reload(); await page.waitForTimeout(300);
  await context.setOffline(true); await page.reload();
  await expect(page.locator('.off')).toContainText('Sin internet'); await page.locator('[data-act=lesson]').first().click();
  await expect(page.locator('.katex').first()).toBeVisible();
  expect(await page.evaluate(() => document.fonts.check('600 20px "Space Grotesk"') && [...document.fonts].some(f => f.family.includes('KaTeX') && f.status === 'loaded'))).toBe(true);
  for (let i = 0; i < 3; i++) await page.click('[data-act=next]'); await responder(page);
  await page.click('[data-act=help]'); await expect(page.locator('.sheet')).toContainText('hace falta internet'); await page.fill('#nota', 'mi duda'); await page.locator('.sheet [data-act=send]').click();
  await expect(page.locator('.mine')).toContainText('mi duda');
  await page.locator('[aria-label="Cerrar lección"]').click(); await page.waitForTimeout(200); await page.reload();
  expect(Object.values((await progreso(page)).pos)[0].r).toEqual([true]);
  await page.fill('#q', 'Volcanes raros'); await page.click('#newTopic [data-act=send]'); await expect(page.locator('#app')).toContainText('Podrás enviarlo cuando vuelva internet');
  await page.locator('nav [data-v=discover]').click(); await page.click('[data-act=ideas]'); await expect(page.locator('[data-act=mkidea]')).toHaveCount(4);
  await context.setOffline(false);
});

test('pedir un tema: enlace a Claude Code y desaparece al llegar', async ({ page }) => {
  await abrir(page); await page.fill('#q', 'Mareas'); await page.click('#newTopic [data-act=send]');
  const h = new URL(await page.getByRole('link', { name: 'Abrir Claude Code' }).getAttribute('href'));
  expect(h.origin + h.pathname).toBe('https://claude.ai/code/new'); expect(h.searchParams.get('repo')).toBe('christianzg99/bocado'); expect(h.searchParams.get('q')).toMatch(/^\/nuevo-tema Mareas\nNivel: /);
  await page.fill('#q', 'mareas'); await page.click('#newTopic [data-act=send]'); await expect(page.getByText('Tema pedido')).toHaveCount(1);
  publicar([tema()]); await ajustes(page); await page.click('[data-act=mirar]'); await expect(page.locator('.note')).toContainText('Tema nuevo: Las mareas');
  await page.locator('[data-v=home]').first().click(); await expect(page.getByText('Tema pedido')).toHaveCount(0); await expect(page.locator('#lib .item')).toHaveCount(1);
});

test('un tema cambiado se actualiza sin tocar el progreso, y uno roto no entra', async ({ page }) => {
  publicar([tema()]); await abrir(page); await traer(page, copia()); await expect(page.locator('.note')).toContainText('Traído: 1 tema');
  const t = tema(); t.title = 'Las mareas (2)'; t.lessons[0].quiz.push({ ...t.lessons[0].quiz[0], q: 'Nueva' }); const roto = { ...tema('roto-x', 'Roto'), lessons: [] };
  publicar([t, roto]); await page.click('[data-act=mirar]'); await page.locator('[data-v=home]').first().click();
  await expect(page.locator('#lib .item')).toHaveCount(1); await expect(page.locator('#lib')).toContainText('Las mareas (2)'); expect((await progreso(page)).done).toEqual([0]);
});

test('copia: guardar, traer en otro sitio, no duplicar y deshacer', async ({ page, browser }, info) => {
  await abrir(page); await traer(page, copia()); await expect(page.locator('.note')).toContainText('Traído'); await expect(page.locator('#app')).toContainText('1 en este dispositivo');
  await page.evaluate(() => { navigator.canShare = () => false; }); const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=exportar]')]); const j = fs.readFileSync(await d.path(), 'utf8');
  const otro = await (await browser.newContext(info.project.use)).newPage(); await abrir(otro); await traer(otro, j); await expect(otro.locator('.note')).toContainText('Traído');
  expect(await progreso(otro)).toEqual(await progreso(page));
  await otro.setInputFiles('#archivo', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(j) }); await otro.waitForTimeout(400); expect((await progreso(otro)).answered).toBe(4);
  await otro.locator('nav [data-v=stats]').click(); await expect(otro.locator('.kpi')).toContainText('75 %'); await otro.context().close();
  await page.click('[data-act=deshacer]'); await expect(page.locator('.note')).toContainText('Todo está como antes'); await expect(page.locator('#app')).toContainText('0 en este dispositivo');
  await page.setInputFiles('#archivo', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') }); await expect(page.locator('.note')).toContainText('no es de Bocado');
});

test('repaso: se guarda aunque salgas a medias', async ({ page }) => {
  await abrir(page); await traer(page, copia()); await expect(page.locator('.note')).toBeVisible(); await page.locator('[data-v=home]').first().click();
  await page.getByText('Tienes 1 pregunta para repasar hoy').click(); await responder(page); await page.locator('nav [data-v=home]').click(); await page.waitForTimeout(200);
  const p = await progreso(page); expect(p.answered).toBe(5); expect(p.review['0-0']).toMatchObject({ box: 1, miss: false });
});

test('repaso: 5 al día como mucho, y otras al día siguiente aunque no las hagas', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-10T10:00:00') }); await abrir(page);
  const c = copia(); c.temas[0].progress.done = [0, 1, 2]; for (const l of [0, 1, 2]) for (const q of [0, 1, 2, 3]) c.temas[0].progress.review[l + '-' + q] = { box: 0, due: '2026-03-01', miss: false };
  await traer(page, c); await expect(page.locator('.note')).toContainText('Traído'); await page.locator('nav [data-v=home]').click();
  const lista = () => page.evaluate(() => Almacen.leer().then(g => g.meta.repaso.ids)); await expect(page.locator('#app')).toContainText('Tienes 5 preguntas para repasar hoy'); await expect.poll(async () => (await lista()).length).toBe(5); const uno = await lista();
  await page.reload(); await expect(page.locator('#app')).toContainText('Tienes 5 preguntas'); expect(await lista()).toEqual(uno);
  await page.clock.setSystemTime(new Date('2026-03-11T10:00:00')); await page.reload(); await expect(page.locator('#app')).toContainText('Tienes 5 preguntas'); await expect.poll(async () => (await lista()).filter(x => uno.includes(x)).length).toBe(0);
  await page.locator('nav [data-v=review]').click(); await expect(page.locator('#app')).toContainText('5 preguntas tocan hoy'); await page.click('[data-act=review]');
  for (let i = 0; i < 5; i++) { await expect(page.locator('#app')).toContainText(`${i + 1} de 5`); await responder(page, i > 0); await page.click('[data-act=rvnext]'); if (i === 1) { await page.click('[data-act=endrv]'); await page.getByText('Seguir repasando (3)').click(); break; } }
  for (let i = 0; i < 3; i++) { await expect(page.locator('#app')).toContainText(`${i + 1} de 3`); await responder(page); await page.click('[data-act=rvnext]'); }
  await expect(page.locator('h1')).toContainText('3 de 3'); await expect(page.locator('#app')).not.toContainText('Seguir repasando'); await page.reload(); await expect(page.locator('#lib')).toBeVisible(); await expect(page.locator('#app')).not.toContainText('para repasar hoy');
  await page.locator('nav [data-v=review]').click(); await expect(page.locator('#app')).toContainText('Repaso de hoy hecho'); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('quitar y recuperar un tema conserva el progreso; reto, estrella y buscador', async ({ page }) => {
  publicar([tema()]); await abrir(page); await traer(page, copia()); await expect(page.locator('.note')).toContainText('Traído'); await page.locator('[data-v=home]').first().click();
  await page.click('[data-act=saved]'); await expect(page.locator('#lib .item')).toHaveCount(1); await page.click('[data-act=saved]');
  await page.fill('#find', 'cámpana'); await expect(page.locator('#lib .item')).toHaveCount(3); await page.fill('#find', '');
  await page.locator('#lib .item').click(); await page.click('[data-act=practice]'); await expect(page.locator('.tag')).toContainText('Reto'); await page.click('[data-act=endrv]');
  await page.locator('nav [data-v=home]').click(); await page.locator('#lib .item').click(); await page.click('[data-act=askdel]'); await page.click('[data-act=del]'); await expect(page.locator('#newTopic')).toBeVisible(); await expect(page.locator('#lib')).toHaveCount(0);
  await page.reload(); await page.waitForTimeout(400); await expect(page.locator('#lib')).toHaveCount(0);
  await ajustes(page); await page.click('[data-act=recuperar]'); await expect(page.locator('.note')).toContainText('Tema nuevo'); expect((await progreso(page)).done).toEqual([0]);
});

test('una versión nueva avisa y entra al pedirlo', async ({ page }) => {
  await abrir(page); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(400); await page.reload(); await expect(page.locator('#nueva')).toBeHidden();
  const f = path.join(PUB, 'sw.js'), a = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, a.replace(/'bocado-\w+'/, "'bocado-otra'"));
  try { await page.waitForTimeout(300); await ajustes(page); await page.click('[data-act=version]'); await expect(page.locator('#nueva')).toBeVisible(); await Promise.all([page.waitForEvent('load'), page.locator('#nueva button').click()]); await expect(page.locator('#nueva')).toBeHidden(); expect(await page.evaluate(() => caches.keys())).toEqual(['bocado-otra']); }
  finally { fs.writeFileSync(f, a); }
});
