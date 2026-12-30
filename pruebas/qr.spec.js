// El lector de QR, con una cámara de mentira que enseña un código. Datos inventados.
const { test, expect } = require('@playwright/test'), path = require('path'), fs = require('fs'), QR = require('../servidor/node_modules/qrcode');
const { construir } = require('../herramientas/construir'), { servir } = require('../herramientas/servir'), { arrancar } = require('./google-falso');
const PUB = path.join(__dirname, 'test-sitio', 'qr-' + process.pid);
test('leer el QR conecta, uno ajeno avisa, y sin cámara se explica', async ({ page }) => {
  const g = await arrancar(); fs.mkdirSync(path.dirname(PUB), { recursive: true }); construir(PUB); g.retocar(PUB); const s = await servir(0, PUB), fallos = []; page.on('pageerror', e => fallos.push(e.message)); page.on('console', m => { if (/Content Security/.test(m.text())) fallos.push(m.text()); });
  const celdas = t => { const q = QR.create(t, { errorCorrectionLevel: 'M' }).modules; return { n: q.size, d: [...q.data].map(Number) }; };
  await page.addInitScript(({ ajeno, bueno }) => {
    window.camara = 'ajeno'; const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d');
    const pinta = () => { const q = window.camara === 'ajeno' ? ajeno : bueno, k = Math.floor(400 / q.n); x.fillStyle = '#fff'; x.fillRect(0, 0, 640, 480); x.fillStyle = '#000'; q.d.forEach((v, i) => v && x.fillRect(100 + i % q.n * k, 40 + Math.floor(i / q.n) * k, k, k)); }; setInterval(pinta, 100);
    navigator.mediaDevices.getUserMedia = async () => { if (window.camara === 'no') throw new Error('no'); pinta(); return window.flujo = c.captureStream(10); };
  }, { ajeno: celdas('https://example.org/'), bueno: celdas(g.codigo) });
  try {
    await page.goto(`http://localhost:${s.address().port}/`); await page.locator('[aria-label=Ajustes]').click(); await page.evaluate(() => { window.camara = 'no'; }); await page.click('[data-act=qr]'); await expect(page.locator('#qr')).toContainText('No he podido abrir la cámara'); await page.click('[data-act=qrx]');
    await page.evaluate(() => { window.camara = 'ajeno'; }); await page.click('[data-act=qr]'); await expect(page.locator('#qr')).toContainText('no es el de Bocado', { timeout: 10000 });
    await page.evaluate(() => { window.camara = 'bueno'; }); await expect(page.locator('#drivet')).toContainText('Todo copiado', { timeout: 10000 }); await expect(page.locator('#qr')).toHaveCount(0);
    expect(await page.evaluate(() => window.flujo.getTracks().every(t => t.readyState === 'ended'))).toBe(true); expect(fallos).toEqual([]);
  } finally { s.closeAllConnections(); s.close(); g.cerrar(); fs.rmSync(PUB, { recursive: true, force: true }); }
});
