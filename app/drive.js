// Llamadas al script de Google de Christian. La clave solo vive en este dispositivo.
const Drive = (() => {
  const BASE = 'https://script.google.com/macros/s/';
  const leerCodigo = t => { const m = /^BC1\.([A-Za-z0-9_-]{20,200})\.([A-Za-z0-9_-]{43})$/.exec(String(t || '').replace(/\s+/g, '')); return m && { id: m[1], clave: m[2] }; };
  const fallo = (tipo, detalle) => Object.assign(new Error(tipo), { tipo, detalle });
  // Se envía como text/plain y sin cookies: así el navegador no pide permisos previos a Google y da igual qué cuentas haya abiertas.
  async function pedir(con, accion, datos = {}, espera = 40000) {
    if (!con) throw fallo('sin');
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), espera); let texto, estado, j;
    try {
      const r = await fetch(BASE + con.id + '/exec', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...datos, accion, clave: con.clave }), credentials: 'omit', cache: 'no-store', redirect: 'follow', referrerPolicy: 'no-referrer', signal: corte.signal });
      estado = r.status; texto = await r.text();
    } catch (e) { throw fallo(corte.signal.aborted ? 'tiempo' : 'red', e.message); } finally { clearTimeout(reloj); }
    try { j = JSON.parse(texto); } catch (e) { throw fallo('respuesta', 'estado ' + estado); }
    if (!j || !j.ok) throw fallo((j && j.error) || 'respuesta', j && j.detalle);
    return j;
  }
  const MENSAJES = {
    sin: 'Este dispositivo no está conectado a tu Drive.', red: 'No se ha podido llegar a Google. Lo intentaré otra vez.', tiempo: 'Google ha tardado demasiado. Lo intentaré otra vez.',
    respuesta: 'Google ha contestado algo inesperado. Puede que falte dar el permiso al script.', clave: 'La clave ya no vale. Desconecta y vuelve a leer el código QR.', servidor: 'El script de Google ha fallado. Lo intentaré otra vez.',
    tamano: 'Tu progreso ocupa demasiado para copiarlo.', datos: 'Google no ha aceptado los datos.', faltan: 'He parado la copia porque faltaban datos que sí están en Drive.', copia: 'Esa copia ya no está en Drive.',
    muchos: 'Hay demasiados encargos en marcha.', trabajo: 'Tu ordenador no puede con ese encargo.',
    roto: 'El archivo de Drive está dañado y no lo he tocado. Recupera una copia de otro día.', nuevo: 'Otro dispositivo usa una versión más nueva de Bocado. Actualiza la app en este.'
  };
  return { leerCodigo, pedir, explicar: e => MENSAJES[e && e.tipo] || 'Ha fallado la copia: ' + (e && e.message) };
})();
