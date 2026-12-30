// Prepara la carpeta sitio/, que es lo único que se publica: la app, los temas y su índice.
const { fs, path, RAIZ, TEMAS, Nucleo, dibuja, archivos, leerJSON, huella } = require('./comun');
const SITIO = path.join(RAIZ, 'sitio'), APP = path.join(RAIZ, 'app');
const todos = (d, b = '') => fs.readdirSync(path.join(d, b), { withFileTypes: true }).flatMap(e => e.isDirectory() ? todos(d, b + e.name + '/') : [b + e.name]).sort();
function construir(destino = SITIO) {
  fs.rmSync(destino, { recursive: true, force: true }); fs.cpSync(APP, destino, { recursive: true });
  fs.mkdirSync(path.join(destino, 'temas'));
  const indice = [];
  for (const f of archivos()) {
    const t = leerJSON(path.join(TEMAS, f)), mal = Nucleo.fallosTema(t, dibuja); if (mal.length) throw new Error(`${f}: ${mal[0]}`);
    const c = JSON.stringify(Nucleo.contenido(t)); fs.writeFileSync(path.join(destino, 'temas', t.id + '.json'), c); indice.push({ id: t.id, titulo: t.title, huella: huella(c) });
  }
  fs.writeFileSync(path.join(destino, 'temas/indice.json'), JSON.stringify(indice));
  // La versión sale de los propios archivos de la app: si nada cambia, no hay versión nueva. Los temas no cuentan.
  const deApp = todos(APP).filter(f => !/LICENCIA|\.svg$/.test(f)), v = huella(Buffer.concat(deApp.map(f => fs.readFileSync(path.join(APP, f)))));
  const cache = ['./', ...deApp.filter(f => !['index.html', 'sw.js'].includes(f))];
  const cambia = (f, a, b) => { const r = path.join(destino, f), t = fs.readFileSync(r, 'utf8'); if (!t.includes(a)) throw new Error(`${f}: no encuentro ${a}`); fs.writeFileSync(r, t.replace(a, () => b)); };
  cambia('sw.js', "VERSION = 'bocado-sin-publicar', ARCHIVOS = ['./']", `VERSION = 'bocado-${v}', ARCHIVOS = ${JSON.stringify(cache)}`);
  const hoy = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());
  cambia('index.html', 'content="sin publicar"', `content="${hoy} (${v.slice(0, 6)})"`);
  fs.writeFileSync(path.join(destino, '.nojekyll'), '');
  return { v, temas: indice.length, archivos: cache.length };
}
module.exports = { construir, SITIO };
if (require.main === module) { const r = construir(); console.log(`sitio/ listo: versión ${r.v}, ${r.temas} temas, ${r.archivos} archivos para usar sin internet`); }
