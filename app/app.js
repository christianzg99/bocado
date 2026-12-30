// Bocado: pantallas y lógica. Las reglas compartidas están en nucleo.js y el guardado en almacen.js.
{
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => dstr(new Date());
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return dstr(new Date(y, m - 1, d + n)); };
const INTERVALS = [1, 3, 7, 14, 30, 60];
const TARGET = a => a >= .88 ? 3 : a >= .7 ? 2 : 1;
const TNAME = { 1: 'suave', 2: 'media', 3: 'exigente' };
const LEVELS = Nucleo.NIVELES;
const REPO = 'christianzg99/bocado'; // de aquí salen los temas nuevos: se piden a Claude Code
const fig = (vis, alt) => typeof Vis === 'undefined' ? '' : Vis.render(vis, alt);

const S = { view: 'home', topicId: null, l: 0, card: 0, phase: 'cards', qi: 0, qs: [], a: null, results: [], start: 0, spent: 0, peek: false, rv: null, help: null, find: '', saved: false, ideas: null, msg: '', confirmDel: false, area: '' };
let memMode = false, loaded = false;
let temas = [], days = {}, sueltos = {}; // sueltos: progreso de temas que ahora no están en este dispositivo
let meta = { pedidos: [], ocultos: [], copia: 0, mirado: 0, hayAntes: false };

