// Reglas sin pantalla: las usan la app, las herramientas (Node) y las pruebas, para que digan siempre lo mismo.
const Nucleo = (() => {
  const NIVELES = { basico: 'básico', intermedio: 'intermedio', avanzado: 'avanzado' };
  const RE_ID = /^[a-z0-9][a-z0-9-]{2,59}$/;
  const esObjeto = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const texto = s => typeof s === 'string' && s.trim().length > 0;

  // Deja una pregunta en su forma segura, o null si no se puede usar. dibuja(vis) devuelve '' si la imagen falla.
  function pregunta(q, dibuja) {
    if (!esObjeto(q) || !texto(q.q)) return null;
    const o = { q: String(q.q), why: String(q.why || ''), lvl: [1, 2, 3].includes(Number(q.lvl)) ? Number(q.lvl) : 2 };
    if (q.vis) {
      const v = (Array.isArray(q.vis) ? q.vis : [q.vis]).slice(0, 2);
      if (JSON.stringify(v).length > 12000 || !dibuja(v, o.q)) return null;
      o.vis = v;
    }
    if (q.t === 'num') {
      const a = Number(q.answer);
      if (q.answer === '' || q.answer == null || typeof q.answer === 'boolean' || !Number.isFinite(a)) return null;
      return { ...o, t: 'num', answer: a, tol: Math.abs(Number(q.tol)) || 0, unit: String(q.unit || '').slice(0, 14) };
    }
    if (q.t === 'order') {
      const it = Array.isArray(q.items) ? q.items.map(String) : [];
      return it.length < 3 || it.length > 6 || new Set(it).size !== it.length ? null : { ...o, t: 'order', items: it };
    }
    const op = Array.isArray(q.options) ? q.options.map(String) : [], a = Number(q.answer);
    if (op.length < 3 || op.length > 4 || new Set(op).size !== op.length || q.answer == null || !Number.isInteger(a) || a < 0 || a >= op.length) return null;
    return { ...o, options: op, answer: a };
  }

  // Lista de fallos de un tema (vacía si está bien). Es lo que mira la publicación y lo que mira la app al recibirlo.
  function fallosTema(t, dibuja) {
    const f = [], di = m => f.push(m);
    if (!esObjeto(t)) return ['no es un tema'];
    if (!RE_ID.test(t.id || '')) di('id: solo minúsculas sin tildes, números y guiones (3 a 60)');
    if (!texto(t.title) || t.title.length > 60) di('title: hace falta, con 60 letras como mucho');
    if (!NIVELES[t.level]) di('level: basico, intermedio o avanzado');
    if (!Array.isArray(t.lessons) || !t.lessons.length || t.lessons.length > 14) { di('lessons: de 1 a 14 lecciones'); return f; }
    t.lessons.forEach((l, i) => {
      const L = `lección ${i + 1}`;
      if (!esObjeto(l) || !texto(l.title)) return di(`${L}: falta el título`);
      if (!Array.isArray(l.cards) || l.cards.length < 3 || l.cards.length > 8) di(`${L}: de 3 a 8 tarjetas`);
      else l.cards.forEach((c, k) => {
        if (!esObjeto(c) || !texto(c.title) || !texto(c.body)) return di(`${L}, tarjeta ${k + 1}: faltan título o texto`);
        if (c.vis != null && (!Array.isArray(c.vis) || !c.vis.length || JSON.stringify(c.vis).length > 12000 || !dibuja(c.vis, c.title))) di(`${L}, tarjeta ${k + 1} («${c.title}»): la imagen no se puede dibujar`);
      });
      if (!Array.isArray(l.quiz) || l.quiz.length < 3) di(`${L}: hacen falta 3 preguntas o más`);
      else l.quiz.forEach((q, k) => { if (!pregunta(q, dibuja)) di(`${L}, pregunta ${k + 1}: mal formada («${String((q && q.q) || '').slice(0, 50)}»)`); });
      if (l.src != null && (!Array.isArray(l.src) || l.src.some(x => !esObjeto(x) || !/^https:\/\//.test(x.u || '') || !texto(x.t)))) di(`${L}: cada fuente necesita t (título) y u (dirección https)`);
    });
    return f;
  }
  const contenido = t => ({
    id: t.id, title: String(t.title), area: String(t.area || ''), level: t.level, summary: String(t.summary || ''), web: t.web === true,
    ...(t.query ? { query: String(t.query) } : {}), createdAt: Number(t.createdAt) || 0, ...(t.huella ? { huella: t.huella } : {}),
    lessons: t.lessons.map(l => ({
      title: String(l.title), goal: String(l.goal || ''), minutes: Math.min(10, Math.max(2, Number(l.minutes) || 5)),
      cards: l.cards.map(c => ({ title: String(c.title), body: String(c.body), vis: c.vis || null })), quiz: l.quiz.map(q => ({ ...q })), ...(l.src && l.src.length ? { src: l.src } : {})
    }))
  });

  /* ---------- progreso ---------- */
  const progresoVacio = () => ({ done: [], answered: 0, correct: 0, review: {} });
  // Junta el progreso de dos sitios sin perder nada: manda lo más reciente (`at`) y se conserva lo que solo está en el otro.
  function unirProgreso(a, b) {
    if (!a) return b || progresoVacio(); if (!b) return a;
    const [v, n] = (a.at || 0) > (b.at || 0) ? [b, a] : [a, b], mas = (a.answered || 0) >= (b.answered || 0) ? a : b;
    return {
      ...v, ...n, done: [...new Set([...(v.done || []), ...(n.done || [])])].sort((x, y) => x - y),
      answered: mas.answered || 0, correct: mas.correct || 0, review: { ...(v.review || {}), ...(n.review || {}) },
      saved: n.saved || v.saved || [], extra: { ...(v.extra || {}), ...(n.extra || {}) }, pos: { ...(v.pos || {}), ...(n.pos || {}) }, at: n.at || 0
    };
  }
  const CAMPOS_DIA = ['minutes', 'lessons', 'answered', 'correct'];
  function unirDias(a, b) {
    const r = { ...a };
    for (const d in b) r[d] = Object.fromEntries(CAMPOS_DIA.map(k => [k, Math.max((a[d] || {})[k] || 0, b[d][k] || 0)]));
    return r;
  }

  /* ---------- lo mismo en varios dispositivos ---------- */
  // Texto que no depende del orden en que se guardaron las cosas
  const estable = v => Array.isArray(v) ? '[' + v.map(estable).join() + ']' : esObjeto(v) ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + estable(v[k])).join() + '}' : JSON.stringify(v === undefined ? null : v);
  const igual = (a, b) => estable(a) === estable(b);
  // Dato a dato: vale el lado que lo cambió desde la base; si fueron los dos, lo decide `gano`. Que me falte algo no es haberlo borrado.
  function unirMapa(b, m, s, gano) {
    const r = { ...s };
    for (const k in m) if (!igual(m[k], b[k]) && (gano || !(k in s) || igual(s[k], b[k]))) r[k] = m[k];
    return r;
  }
  const lista = L => Object.fromEntries((L || []).map(x => [x, true]));
  const sumar = (b, m, s) => (s || 0) + Math.max(0, (m || 0) - (b || 0)); // lo de Drive más lo que he sumado yo
  function unirTresProgreso(b, m, s) {
    b = b || progresoVacio(); s = s || progresoVacio();
    const gano = (m.at || 0) >= (s.at || 0), B = lista(b.saved), M = lista(m.saved), Z = lista(s.saved), answered = sumar(b.answered, m.answered, s.answered);
    return {
      ...(gano ? { ...s, ...m } : { ...m, ...s }), done: [...new Set([...(s.done || []), ...(m.done || []).filter(x => !(b.done || []).includes(x))])].sort((x, y) => x - y),
      answered, correct: Math.min(answered, sumar(b.correct, m.correct, s.correct)),
      review: unirMapa(b.review || {}, m.review || {}, s.review || {}, gano), extra: unirMapa(b.extra || {}, m.extra || {}, s.extra || {}, gano), pos: unirMapa(b.pos || {}, m.pos || {}, s.pos || {}, gano),
      saved: [...new Set([...(s.saved || []), ...(m.saved || [])])].filter(x => B[x] ? M[x] && Z[x] : true), // quitar una estrella sí cuenta
      at: Math.max(m.at || 0, s.at || 0), ...(m.lastAt || s.lastAt ? { lastAt: Math.max(m.lastAt || 0, s.lastAt || 0) } : {})
    };
  }
  // base: cómo estaba todo la última vez que este dispositivo y Drive coincidieron (null si es la primera vez)
  function unirTres(base, mio, suyo) {
    if (!base) {
      const progreso = { ...suyo.progreso }; for (const id in mio.progreso) progreso[id] = unirProgreso(mio.progreso[id], suyo.progreso[id]);
      return { progreso, dias: unirDias(suyo.dias, mio.dias) };
    }
    const progreso = { ...suyo.progreso }, dias = { ...suyo.dias };
    for (const id in mio.progreso) if (!igual(mio.progreso[id], base.progreso[id])) progreso[id] = unirTresProgreso(base.progreso[id], mio.progreso[id], suyo.progreso[id]);
    for (const d in mio.dias) if (!igual(mio.dias[d], base.dias[d])) dias[d] = Object.fromEntries(CAMPOS_DIA.map(k => [k, sumar((base.dias[d] || {})[k], mio.dias[d][k], (suyo.dias[d] || {})[k])]));
    return { progreso, dias };
  }
  // Lo que llega de Drive se comprueba entero antes de tocar nada. Devuelve '' si está bien, 'nuevo' o 'roto'.
  const CLAVE_P = /^\d+-q?\d+$/, mapaDe = (o, k, v) => o == null || (esObjeto(o) && Object.entries(o).every(([a, b]) => k.test(a) && v(b)));
  function revisarNube(j) {
    if (!esObjeto(j) || !Number.isInteger(j.formato)) return 'roto';
    if (j.formato > 1) return 'nuevo';
    const bien = esObjeto(j.progreso) && esObjeto(j.dias) && (j.envios == null || esObjeto(j.envios)) &&
      Object.entries(j.progreso).every(([id, p]) => RE_ID.test(id) && !fallosProgreso(p) && (p.at == null || Number.isFinite(p.at)) && (p.lastAt == null || Number.isFinite(p.lastAt)) && (p.saved == null || (Array.isArray(p.saved) && p.saved.every(x => CLAVE_P.test(x)))) && mapaDe(p.extra, CLAVE_P, x => typeof x === 'string') && mapaDe(p.pos, /^\d+$/, x => x == null || (esObjeto(x) && (x.qs == null || Array.isArray(x.qs)) && (x.r == null || Array.isArray(x.r))))) &&
      Object.entries(j.dias).every(([d, v]) => /^\d{4}-\d\d-\d\d$/.test(d) && esObjeto(v) && Object.values(v).every(n => Number.isFinite(n) && n >= 0));
    return bien ? '' : 'roto';
  }
  const fallosProgreso = p => {
    if (!esObjeto(p)) return 'no es un progreso';
    if (!Array.isArray(p.done) || p.done.some(x => !Number.isInteger(x) || x < 0)) return 'lecciones hechas';
    if (!esObjeto(p.review) || Object.entries(p.review).some(([k, r]) => !/^\d+-\d+$/.test(k) || !esObjeto(r) || !/^\d{4}-\d\d-\d\d$/.test(r.due || '') || !Number.isInteger(r.box))) return 'repaso';
    if (![p.answered, p.correct].every(x => Number.isInteger(x) && x >= 0) || p.correct > p.answered) return 'aciertos';
    return '';
  };
  // Lee una copia completa o un tema suelto. Devuelve { temas, dias } o lanza un error con el motivo.
  function leerCopia(j, dibuja) {
    if (esObjeto(j) && Array.isArray(j.lessons)) j = { app: 'bocado', version: 1, temas: [j], dias: {} };
    if (!esObjeto(j) || j.app !== 'bocado' || !Array.isArray(j.temas)) throw new Error('Este archivo no es de Bocado.');
    if (Number(j.version) > 1) throw new Error('Esta copia es de una versión más nueva de Bocado. Actualiza la app.');
    const temas = j.temas.map(t => {
      const f = fallosTema(t, dibuja); if (f.length) throw new Error(`El tema «${(t && t.title) || '?'}» tiene un fallo: ${f[0]}.`);
      if (t.progress != null) { const g = fallosProgreso(t.progress); if (g) throw new Error(`El progreso de «${t.title}» no se entiende (${g}).`); }
      return { ...contenido(t), progress: t.progress || null };
    });
    const dias = {};
    for (const [d, v] of Object.entries(esObjeto(j.dias) ? j.dias : {})) if (/^\d{4}-\d\d-\d\d$/.test(d) && esObjeto(v)) dias[d] = Object.fromEntries(CAMPOS_DIA.map(k => [k, Math.max(0, Number(v[k]) || 0)]));
    return { temas, dias };
  }
  // Las preguntas de repaso de hoy: TOPE como mucho, contando las ya contestadas (hechas). Lo que sobra espera su turno.
  // toca: [{ id, due, miss }] lo pendiente. antes: { d, ids, visto } lo que se guardó la última vez; visto dice qué día salió cada una.
  // Primero las que llevan más tiempo sin salir; las de la última vez, solo si no hay otras. No depende del azar: dos dispositivos en el mismo punto eligen lo mismo.
  const TOPE = 5;
  function repasoDeHoy(toca, antes, hoy, hechas) {
    const T = new Map(toca.map(x => [x.id, x])), a = antes || { d: '', ids: [], visto: {} }, mismo = a.d === hoy, V = a.visto || {};
    const mezcla = s => { let h = 7; for (const c of s) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; return Math.imul(h ^ (h >>> 15), 2654435761) >>> 0; };
    const ids = mismo ? a.ids.filter(id => T.has(id)).slice(0, Math.max(0, TOPE - hechas)) : [], ultimas = new Set(mismo ? [] : a.ids), cuando = x => V[x.id] || x.due;
    const cola = toca.filter(x => !ids.includes(x.id)).sort((x, y) => ultimas.has(x.id) - ultimas.has(y.id) || (cuando(x) < cuando(y) ? -1 : cuando(x) > cuando(y) ? 1 : 0) || !!y.miss - !!x.miss || mezcla(x.id) - mezcla(y.id));
    ids.push(...cola.slice(0, Math.max(0, TOPE - hechas - ids.length)).map(x => x.id));
    const visto = {}; for (const x of toca) if (ids.includes(x.id)) visto[x.id] = hoy; else if (V[x.id]) visto[x.id] = V[x.id];
    return { d: hoy, ids, visto };
  }
  return { NIVELES, RE_ID, TOPE, repasoDeHoy, pregunta, fallosTema, contenido, progresoVacio, unirProgreso, unirDias, unirTres, igual, revisarNube, leerCopia };
})();
if (typeof module !== 'undefined') module.exports = Nucleo;
