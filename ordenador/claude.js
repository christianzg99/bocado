// Pregunta a Claude Code con la suscripción de Christian. Claude solo contesta texto: no puede leer ni tocar archivos ni ejecutar nada.
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const { AsyncLocalStorage } = require('async_hooks');
const vivos = new Map(), encargo = new AsyncLocalStorage(); // qué encargo ha abierto cada Claude, para poder cancelarlo
const fallo = (tipo, detalle) => Object.assign(new Error(tipo), { tipo, detalle });
// La llave está en las variables de Windows. El Programador de tareas a veces arranca con las antiguas: se lee del registro.
function llave() {
  let k = process.env.CLAUDE_CODE_OAUTH_TOKEN;
  if (!k) try { k = (/REG_\w+\s+([\s\S]+)/.exec(execFileSync('reg', ['query', 'HKCU\\Environment', '/v', 'CLAUDE_CODE_OAUTH_TOKEN'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })) || [])[1]; } catch { /* sin llave: lo dirá Claude */ }
  return k && k.replace(/\s/g, '');
}
function entorno() {
  const e = { ...process.env }, k = llave(); if (k) e.CLAUDE_CODE_OAUTH_TOKEN = k;
  for (const n of Object.keys(e)) if (/^(ANTHROPIC_|CLAUDE_CODE_USE_)/i.test(n) || n === 'CLAUDECODE') delete e[n]; // nunca se paga por una API
  return e;
}
// { sistema, entrada, modelo, internet, minutos } → { texto, uso }
function preguntar({ sistema, entrada, modelo = 'opus', internet = false, minutos = 15 }) {
  if ((encargo.getStore() || {}).cancelado) return Promise.reject(fallo('cancelado'));
  const exe = process.env.BOCADO_CLAUDE || path.join(os.homedir(), '.local', 'bin', 'claude.exe'), js = /\.js$/.test(exe);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bocado-')), reglas = path.join(dir, 'reglas.md'); fs.writeFileSync(reglas, sistema);
  const sitio = path.join(dir, 'vacia'); fs.mkdirSync(sitio);
  const tools = internet ? 'WebSearch,WebFetch' : '';
  const args = ['-p', '--model', modelo, '--system-prompt-file', reglas, '--tools', tools, ...(internet ? ['--allowedTools', tools] : []), '--permission-mode', 'dontAsk', '--safe-mode', '--strict-mcp-config', '--no-session-persistence', '--output-format', 'json'];
  return new Promise((ok, mal) => {
    const h = spawn(js ? process.execPath : exe, js ? [exe, ...args] : args, { cwd: sitio, env: entorno(), windowsHide: true }); vivos.set(h, encargo.getStore());
    let sale = '', err = '', tarde = false; const reloj = setTimeout(() => { tarde = true; h.kill(); }, minutos * 60000);
    h.stdout.setEncoding('utf8').on('data', x => sale += x); h.stderr.setEncoding('utf8').on('data', x => err += x);
    h.on('error', e => { err += e.message; }); h.stdin.on('error', () => {}); h.stdin.end(entrada);
    h.on('close', codigo => {
      clearTimeout(reloj); vivos.delete(h); fs.rmSync(dir, { recursive: true, force: true });
      if (tarde) return mal(fallo('tiempo'));
      let r = null; try { r = JSON.parse(sale); } catch { /* no ha contestado bien */ }
      if (codigo === 0 && r && !r.is_error && typeof r.result === 'string') return ok({ texto: r.result, uso: { ms: r.duration_ms, ...(r.usage || {}) } });
      const t = ((r && String(r.result || '')) || sale) + err;
      if (/(usage|rate|session|weekly|5-hour) limit|limit reached|hit your .*limit|quota|\b429\b/i.test(t)) return mal(fallo('limite'));
      if (/authenticat|log ?in|oauth|\b401\b/i.test(t)) return mal(fallo('llave'));
      mal(fallo('claude', t.replace(/\s+/g, ' ').slice(0, 300)));
    });
  });
}
const en = (estado, hacer) => encargo.run(estado, hacer), parar = estado => vivos.forEach((de, h) => { if (de === estado) h.kill(); });
const MENSAJES = {
  limite: 'Has llegado al límite de uso de Claude por ahora. Prueba más tarde.', llave: 'La llave de Claude del ordenador ha caducado o falta. Hay que renovarla con «claude setup-token».',
  tiempo: 'Claude ha tardado demasiado. Vuelve a intentarlo.', claude: 'Claude no ha contestado bien. Vuelve a intentarlo en un rato.'
};
module.exports = { preguntar, en, parar, fallo, MENSAJES };
