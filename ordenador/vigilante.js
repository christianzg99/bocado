// Vigilante de Bocado: pregunta al script de Google si la app ha pedido algo y lo hace con Claude en este ordenador.
// Lo arranca Windows cada minuto (instalar.ps1). Sin encargos termina enseguida y no gasta uso de Claude.
// Si Bocado está abierto en algún dispositivo, se queda mirando cada pocos segundos para contestar antes.
// Lo suyo está en ~/.bocado: trabajo/ (lo que va escribiendo, para seguir si se apaga), repo/ (la copia desde la que publica) y vigilante.log.
const fs = require('fs'), path = require('path'), os = require('os');
const { RAIZ, Nucleo, huella } = require('../herramientas/comun'), claude = require('./claude'), crear = require('./crear'), { abrir } = require('./publicar');
const CASA = process.env.BOCADO_CASA || path.join(os.homedir(), '.bocado'), PRIVADO = process.env.BOCADO_PRIVADO || path.join(RAIZ, 'privado');
const GOOGLE = process.env.BOCADO_GOOGLE || 'https://script.google.com', WEB = process.env.BOCADO_WEB || 'https://christianzg99.github.io/bocado/';
const RITMO = Number(process.env.BOCADO_RITMO) || 8000, dormir = ms => new Promise(r => setTimeout(r, ms));
const MENSAJES = { ...claude.MENSAJES, mal: 'Ha salido con fallos varias veces y no lo he publicado. Vuelve a intentarlo.', subir: 'Está escrito, pero no he podido publicarlo. Vuelve a intentarlo.' };

function anotar(texto) { // nunca lo que ha preguntado ni lo que ha fallado
  const r = path.join(CASA, 'vigilante.log'); try { if (fs.statSync(r).size > 1e6) fs.renameSync(r, r + '.1'); } catch { /* aún no existe */ }
  fs.appendFileSync(r, `${new Date().toLocaleString('sv')}  ${texto}\n`);
}
let con = null;
async function pedir(accion, datos = {}) {
  const r = await fetch(`${GOOGLE}/macros/s/${con.id}/exec`, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...datos, accion, clave: con.clave }), signal: AbortSignal.timeout(40000) });
  const j = await r.json(); if (!j.ok) throw new Error('script: ' + j.error); return j;
}
async function insistir(accion, datos) { for (let i = 0; ; i++) try { return await pedir(accion, datos); } catch (e) { if (i >= 5) throw e; await dormir(Math.min(RITMO, 1000) * 2 ** i); } }