const visto = t => Math.max(prog(t).at || 0, prog(t).lastAt || 0, t.createdAt || 0);
const allTopics = () => [...temas].sort((a, b) => visto(b) - visto(a));
const getT = id => temas.find(t => t.id === id);
const prog = t => t.progress || Nucleo.progresoVacio();
const nextL = t => { const d = prog(t).done || []; return t.lessons.findIndex((l, i) => !d.includes(i)); };
const accOf = t => { const p = t && prog(t); if (p && p.answered >= 6) return p.correct / p.answered; const [a, c] = temas.reduce(([x, y], u) => [x + (prog(u).answered || 0), y + (prog(u).correct || 0)], [0, 0]); return a >= 10 ? c / a : .8; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dueItems = t => Object.entries(prog(t).review || {}).filter(([k, r]) => { const [l, q] = k.split('-').map(Number); return r.due <= today() && t.lessons[l] && t.lessons[l].quiz[q]; }).map(([k]) => { const [l, q] = k.split('-').map(Number); return { tid: t.id, l, q }; });

// Las de hoy: 5 como mucho entre todos los temas, y otras cada día. «rep» es el día en que se contestó en el repaso; va con el progreso, así el tope vale para todos los dispositivos.
const idRep = it => it.tid + '|' + it.l + '-' + it.q;
function repasoHoy(tid) {
  const toca = temas.flatMap(dueItems), hechas = Object.values(progresos()).reduce((n, p) => n + Object.values((p && p.review) || {}).filter(r => r.rep === today()).length, 0);
  const r = Nucleo.repasoDeHoy(toca.map(it => { const x = prog(getT(it.tid)).review[it.l + '-' + it.q]; return { id: idRep(it), due: x.due, miss: x.miss }; }), meta.repaso, today(), hechas);
  if (loaded && toca.length && !Nucleo.igual(r, meta.repaso)) { if (memMode) meta = { ...meta, repaso: r }; else apuntar('repaso', r); }
  const por = Object.fromEntries(toca.map(it => [idRep(it), it])); return r.ids.map(id => por[id]).filter(it => !tid || it.tid === tid);
}

// Un fallo nunca se queda en silencio.
function oops(e) {
  const m = e && (e.message || (e.reason && e.reason.message)); if (!m || /ResizeObserver|Script error/.test(m)) return;
  let d = document.getElementById('oops'); if (!d) { d = document.createElement('div'); d.id = 'oops'; d.setAttribute('role', 'alert'); document.body.append(d); }
  d.textContent = 'Algo ha fallado: ' + m; clearTimeout(oops.t); oops.t = setTimeout(() => d.remove(), 9000);
}
addEventListener('error', oops);
let touch = null, waiting = 0;
const held = k => { if (!touch || Date.now() - touch.at > 3000) return false; waiting = Math.max(waiting, k); setTimeout(settle, 3100); return true; }; // con el dedo puesto no se cambia la pantalla
function settle() { if (touch && Date.now() - touch.at <= 3000) return; const k = waiting; waiting = 0; if (k === 2) render(); else if (k) bg(); }
function bg() { // redibujo que no ha pedido el usuario
  if (held(1)) return;
  if (S.help || S.view === 'review' || (S.view === 'lesson' && S.phase !== 'cards')) return;
  render();
}
function flash(m) { S.msg = m; bg(); }

/* ---------- guardar ---------- */
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('bocado') : null; // avisa a otra ventana abierta
let cola = Promise.resolve();
function guardar(hacer) { // los cambios se escriben en orden
  if (memMode) return Promise.resolve(false);
  return cola = cola.then(hacer).then(() => { if (canal) canal.postMessage('cambio'); return true; }).catch(e => { flash('No se ha podido guardar: ' + (e && e.message || e)); return false; });
}
const clon = o => structuredClone(o);
function upd(tid, fn) { const t = getT(tid); if (!t) return Promise.resolve(false); const p = clon(prog(t)); fn(p); const at = p.at = Date.now(); t.progress = p;
  return guardar(() => Almacen.progreso(tid, g => { const q = g || Nucleo.progresoVacio(); fn(q); q.at = at; return q; })).then(copiarLuego); }
const copiarLuego = ok => { if (ok) Sincro.cambio(); return ok; };
function apuntar(k, v) { meta = { ...meta, [k]: v }; return guardar(() => Almacen.meta(k, clon(v))); }
function logDay(delta) {
  const d = today(), cur = { minutes: 0, lessons: 0, answered: 0, correct: 0, ...(days[d] || {}) };
  for (const k in delta) cur[k] = (cur[k] || 0) + delta[k];
  days = { ...days, [d]: cur };
  guardar(() => Almacen.dia(d, g => { const v = { minutes: 0, lessons: 0, answered: 0, correct: 0, ...(g || {}) }; for (const k in delta) v[k] = (v[k] || 0) + delta[k]; return v; })).then(copiarLuego);
}

/* ---------- temas publicados: se bajan solos cuando hay internet ---------- */
const enLinea = () => navigator.onLine !== false;
let bajando = false;
async function bajarTemas(aviso) {
  if (bajando || memMode || !loaded) return; bajando = true;
  const nuevos = [];
  try {
    const r = await fetch('temas/indice.json', { cache: 'no-store' }); if (!r.ok) throw new Error('estado ' + r.status);
    for (const e of await r.json()) {
      if (!Nucleo.RE_ID.test(e.id) || meta.ocultos.includes(e.id)) continue;
      const mio = getT(e.id); if (mio && mio.huella === e.huella) continue;
      const x = await fetch(`temas/${e.id}.json?v=${encodeURIComponent(e.huella)}`, { cache: 'no-store' }); if (!x.ok) continue;
      const t = await x.json(); if (t.id !== e.id || Nucleo.fallosTema(t, fig).length) continue; // un tema roto no sustituye a nada
      const n = Nucleo.contenido({ ...t, huella: e.huella });
      if (await guardar(() => Almacen.tema(n))) { const pr = (getT(e.id) || {}).progress || sueltos[e.id]; if (pr) n.progress = pr; temas = [...temas.filter(y => y.id !== n.id), n]; if (!mio) nuevos.push(n); }
    }
    if (nuevos.length) { const hechos = nuevos.map(t => norm(t.query || t.title)); await apuntar('pedidos', meta.pedidos.filter(p => !hechos.includes(norm(p.q)))); }
    await apuntar('mirado', Date.now());
    if (nuevos.length) flash(nuevos.length === 1 ? `Tema nuevo: ${nuevos[0].title}. Ya lo tienes también sin internet.` : `${nuevos.length} temas nuevos en tu biblioteca. Ya los tienes también sin internet.`);
    else if (aviso) flash('Ya tienes todos los temas.'); else bg();
  } catch (e) { if (aviso) flash(enLinea() ? 'No he podido mirar si hay temas nuevos. Prueba más tarde.' : 'Ahora no hay internet. Los temas nuevos bajarán cuando vuelva.'); }
  finally { bajando = false; }
}

/* ---------- pedir temas: a tu ordenador si está encendido; si no, a Claude Code ---------- */
const paraClaudeCode = q => `https://claude.ai/code/new?repo=${encodeURIComponent(REPO)}&branch=main&q=${encodeURIComponent(q)}`;
const encargo = p => `/nuevo-tema ${p.q}\nNivel: ${LEVELS[p.lv] || 'el que me encaje según lo que ya tengo'}`;
const deTema = q => Encargos.lista().find(t => t.tipo === 'tema' && t.estado !== 'hecho' && norm(t.q) === norm(q));
function createTopic(q, lv) {
  q = q.trim().replace(/\s+/g, ' ').slice(0, 120); if (!q) return;
  if (temas.some(t => norm(t.title) === norm(q) || norm(t.query || '') === norm(q))) return flash('Ese tema ya está en tu biblioteca.');
  const i = document.getElementById('q'); if (i) i.value = '';
  let p = meta.pedidos.find(p => norm(p.q) === norm(q));
  if (!p && !deTema(q)) apuntar('pedidos', [...meta.pedidos, p = { q, lv: lv || 'auto', d: today(), id: Encargos.azar() }]);
  S.view = 'home'; S.msg = ''; render(); scrollTo(0, 0);
  if (p && Sincro.conectado() && enLinea()) alOrdenador(p);
}
let enviando = ''; // el pedido por el que se está preguntando
async function alOrdenador(p) {
  if (enviando) return; enviando = p.q; S.msg = ''; render();
  try {
    if (!p.id) { p = { ...p, id: Encargos.azar() }; await apuntar('pedidos', meta.pedidos.map(x => norm(x.q) === norm(p.q) ? p : x)); }
    if (await Encargos.encargar({ id: p.id, tipo: 'tema', q: p.q, lv: p.lv }) === 'ok') await apuntar('pedidos', meta.pedidos.filter(x => norm(x.q) !== norm(p.q)));
  } catch (e) { S.msg = 'No he podido hablar con tu ordenador. Prueba otra vez o usa Claude Code.'; }
  enviando = ''; bg();
}
// Pasa a Claude Code lo que iba a hacer el ordenador. Antes se cancela allí, para no tener el tema dos veces.
async function aClaudeCode(id) {
  const t = Encargos.lista().find(x => x.id === id); if (!t) return;
  try { await Encargos.quitar(id); } catch (e) { return flash('No he podido cancelarlo en tu ordenador. Prueba otra vez.'); }
  if (t.tipo === 'tema') await apuntar('pedidos', [...meta.pedidos.filter(p => norm(p.q) !== norm(t.q)), { q: t.q, lv: t.lv, d: today(), id: Encargos.azar() }]);
  bg();
}
const quitarEncargo = id => Encargos.quitar(id).then(bg, () => flash('No se ha podido quitar. Prueba otra vez.'));
const reintentar = id => { const t = Encargos.lista().find(x => x.id === id); if (t) Encargos.encargar(t).then(r => r === 'apagado' ? flash('Tu ordenador está apagado o suspendido.') : bg(), () => flash('No he podido hablar con tu ordenador. Prueba otra vez.')); };
function encargoHtml(t) {
  const mal = t.estado === 'error', off = !Encargos.encendido(), titulo = t.tipo === 'tema' ? t.q : 'Preguntas nuevas';
  const dice = mal ? t.txt || 'No ha salido bien.' : !enLinea() ? 'Tu ordenador lo sigue preparando. Sin internet no puedo ver cómo va.' : off ? (Encargos.apagado() ? 'Tu ordenador está apagado o suspendido. Seguirá por donde iba cuando lo enciendas.' : 'Mirando cómo va…') : t.estado === 'espera' ? 'En cola. Empieza en menos de un minuto.' : (t.paso || 'Empezando') + '…';
  return `<div class="card" style="gap:10px" data-encargo="${esc(t.id)}"><div><span class="tag" style="color:var(${mal ? '--or' : '--bl'})">${mal ? 'No ha salido' : 'Lo prepara tu ordenador'}</span><h2 style="font-size:18px;margin-top:4px">${esc(titulo)}</h2></div>
    <span class="mu sm" role="status">${esc(dice)}${mal || off ? '' : ' Puedes cerrar la app.'}</span>
    <div class="row wrap">${mal ? `<button class="btn sm" data-act="reint" data-id="${esc(t.id)}">Volver a intentarlo</button>` : ''}${t.tipo === 'tema' && enLinea() && (mal || Encargos.apagado()) ? `<button class="btn alt sm" data-act="acode" data-id="${esc(t.id)}">Pasar a Claude Code</button>` : ''}<button class="link" style="color:var(--mu)" data-act="quitaenc" data-id="${esc(t.id)}">${mal ? 'Quitar' : 'Cancelar'}</button></div></div>`;
}
const encargosHtml = (tipo, tema) => Encargos.lista().filter(t => t.tipo === tipo && (!tema || t.tema === tema) && t.estado !== 'hecho').map(encargoHtml).join('');
// Ha cambiado la lista de encargos: se guarda, se avisa de lo que acaba de terminar y se baja
function encargosCambian(antes) {
  const L = Encargos.lista(), era = Object.fromEntries(antes.map(t => [t.id, t.estado])), nuevos = L.filter(t => t.estado === 'hecho' && era[t.id] !== 'hecho');
  if (!Nucleo.igual(L, antes)) apuntar('encargos', L);
  const quedan = meta.pedidos.filter(p => !L.some(t => t.id === p.id)); if (quedan.length !== meta.pedidos.length) apuntar('pedidos', quedan); // llegó, aunque se perdiera la respuesta
  if (nuevos.some(t => t.tipo !== 'duda')) bajarTemas().then(() => { const t = nuevos.find(t => t.tipo === 'preguntas'), m = t && getT(t.tema); if (m) flash(`Ya tienes preguntas nuevas en ${m.title}.`); });
  if (S.help) { if (!Nucleo.igual(L, antes)) render(); } else bg();
}
function pedirPreguntas(tid) {
  const t = getT(tid); if (!t) return;
  const repaso = Object.entries(prog(t).review || {}).filter(([, r]) => r.miss).map(([k]) => k).slice(0, 12);
  Encargos.encargar({ id: Encargos.azar(), tipo: 'preguntas', tema: tid, dif: TNAME[TARGET(accOf(t))], lecciones: prog(t).done || [], repaso })
    .then(r => r === 'apagado' ? flash('Tu ordenador está apagado o suspendido. Puedes pedirlas en Claude Code.') : bg(), () => flash('No he podido hablar con tu ordenador. Prueba otra vez.'));
}
async function copiar(texto, dicho) { try { await navigator.clipboard.writeText(texto); flash(dicho); } catch (e) { flash('No se ha podido copiar.'); } }

/* ---------- reto: preguntas nuevas a tu nivel ---------- */
const unseen = t => (prog(t).done || []).flatMap(l => ((t.lessons[l] || {}).quiz || []).map((q, i) => ({ tid: t.id, l, q: i, lvl: q.lvl || 2 }))).filter(it => !(prog(t).review || {})[it.l + '-' + it.q]);
function practice(tid) {
  const t = getT(tid); if (!t) return;
  const tg = TARGET(accOf(t)), rev = prog(t).review || {};
  let it = shuffle(unseen(t)).sort((a, b) => Math.abs(a.lvl - tg) - Math.abs(b.lvl - tg)).slice(0, 5);
  if (it.length < 5) { // se acaban las nuevas: completa con las que peor llevas
    const mas = shuffle(Object.entries(rev)).sort(([, a], [, b]) => (b.miss ? 1 : 0) - (a.miss ? 1 : 0) || a.box - b.box).map(([k]) => { const [l, q] = k.split('-').map(Number); return { tid, l, q }; }).filter(x => t.lessons[x.l] && t.lessons[x.l].quiz[x.q]);
    it = [...it, ...mas].slice(0, 5);
  }
  if (!it.length) return flash('Haz antes una lección de este tema.');
  openReview(it, 'Reto');
}
const encargoReto = t => {
  const rev = Object.entries(prog(t).review || {}).filter(([, r]) => r.miss).map(([k]) => k).slice(0, 12);
  return `/mas-preguntas ${t.id}\nDificultad: ${TNAME[TARGET(accOf(t))]}\nLecciones: ${(prog(t).done || []).map(l => l + 1).join(', ')}${rev.length ? '\nRefuerza lo de estas preguntas (lección-pregunta, desde 0): ' + rev.join(', ') : ''}`;
};

/* ---------- «No lo entiendo» ---------- */
const HELP = { facil: 'Explícamelo más fácil', ejemplo: 'Ponme otro ejemplo', pasos: 'Explícamelo paso a paso' };
function curQ() { if (S.view === 'review') { const it = S.rv && S.rv.items[S.rv.i], t = it && getT(it.tid); return t && t.lessons[it.l].quiz[it.q]; } const t = getT(S.topicId); return t && t.lessons[S.l].quiz[S.qs[S.qi]]; }
function curA() { return S.view === 'review' ? S.rv && S.rv.a : S.a; }
function helpCtx() {
  if (S.view === 'lesson' && S.phase === 'cards') { const t = getT(S.topicId), l = t.lessons[S.l], c = l.cards[S.card]; return `Tema: ${t.title}. Lección: ${l.title}.\nTarjeta que está leyendo: «${c.title}». ${c.body}`; }
  const q = curQ(), a = curA();
  return `Pregunta que acaba de responder: ${q.q}\n${q.options ? 'Opciones: ' + q.options.join(' / ') + '\n' : ''}Respuesta correcta: ${rightText(q)}\nSu respuesta: ${q.t === 'num' ? a.val : q.t === 'order' ? a.seq.map(k => q.items[k]).join(' → ') : q.options[a.picked]} (${a.ok ? 'correcta' : 'incorrecta'})\nExplicación que ya ha leído: ${q.why}`;
}
const textoDuda = k => `Estoy aprendiendo con tarjetas y no he entendido esto.\n\n${helpCtx()}\n\n${HELP[k]}, en español, en 60-130 palabras y sin repetir lo que ya he leído. Si no estás seguro de un dato, dímelo.`;
const paraClaude = k => `https://claude.ai/new?q=${encodeURIComponent(textoDuda(k))}`;
const notaClave = () => S.view === 'review' ? S.rv.items[S.rv.i].l + '-q' + S.rv.items[S.rv.i].q : S.phase === 'cards' ? S.l + '-' + S.card : S.l + '-q' + S.qs[S.qi];
const notaTema = () => S.view === 'review' ? S.rv.items[S.rv.i].tid : S.topicId;
const miDuda = () => Encargos.lista().filter(t => t.tipo === 'duda' && t.tema === notaTema() && t.clave === notaClave()).pop();
function preguntarDuda(k) {
  const otra = miDuda(); if (otra && Encargos.vivo(otra)) return;
  Encargos.encargar({ id: Encargos.azar(), tipo: 'duda', tema: notaTema(), clave: notaClave(), pregunta: textoDuda(k) })
    .then(r => { S.duda = r === 'ok' ? '' : 'Tu ordenador está apagado o suspendido. Puedes abrir Claude.'; }, () => { S.duda = 'No he podido hablar con tu ordenador. Prueba otra vez o abre Claude.'; }).then(() => { if (S.help) render(); });
}
function dudaHtml() {
  const NOM = { facil: 'Más fácil', ejemplo: 'Otro ejemplo', pasos: 'Paso a paso' }, d = miDuda(), espera = d && Encargos.vivo(d);
  const fuera = `<div class="row wrap">${Object.keys(HELP).map(k => `<a class="chip" style="display:inline-flex;align-items:center" target="_blank" rel="noopener noreferrer" href="${esc(paraClaude(k))}">${NOM[k]}</a>`).join('')}</div>`;
  const res = d && d.estado === 'hecho' ? `<div class="mine" id="explica" style="white-space:pre-line"><b>Explicación</b>${esc(d.txt)}<button class="link" style="display:block" data-act="dudanota">Guardar en mi nota</button></div>` : '';
  if (espera) return `<span class="mu sm" role="status">${Encargos.apagado() ? 'Tu ordenador se ha apagado. Contestará cuando lo enciendas.' : 'Tu ordenador lo está pensando. Suele tardar un minuto; puedes seguir y volver luego.'}</span>${Encargos.apagado() ? '<span class="mu sm">O pregúntalo en Claude:</span>' + fuera : `<a class="link" target="_blank" rel="noopener noreferrer" href="${esc(paraClaude('facil'))}">Abrir Claude</a>`}`;
  const mal = S.duda || (d && d.estado === 'error' ? d.txt : '');
  if (!Encargos.encendido()) return `${res}${mal ? `<span class="mu sm" role="status">${esc(mal)}</span>` : ''}<span class="mu sm">Se abre Claude con la pregunta ya escrita. Solo tienes que enviarla.</span>${fuera}`;
  return `${res}${mal ? `<span class="mu sm" role="status">${esc(mal)}</span>` : ''}<span class="mu sm">${res ? '¿Sigue sin quedar claro?' : 'Te contesta aquí tu ordenador.'}</span>
    <div class="row wrap">${Object.keys(HELP).map(k => `<button class="chip" data-act="duda" data-k="${k}">${NOM[k]}</button>`).join('')}</div><a class="link" target="_blank" rel="noopener noreferrer" href="${esc(paraClaude('facil'))}">Abrir Claude</a>`;
}
function closeHelp() { S.duda = ''; S.help = null; render(); }
function vHelp() {
  if (!S.help) return '';
  return `<div class="shade" data-act="helpx"></div><section class="sheet" role="dialog" aria-label="Pedir ayuda">
    <div class="row sp"><h2 style="font-size:19px">¿Qué no ha quedado claro?</h2><button class="sx" style="flex:none" data-act="helpx" aria-label="Cerrar ayuda">✕</button></div>
    ${enLinea() ? dudaHtml() : '<span class="off"><i></i>Para preguntar a Claude hace falta internet. Puedes apuntarte la duda aquí.</span>'}
    <div data-send id="notaf" style="display:flex;flex-direction:column;gap:10px"><label class="mu sm" for="nota">Tu nota: una duda o la explicación que te haya servido</label>
    <textarea id="nota" maxlength="1500">${esc((prog(getT(notaTema())).extra || {})[notaClave()] || '')}</textarea><button type="button" class="btn" data-act="send">Guardar nota</button></div></section>`;
}

/* ---------- sugerencias ---------- */
function suggest(area, surprise) {
  const ya = new Set([...temas.flatMap(t => [t.title, t.query || '']), ...meta.pedidos.map(p => p.q)].map(norm));
  const banco = Object.entries(IDEAS).filter(([a]) => !area || a === area).flatMap(([a, L]) => L.map(([title, why]) => ({ title, why, area: a }))).filter(i => !ya.has(norm(i.title)));
  const antes = new Set((S.ideas || []).map(i => i.title)), frescas = banco.filter(i => !antes.has(i.title));
  const libres = shuffle(frescas.length >= (surprise ? 1 : 4) ? frescas : banco), vistas = new Set();
  S.ideas = surprise ? libres.slice(0, 1) : area ? libres.slice(0, 4) : [...libres.filter(i => !vistas.has(i.area) && vistas.add(i.area)), ...libres].filter((i, k, L) => L.indexOf(i) === k).slice(0, 4);
  S.msg = S.ideas.length ? '' : 'Ya has pedido todas las ideas de esta área. Escribe el tema que quieras en Inicio.'; render();
}

/* ---------- responder ---------- */
const nSay = v => String(+Number(v).toFixed(6)).replace('.', ',');
const rightText = q => q.t === 'num' ? nSay(q.answer) + (q.unit ? ' ' + q.unit : '') : q.t === 'order' ? q.items.join(' → ') : q.options[q.answer];
function newA(q) {
  let ord = shuffle((q.t === 'order' ? q.items : q.options || []).map((_, i) => i));
  if (q.t === 'order' && ord.every((v, i) => v === i)) ord.push(ord.shift());
  return { ord, seq: [], val: '', picked: null, ok: null };
}
function parseNum(s) {
  s = String(s).replace(/[\s%€$]/g, '').replace('−', '-');
  const f = s.match(/^(-?[\d.,]+)\/([\d.,]+)$/); if (f) return parseNum(f[1]) / parseNum(f[2]);
  if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
  s = s.replace(',', '.'); return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}
function answer(ok) {
  const a = curA(); if (!a || a.ok != null) return;
  a.ok = ok;
  if (S.view === 'review') { // cada respuesta se guarda al momento
    const rv = S.rv, it = rv.items[rv.i]; rv.res.push(ok);
    const cuenta = rv.name === 'Repaso' || ((meta.repaso || {}).ids || []).includes(idRep(it)), hoy = today();
    upd(it.tid, p => { p.review = p.review || {}; setReview(p.review, it.l + '-' + it.q, ok); if (cuenta) p.review[it.l + '-' + it.q].rep = hoy; p.answered = (p.answered || 0) + 1; p.correct = (p.correct || 0) + (ok ? 1 : 0); });
    logDay({ answered: 1, correct: ok ? 1 : 0 });
  } else { S.results.push(ok); keepPos(); }
  render();
  const st = app.querySelector('.stage'); if (st) st.scrollTop = st.scrollHeight; // que se vea la explicación
  else { const w = app.querySelector('.why'); if (w) w.scrollIntoView({ block: 'nearest' }); }
}

let posJob = null;
function keepPos() {
  if (S.view !== 'lesson' || S.phase === 'done' || S.peek) return;
  posJob = { tid: S.topicId, l: S.l, v: { c: S.card, ph: S.phase, r: [...S.results], qs: [...S.qs], ms: Date.now() - S.start } };
  flushPos();
}
function flushPos() { const j = posJob; posJob = null; if (j) upd(j.tid, p => { p.pos = p.pos || {}; p.pos[j.l] = j.v; }); }
const posOf = (t, l) => (prog(t).pos || {})[l] || null;

function pickQs(t, l) { // con más preguntas de las necesarias, elige las que van con tu nivel
  const qz = t.lessons[l].quiz, ix = qz.map((_, i) => i); if (qz.length <= 4) return ix;
  const tg = TARGET(accOf(t)), w = Object.fromEntries(ix.map(i => [i, Math.abs((qz[i].lvl || 2) - tg) + Math.random() * .9]));
  return ix.sort((a, b) => w[a] - w[b]).slice(0, 4).sort((a, b) => (qz[a].lvl || 2) - (qz[b].lvl || 2));
}
function openLesson(tid, l) {
  const t = getT(tid), L = t && t.lessons[l]; if (!L || !L.cards) return;
  const o = posOf(t, l), ok = o && Array.isArray(o.qs) && o.qs.length && o.qs.every(i => L.quiz[i]);
  Object.assign(S, { view: 'lesson', topicId: tid, l, card: 0, phase: 'cards', qi: 0, qs: pickQs(t, l), results: [], start: Date.now(), msg: '', peek: false, help: null });
  if (ok) { S.qs = [...o.qs]; S.results = [...(o.r || [])]; /* copias: lo guardado llega como solo lectura */ S.card = Math.min(o.c || 0, L.cards.length - 1); S.phase = o.ph === 'quiz' ? 'quiz' : 'cards'; S.start = Date.now() - (o.ms || 0); S.qi = S.results.length; }
  if (S.phase === 'quiz' && S.qi >= S.qs.length) return finishLesson();
  S.a = newA(L.quiz[S.qs[S.qi]] || L.quiz[S.qs[0]]);
  render(); scrollTo(0, 0);
}
function openCard(tid, l, c) { const t = getT(tid); if (!t || !t.lessons[l] || !t.lessons[l].cards) return; Object.assign(S, { view: 'lesson', topicId: tid, l, card: c, phase: 'cards', qi: 0, qs: [], results: [], a: null, start: Date.now(), msg: '', peek: true, help: null }); render(); }
function minutesSince(t0) { return Math.min(30, Math.max(1, Math.round((Date.now() - t0) / 60000))); }
function setReview(rev, key, ok) {
  const r = rev[key];
  if (ok && r && r.due > today()) { r.miss = false; return; } // repetir antes de tiempo no la aleja más
  const box = ok ? Math.min(INTERVALS.length - 1, (r ? r.box : -1) + 1) : 0;
  rev[key] = { box, due: addDays(today(), ok ? INTERVALS[box] : 1), miss: !ok, ...(r && r.rep ? { rep: r.rep } : {}) };
}
function finishLesson() {
  if (!getT(S.topicId)) return;
  posJob = null;
  const res = [...S.results], qs = [...S.qs], l = S.l, right = res.filter(Boolean).length, ahora = Date.now(); // copias: el guardado va después y S puede cambiar
  upd(S.topicId, p => {
    p.done = Array.from(new Set([...(p.done || []), l]));
    p.review = p.review || {}; p.pos = p.pos || {}; p.pos[l] = null;
    res.forEach((ok, k) => setReview(p.review, l + '-' + qs[k], ok));
    p.answered = (p.answered || 0) + res.length; p.correct = (p.correct || 0) + right; p.lastAt = ahora;
  });
  logDay({ lessons: 1, minutes: minutesSince(S.start), answered: S.results.length, correct: right });
  S.phase = 'done'; render();
}
function openReview(items, name) {
  S.rv = { items, name, i: 0, res: [], start: Date.now(), a: items.length ? newA(getT(items[0].tid).lessons[items[0].l].quiz[items[0].q]) : null };
  S.view = 'review'; S.help = null; S.msg = ''; render(); scrollTo(0, 0);
}
function startReview(tid) {
  openReview(repasoHoy(tid), 'Repaso');
}
function closeReview() { const rv = S.rv; if (rv && rv.start && rv.res.length) logDay({ minutes: minutesSince(rv.start) }); if (rv) rv.start = 0; }

/* ---------- vistas ---------- */
const msgBox = () => S.msg ? `<div class="note" role="status">${esc(S.msg)} <button class="link" data-act="clearmsg">Cerrar</button></div>` : '';
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const topicRow = t => {
  const n = (t.lessons || []).length, d = (prog(t).done || []).length, pc = pct(d, n);
  return `<button class="item" data-act="topic" data-id="${esc(t.id)}">
    <span class="row sp"><span style="font-weight:600">${esc(t.title)}</span><span class="mu sm" style="flex:none">${n + ' lecciones · ' + pc + ' %'}</span></span>
    <span class="bar"><i style="width:${pc}%;${pc === 100 ? 'background:var(--tl)' : ''}"></i></span></button>`;
};

const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function libHtml() {
  const ts = allTopics(), f = norm(S.find.trim());
  if (!S.saved && f.length < 2) return ts.map(topicRow).join('');
  const out = [];
  for (const t of ts) (t.lessons || []).forEach((l, i) => (l.cards || []).forEach((c, k) => {
    if (S.saved && !(prog(t).saved || []).includes(i + '-' + k)) return;
    const at = f.length < 2 ? 1 : norm(c.title).includes(f) ? 3 : norm(l.title + ' ' + t.title).includes(f) ? 2 : norm(c.body).includes(f) ? 1 : 0;
    if (at) out.push([at, `<button class="item" style="gap:3px" data-act="card" data-id="${esc(t.id)}" data-l="${i}" data-c="${k}"><span style="font-weight:600">${esc(c.title)}</span><span class="mu sm">${esc(t.title)} · Lección ${i + 1}</span></button>`]);
  }));
  if (!out.length) return `<p class="mu" style="margin:0">${S.saved && f.length < 2 ? 'Aún no has guardado tarjetas. Toca la estrella de cualquiera para tenerla aquí.' : 'No hay tarjetas que coincidan.'}</p>`;
  return out.sort((a, b) => b[0] - a[0]).slice(0, 40).map(x => x[1]).join('');
}

function vHome() {
  const ts = allTopics();
  const cont = ts.find(t => nextL(t) >= 0 && (prog(t).done || []).length > 0) || ts.find(t => nextL(t) >= 0);
  const due = repasoHoy().length;
  const lessonsTotal = ts.reduce((a, t) => a + (t.lessons || []).length, 0);
  return `${msgBox()}${avisoDrive()}
  ${enLinea() ? '' : '<span class="off" role="status"><i></i>Sin internet. Tus lecciones y tu repaso funcionan igual.</span>'}
  <div class="card" id="newTopic" data-send role="group" aria-label="Pedir un tema">
    <div class="row sp" style="align-items:flex-start"><label for="q"><h1 style="font-size:28px">¿Qué quieres aprender?</h1></label><button type="button" class="gear" data-act="go" data-v="settings" aria-label="Ajustes"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg></button></div>
    <input id="q" name="q" autocomplete="off" placeholder="Ej.: historia de Roma, cómo funciona la bolsa…" maxlength="120">
    <div class="row">
      <label for="lv" style="position:absolute;left:-9999px">Nivel</label>
      <select id="lv" name="lv" style="flex:1"><option value="auto">Nivel a mi medida</option><option value="basico">Nivel básico</option><option value="intermedio">Intermedio</option><option value="avanzado">Avanzado</option></select>
      <button type="button" data-act="send" class="btn">Pedir tema</button>
    </div>
    <div class="row sp"><span class="mu sm">${Encargos.encendido() ? 'Tu ordenador prepara el curso entero' : 'Claude prepara el curso entero'}</span><button type="button" class="link" style="white-space:nowrap;flex:none" data-act="go" data-v="discover">Sugiéreme uno</button></div>
  </div>
  ${encargosHtml('tema')}
  ${meta.pedidos.map((p, i) => `<div class="card" style="gap:10px"><div><span class="tag" style="color:var(--bl)">Tema pedido</span><h2 style="font-size:18px;margin-top:4px">${esc(p.q)}</h2></div>
    <span class="mu sm">${!enLinea() ? 'Guardado. Podrás enviarlo cuando vuelva internet.' : enviando === p.q ? 'Mirando si tu ordenador está encendido…' : Encargos.encendido() ? 'Tu ordenador está encendido y puede hacerlo.' : (Encargos.apagado() ? 'Tu ordenador está apagado o suspendido. ' : '') + 'Envíaselo a Claude Code. Cuando lo tenga listo, aparecerá solo en tu biblioteca.'}</span>
    <div class="row wrap">${enLinea() && enviando !== p.q ? `${Encargos.encendido() ? `<button class="btn sm" data-act="alpc" data-k="${i}">Hacerlo en mi ordenador</button>` : ''}<a class="btn ${Encargos.encendido() ? 'alt ' : ''}sm" target="_blank" rel="noopener noreferrer" href="${esc(paraClaudeCode(encargo(p)))}">Abrir Claude Code</a>` : ''}<button class="btn alt sm" data-act="copiaped" data-k="${i}">Copiar encargo</button><button class="link" style="color:var(--mu)" data-act="quitaped" data-k="${i}">Quitar</button></div></div>`).join('')}
  ${cont ? `<button class="card" style="text-align:left" data-act="lesson" data-id="${esc(cont.id)}" data-l="${nextL(cont)}">
      <span class="tag">Sigue donde lo dejaste</span>
      <span class="row sp"><span style="display:flex;flex-direction:column;gap:2px"><span style="font:600 20px 'Space Grotesk',sans-serif">${esc(cont.title)}</span><span class="mu sm">Lección ${nextL(cont) + 1} de ${cont.lessons.length} · ${esc(cont.lessons[nextL(cont)].title)}</span></span>
      <span class="btn" style="width:48px;padding:0;border-radius:50%;flex:none" aria-hidden="true">▶</span></span>
      <span class="bar"><i style="width:${pct((prog(cont).done || []).length, cont.lessons.length)}%"></i></span></button>` : ''}
  ${due ? `<button class="item" data-act="review"><span class="row sp"><span style="font-weight:600">Tienes ${due} ${due === 1 ? 'pregunta' : 'preguntas'} para repasar hoy</span><span class="link">Repasar</span></span></button>` : ''}
  <section style="display:flex;flex-direction:column;gap:10px">
    <div class="row sp"><h2 style="font-size:20px">Tu biblioteca</h2><span class="mu sm">${ts.length} temas · ${lessonsTotal} lecciones</span></div>
    ${ts.length ? `<div class="row"><input id="find" type="search" autocomplete="off" placeholder="Buscar en tus tarjetas" aria-label="Buscar en tus tarjetas" value="${esc(S.find)}" style="flex:1"><button class="chip" style="min-height:50px;border-radius:14px;flex:none;${S.saved ? 'border-color:var(--ac);color:var(--ac)' : ''}" data-act="saved" aria-pressed="${S.saved}">★ Guardadas</button></div>` : ''}
    ${!loaded ? '<p class="mu">Cargando tu biblioteca…</p>' : ts.length ? `<div id="lib" style="display:flex;flex-direction:column;gap:10px">${libHtml()}</div>` : '<p class="mu">Aún no tienes temas. Pide uno arriba o, si vienes de otro dispositivo, trae tu copia desde Ajustes.</p>'}
  </section>
  ${memMode ? '<p class="note">No se puede guardar en este momento: lo que hagas se perderá al cerrar la página.</p>' : ''}`;
}

function vTopic() {
  const t = getT(S.topicId);
  if (!t) return `<p class="mu">Este tema ya no existe.</p><button class="btn alt" data-act="go" data-v="home">Volver</button>`;
  const p = prog(t), n = t.lessons.length, d = (p.done || []).length, nx = nextL(t), due = repasoHoy(t.id).length;
  const srcs = t.lessons.some(l => l.src && l.src.length);
  return `${msgBox()}
  <div class="row sp"><button class="btn alt sm" data-act="go" data-v="home" aria-label="Volver al inicio">← Inicio</button><span class="mu sm">${t.level ? 'Nivel ' + esc(LEVELS[t.level]) : ''}</span></div>
  <div style="display:flex;flex-direction:column;gap:8px">
    ${t.area ? `<span class="tag">${esc(t.area)}</span>` : ''}
    <h1 style="font-size:30px">${esc(t.title)}</h1>
    ${t.summary ? `<p class="mu" style="margin:0">${esc(t.summary)}</p>` : ''}
    ${n ? `<div class="row"><div class="bar" style="flex:1"><i style="width:${pct(d, n)}%"></i></div><span class="mu sm">${d} de ${n}</span></div>` : ''}
  </div>
  <ol style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px">
    ${t.lessons.map((l, i) => { const dn = (p.done || []).includes(i), cur = i === nx; return `<li><button class="les ${dn ? 'done' : ''} ${cur ? 'cur' : ''}" data-act="lesson" data-id="${esc(t.id)}" data-l="${i}">
      <span class="n">${dn ? '✓' : i + 1}</span><span class="t" style="flex:1;font-size:15px;line-height:1.35">${esc(l.title)}</span><span class="mu sm" style="flex:none">${posOf(t, i) ? 'a medias' : l.minutes + ' min'}</span></button></li>`; }).join('')}
  </ol>
  <div class="row">
    <button class="btn alt" style="flex:1" data-act="review" data-id="${esc(t.id)}" ${due ? '' : 'disabled'}>Repaso (${due})</button>
    ${nx >= 0 ? `<button class="btn" style="flex:2" data-act="lesson" data-id="${esc(t.id)}" data-l="${nx}">${posOf(t, nx) || d ? 'Continuar' : 'Empezar'} lección ${nx + 1}</button>` : (n && d === n ? '<span class="btn alt" style="flex:2">Tema completado</span>' : '')}
  </div>
  ${d ? `<div class="card" style="gap:10px"><div><h2 style="font-size:17px">Reto</h2><span class="mu sm">${unseen(t).length ? '5 preguntas, primero las que aún no has visto.' : '5 preguntas de las que más te cuestan.'} Dificultad ${TNAME[TARGET(accOf(t))]}, según tus aciertos.</span></div>
    <div class="row wrap"><button class="btn alt sm" data-act="practice" data-id="${esc(t.id)}">Empezar el reto</button>${unseen(t).length || !enLinea() || Encargos.lista().some(e => e.tipo === 'preguntas' && e.tema === t.id && e.estado !== 'hecho') ? '' : Encargos.encendido() ? `<button class="btn alt sm" data-act="masp" data-id="${esc(t.id)}">Pedir preguntas nuevas</button>` : `<a class="btn alt sm" target="_blank" rel="noopener noreferrer" href="${esc(paraClaudeCode(encargoReto(t)))}">Pedir preguntas nuevas</a>`}</div></div>` : ''}
  ${encargosHtml('preguntas', t.id)}
  ${srcs ? '<span class="mu sm">Lecciones comprobadas en internet. Las fuentes están al final de cada una.</span>' : ''}
  <div class="row sp" style="margin-top:8px">${S.confirmDel ? `<span class="mu sm">¿Quitar este tema? Podrás recuperarlo en Ajustes.</span><span class="row"><button class="btn alt sm" data-act="nodel">No</button><button class="btn sm" style="background:var(--rd)" data-act="del">Quitar</button></span>` : `<button class="link" style="color:var(--mu)" data-act="askdel">Quitar tema</button>`}</div>`;
}

// Una pregunta de cualquier tipo, sin responder o ya corregida.
function qBody(q, a) {
  const dn = a.ok != null; let inner;
  if (q.t === 'num') inner = dn ? `<div class="ans ${a.ok ? 'ok' : 'ko'}">${esc(a.val)}${q.unit ? ' ' + esc(q.unit) : ''}</div>` : `<div class="numf" data-send><input id="num${S.view === 'review' ? 'r' + S.rv.i : 'l' + S.qi}" name="num" inputmode="decimal" autocomplete="off" placeholder="Tu respuesta" aria-label="Tu respuesta" value="${esc(a.val)}">${q.unit ? `<span>${esc(q.unit)}</span>` : ''}<button type="button" class="btn" data-act="send">Comprobar</button></div>${a.bad ? '<p class="mu sm" style="margin:0" role="status">Escribe un número, por ejemplo 12,5.</p>' : ''}`;
  else if (q.t === 'order') inner = dn ? `<div class="sel">${a.seq.map((k, i) => `<div class="opt ${k === i ? 'ok' : 'ko'}"><b>${i + 1}</b><span>${esc(q.items[k])}</span></div>`).join('')}</div>`
    : `<span class="mu sm">Toca los elementos en su orden.</span><div class="sel">${a.ord.map(k => { const i = a.seq.indexOf(k); return `<button class="opt ${i >= 0 ? 'in' : ''}" data-act="ord" data-k="${k}" aria-pressed="${i >= 0}"><b>${i >= 0 ? i + 1 : ''}</b><span>${esc(q.items[k])}</span></button>`; }).join('')}</div><button class="btn ${a.seq.length === q.items.length ? '' : 'wait'}" data-act="ordok">${a.seq.length === q.items.length ? 'Comprobar' : a.seq.length ? 'Faltan ' + (q.items.length - a.seq.length) + ' por ordenar' : 'Ordena todos para comprobar'}</button>`;
  else inner = `<div class="sel">${a.ord.map((k, i) => `<button class="opt ${!dn ? '' : k === q.answer ? 'ok' : k === a.picked ? 'ko' : ''}" data-act="pick" data-k="${k}" ${dn ? 'aria-disabled="true"' : ''}><b>${'ABCD'[i]}</b><span>${esc(q.options[k])}</span></button>`).join('')}</div>`;
  const right = q.t === 'num' ? 'Casi. Era ' + rightText(q) : q.t === 'order' ? 'Casi. El orden era: ' + rightText(q) : 'Casi. La buena es la ' + 'ABCD'[a.ord.indexOf(q.answer)];
  return `<h1 style="font-size:${q.q.length > 130 ? 20 : 23}px;line-height:1.25">${esc(q.q.replace(/_{2,}/g, '_____'))}</h1>${q.vis ? fig(q.vis, 'Imagen de la pregunta') : ''}${inner}
  ${dn ? `<div class="card why" style="background:rgba(255,255,255,.06);border-color:${a.ok ? '#3DDC84' : '#FF8A4C'}" role="status"><b>${a.ok ? 'Correcto' : esc(right)}</b><span style="color:#D6D8DD">${esc(q.why)}</span></div>` : ''}`;
}
const helpBtn = () => { const d = miDuda(); return `<button class="mid" data-act="help">${d && d.estado === 'hecho' ? 'Ver explicación' : 'No lo entiendo'}</button>`; };
const notaHtml = (t, k) => { const n = (prog(t).extra || {})[k]; return n ? `<div class="mine"><b>Tu nota</b>${esc(n)}<button class="link" style="display:block;color:var(--mu);font-weight:500" data-act="unkeep" data-k="${k}">Quitar</button></div>` : ''; };

function vLesson() {
  const t = getT(S.topicId); const L = t && t.lessons[S.l];
  if (!L) return `<p class="mu">Esta lección aún no está lista.</p><button class="btn alt" data-act="topic" data-id="${esc(S.topicId)}">Volver al tema</button>`;
  const nC = L.cards.length, nQ = S.qs.length, p = prog(t);
  const pos = S.phase === 'cards' ? S.card : S.phase === 'quiz' ? nC + S.qi : nC + nQ;
  const segs = `<div class="segs" aria-hidden="true">${[...L.cards.map(() => ''), ...S.qs.map(() => 'q')].map((c, i) => `<i class="${c} ${i <= pos ? 'on' : ''}"></i>`).join('')}</div>`;
  const ck = S.l + '-' + S.card, star = (p.saved || []).includes(ck);
  const head = `${segs}<div class="shead"><span>${esc(t.title)} · Lección ${S.l + 1}</span>${S.phase === 'cards' ? `<button class="sx ${star ? 'on' : ''}" data-act="star" aria-pressed="${star}" aria-label="Guardar tarjeta">${star ? '★' : '☆'}</button>` : ''}<button class="sx" ${S.peek ? 'data-act="go" data-v="home"' : `data-act="topic" data-id="${esc(t.id)}"`} aria-label="Cerrar lección">✕</button></div>`;
  const wrap = inner => `<section class="story" aria-label="Lección ${S.l + 1}: ${esc(L.title)}">${head}${inner}</section>`;
  if (S.phase === 'cards') {
    const c = L.cards[S.card], last = S.card === nC - 1;
    return wrap(`<div class="stage">
      ${S.card === 0 || S.peek ? `<span class="sm" style="color:var(--sa);font-weight:600">${esc(L.title)}</span>` : ''}
      <h1>${esc(c.title)}</h1><p class="body">${esc(c.body)}</p>${fig(c.vis, c.title)}
      ${notaHtml(t, ck)}</div>
      <div class="sfoot"><button data-act="prev" ${S.card ? '' : 'aria-disabled="true"'}>← Atrás</button>${helpBtn()}<button data-act="next">${!last ? 'Seguir →' : S.peek ? 'Cerrar' : 'Quiz →'}</button></div>`);
  }
  if (S.phase === 'quiz') {
    const q = L.quiz[S.qs[S.qi]], dn = S.a.ok != null, last = S.qi === nQ - 1;
    return wrap(`<div class="stage"><span class="sm" style="color:var(--sa);font-weight:600">Pregunta ${S.qi + 1} de ${nQ}</span>${qBody(q, S.a)}${dn ? notaHtml(t, S.l + '-q' + S.qs[S.qi]) : ''}</div>
      <div class="sfoot">${dn ? `<span></span>${helpBtn()}<button data-act="qnext">${last ? 'Terminar' : 'Seguir'} →</button>` : '<button data-act="back">← Tarjetas</button><span></span>'}</div>`);
  }
  const ok = S.results.filter(Boolean).length, nx = nextL(t);
  return wrap(`<div class="stage"><span class="sm" style="color:var(--sa);font-weight:600">Lección completada</span><h1>${ok} de ${S.results.length} correctas</h1>
    <p class="body">${esc(L.title)}. Las preguntas volverán en tu repaso justo antes de que se te olviden.</p>
    ${L.src && L.src.length ? `<div class="src"><b style="font-size:13px;color:var(--mu)">Fuentes consultadas</b>${L.src.map(x => `<a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">${esc(x.t)}</a>`).join('')}</div>` : ''}</div>
    <div class="row"><button class="btn alt" style="flex:1;background:rgba(255,255,255,.12);color:#fff" data-act="topic" data-id="${esc(t.id)}">Ver tema</button>
    ${nx >= 0 ? `<button class="btn" style="flex:2;background:var(--sa)" data-act="lesson" data-id="${esc(t.id)}" data-l="${nx}">Lección ${nx + 1}</button>` : '<button class="btn" style="flex:2;background:var(--sa)" data-act="go" data-v="discover">Buscar otro tema</button>'}</div>`);
}

function vReview() {
  const rv = S.rv;
  if (!rv) {
    const ts = allTopics(), due = repasoHoy().length, quedan = ts.flatMap(dueItems).length;
    const nextDue = ts.flatMap(t => Object.values(prog(t).review || {}).map(r => r.due)).filter(x => x > today()).sort()[0];
    return `${msgBox()}<h1 style="font-size:28px">Repaso</h1>
    <div class="card"><h2 style="font-size:22px">${due ? due + (due === 1 ? ' pregunta toca hoy' : ' preguntas tocan hoy') : quedan ? 'Repaso de hoy hecho' : 'Nada que repasar hoy'}</h2>
    <p class="mu" style="margin:0">${due ? `Son ${Nucleo.TOPE} al día como mucho, y mañana tocan otras aunque hoy no las hagas. Si aciertas una, tarda más en volver; si la fallas, vuelve antes.` : quedan ? 'Mañana tendrás otras.' : nextDue ? 'El próximo repaso es el ' + esc(nextDue.split('-').reverse().join('/')) + '.' : 'Termina lecciones y sus preguntas aparecerán aquí.'}</p>
    ${due ? '<button class="btn" data-act="review">Empezar repaso</button>' : ''}</div>`;
  }
  if (!rv.items.length) { S.rv = null; return vReview(); }
  if (rv.finished) {
    const ok = rv.res.filter(Boolean).length, left = repasoHoy().length, tid = rv.items[0].tid;
    return `<div class="card"><span class="tag">${esc(rv.name)} terminado</span><h1 style="font-size:28px">${ok} de ${rv.res.length} correctas</h1><p class="mu" style="margin:0">${ok < rv.res.length ? 'Las falladas volverán pronto.' : 'Todas bien. Tardarán más en volver.'}</p></div>
    ${rv.name === 'Reto' ? `<button class="btn alt" data-act="topic" data-id="${esc(tid)}">Volver al tema</button>` : left ? `<button class="btn alt" data-act="review">Seguir repasando (${left})</button>` : ''}
    <button class="btn" data-act="go" data-v="home">Volver al inicio</button>`;
  }
  const it = rv.items[rv.i], t = getT(it.tid), q = t && t.lessons[it.l].quiz[it.q];
  if (!q) { S.rv = null; return vReview(); }
  return `<div class="row sp"><button class="btn alt sm" data-act="endrv">Salir</button><span class="mu sm">${rv.i + 1} de ${rv.items.length}</span></div>
  <span class="tag" style="color:var(--bl)">${esc(rv.name)} · ${esc(t.title)}</span>
  ${qBody(q, rv.a)}${rv.a.ok != null ? notaHtml(t, it.l + '-q' + it.q) : ''}
  ${rv.a.ok != null ? `<div class="row"><button class="btn alt" style="flex:1" data-act="help">No lo entiendo</button><button class="btn" style="flex:1" data-act="rvnext">${rv.i === rv.items.length - 1 ? 'Terminar' : 'Siguiente'}</button></div>` : ''}`;
}

function vDiscover() {
  const areas = Object.keys(IDEAS);
  return `${msgBox()}<h1 style="font-size:28px">¿No sabes qué aprender?</h1>
  <p class="mu" style="margin:0">Ideas que aún no tienes en tu biblioteca. Elige una y pídesela a Claude Code.</p>
  <div class="row"><button class="btn" style="flex:1" data-act="ideas" >Sugiéreme temas</button><button class="btn alt" style="flex:1" data-act="surprise" >Sorpréndeme</button></div>
  ${(S.ideas || []).map((i, k) => `<div class="card" style="gap:6px"><span class="sm" style="color:var(--bl)">${esc(i.why)}</span><h2 style="font-size:19px">${esc(i.title)}</h2>
    <div class="row sp"><span class="mu sm">${esc(i.area)}</span><button class="btn alt sm" data-act="mkidea" data-k="${k}">Pedir tema</button></div></div>`).join('')}
  <section style="display:flex;flex-direction:column;gap:10px"><span class="mu sm" style="font-weight:600">O explora un área</span>
  <div class="row wrap">${areas.map(a => `<button class="chip" data-act="area" data-a="${esc(a)}"  ${S.area === a ? 'style="border-color:var(--ac)"' : ''}>${esc(a)}</button>`).join('')}</div></section>`;
}

function vStats() {
  const ts = allTopics();
  const dd = Object.keys(days).filter(k => days[k] && (days[k].lessons || days[k].answered));
  let streak = 0, cur = (days[today()] && (days[today()].lessons || days[today()].answered)) ? today() : addDays(today(), -1);
  while (dd.includes(cur)) { streak++; cur = addDays(cur, -1); }
  const lessons = ts.reduce((a, t) => a + (prog(t).done || []).length, 0);
  const ans = ts.reduce((a, t) => a + (prog(t).answered || 0), 0), cor = ts.reduce((a, t) => a + (prog(t).correct || 0), 0);
  const wk = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6));
  const mins = wk.map(d => (days[d] && days[d].minutes) || 0), mx = Math.max(10, ...mins);
  const dn = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
  const byT = ts.filter(t => prog(t).answered).map(t => ({ t: t.title, p: pct(prog(t).correct, prog(t).answered), n: prog(t).answered })).sort((a, b) => b.p - a.p);
  const weak = ts.flatMap(t => { const by = {}; Object.entries(prog(t).review || {}).forEach(([k, r]) => { if (r.miss) { const l = k.split('-')[0]; by[l] = (by[l] || 0) + 1; } }); return Object.entries(by).map(([l, n]) => ({ t: (t.lessons[l] || {}).title || '', s: t.title, n })); }).sort((a, b) => b.n - a.n).slice(0, 4);
  const totalMin = Object.values(days).reduce((a, d) => a + (d.minutes || 0), 0);
  return `<h1 style="font-size:28px">Tus estadísticas</h1>
  <div class="kpi"><div><span class="mu sm">Racha</span><b>${streak} ${streak === 1 ? 'día' : 'días'}</b></div><div><span class="mu sm">Lecciones hechas</span><b>${lessons}</b></div>
  <div><span class="mu sm">Temas</span><b>${ts.length}</b></div><div><span class="mu sm">Acierto medio</span><b>${ans ? pct(cor, ans) + ' %' : '–'}</b></div></div>
  <div class="card"><div class="row sp"><h2 style="font-size:16px">Minutos los últimos 7 días</h2><span class="mu sm">${mins.reduce((a, b) => a + b, 0)} min · ${totalMin} en total</span></div>
  <div class="cols">${wk.map((d, i) => { const [y, m, dd2] = d.split('-').map(Number); return `<div><span>${mins[i] || ''}</span><i style="height:${Math.max(4, Math.round(mins[i] / mx * 76))}px;${mins[i] ? '' : 'background:#262932'}"></i><span>${dn[new Date(y, m - 1, dd2).getDay()]}</span></div>`; }).join('')}</div></div>
  <div class="card"><div class="row sp"><h2 style="font-size:16px">Acierto por tema</h2><span class="mu sm">${ans} respuestas</span></div>
  ${byT.length ? byT.map(x => `<div style="display:flex;flex-direction:column;gap:5px"><div class="row sp sm"><span>${esc(x.t)}</span><span class="mu">${x.p} %</span></div><div class="bar"><i style="width:${x.p}%;background:${x.p >= 80 ? 'var(--tl)' : x.p >= 60 ? 'var(--ac)' : 'var(--or)'}"></i></div></div>`).join('') : '<p class="mu" style="margin:0">Haz tu primera lección para ver tus aciertos.</p>'}</div>
  ${weak.length ? `<div class="card"><h2 style="font-size:16px">Lo que más se te resiste</h2>${weak.map(w => `<div class="row sp sm"><span>${esc(w.t)}<br><span class="mu sm">${esc(w.s)}</span></span><span class="mu" style="flex:none">${w.n} ${w.n === 1 ? 'fallada' : 'falladas'}</span></div>`).join('')}<span class="mu sm">Volverán en tu repaso.</span></div>` : ''}
  <button class="btn alt" data-act="go" data-v="settings">Ajustes y copias</button>`;
}

