// Mantiene igual el progreso en Drive y en cada dispositivo. Primero se guarda siempre aquí; copiar viene después y puede fallar sin estorbar.
// Lo que recuerda (meta «sincro»):
//   base     cómo estaba todo la última vez que Drive y este dispositivo coincidieron
//   version  huella de lo que había en Drive; envios: el último envío de cada dispositivo que hay dentro
//   pend     envíos sin confirmar. Si la respuesta se pierde, así se sabe si llegó y no se cuenta dos veces
//   forzar   hay que imponer lo de aquí (al volver a una copia antigua) en vez de unir
const Sincro = (() => {
  const azar = () => [...crypto.getRandomValues(new Uint8Array(9))].map(b => b.toString(36).padStart(2, '0')).join('');
  const nuevo = () => ({ disp: azar(), version: null, base: null, envios: {}, pend: [], duda: false, forzar: '', hora: 0 });
  const GRAVES = ['clave', 'roto', 'nuevo', 'tamano', 'datos', 'faltan'];
  let con = null, yo = null, activo = false, repetir = false, reloj = 0, fallos = 0, estado = { tipo: 'sin', texto: '', hora: 0 };
  const avisar = (tipo, texto = '', grave = false) => { estado = { ...estado, tipo, texto, grave }; yo.avisar(); };
  const programar = ms => { clearTimeout(reloj); if (con) reloj = setTimeout(sincronizar, ms); };
  const suelto = d => ({ progreso: d.progreso, dias: d.dias });

  // Decide si hay algo que enviar y lo deja apuntado antes de que salga
  const preparar = () => Almacen.nube((mio, s) => {
    s = s || nuevo();
    if (s.duda) return { sincro: s, leer: true };
    const doc = s.forzar || !s.base ? mio : Nucleo.unirTres(s.base, mio, s.base), curado = !Nucleo.igual(doc, mio); // si aquí falta algo que ya estaba copiado, vuelve
    if (!s.forzar && s.version && s.base && Nucleo.igual(doc, s.base)) return { ...(curado ? doc : {}), sincro: s, leer: true, curado };
    const envio = { id: azar(), f: s.forzar, doc };
    return { ...(curado ? doc : {}), sincro: { ...s, duda: true, pend: [...s.pend, envio].slice(-5) }, envio, curado };
  });
  const confirmar = (envio, version) => Almacen.nube((mio, s) => ({ sincro: { ...s, version, base: envio.doc, envios: { ...s.envios, [s.disp]: envio.id }, pend: [], duda: false, forzar: s.forzar === envio.f ? '' : s.forzar, hora: Date.now() } }));
  const sinCambios = () => Almacen.nube((mio, s) => ({ sincro: { ...s, duda: false, hora: Date.now() } }));
  const vacia = () => Almacen.nube((mio, s) => ({ sincro: { ...s, version: null, base: null, envios: {}, pend: [], duda: false } }));
  function recibir(r) {
    let d; try { d = JSON.parse(r.datos); } catch (e) { /* lo dice revisarNube */ }
    const mal = Nucleo.revisarNube(d); if (mal) throw Object.assign(new Error(mal), { tipo: mal });
    return Almacen.nube((mio, s) => {
      const envios = d.envios || {}, hit = s.pend.find(p => p.id === envios[s.disp]), forzar = hit && hit.f === s.forzar ? '' : s.forzar;
      const sincro = { ...s, version: r.version, envios, pend: [], duda: false, forzar, base: suelto(d), hora: Date.now() };
      if (forzar) return { sincro };
      const doc = Nucleo.unirTres(hit ? hit.doc : s.base, mio, suelto(d));
      return Nucleo.igual(doc, mio) ? { sincro } : { ...doc, sincro, cambiado: true };
    });
  }
  async function vuelta() {
    const mia = con, pedir = async (...x) => { const r = await Drive.pedir(mia, ...x); if (con !== mia) throw new Error('otra conexión'); return r; };
    for (let i = 0; i < 6; i++) {
      const p = await preparar(), s = p.sincro; if (p.curado) await yo.aplicado();
      if (p.leer) {
        const r = await pedir('leer', { tengo: s.version });
        if (r.igual) await sinCambios(); else if (r.datos == null) await vacia(); else if ((await recibir(r)).cambiado) await yo.aplicado();
        if (!s.duda && r.igual) return;
        continue;
      }
      const datos = JSON.stringify({ formato: 1, ...suelto(p.envio.doc), envios: { ...s.envios, [s.disp]: p.envio.id } }); let r;
      try { r = await pedir('guardar', { datos, esperado: s.version, recuperar: !!p.envio.f }); }
      catch (e) { if (e.tipo === 'faltan' || e.tipo === 'datos') await sinCambios(); throw e; }
      if (!r.distinto) { await confirmar(p.envio, r.version); if (!repetir) return; repetir = false; continue; }
      if (r.datos == null) await vacia(); else if ((await recibir(r)).cambiado) await yo.aplicado();
    }
    repetir = true; // otro dispositivo no para de cambiar: se sigue en un momento
  }
  const solo = hacer => navigator.locks ? navigator.locks.request('bocado-drive', { ifAvailable: true }, l => l ? hacer() : 'ocupado') : hacer(); // con dos ventanas abiertas, una cada vez
  async function sincronizar() {
    clearTimeout(reloj); if (!con) return;
    if (activo) { repetir = true; return; }
    activo = true; repetir = false; avisar('copiando');
    const mia = con;
    try {
      const r = await solo(vuelta); if (con !== mia) return;
      fallos = 0; if (r === 'ocupado') { avisar('pendiente'); return programar(3000); }
      estado.hora = Date.now(); avisar('bien'); if (repetir) programar(1500);
    } catch (e) {
      if (con !== mia) return;
      fallos++; const grave = GRAVES.includes(e.tipo);
      avisar(navigator.onLine === false || e.tipo === 'red' ? 'sinred' : 'error', Drive.explicar(e), grave);
      if (!grave) programar([20, 60, 180, 300][Math.min(fallos, 4) - 1] * 1000);
    } finally { activo = false; if (con !== mia) programar(0); }
  }
  async function iniciar(quien) {
    yo = quien; const m = (await Almacen.leer()).meta; con = m.drive || null; if (con) estado = { tipo: 'pendiente', texto: '', hora: (m.sincro || {}).hora || 0 };
    addEventListener('online', () => programar(500));
    document.addEventListener('visibilitychange', () => programar(document.hidden ? 0 : 300));
    setInterval(() => { if (!document.hidden && !activo && navigator.onLine !== false) programar(0); }, 300000);
    programar(200); yo.avisar();
  }
  async function conectar(texto) {
    const c = Drive.leerCodigo(texto); if (!c) return false;
    await Drive.pedir(c, 'leer', {}); // si la clave no vale, no se conecta
    clearTimeout(reloj); con = null;
    await Almacen.meta('sincro', nuevo()); await Almacen.meta('drive', c); con = c; estado = { tipo: 'pendiente', texto: '', hora: 0 }; fallos = 0; programar(0); return true;
  }
  async function desconectar() { clearTimeout(reloj); con = null; await Almacen.meta('drive', null); await Almacen.meta('sincro', null); estado = { tipo: 'sin', texto: '', hora: 0 }; yo.avisar(); }
  return {
    iniciar, sincronizar, conectar, desconectar, estado: () => estado, conectado: () => !!con, conexion: () => con,
    cambio: () => { if (activo) repetir = true; else if (con && estado.tipo === 'bien') avisar('pendiente'); programar(document.hidden ? 0 : 1200); },
    pedir: (accion, datos) => Drive.pedir(con, accion, datos),
    // Impone en Drive lo que se acaba de poner aquí; doc: lo que hay que poner (o nada, si ya está puesto)
    imponer: doc => con ? Almacen.nube((mio, s) => ({ ...(doc || {}), sincro: { ...(s || nuevo()), forzar: azar() } })).then(() => { programar(0); }) : Promise.resolve()
  };
})();
