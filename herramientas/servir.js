// Abre Bocado en este ordenador: node herramientas/servir.js [puerto]
const http = require('http'), fs = require('fs'), path = require('path');
const { construir, SITIO } = require('./construir');
const TIPO = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2' };
const servir = (puerto, raiz = SITIO) => new Promise(ok => {
  const s = http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(raiz, u.endsWith('/') ? u + 'index.html' : u);
    if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TIPO[path.extname(f).slice(1)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); fs.createReadStream(f).pipe(r);
  }).listen(puerto, '127.0.0.1', () => ok(s));
});
module.exports = { servir };
if (require.main === module) { construir(); const p = Number(process.argv[2]) || 4173; servir(p).then(() => console.log(`Bocado abierto en http://localhost:${p}  (Ctrl+C para cerrar)`)); }