const fechaEs = ms => ms ? new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function vSettings() {
  const dias = meta.copia ? Math.floor((Date.now() - meta.copia) / 864e5) : null;
  return `${msgBox()}<div class="row sp"><h1 style="font-size:28px">Ajustes</h1><button class="btn alt sm" data-act="go" data-v="home">← Inicio</button></div>
  ${instalada() ? '' : '<div class="card"><div class="set"><b>Ponla en tu pantalla de inicio</b><span class="mu sm">En el iPhone, abre esta página en Safari, toca Compartir y luego «Añadir a pantalla de inicio». Hazlo antes de traer tu copia: la app instalada guarda sus propios datos.</span></div></div>'}
  ${memMode ? '' : driveHtml()}
  <div class="card"><div class="set"><b>Copia de seguridad</b><span class="mu sm">${Sincro.conectado() ? 'Un archivo con todo, aparte de la copia de Drive.' : 'Tu progreso solo está en este dispositivo.'} ${dias == null ? 'Aún no has guardado ninguna copia.' : dias === 0 ? 'Última copia: hoy.' : `Última copia: ${fechaEs(meta.copia)}.`}</span></div>
    <button class="btn" data-act="exportar">Guardar una copia</button>
    <label class="btn alt" for="archivo">Traer una copia o un tema</label><input id="archivo" type="file" accept=".json,application/json">
    ${meta.hayAntes ? '<button class="link" data-act="deshacer">Deshacer la última copia que trajiste</button>' : ''}</div>
  <div class="card"><div class="set"><b>Temas</b><span class="mu sm">${temas.length} en este dispositivo.${meta.mirado ? ' Última comprobación: ' + new Date(meta.mirado).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '.' : ''}</span></div>
    <button class="btn alt" data-act="mirar">Buscar temas nuevos</button>
    ${meta.ocultos.length ? `<button class="link" data-act="recuperar">Recuperar ${meta.ocultos.length === 1 ? 'el tema quitado' : `los ${meta.ocultos.length} temas quitados`}</button>` : ''}</div>
  <div class="card"><div class="set"><b>Versión</b><span class="mu sm">${esc(document.querySelector('meta[name=version]').content)}</span></div><button class="btn alt" data-act="version">Buscar actualización</button></div>`;
}

