// Publica un tema desde una copia aparte del repositorio (~/.bocado/repo), para no mezclarse con lo que haya a medias en la carpeta de Christian.
// Solo puede subir un archivo de temas/, y solo si revisar.js lo da por bueno.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const { RAIZ, Nucleo } = require('../herramientas/comun'), { fallo } = require('./claude');
const correr = (cwd, exe, args, env) => execFileSync(exe, args, { cwd, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8, timeout: 180000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', ...env } });
function abrir(casa) {
  const repo = path.join(casa, 'repo'), git = (...a) => correr(repo, 'git', a), de = k => correr(RAIZ, 'git', ['config', k]).trim();
  if (!fs.existsSync(path.join(repo, '.git'))) { fs.rmSync(repo, { recursive: true, force: true }); correr(casa, 'git', ['clone', '-q', '-c', 'core.autocrlf=false', process.env.BOCADO_ORIGEN || de('remote.origin.url'), repo]); }
  git('config', 'user.name', de('user.name')); git('config', 'user.email', de('user.email'));
  const alDia = () => { git('fetch', '-q', 'origin', 'main'); git('checkout', '-q', '-f', '-B', 'main', 'origin/main'); git('clean', '-fdq'); };
  const temas = () => fs.readdirSync(path.join(repo, 'temas')).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(repo, 'temas', f), 'utf8')));
  function publicar(id, hacer, mensaje) { // hacer(temas) → tema final; se repite si otro ha subido algo entre medias
    if (!Nucleo.RE_ID.test(id)) throw fallo('mal', 'id');
    for (let vez = 0; ; vez++) {
      alDia(); const archivo = `temas/${id}.json`; fs.writeFileSync(path.join(repo, archivo), JSON.stringify(hacer(temas()), null, 1) + '\n');
      try { correr(repo, process.execPath, ['herramientas/revisar.js', archivo], { BASE: 'origin/main' }); } catch (e) { alDia(); throw fallo('mal', String(e.stdout || e.message).slice(0, 400)); }
      const cambios = git('status', '--porcelain', '-uall').trim().split('\n').map(l => l.trim().split(/\s+/)[1]); if (cambios.join() !== archivo) { alDia(); throw fallo('mal', 'cambia más de lo que debe: ' + cambios.join()); }
      git('add', archivo); git('commit', '-q', '-m', mensaje);
      try { git('push', '-q', 'origin', 'main'); return; } catch (e) { if (vez >= 2) throw fallo('subir', String(e.stderr || e.message).replace(/https?:\S+/g, '').slice(0, 300)); }
    }
  }
  return { alDia, temas, publicar };
}
module.exports = { abrir };