// Da el tema por hecho cuando la web ya lo tiene: así, al avisar, el móvil lo puede bajar.
async function esperarWeb(t) {
  const h = huella(JSON.stringify(Nucleo.contenido(t)));
  for (let i = 0; i < 60; i++) { try { const r = await fetch(`${WEB}temas/indice.json?x=${Date.now()}`, { signal: AbortSignal.timeout(15000) }); if ((await r.json()).some(e => e.id === t.id && e.huella === h)) return; } catch { /* otra vez */ } await dormir(RITMO); }
  anotar('publicado, pero la web tarda en enseñarlo');
}
async function hacer(t, estado) {
  const uso = { llamadas: 0, entra: 0, sale: 0 }, inicio = Date.now(), dir = path.join(CASA, 'trabajo', t.id);
  const apuntar = u => { uso.llamadas++; uso.entra += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0); uso.sale += u.output_tokens || 0; };
  const avisar = paso => { if (paso === estado.paso) return; estado.paso = paso; anotar(`${t.id}: ${paso}`); decir(estado, paso); };
  const seguir = () => { if (estado.cancelado) throw claude.fallo('cancelado'); };
  let tema = null, txt = '';
  if (t.tipo === 'duda') txt = await crear.duda(t, { apuntar });
  else {
    const repo = abrir(CASA); repo.alDia(); const hay = repo.temas(), marca = path.join(dir, 'publicado.json');
    const ya = fs.existsSync(marca) ? hay.find(x => x.id === JSON.parse(fs.readFileSync(marca, 'utf8')).id) : t.tipo === 'tema' ? hay.find(x => crear.norm(x.query || '') === crear.norm(t.q)) : null;
    if (ya) tema = ya; // se apagó justo después de publicar
    else {
      if (t.tipo === 'tema') { tema = await crear.tema(t, { dir, existentes: hay, avisar, apuntar }); seguir(); avisar('Publicando'); repo.publicar(tema.id, L => { if (L.some(x => x.id === tema.id)) throw claude.fallo('mal', 'el id ya existe'); return tema; }, `Tema nuevo: ${tema.title}`); }
      else {
        const publicado = hay.find(x => x.id === t.tema); if (!publicado) throw claude.fallo('aviso', 'Ese tema ya no está publicado.');
        const nuevo = await crear.preguntas(t, { publicado, avisar, apuntar }); seguir(); avisar('Publicando');
        repo.publicar(t.tema, L => tema = { ...L.find(x => x.id === t.tema), lessons: L.find(x => x.id === t.tema).lessons.map((l, i) => ({ ...l, quiz: [...l.quiz, ...nuevo.lessons[i].quiz.slice(publicado.lessons[i].quiz.length)] })) }, `Preguntas nuevas: ${publicado.title}`);
      }
      fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(marca, JSON.stringify({ id: tema.id }));
    }
    avisar('Publicando'); await esperarWeb(tema);
  }
  await estado.avisos; // si un «haciendo» llegara después del «hecho», se repetiría
  await insistir('avance', { id: t.id, estado: 'hecho', txt, ...(tema ? { tema: tema.id } : {}) });
  fs.rmSync(dir, { recursive: true, force: true });
  anotar(`${t.id}: hecho (${t.tipo}) en ${Math.round((Date.now() - inicio) / 1000)} s; Claude: ${uso.llamadas} respuestas, ${uso.entra} fichas leídas y ${uso.sale} escritas`);
}
function cancelar(estado) { if (estado.cancelado) return; estado.cancelado = true; claude.parar(estado); }
// Los avisos van en fila, para que lleguen en orden
function decir(estado, paso) { estado.avisos = estado.avisos.then(() => pedir('avance', { id: estado.id, estado: 'haciendo', paso })).then(r => { if (r.cancelado) cancelar(estado); }).catch(() => {}); }
async function atender(t, estado) {
  for (let vez = 1; ; vez++) {
    try { return await claude.en(estado, () => hacer(t, estado)); }
    catch (e) {
      if (estado.cancelado) { anotar(`${t.id}: cancelado`); fs.rmSync(path.join(CASA, 'trabajo', t.id), { recursive: true, force: true }); return; }
      anotar(`${t.id}: ha fallado (${e.tipo || e.code || e.name}) en «${estado.paso || 'inicio'}»`); // sin el detalle: puede llevar lo que ha escrito
      if (vez < 3 && (!e.tipo || ['claude', 'tiempo', 'subir'].includes(e.tipo))) { await dormir(RITMO * 4 * vez); if (estado.cancelado) return; continue; } // un corte de red o al salir de suspensión
      await estado.avisos; return insistir('avance', { id: t.id, estado: 'error', txt: e.tipo === 'aviso' ? e.detalle : MENSAJES[e.tipo] || 'Algo ha fallado en el ordenador. Vuelve a intentarlo.' }).catch(() => {});
    }
  }
}
function cerrojo() { // solo uno a la vez
  const r = path.join(CASA, 'vigilante.pid');
  try { const p = Number(fs.readFileSync(r, 'utf8')); if (p !== process.pid) { process.kill(p, 0); if (Date.now() - fs.statSync(r).mtimeMs < 180000) return null; } } catch { /* no hay otro */ }
  fs.writeFileSync(r, String(process.pid)); return () => fs.writeFileSync(r, String(process.pid));
}
async function vigilar() {
  fs.mkdirSync(CASA, { recursive: true }); const latir = cerrojo(); if (!latir) return;
  con = { id: JSON.parse(fs.readFileSync(path.join(PRIVADO, 'despliegue.json'), 'utf8')).id, clave: fs.readFileSync(path.join(PRIVADO, 'clave.txt'), 'utf8').trim() };
  const marcha = new Map(), inicio = Date.now(); let fallos = 0, limpio = false;
  for (;;) {
    latir(); let r = null;
    try { r = await pedir('turno'); fallos = 0; } catch (e) { if (++fallos === 1) anotar('no llego a Google: ' + e.message); if (!marcha.size) break; }
    if (r) {
      const ids = r.trabajos.map(t => t.id);
      if (!limpio) { limpio = true; const T = path.join(CASA, 'trabajo'); for (const d of fs.existsSync(T) ? fs.readdirSync(T) : []) if (!ids.includes(d) && Date.now() - fs.statSync(path.join(T, d)).mtimeMs > 14 * 864e5) fs.rmSync(path.join(T, d), { recursive: true, force: true }); }
      for (const e of marcha.values()) if (!ids.includes(e.id)) cancelar(e);
      for (const t of r.trabajos) {
        if (marcha.has(t.id)) continue; const largo = t.tipo !== 'duda';
        if ([...marcha.values()].filter(e => e.largo === largo).length >= (largo ? 1 : 3)) continue; // un tema a la vez; las dudas no esperan
        const e = { id: t.id, largo, cancelado: false, avisos: Promise.resolve() }; marcha.set(t.id, e); if (largo) decir(e, 'Empezando');
        atender(t, e).catch(x => anotar('fallo: ' + x.message)).finally(() => marcha.delete(t.id));
      }
      if (!marcha.size && (!r.mirando || Date.now() - inicio > 2 * 36e5)) break; // Windows lo vuelve a arrancar enseguida
    }
    await dormir(r && r.mirando ? RITMO : RITMO * 4);
  }
  fs.rmSync(path.join(CASA, 'vigilante.pid'), { force: true });
}
module.exports = { vigilar };
// Sin process.exit(): en Windows, cortar con una conexión a medio cerrar hace que Node acabe con error
if (require.main === module) vigilar().catch(e => { process.exitCode = 1; try { anotar('fallo: ' + e.message); } catch { /* sin carpeta */ } });