/* ---------- copia en Drive ---------- */
let copiasDrive = null, volver = null; // copias de otros días y la que se está a punto de recuperar
const horaEs = ms => new Date(ms).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
function textoDrive() {
  const e = Sincro.estado();
  return e.tipo === 'copiando' ? 'Copiando…' : e.tipo === 'bien' ? 'Todo copiado.' : e.tipo === 'sinred' ? 'Sin conexión con Google. Se copiará cuando vuelva.' : e.tipo === 'error' ? e.texto : 'Pendiente de copiar.';
}
const ultimaDrive = () => { const h = Sincro.estado().hora; return h ? ` Última copia: ${horaEs(h)}.` : ''; };
const nombreCopia = n => { const d = /(\d{4})-(\d\d)-(\d\d)/.exec(n); return d ? `${/^antes/.test(n) ? 'Antes de recuperar, ' : ''}${d[3]}/${d[2]}/${d[1]}` : n; };
const resumenDoc = d => { const P = Object.values(d.progreso), n = P.reduce((a, p) => a + p.done.length, 0), r = P.reduce((a, p) => a + p.answered, 0); return `${n} ${n === 1 ? 'lección hecha' : 'lecciones hechas'} y ${r} ${r === 1 ? 'respuesta' : 'respuestas'}`; };
function driveHtml() {
  if (!Sincro.conectado()) return `<div class="card" id="drive"><div class="set"><b>Copia en Drive</b><span class="mu sm">Conéctalo para que tu progreso se copie solo en tu Drive y sea el mismo en todos tus dispositivos.</span></div>
    <button class="btn" data-act="qr">Leer el código QR</button>
    <div data-send id="codigof" style="display:flex;flex-direction:column;gap:8px"><label class="mu sm" for="codigo">O pega aquí el código</label><input id="codigo" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn alt" data-act="send">Conectar</button></div></div>`;
  return `<div class="card" id="drive"><div class="set"><b>Copia en Drive</b><span class="mu sm" id="drivet" role="status">${esc(textoDrive() + ultimaDrive())}</span></div>
    ${volver ? `<p class="body sm" style="margin:0">¿Volver a la copia del ${esc(volver.nombre)}? Tiene ${resumenDoc(volver.doc)}; ahora tienes ${resumenDoc({ progreso: progresos() })}. Quedará así en todos tus dispositivos. Podrás deshacerlo.</p><button class="btn" data-act="volversi">Volver a esa copia</button><button class="btn alt" data-act="volverno">Cancelar</button>`
    : `<button class="btn" data-act="copiarya">Copiar ahora</button>
    ${copiasDrive ? copiasDrive.length ? copiasDrive.map((c, i) => `<button class="btn alt" data-act="vercopia" data-k="${i}">${esc(nombreCopia(c.nombre))}</button>`).join('') : '<span class="mu sm">Aún no hay copias de otros días.</span>' : '<button class="btn alt" data-act="vercopias">Recuperar una copia de otro día</button>'}
    ${S.confirmDel ? '<span class="mu sm">Lo que tienes se queda aquí y en Drive, pero dejará de copiarse. Para volver a conectar necesitarás el código.</span><button class="btn alt" data-act="descon">Sí, desconectar</button>' : '<button class="link" data-act="askdel">Desconectar este dispositivo</button>'}`}</div>`;
}
const avisoDrive = () => Sincro.estado().grave ? `<div class="note" role="alert">Tu progreso no se está copiando. ${esc(Sincro.estado().texto)} <button class="link" data-act="go" data-v="settings">Ver en Ajustes</button></div>` : '';
let gravePintado = false;
function pintarDrive() {
  const e = document.getElementById('drivet'); if (e) e.textContent = textoDrive() + ultimaDrive();
  const g = !!Sincro.estado().grave; if (g !== gravePintado) { gravePintado = g; bg(); }
}
async function conectarDrive(texto) {
  const vaciar = () => { const i = document.getElementById('codigo'); if (i) i.value = ''; }; // si se queda el malo, el siguiente se pega detrás
  if (!Drive.leerCodigo(texto)) { vaciar(); return flash('Ese código no es de Bocado o está incompleto.'); }
  flash('Conectando…');
  try { await Sincro.conectar(texto); Encargos.mirar(); copiasDrive = volver = null; vaciar(); flash('Conectado a tu Drive.'); } catch (e) { if (e.tipo === 'clave') vaciar(); flash(Drive.explicar(e)); }
}
// El lector de QR solo se carga si se usa. La cámara va fuera de #app para que ningún redibujo la corte.
let pararQR = null;
function cerrarQR() { const d = document.getElementById('qr'); if (d) d.remove(); if (pararQR) pararQR(); pararQR = null; }
async function abrirQR() {
  cerrarQR(); const d = document.createElement('div'); d.id = 'qr'; d.className = 'sheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Leer el código QR');
  d.innerHTML = '<b>Leer el código QR</b><p class="mu sm" role="status" style="margin:0">Apunta a la pantalla del ordenador.</p><video playsinline muted style="width:100%;max-height:50vh;border-radius:14px;background:#000"></video><button class="btn alt" data-act="qrx">Cancelar</button>'; document.body.append(d);
  const di = t => { d.querySelector('p').textContent = t; };
  try {
    if (typeof jsQR === 'undefined') await new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'qr/jsQR.js'; s.onload = ok; s.onerror = () => mal(new Error('lector')); document.head.append(s); });
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('cámara');
    const flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }), v = d.querySelector('video'); let activo = true;
    const parar = () => { activo = false; flujo.getTracks().forEach(t => t.stop()); v.srcObject = null; };
    if (!d.isConnected) return parar(); pararQR = parar;
    v.srcObject = flujo; await v.play(); const l = document.createElement('canvas'), g = l.getContext('2d', { willReadFrequently: true });
    (function mirar() {
      if (!activo) return;
      if (v.videoWidth) {
        const k = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight)); l.width = Math.round(v.videoWidth * k); l.height = Math.round(v.videoHeight * k); g.drawImage(v, 0, 0, l.width, l.height);
        const r = jsQR(g.getImageData(0, 0, l.width, l.height).data, l.width, l.height, { inversionAttempts: 'dontInvert' });
        if (r && r.data) { if (Drive.leerCodigo(r.data)) { cerrarQR(); return conectarDrive(r.data); } di('Ese código no es el de Bocado.'); }
      }
      setTimeout(mirar, 150);
    })();
  } catch (e) { if (!d.isConnected) return; if (pararQR) pararQR(); pararQR = null; d.querySelector('video').remove(); di('No he podido abrir la cámara. Dale permiso o pega el código.'); }
}
async function verCopias() { try { flash('Buscando copias…'); copiasDrive = (await Sincro.pedir('copias')).copias; S.msg = ''; } catch (e) { S.msg = Drive.explicar(e); } render(); }
async function verCopia(c) {
  try {
    flash('Trayendo la copia…'); const doc = JSON.parse((await Sincro.pedir('copia', { id: c.id })).datos), mal = Nucleo.revisarNube(doc); if (mal) throw { tipo: mal };
    volver = { nombre: nombreCopia(c.nombre), doc: { progreso: doc.progreso, dias: doc.dias } }; S.msg = '';
  } catch (e) { S.msg = e instanceof SyntaxError ? 'Esa copia está dañada.' : Drive.explicar(e); }
  render();
}
async function volverA() {
  const v = volver; volver = null; copiasDrive = null;
  const antes = { temas: clon(temas), progreso: clon(progresos()), dias: clon(days), ocultos: [...meta.ocultos] };
  if (await guardar(async () => { await Almacen.meta('antes', antes); await Almacen.meta('hayAntes', true); await Sincro.imponer(v.doc); })) { await cargar(); flash(`Hecho. Todo está como en la copia del ${v.nombre}.`); render(); }
}

