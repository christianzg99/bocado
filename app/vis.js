// Dibuja las imágenes de las tarjetas a partir de una descripción (JSON): fórmulas, gráficas, tablas, esquemas.
// Vis.render(bloques) devuelve HTML, o '' si algo no se puede dibujar: la tarjeta va entonces sin imagen.
const Vis = (() => {
  const C = { ac: '#C6F432', tl: '#5EE3C1', or: '#FF8A4C', bl: '#8FA9FF', rd: '#FF6B6B', mu: '#8B8F9A', ink: '#F2F2F0' };
  const col = c => C[c] || C.ac;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { v = Number(v); if (!Number.isFinite(v)) throw new Error('número'); return v; };
  const r1 = v => Math.round(v * 10) / 10;
  const fmt = v => String(Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('es-ES') : +v.toPrecision(4)).replace(/^(-?\d+)\.(\d+)$/, '$1,$2').replace('-', '−');
  let uid = 0;

  /* ---- expresiones matemáticas: "normal(x,0,1)", "2x^2+1"… sin eval ---- */
  const lg = z => { if (z < .5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * z))) - lg(1 - z); z -= 1; const g = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; let a = .99999999999980993; g.forEach((c, i) => { a += c / (z + i + 1); }); const t = z + 7.5; return .5 * Math.log(2 * Math.PI) + (z + .5) * Math.log(t) - t + Math.log(a); };
  const Phi = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989422804 * Math.exp(-z * z / 2), p = d * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - p : p; };
  const FN = {
    exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, atan: Math.atan, floor: Math.floor, min: Math.min, max: Math.max,
    normal: (x, m = 0, s = 1) => Math.exp(-(((x - m) / s) ** 2) / 2) / (s * Math.sqrt(2 * Math.PI)), cdf: (x, m = 0, s = 1) => Phi((x - m) / s),
    binom: (k, n, p) => k < 0 || k > n ? 0 : Math.exp(lg(n + 1) - lg(k + 1) - lg(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p)),
    poisson: (k, l) => k < 0 ? 0 : Math.exp(k * Math.log(l) - l - lg(k + 1)), expo: (x, l) => x < 0 ? 0 : l * Math.exp(-l * x),
    beta: (x, a, b) => x <= 0 || x >= 1 ? (a === 1 && b === 1 ? 1 : 0) : Math.exp(lg(a + b) - lg(a) - lg(b) + (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x)),
    unif: (x, a, b) => x >= a && x <= b ? 1 / (b - a) : 0, logistic: x => 1 / (1 + Math.exp(-x)),
    student: (x, v) => Math.exp(lg((v + 1) / 2) - lg(v / 2)) / Math.sqrt(v * Math.PI) * (1 + x * x / v) ** (-(v + 1) / 2),
  };
  const compile = src => {
    const tk = String(src).toLowerCase().match(/\d+\.?\d*(?:e[-+]?\d+)?|\.\d+|[a-z]\w*|[-+*/^(),]|\S/g) || []; let i = 0;
    const eat = c => { if (tk[i] !== c) throw new Error('expresión'); i++; };
    const add = () => { let a = mul(); while (tk[i] === '+' || tk[i] === '-') { const o = tk[i++], l = a, r = mul(); a = o === '+' ? x => l(x) + r(x) : x => l(x) - r(x); } return a; };
    const mul = () => { let a = un(); for (;;) { const c = tk[i]; if (c === '*' || c === '/') { i++; const l = a, r = un(); a = c === '*' ? x => l(x) * r(x) : x => l(x) / r(x); } else if (c && /^[a-z\d.(]/.test(c)) { const l = a, r = pow(); a = x => l(x) * r(x); } else return a; } };
    const un = () => { if (tk[i] === '-') { i++; const a = un(); return x => -a(x); } if (tk[i] === '+') i++; return pow(); };
    const pow = () => { const a = at(); if (tk[i] === '^') { i++; const b = un(); return x => a(x) ** b(x); } return a; };
    const at = () => {
      const c = tk[i++]; if (c === undefined) throw new Error('expresión');
      if (/^[\d.]/.test(c)) { const v = num(c); return () => v; }
      if (c === '(') { const a = add(); eat(')'); return a; }
      if (c === 'x' || c === 'k') return x => x; if (c === 'pi') return () => Math.PI; if (c === 'e') return () => Math.E;
      if (Object.hasOwn(FN, c)) { eat('('); const as = [add()]; while (tk[i] === ',') { i++; as.push(add()); } eat(')'); const f = FN[c]; return x => f(...as.map(a => a(x))); }
      throw new Error('expresión: ' + c);
    };
    const f = add(); if (i < tk.length) throw new Error('expresión'); return f;
  };

  const svg = (w, h, inner) => `<svg class="vs" viewBox="0 0 ${w} ${h}" style="aspect-ratio:${w}/${h}" aria-hidden="true">${inner}</svg>`;
  const tx = (x, y, s, o = {}) => `<text x="${r1(x)}" y="${r1(y)}" font-size="${o.z || 12}" fill="${o.c || '#B9BCC5'}" text-anchor="${/^(start|end)$/.test(o.a) ? o.a : 'middle'}"${o.b ? ' font-weight="600"' : ''}${o.halo === false ? '' : ' stroke="#17191F" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke"'}>${esc(s)}</text>`;
  const nice = (a, b, n) => { const st = (b - a) / n, m = 10 ** Math.floor(Math.log10(st)), s = [1, 2, 2.5, 5, 10].find(k => k * m >= st) * m, o = []; for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-6; v += s) o.push(+v.toPrecision(10)); return o; };
  const wide = s => String(s).length * 6.6;

  /* ---- gráfica con ejes ---- */
  const plot = o => {
    const W = o.w || 340, H = Math.min(260, o.h || 180), [x0, x1] = o.x.map(num), it = (o.items || []).slice(0, 80); if (!(x1 > x0)) throw new Error('rango');
    it.forEach(i => { if (i.f) i._f = compile(i.f); });
    const N = 160, xs = Array.from({ length: N + 1 }, (_, i) => x0 + (x1 - x0) * i / N);
    let y0, y1;
    if (o.y) [y0, y1] = o.y.map(num); else {
      const ys = [0]; it.forEach(i => { if (i._f) (i.k === 'bars' ? stepsOf(i, x0, x1) : xs).forEach(x => { const v = i._f(x); if (Number.isFinite(v)) ys.push(v); }); if (Array.isArray(i.d)) i.d.forEach(p => ys.push(num(p[1]))); if (Array.isArray(i.y)) ys.push(...i.y.map(num)); });
      y0 = Math.min(...ys); y1 = Math.max(...ys); y1 += (y1 - y0) * .14 || 1;
    }
    const yt = o.yt === true ? nice(y0, y1, 3).map(v => [v, fmt(v)]) : Array.isArray(o.yt) ? o.yt.map(t => Array.isArray(t) ? t : [t, fmt(t)]) : [];
    const xt = o.xt === false ? [] : Array.isArray(o.xt) ? o.xt.map(t => Array.isArray(t) ? t : [t, fmt(t)]) : nice(x0, x1, Math.min(8, W / 46)).map(v => [v, fmt(v)]);
    const L = yt.length ? 10 + Math.max(...yt.map(t => wide(t[1]))) : 8, R = 10, T = (o.title ? 22 : it.some(i => i.k === 'v' && i.label && !i.up && !i.a) ? 18 : 8) + (o.yl ? 14 : 0), B = (xt.length ? 20 : 6) + (o.xl ? 16 : 0);
    const X = v => L + (num(v) - x0) / (x1 - x0) * (W - L - R), Y = v => H - B - (num(v) - y0) / (y1 - y0) * (H - T - B), cy = v => Math.max(T - 4, Math.min(H - B + 2, Y(v)));
    const base = Y(Math.max(y0, Math.min(y1, 0)));
    let s = '';
    yt.forEach(t => { s += `<line x1="${L}" x2="${W - R}" y1="${r1(Y(t[0]))}" y2="${r1(Y(t[0]))}" stroke="#262932"/>` + tx(L - 5, Y(t[0]) + 4, t[1], { a: 'end', z: 11 }); });
    if (o.base !== false) s += `<line x1="${L}" x2="${W - R}" y1="${r1(base)}" y2="${r1(base)}" stroke="#565A66" stroke-width="1.2"/>`;
    const path = pts => { let d = '', pen = false; pts.forEach(([a, b]) => { if (!Number.isFinite(b)) { pen = false; return; } d += (pen ? 'L' : 'M') + r1(X(a)) + ' ' + r1(Math.max(T - 20, Math.min(H + 20, Y(b)))); pen = true; }); return d; };
    let top = '';
    it.forEach(i => {
      const c = col(i.c), da = i.dash ? ' stroke-dasharray="5 4"' : '';
      if (i.k === 'fn') {
        if (i.fill) { const [a, b] = i.fill.map(num), p = xs.filter(x => x > a && x < b); p.unshift(Math.max(a, x0)); p.push(Math.min(b, x1)); while (p.length > 2 && !Number.isFinite(i._f(p[0]))) p.shift(); s += `<path d="M${r1(X(p[0]))} ${r1(base)}${p.map(x => 'L' + r1(X(x)) + ' ' + r1(cy(i._f(x)))).join('')}L${r1(X(p[p.length - 1]))} ${r1(base)}Z" fill="${c}" fill-opacity="${i.op || .3}"/>`; }
        if (!i.noline) s += `<path d="${path(xs.map(x => [x, i._f(x)]))}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"${da}/>`;
        if (i.label) { const a = i.at ?? (x0 + x1) / 2; top += tx(X(a), cy(i._f(a)) - 7, i.label, { c, b: 1 }); }
      } else if (i.k === 'bars') {
        const st = i.step || 1, bw = (X(x0 + st) - X(x0)) * (i.tight ? .94 : .72), d = i._f ? stepsOf(i, x0, x1).map(x => [x, i._f(x)]) : i.d, hi = i.hi && i.hi.map(num);
        d.forEach(([x, v]) => { const y = cy(v), on = !hi || hi.some(h => Math.abs(h - x) < 1e-6); s += `<rect x="${r1(X(x) - bw / 2)}" y="${r1(Math.min(y, base))}" width="${r1(bw)}" height="${r1(Math.max(.5, Math.abs(base - y)))}" rx="${Math.min(3, bw / 4)}" fill="${c}" fill-opacity="${i.op || (on ? 1 : .3)}"/>`; });
      } else if (i.k === 'pts') { const d = i._f ? stepsOf(i, x0, x1).map(x => [x, i._f(x)]) : i.d; d.forEach(([a, b]) => { if (a < x0 || a > x1 || b < y0 || b > y1) return; s += `<circle cx="${r1(X(a))}" cy="${r1(Y(b))}" r="${i.r || 4}" fill="${c}"/>`; });
      } else if (i.k === 'line') { s += `<path d="${path(i.d.map(p => p.map(num)))}" fill="none" stroke="${c}" stroke-width="${i.sw || 2.4}" stroke-linejoin="round" stroke-linecap="round"${da}/>`; if (i.label) { const p = i.d[i.d.length - 1]; top += tx(Math.min(X(p[0]), W - R - wide(i.label) / 2), Y(p[1]) - 8, i.label, { c, b: 1 }); }
      } else if (i.k === 'v') { const up = i.up || 0; s += `<line x1="${r1(X(i.x))}" x2="${r1(X(i.x))}" y1="${r1(T + up)}" y2="${r1(H - B)}" stroke="${c}" stroke-width="1.8"${i.solid ? '' : ' stroke-dasharray="4 4"'}/>`; if (i.label) { const hw = wide(i.label) / 2, px = X(i.x), a = i.a || 'middle'; top += tx(a === 'middle' ? Math.max(hw + 2, Math.min(W - hw - 2, px)) : px + (a === 'start' ? 5 : -5), T + up + (a === 'middle' ? -2 : 9), i.label, { c, b: 1, a }); }
      } else if (i.k === 'h') { s += `<line x1="${L}" x2="${W - R}" y1="${r1(Y(i.y))}" y2="${r1(Y(i.y))}" stroke="${c}" stroke-width="1.8" stroke-dasharray="5 4"/>`; if (i.label) top += tx(i.a === 'start' ? L + 4 : W - R - 2, Y(i.y) - 6, i.label, { c, b: 1, a: i.a === 'start' ? 'start' : 'end' });
      } else if (i.k === 'rect') { const a = X(i.x[0]), b = X(i.x[1]), p = Y(i.y[1]), q = Y(i.y[0]); s += `<rect x="${r1(a)}" y="${r1(p)}" width="${r1(b - a)}" height="${r1(q - p)}" fill="${c}" fill-opacity="${i.op || .3}" stroke="${c}" stroke-width="1.4"/>`; if (i.s) top += tx((a + b) / 2, (p + q) / 2 + 4, i.s, { c: C.ink, b: 1, halo: false });
      } else if (i.k === 'int') { const y = Y(i.at), a = X(i.a), b = X(i.b); s += `<path d="M${r1(a)} ${r1(y)}H${r1(b)}M${r1(a)} ${r1(y - (i.cap || 5))}v${2 * (i.cap || 5)}M${r1(b)} ${r1(y - (i.cap || 5))}v${2 * (i.cap || 5)}" stroke="${c}" stroke-width="${i.sw || 2.4}" fill="none"/>`; if (i.m != null) s += `<circle cx="${r1(X(i.m))}" cy="${r1(y)}" r="${i.r || 4.5}" fill="${c}"/>`; if (i.label) top += tx((a + b) / 2, y - 11, i.label, { c, b: 1 });
      } else if (i.k === 'arrow') { const [a, b] = [X(i.a[0]), Y(i.a[1])], [p, q] = [X(i.b[0]), Y(i.b[1])]; s += arrow(a, b, p, q, c, i.both); if (i.label) top += tx((a + p) / 2, (b + q) / 2 - 7, i.label, { c, b: 1 });
      } else if (i.k === 'txt') top += tx(X(i.x), Y(i.y) + 4, i.s, { c: i.c ? c : '#D6D8DD', a: i.a, b: i.b });
    });
    xt.forEach(t => { s += tx(Math.max(wide(t[1]) / 2, Math.min(W - wide(t[1]) / 2, X(t[0]))), H - B + 15, t[1], { z: 11 }); });
    if (o.xl) s += tx((L + W - R) / 2, H - 4, o.xl, { z: 11.5, c: '#8B8F9A' });
    if (o.yl) s += tx(L, T - 6, o.yl, { z: 11.5, c: '#8B8F9A', a: 'start' });
    if (o.title) s += tx(W / 2, 14, o.title, { b: 1, c: C.ink, z: 12.5 });
    return svg(W, H, s + top);
  };
  const stepsOf = (i, a, b) => { const st = i.step || 1, o = []; for (let v = Math.ceil((i.from ?? a) / st - 1e-9) * st; v <= b + 1e-9 && o.length < 200; v += st) o.push(+v.toPrecision(10)); return o; };
  const arrow = (a, b, p, q, c, both, dash) => { const t = Math.atan2(q - b, p - a), hd = (x, y, u) => `<path d="M${r1(x)} ${r1(y)}L${r1(x - 9 * Math.cos(u - .45))} ${r1(y - 9 * Math.sin(u - .45))}L${r1(x - 9 * Math.cos(u + .45))} ${r1(y - 9 * Math.sin(u + .45))}Z" fill="${c}"/>`; return `<line x1="${r1(a)}" y1="${r1(b)}" x2="${r1(p - 5 * Math.cos(t))}" y2="${r1(q - 5 * Math.sin(t))}" stroke="${c}" stroke-width="2"${dash ? ' stroke-dasharray="5 4"' : ''}/>` + hd(p, q, t) + (both ? hd(a, b, t + Math.PI) : ''); };

  /* ---- resto de tipos ---- */
  const T = {
    formula: o => { if (!globalThis.katex) throw new Error('katex'); return `<div class="ftex">${katex.renderToString(String(o.tex), { displayMode: true, throwOnError: true, trust: false, strict: 'ignore' })}</div>`; },
    plot,
    bars: o => {
      const d = o.d.slice(0, 14).map(([l, v]) => [String(l), num(v)]), n = d.length, W = o.w || 340, un = o.unit || '', mx = Math.max(...d.map(p => p[1]), o.ln ? num(o.ln[0]) : 0), y0 = num(o.y0 || 0), on = i => !o.hi || o.hi.includes(i), c = i => col(o.cs ? o.cs[i] : o.c);
      if (o.horiz || d.some(p => wide(p[0]) > (W - 16) / n - 2)) return `<div class="hb">${d.map(([l, v], i) => `<span>${esc(l)}</span><i><b style="width:${Math.max(1, (v - y0) / (mx - y0) * 100)}%;background:${c(i)};opacity:${on(i) ? 1 : .35}"></b></i><em>${fmt(v)}${esc(un)}</em>`).join('')}</div>`;
      const H = o.h || 170, T0 = o.title ? 38 : 22, B = 22 + (o.xl ? 16 : 0), st = (W - 16) / n, bw = o.touch ? st - 1.5 : Math.min(54, st * .64), Y = v => H - B - (v - y0) / (mx - y0) * (H - B - T0); let s = '';
      d.forEach(([l, v], i) => { const x = 8 + st * (i + .5); s += `<rect x="${r1(x - bw / 2)}" y="${r1(Y(v))}" width="${r1(bw)}" height="${r1(Math.max(1, H - B - Y(v)))}" rx="${o.touch ? 1 : 4}" fill="${c(i)}" fill-opacity="${on(i) ? 1 : .35}"/>` + tx(x, H - B + 15, l); });
      s += `<line x1="6" x2="${W - 6}" y1="${H - B}" y2="${H - B}" stroke="#565A66" stroke-width="1.2"/>`;
      if (o.ln) s += `<line x1="6" x2="${W - 6}" y1="${r1(Y(o.ln[0]))}" y2="${r1(Y(o.ln[0]))}" stroke="${C.or}" stroke-width="2" stroke-dasharray="5 4"/>` + tx(8, Y(o.ln[0]) - 6, o.ln[1], { a: 'start', c: C.or, b: 1 });
      if (!o.nov) d.forEach(([, v], i) => { s += tx(8 + st * (i + .5), Y(v) - 5, fmt(v) + un, { b: 1, c: C.ink }); });
      if (o.xl) s += tx(W / 2, H - 4, o.xl, { c: '#8B8F9A', z: 11.5 }); if (o.title) s += tx(W / 2, 14, o.title, { b: 1, c: C.ink, z: 12.5 });
      return svg(W, H, s);
    },
    pie: o => { const cs = ['ac', 'bl', 'tl', 'or', 'rd', 'mu'], d = o.d.slice(0, 6), t = d.reduce((a, p) => a + num(p[1]), 0); let a = -Math.PI / 2; const R = 58, s = d.map((p, i) => { const b = a + p[1] / t * 2 * Math.PI, z = `<path d="M65 65L${r1(65 + R * Math.cos(a))} ${r1(65 + R * Math.sin(a))}A${R} ${R} 0 ${b - a > Math.PI ? 1 : 0} 1 ${r1(65 + R * Math.cos(b - 1e-4))} ${r1(65 + R * Math.sin(b - 1e-4))}Z" fill="${C[cs[i]]}" stroke="#17191F" stroke-width="2"/>`; a = b; return z; }).join(''); return `<div class="pie">${svg(130, 130, s)}<ul>${d.map((p, i) => `<li><i style="background:${C[cs[i]]}"></i>${esc(p[0])}<b>${fmt(p[1] / t * 100)} %</b></li>`).join('')}</ul></div>`; },
    table: o => { const hi = (o.hi || []).map(String); return `<table${o.head ? '' : ' class="nh"'}>${o.head ? `<tr>${o.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>` : ''}${o.rows.slice(0, 8).map((r, i) => `<tr>${r.map((c, j) => `<td${hi.includes(i + ',' + j) || hi.includes(String(i)) ? ' class="hi"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`; },
    nums: o => o.rows.slice(0, 5).map(r => `<div class="nums">${r.name ? `<small>${esc(r.name)}</small>` : ''}<p>${r.d.map((v, i) => `<b class="${(r.hi || []).includes(i) ? 'hi' : ''}">${esc(typeof v === 'number' ? fmt(v) : v)}</b>`).join('')}</p>${r.note ? `<em>${esc(r.note)}</em>` : ''}</div>`).join(''),
    flow: o => `<div class="flow">${o.steps.slice(0, 6).map(s => Array.isArray(s) ? s : [s]).map(s => `<div><b>${esc(s[0])}</b>${s[1] ? `<span>${esc(s[1])}</span>` : ''}</div>`).join('<u>↓</u>')}</div>`,
    tree: o => `<div class="tree"><b class="rt">${esc(o.root)}</b><div class="ks">${o.kids.slice(0, 4).map(k => typeof k === 'string' ? { s: k } : k).map(k => `<div>${k.e ? `<small>${esc(k.e)}</small>` : ''}<b>${esc(k.s)}</b>${(k.kids || []).map(x => `<span>${esc(x)}</span>`).join('')}</div>`).join('')}</div>${o.end ? `<b class="rt en">${esc(o.end)}</b>` : ''}</div>`,
    ptree: o => { // árbol de probabilidad: [[p, nombre, [[p, nombre, resultado], …]], …]
      const lv = o.b.map(b => b[2].length), n = lv.reduce((a, b) => a + b, 0), rh = 36, H = n * rh + 8; let y = 4, s = '';
      o.b.forEach(b => { const ys = b[2].map(() => { y += rh; return y - rh / 2; }), m = (ys[0] + ys[ys.length - 1]) / 2; s += `<path d="M14 ${H / 2}L82 ${m}" stroke="#565A66" stroke-width="1.6"/>` + tx(48, (H / 2 + m) / 2 + 4, b[0], { c: C.bl, b: 1 }) + tx(88, m + 4, b[1], { a: 'start', c: C.ink, b: 1 }); const x0 = 94 + wide(b[1]) * 1.05; b[2].forEach((k, i) => { const x1 = 212; s += `<path d="M${r1(x0)} ${m}L${x1} ${ys[i]}" stroke="#565A66" stroke-width="1.6"/>` + tx((x0 + x1) / 2, (m + ys[i]) / 2 + 4, k[0], { c: C.bl, b: 1 }) + tx(x1 + 5, ys[i] + 4, k[1], { a: 'start', c: C.ink }) + (k[2] != null ? tx(334, ys[i] + 4, k[2], { a: 'end', c: k[3] ? C.ac : '#B9BCC5', b: 1 }) : ''); }); });
      return svg(340, H, `<circle cx="12" cy="${H / 2}" r="5" fill="${C.ac}"/>` + s);
    },
    net: o => { // cajas unidas por flechas; x, y de 0 a 100
      const W = o.w || 340, H = o.h || 160, P = {}, bw = s => Math.max(34, wide(s) * 1.08 + 18); o.nodes.slice(0, 12).forEach(([id, s, x, y, c]) => { const w = bw(s); P[id] = { s: String(s), x: Math.max(w / 2 + 2, Math.min(W - 2 - w / 2, x * W / 100)), y: Math.max(17, Math.min(H - 17, y * H / 100)), w, c: col(c || 'bl') }; });
      const edge = (p, q) => { const dx = q.x - p.x, dy = q.y - p.y, k = Math.min(dx ? (p.w / 2 + 3) / Math.abs(dx) : 9, dy ? 18 / Math.abs(dy) : 9); return [p.x + dx * k, p.y + dy * k]; };
      const e = (o.edges || []).map(([a, b, l, st]) => { const p = P[a], q = P[b], [x, y] = edge(p, q), [u, v] = edge(q, p), c = st === 'no' ? C.rd : '#8B8F9A', mx = (x + u) / 2, my = (y + v) / 2; return arrow(x, y, u, v, c, st === 'both', st === 'no' || st === 'dash') + (st === 'no' ? `<path d="M${r1(mx - 7)} ${r1(my - 7)}l14 14m0 -14l-14 14" stroke="${C.rd}" stroke-width="3" stroke-linecap="round"/>` : '') + (l ? tx(mx, my + (st === 'no' ? 22 : -6), l, { z: 11.5, c: st === 'no' ? C.rd : undefined }) : ''); }).join('');
      return svg(W, H, e + Object.values(P).map(p => `<rect x="${r1(p.x - p.w / 2)}" y="${r1(p.y - 15)}" width="${r1(p.w)}" height="30" rx="9" fill="#22252D" stroke="${p.c}" stroke-width="1.6"/>` + tx(p.x, p.y + 4.5, p.s, { c: C.ink, b: 1, halo: false })).join(''));
    },
    venn: o => { const id = 'vn' + (++uid), sep = o.sep ? 74 : 44, a = 170 - sep, b = 170 + sep, R = 66, h = o.hi || '', f = (k, c) => h.includes(k) ? `fill="${c}" fill-opacity=".45"` : 'fill="none"'; return svg(340, 156, `<defs><clipPath id="${id}"><circle cx="${a}" cy="82" r="${R}"/></clipPath></defs><circle cx="${a}" cy="82" r="${R}" ${f('a', C.ac)}/><circle cx="${b}" cy="82" r="${R}" ${f('b', C.bl)}/>${h.includes('x') ? `<circle cx="${b}" cy="82" r="${R}" clip-path="url(#${id})" fill="${C.ac}" fill-opacity=".9"/>` : ''}<circle cx="${a}" cy="82" r="${R}" fill="none" stroke="${C.ac}" stroke-width="2"/><circle cx="${b}" cy="82" r="${R}" fill="none" stroke="${C.bl}" stroke-width="2"/>` + tx(a - 62, 22, o.a, { c: C.ac, b: 1, z: 14, a: wide(o.a) > 50 ? 'start' : 'middle' }) + tx(b + 62, 22, o.b, { c: C.bl, b: 1, z: 14, a: wide(o.b) > 50 ? 'end' : 'middle' }) + (o.va ? tx(o.sep ? a : a - 24, 87, o.va, { c: C.ink, b: 1, z: 13, halo: false }) : '') + (o.vb ? tx(o.sep ? b : b + 24, 87, o.vb, { c: C.ink, b: 1, z: 13, halo: false }) : '') + (o.ab && !o.sep ? tx(170, 87, o.ab, { c: h.includes('x') ? '#0E0F13' : C.ink, b: 1, z: 13, halo: false }) : '')); },
    box: o => {
      const q = [o.min, o.q1, o.med, o.q3, o.max].map(num), out = o.out || [], all = [...q, ...out, ...(o.lim || [])], lo = Math.min(...all), hi = Math.max(...all), p = (hi - lo) * .06, X = v => 14 + (v - lo + p) / (hi - lo + 2 * p) * 312, y = 74, hl = o.hi ? .5 : .22; let s = `<path d="M${r1(X(q[0]))} ${y}H${r1(X(q[1]))}M${r1(X(q[3]))} ${y}H${r1(X(q[4]))}M${r1(X(q[0]))} ${y - 11}v22M${r1(X(q[4]))} ${y - 11}v22" stroke="${C.ink}" stroke-width="2"/><rect x="${r1(X(q[1]))}" y="${y - 25}" width="${r1(X(q[3]) - X(q[1]))}" height="50" rx="3" fill="${C.ac}" fill-opacity="${hl}" stroke="${C.ac}" stroke-width="2"/><path d="M${r1(X(q[2]))} ${y - 25}v50" stroke="${C.or}" stroke-width="3"/>`;
      const nm = ['Mín.', 'Q1', 'Mediana', 'Q3', 'Máx.'], cs = [C.ink, C.ac, C.or, C.ac, C.ink];
      q.forEach((v, i) => { const up = i === 2; if (o.names !== false) s += tx(X(v), up ? 24 : i === 1 || i === 3 ? 40 : 54, nm[i], { c: cs[i], b: 1 }); s += tx(X(v), y + 45, fmt(v), { c: cs[i], b: 1 }); });
      (o.lim || []).forEach(v => { s += `<path d="M${r1(X(v))} 44V108" stroke="${C.rd}" stroke-width="1.8" stroke-dasharray="4 4"/>` + tx(X(v), 36, 'límite ' + fmt(v), { c: C.rd, b: 1, z: 11 }); });
      out.forEach(v => { s += `<circle cx="${r1(X(v))}" cy="${y}" r="5.5" fill="${C.rd}"/>` + tx(X(v), y + 45, fmt(v), { c: C.rd, b: 1 }) + tx(X(v), 54, 'atípico', { c: C.rd, b: 1, z: 11 }); });
      return svg(340, 128, s);
    },
    time: o => `<div class="time">${o.d.slice(0, 7).map(d => `<div><b>${esc(d[0])}</b><span>${esc(d[1])}</span></div>`).join('')}</div>`,
    cmp: o => `<div class="cmp">${o.d.slice(0, 3).map((d, i) => `<div style="--k:${[C.ac, C.bl, C.or][i]}"><b>${esc(d[0])}</b>${d.slice(1).map(x => `<span>${esc(x)}</span>`).join('')}</div>`).join('')}</div>`,
    dots: o => { const n = Math.min(200, num(o.n)), cols = o.cols || Math.min(20, Math.ceil(Math.sqrt(n * 2))), rows = Math.ceil(n / cols), W = o.w || 340, st = Math.min((W - 10) / cols, 24), x0 = (W - st * cols) / 2, set = Array.isArray(o.hi) ? new Set(o.hi) : null, T0 = o.title ? 24 : 4, z = st / 24; let s = ''; for (let i = 0; i < n; i++) { const on = set ? set.has(i) : i < (o.hi ?? n), x = x0 + st * (i % cols + .5), y = T0 + st * (Math.floor(i / cols) + .5); s += `<g transform="translate(${r1(x)} ${r1(y)}) scale(${r1(z * 100) / 100})" fill="${on ? col(o.c) : '#3A3E49'}"><circle cy="-5" r="4.2"/><path d="M-7 9v-2.5a7 7 0 0 1 14 0V9z"/></g>`; } if (o.title) s += tx(W / 2, 15, o.title, { b: 1, c: C.ink, z: 12.5 }); return svg(W, T0 + rows * st + 4, s); },
    row: o => { const b = o.b.slice(0, 4), n = o.cols || b.length, w = n >= 3 ? 124 : 186; return `<div class="vrow" style="grid-template-columns:repeat(${n},minmax(0,1fr))">${b.map(x => `<div>${one({ ...x, w: x.w || w, h: x.h || (n >= 3 ? 116 : 130) })}</div>`).join('')}</div>`; },
    svg: o => { let c = String(o.code).trim(); const m = c.match(/^<svg[^>]*viewBox=["']\s*([-\d.]+)[ ,]+([-\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/); if (!m || !c.endsWith('</svg>')) throw new Error('svg'); if (!/xmlns=/.test(c)) c = c.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'); if (globalThis.DOMParser && new DOMParser().parseFromString(c, 'image/svg+xml').querySelector('parsererror')) throw new Error('svg'); return `<img alt="" style="aspect-ratio:${+m[3]}/${+m[4]}" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(c)}">`; },
  };
  const NUMS = ['op', 'r', 'sw', 'h', 'w', 'cols', 'at', 'step', 'from', 'up', 'y0', 'n'];
  const clean = o => { if (Array.isArray(o)) o.forEach(clean); else if (o && typeof o === 'object') for (const k in o) { if (NUMS.includes(k) && o[k] != null) o[k] = num(o[k]); else clean(o[k]); } return o; };
  const one = o => { if (!o || !Object.hasOwn(T, o.t)) throw new Error('tipo'); const h = T[o.t](clean(structuredClone(o))); if (/NaN|Infinity|undefined/.test(h.replace(/src="[^"]*"/, ''))) throw new Error('valores'); return h + (o.cap ? `<figcaption>${esc(o.cap)}</figcaption>` : ''); };
  const render = (v, alt) => { try { const b = Array.isArray(v) ? v : v ? [v] : []; if (!b.length) return ''; return `<figure class="fig" role="img" aria-label="${esc(alt || 'Imagen')}">${b.slice(0, 3).map(one).join('')}</figure>`; } catch (e) { render.error = e; return ''; } };
  // Encoge las fórmulas más anchas que la pantalla.
  const fit = root => root.querySelectorAll('.ftex').forEach(f => { const k = f.querySelector('.katex-html'); if (!k) return; f.style.fontSize = ''; const w = [...k.children].reduce((a, c) => a + c.getBoundingClientRect().width, 0), W = f.getBoundingClientRect().width; if (w > W && W) f.style.fontSize = Math.max(11, 21 * W / w * .97) + 'px'; });
  return { render, fit, compile };
})();
if (typeof module !== 'undefined') module.exports = Vis;
