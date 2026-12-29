// Lo que comparten las herramientas: reglas y dibujo, los mismos que usa la app.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
globalThis.katex = require(path.join(RAIZ, 'app/katex/katex.min.js'));
const Vis = require(path.join(RAIZ, 'app/vis.js')), Nucleo = require(path.join(RAIZ, 'app/nucleo.js'));
const dibuja = (v, alt) => Vis.render(v, alt);
const TEMAS = path.join(RAIZ, 'temas');
const archivos = () => fs.readdirSync(TEMAS).filter(f => f.endsWith('.json')).sort();
const leerJSON = r => JSON.parse(fs.readFileSync(r, 'utf8'));
const huella = t => crypto.createHash('sha256').update(typeof t === 'string' || Buffer.isBuffer(t) ? t : JSON.stringify(t)).digest('hex').slice(0, 10);
module.exports = { fs, path, RAIZ, TEMAS, Vis, Nucleo, dibuja, archivos, leerJSON, huella };