/* ---------- copias ---------- */
async function exportar() {
  const datos = JSON.stringify({ app: 'bocado', version: 1, fecha: new Date().toISOString(), temas, dias: days });
  const nombre = `bocado-copia-${today()}.json`, a = new File([datos], nombre, { type: 'application/json' });
  try {
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [a] })) await navigator.share({ files: [a] });
    else { const l = document.createElement('a'); l.href = URL.createObjectURL(a); l.download = nombre; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 10000); }
  } catch (e) { if (e && e.name !== 'AbortError') flash('No se ha podido guardar la copia: ' + e.message); return; }
  await apuntar('copia', Date.now()); flash('Copia guardada. Déjala en un sitio seguro, como iCloud o Drive.');
}
const progresos = () => ({ ...sueltos, ...Object.fromEntries(temas.filter(t => t.progress).map(t => [t.id, t.progress])) });
async function importar(archivo) {
  let c; try { c = Nucleo.leerCopia(JSON.parse(await archivo.text()), fig); } catch (e) { return flash(e instanceof SyntaxError ? 'Ese archivo no se puede leer.' : e.message); }
  if (memMode) return flash('Este navegador no deja guardar datos, así que no puedo traer la copia.');
  const antes = { temas: clon(temas), progreso: clon(progresos()), dias: clon(days), ocultos: [...meta.ocultos] };
  const T = new Map(temas.map(t => [t.id, t])), P = progresos();
  for (const t of c.temas) { const mio = T.get(t.id); T.set(t.id, mio && mio.huella ? mio : Nucleo.contenido(t)); if (t.progress) P[t.id] = Nucleo.unirProgreso(P[t.id], t.progress); }
  const nuevo = { temas: [...T.values()].map(t => Nucleo.contenido(t)), progreso: P, dias: Nucleo.unirDias(days, c.dias) };
  const ok = await guardar(async () => { await Almacen.meta('antes', antes); await Almacen.meta('hayAntes', true); await Almacen.sustituir(nuevo); }).then(copiarLuego);
  if (!ok) return;
  const ids = c.temas.map(t => t.id); meta.hayAntes = true; await apuntar('ocultos', meta.ocultos.filter(x => !ids.includes(x)));
  await cargar(); flash(`Traído: ${c.temas.length} ${c.temas.length === 1 ? 'tema' : 'temas'}${Object.keys(c.dias).length ? ` y ${Object.keys(c.dias).length} días de estadísticas` : ''}. Lo que ya tenías aquí se ha conservado.`);
  bajarTemas();
}
async function deshacer() {
  const a = (await Almacen.leer()).meta.antes; if (!a) return;
  if (await guardar(async () => { if (Sincro.conectado()) await Sincro.imponer({ progreso: a.progreso, dias: a.dias }); await Almacen.sustituir(a); await Almacen.meta('hayAntes', false); await Almacen.meta('ocultos', a.ocultos); await Almacen.meta('antes', null); })) { await cargar(); flash('Hecho. Todo está como antes de traer la copia.'); }
}


