// Todo lo tuyo se guarda aquí, en el dispositivo (IndexedDB). El contenido de los temas va aparte del progreso.
const Almacen = (() => {
  let bd = null;
  const abrir = () => new Promise((ok, mal) => {
    const p = indexedDB.open('bocado', 1);
    p.onupgradeneeded = () => { const d = p.result; d.createObjectStore('temas', { keyPath: 'id' }); d.createObjectStore('progreso'); d.createObjectStore('dias'); d.createObjectStore('meta'); };
    p.onsuccess = () => { bd = p.result; bd.onversionchange = () => bd.close(); ok(bd); };
    p.onerror = () => mal(p.error); p.onblocked = () => mal(new Error('Cierra las otras ventanas de Bocado.'));
  });
  // hacer(almacén por nombre) pide los cambios; se cumplen todos o ninguno
  const cambiar = (sitios, hacer) => new Promise((ok, mal) => {
    const tx = bd.transaction(sitios, 'readwrite'); tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => mal(tx.error || new Error('no se ha podido guardar'));
    hacer(n => tx.objectStore(n));
  });
  const todo = n => new Promise((ok, mal) => {
    const s = bd.transaction(n).objectStore(n), v = s.getAll(), k = s.getAllKeys(); v.onerror = k.onerror = () => mal(v.error || k.error);
    k.onsuccess = () => ok(k.result.map((c, i) => [c, v.result[i]]));
  });
  async function leer() {
    const [temas, progreso, dias, meta] = await Promise.all(['temas', 'progreso', 'dias', 'meta'].map(todo));
    const p = Object.fromEntries(progreso);
    return { temas: temas.map(([, t]) => ({ ...t, ...(p[t.id] ? { progress: p[t.id] } : {}) })), progreso: p, dias: Object.fromEntries(dias), meta: Object.fromEntries(meta) };
  }
  const sinProgreso = ({ progress, ...t }) => t;
  return {
    abrir, leer,
    tema: t => cambiar(['temas'], s => s('temas').put(sinProgreso(t))),
    // Quita el tema y lo apunta como quitado a la vez: si solo se guardara lo primero, volvería a bajarse
    quitarTema: (id, ocultos) => cambiar(['temas', 'meta'], s => { s('temas').delete(id); s('meta').put(ocultos, 'ocultos'); }),
    progreso: (id, p) => cambiar(['progreso'], s => s('progreso').put(p, id)),
    dia: (d, v) => cambiar(['dias'], s => s('dias').put(v, d)),
    meta: (k, v) => cambiar(['meta'], s => s('meta').put(v, k)),
    // Sustituye temas, progreso y días de una vez (importar o deshacer)
    sustituir: ({ temas, progreso, dias }) => cambiar(['temas', 'progreso', 'dias'], s => {
      for (const n of ['temas', 'progreso', 'dias']) s(n).clear();
      temas.forEach(t => s('temas').put(sinProgreso(t)));
      Object.entries(progreso).forEach(([id, p]) => s('progreso').put(p, id)); Object.entries(dias).forEach(([d, v]) => s('dias').put(v, d));
    })
  };
})();