function fitStory() {
  if (typeof Vis !== 'undefined') Vis.fit(app);
  const st = app.querySelector('.stage'); if (!st) return;
  const more = () => st.classList.toggle('more', st.scrollHeight - st.clientHeight - st.scrollTop > 12);
  more(); st.onscroll = more;
}
addEventListener('resize', fitStory);
document.fonts.addEventListener('loadingdone', fitStory);

function render() {
  if (held(2)) return;
  waiting = 0; if (porLeer && !estudiando()) releer();
  const v = S.view;
  const f = document.activeElement, keep = [...app.querySelectorAll('input[id]:not([type=file]),select[id],textarea[id]')].map(e => [e.id, e.value]);
  const fid = f && app.contains(f) && f.id, sel = fid && f.selectionStart, oldSt = app.querySelector('.stage'), sk = S.view + S.topicId + S.l + S.phase + S.card + S.qi, top = oldSt && render.sk === sk ? oldSt.scrollTop : 0;
  render.sk = sk;
  app.innerHTML = (v === 'topic' ? vTopic() : v === 'lesson' ? vLesson() : v === 'review' ? vReview() : v === 'discover' ? vDiscover() : v === 'stats' ? vStats() : v === 'settings' ? vSettings() : vHome()) + vHelp();
  keep.forEach(([id, val]) => { const e = document.getElementById(id); if (e && val && id !== 'find') e.value = val; });
  if (fid) { const e = document.getElementById(fid); if (e) { e.focus({ preventScroll: true }); try { e.setSelectionRange(sel, sel); } catch (x) {} } }
  if (top) { const st = app.querySelector('.stage'); if (st) st.scrollTop = top; }
  document.body.classList.toggle('instory', v === 'lesson' && !!(getT(S.topicId) && getT(S.topicId).lessons[S.l]));
  fitStory();
  const map = { home: 'home', topic: 'home', lesson: 'home', settings: 'stats', review: 'review', discover: 'discover', stats: 'stats' };
  document.querySelectorAll('nav button').forEach(b => b.dataset.v === map[v] ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}

// Sin <form>: hay ventanas que bloquean los envíos de formulario sin avisar.
function send(box) {
  if (!box) return;
  if (box.id === 'notaf') { const k = notaClave(), v = box.querySelector('textarea').value.trim().slice(0, 1500); upd(notaTema(), p => { p.extra = { ...(p.extra || {}), [k]: v }; }); return closeHelp(); }
  const i = box.querySelector('input'), v = i.value.trim();
  if (box.id === 'codigof') return conectarDrive(v);
  if (box.id === 'newTopic') { if (v) createTopic(v, box.querySelector('select').value || 'auto'); else i.focus(); }
  else {
    const q = curQ(), a = curA(), n = parseNum(v); a.val = v;
    if (!Number.isFinite(n)) { a.bad = true; return render(); }
    answer(Math.abs(n - q.answer) <= q.tol + 1e-9 + Math.abs(q.answer) * 1e-6);
  }
}
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input')) { const b = e.target.closest('[data-send]'); if (b) { e.preventDefault(); send(b); } } });
document.addEventListener('input', e => { if (e.target.id === 'find') { S.find = e.target.value; const el = document.getElementById('lib'); if (el) el.innerHTML = libHtml(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { keepPos(); flushPos(); } else { if (Date.now() - meta.mirado > 3e5) bajarTemas(); if (sw) sw.update().catch(() => {}); } });
document.addEventListener('change', e => { if (e.target.id === 'archivo' && e.target.files[0]) importar(e.target.files[0]); });
/* En el móvil no se espera al «click» del navegador, que se pierde si el dedo se mueve un poco,
   si se cierra el teclado o si la pantalla cambia entre medias: el toque se resuelve aquí al levantar el dedo. */
let lastTap = 0, lastScroll = 0;
document.addEventListener('scroll', () => { lastScroll = Date.now(); }, { capture: true, passive: true });
const scrolled = () => { const st = app.querySelector('.stage,.log'); return (st ? st.scrollTop : 0) + scrollY; };
document.addEventListener('touchstart', e => {
  if (e.touches.length > 1) { touch = null; return; }
  const t = e.touches[0];
  touch = { el: e.target, x: t.clientX, y: t.clientY, at: Date.now(), top: scrolled(), moving: Date.now() - lastScroll < 100, far: false };
}, { passive: true });
document.addEventListener('touchmove', e => { if (!touch) return; const t = e.touches[0]; if (Math.hypot(t.clientX - touch.x, t.clientY - touch.y) > 18) touch.far = true; }, { passive: true });
document.addEventListener('touchcancel', () => { touch = null; settle(); }, { passive: true });
document.addEventListener('touchend', e => {
  const t = touch; touch = null;
  if (t && !t.far && !t.moving && Date.now() - t.at < 1200 && Math.abs(scrolled() - t.top) < 12) {
    const el = t.el.isConnected ? t.el : document.elementFromPoint(t.x, t.y);
    if (el && !el.closest('a,input,select,textarea,label') && el.closest('button,[data-act],.stage')) {
      if (e.cancelable) e.preventDefault();
      lastTap = Date.now();
      onTap({ target: el, clientX: t.x });
    }
  }
  settle();
}, { passive: false });
document.addEventListener('click', e => { if (e.detail && Date.now() - lastTap < 700) { e.preventDefault(); return; } onTap(e); });
function onTap(e) {
  if (e.target.closest('a')) return;
  let b = e.target.closest('[data-act]');
  if (S.view === 'lesson' && !S.help && e.target.closest('.stage')) { // como en las historias: tocar a la izquierda vuelve, en el resto avanza
    if (S.phase === 'cards' && !b) b = app.querySelector(e.clientX < innerWidth * .3 && S.card ? '[data-act="prev"]' : '[data-act="next"]');
    else if (S.phase === 'quiz' && S.a.ok != null && (!b || b.dataset.act === 'pick')) b = app.querySelector('[data-act="qnext"]');
  }
  if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
  const a = b.dataset.act;
  if (S.view === 'lesson' && (a === 'go' || a === 'topic' || a === 'lesson')) { keepPos(); flushPos(); }
  if (S.view === 'review' && (a === 'go' || a === 'topic')) { closeReview(); S.rv = null; }
  if (a === 'send') return send(b.closest('[data-send]'));
  if (a === 'go') { cerrarQR(); copiasDrive = volver = null; S.view = b.dataset.v; S.rv = null; S.confirmDel = false; render(); scrollTo(0, 0); }
  else if (a === 'clearmsg') { S.msg = ''; render(); }
  else if (a === 'topic') { S.view = 'topic'; S.topicId = b.dataset.id; S.confirmDel = false; render(); scrollTo(0, 0); }
  else if (a === 'lesson') openLesson(b.dataset.id, Number(b.dataset.l));
  else if (a === 'askdel') { S.confirmDel = true; render(); }
  else if (a === 'nodel') { S.confirmDel = false; render(); }
  else if (a === 'del') {
    const id = S.topicId, ocultos = [...new Set([...meta.ocultos, id])];
    guardar(() => Almacen.quitarTema(id, ocultos)).then(ok => { // la pantalla cambia cuando ya está guardado
      if (!ok && !memMode) return;
      const t = getT(id); if (t && t.progress) sueltos[id] = t.progress;
      temas = temas.filter(x => x.id !== id); meta = { ...meta, ocultos };
      S.view = 'home'; S.confirmDel = false; render(); scrollTo(0, 0);
    });
  }
  else if (a === 'recuperar') { apuntar('ocultos', []); bajarTemas(true); }
  else if (a === 'mirar') bajarTemas(true);
  else if (a === 'exportar') exportar();
  else if (a === 'copiarya') Sincro.sincronizar();
  else if (a === 'qr') abrirQR();
  else if (a === 'qrx') cerrarQR();
  else if (a === 'vercopias') verCopias();
  else if (a === 'vercopia') verCopia(copiasDrive[Number(b.dataset.k)]);
  else if (a === 'volversi') volverA();
  else if (a === 'volverno') { volver = null; render(); }
  else if (a === 'descon') { S.confirmDel = false; Sincro.desconectar().then(() => { Encargos.mirar(); copiasDrive = volver = null; render(); }); }
  else if (a === 'deshacer') deshacer();
  else if (a === 'version') buscarVersion();
  else if (a === 'alpc') alOrdenador(meta.pedidos[Number(b.dataset.k)]);
  else if (a === 'reint') reintentar(b.dataset.id);
  else if (a === 'acode') aClaudeCode(b.dataset.id);
  else if (a === 'quitaenc') quitarEncargo(b.dataset.id);
  else if (a === 'masp') pedirPreguntas(b.dataset.id);
  else if (a === 'duda') preguntarDuda(b.dataset.k);
  else if (a === 'dudanota') { const d = miDuda(), k = notaClave(); if (d) { const ya = (prog(getT(notaTema())).extra || {})[k], v = ((ya ? ya + '\n\n' : '') + d.txt).slice(0, 1500); upd(notaTema(), p => { p.extra = { ...(p.extra || {}), [k]: v }; }); closeHelp(); } }
  else if (a === 'copiaped') copiar(encargo(meta.pedidos[Number(b.dataset.k)]), 'Encargo copiado. Pégalo en Claude Code, en el proyecto Bocado.');
  else if (a === 'quitaped') { apuntar('pedidos', meta.pedidos.filter((_, i) => i !== Number(b.dataset.k))); render(); }
  else if (a === 'next') {
    const L = getT(S.topicId).lessons[S.l];
    if (S.card < L.cards.length - 1) S.card++;
    else if (S.peek) { S.view = 'home'; return render(); }
    else { S.phase = 'quiz'; S.qi = S.results.length; if (S.qi >= S.qs.length) return finishLesson(); S.a = newA(curQ()); }
    keepPos(); render();
  }
  else if (a === 'prev') { if (S.card) S.card--; keepPos(); render(); }
  else if (a === 'back') { S.phase = 'cards'; S.card = getT(S.topicId).lessons[S.l].cards.length - 1; keepPos(); render(); }
  else if (a === 'pick') { const x = curA(), k = Number(b.dataset.k); if (x.ok != null) return; x.picked = k; answer(k === curQ().answer); }
  else if (a === 'ord') { const x = curA(), k = Number(b.dataset.k), i = x.seq.indexOf(k); if (i >= 0) x.seq.splice(i, 1); else x.seq.push(k); render(); }
  else if (a === 'ordok') { if (curA().seq.length < curQ().items.length) return; answer(curA().seq.every((k, i) => k === i)); }
  else if (a === 'qnext') { if (S.qi < S.qs.length - 1) { S.qi++; S.a = newA(curQ()); keepPos(); render(); } else finishLesson(); }
  else if (a === 'star') { const k = S.l + '-' + S.card, quita = (prog(getT(S.topicId)).saved || []).includes(k); upd(S.topicId, p => { const s = (p.saved || []).filter(x => x !== k); p.saved = quita ? s : [...s, k]; }); render(); }
  else if (a === 'saved') { S.saved = !S.saved; render(); }
  else if (a === 'card') openCard(b.dataset.id, Number(b.dataset.l), Number(b.dataset.c));
  else if (a === 'practice') practice(b.dataset.id);
  else if (a === 'help') { S.help = true; render(); }
  else if (a === 'helpx') closeHelp();
  else if (a === 'unkeep') { const k = b.dataset.k; upd(notaTema(), p => { p.extra = { ...(p.extra || {}), [k]: '' }; }); render(); }
  else if (a === 'review') startReview(b.dataset.id);
  else if (a === 'rvnext') { const rv = S.rv; if (rv.i < rv.items.length - 1) { rv.i++; rv.a = newA(curQ()); } else { closeReview(); rv.finished = true; } render(); scrollTo(0, 0); }
  else if (a === 'endrv') { const rv = S.rv; closeReview(); if (rv.res.length) rv.finished = true; else S.rv = null; render(); }
  else if (a === 'ideas') { S.area = ''; suggest('', false); }
  else if (a === 'area') { S.area = b.dataset.a; suggest(b.dataset.a, false); }
  else if (a === 'surprise') suggest(S.area, true);
  else if (a === 'mkidea') { const i = S.ideas[Number(b.dataset.k)]; if (i) createTopic(i.title, 'auto'); }
}
document.addEventListener('keydown', e => {
  if (S.view !== 'lesson' || e.target.closest('input,select,textarea')) return;
  if (S.help) { if (e.key === 'Escape') closeHelp(); return; }
  const sel = e.key === 'ArrowRight' ? (S.phase === 'cards' ? '[data-act="next"]' : '[data-act="qnext"]') : e.key === 'ArrowLeft' && S.phase === 'cards' ? '[data-act="prev"]' : e.key === 'Escape' ? '[aria-label="Cerrar lección"]' : '';
  const el = sel && app.querySelector(sel); if (el) { e.preventDefault(); el.click(); }
});

async function cargar() {
  let g, c; do { c = cola; await c; g = await Almacen.leer(); } while (c !== cola); // si entre medias se ha guardado algo, se lee otra vez
  const ids = new Set(g.temas.map(t => t.id));
  temas = g.temas; days = g.dias; sueltos = Object.fromEntries(Object.entries(g.progreso).filter(([id]) => !ids.has(id)));
  meta = { pedidos: g.meta.pedidos || [], ocultos: g.meta.ocultos || [], copia: g.meta.copia || 0, mirado: g.meta.mirado || 0, hayAntes: g.meta.hayAntes === true, encargos: g.meta.encargos || [], repaso: g.meta.repaso };
}
// Drive u otra ventana ha cambiado algo: se vuelve a leer, pero nunca a mitad de una lección o un repaso
let porLeer = false;
const estudiando = () => S.view === 'lesson' || S.view === 'review';
function releer() {
  if (estudiando()) { porLeer = true; return Promise.resolve(); }
  porLeer = false; return cargar().then(bg).catch(oops);
}
if (canal) canal.onmessage = () => releer();

/* ---------- versión nueva: se descarga entera y entra cuando tú lo dices ---------- */
let sw = null, recargar = false;
const barra = document.getElementById('nueva');
const pintarVersion = () => { barra.hidden = !(sw && sw.waiting && navigator.serviceWorker.controller); };
barra.querySelector('button').addEventListener('click', () => { if (sw && sw.waiting) { recargar = true; sw.waiting.postMessage('actualizar'); } });
async function buscarVersion() {
  if (!sw) return flash('Esta forma de abrir Bocado no se actualiza sola.');
  try { await sw.update(); } catch (e) { return flash('Ahora no he podido mirar si hay una versión nueva.'); }
  setTimeout(() => { pintarVersion(); if (barra.hidden && !sw.installing) flash('Ya tienes la última versión.'); }, 1200);
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recargar) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(r => { sw = r; pintarVersion(); r.addEventListener('updatefound', () => { const n = r.installing; if (n) n.addEventListener('statechange', pintarVersion); }); }).catch(() => {});
}
addEventListener('online', () => { bg(); bajarTemas(); });
addEventListener('offline', bg);

async function init() {
  render();
  try { await Almacen.abrir(); await cargar(); }
  catch (e) { memMode = true; }
  loaded = true; render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  bajarTemas();
  if (!memMode) Sincro.iniciar({ aplicado: () => { if (canal) canal.postMessage('cambio'); return releer(); }, avisar: pintarDrive }).then(() => { Encargos.iniciar({ cambio: encargosCambian, conexion: Sincro.conexion, pendiente: () => meta.pedidos.length > 0 }, meta.encargos); bg(); });
}
init();
}
