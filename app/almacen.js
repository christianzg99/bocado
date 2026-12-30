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
    // El cambio se hace sobre lo último guardado, no sobre lo que tenía la pantalla: puede haberlo cambiado Drive u otra ventana
    progreso: (id, fn) => cambiar(['progreso'], s => { const g = s('progreso').get(id); g.onsuccess = () => s('progreso').put(fn(g.result), id); }),
    dia: (d, fn) => cambiar(['dias'], s => { const g = s('dias').get(d); g.onsuccess = () => s('dias').put(fn(g.result), d); }),
    // Lee y cambia a la vez progreso, días y el estado de la copia en Drive: o entra todo o nada.
    // hacer({ progreso, dias }, sincro) devuelve lo que cambia.
    nube: hacer => {
      let r;
      return new Promise((ok, mal) => {
        const tx = bd.transaction(['progreso', 'dias', 'meta'], 'readwrite'), s = n => tx.objectStore(n), L = {}; let fallo;
        tx.oncomplete = () => ok(r); tx.onerror = tx.onabort = () => mal(fallo || tx.error || new Error('no se ha podido guardar'));
        const juntar = n => { const k = s(n).getAllKeys(), v = s(n).getAll(); v.onsuccess = () => { L[n] = Object.fromEntries(k.result.map((c, i) => [c, v.result[i]])); }; };
        juntar('progreso'); juntar('dias');
        const g = s('meta').get('sincro'); g.onsuccess = () => {
          try {
            r = hacer({ progreso: L.progreso, dias: L.dias }, g.result) || {};
            for (const n of ['progreso', 'dias']) if (r[n]) { s(n).clear(); Object.entries(r[n]).forEach(([k, v]) => s(n).put(v, k)); }
            if (r.sincro) s('meta').put(r.sincro, 'sincro');
          } catch (e) { fallo = e; tx.abort(); }
        };
      });
    },
    meta: (k, v) => cambiar(['meta'], s => s('meta').put(v, k)),
    // Sustituye temas, progreso y días de una vez (importar o deshacer)
    sustituir: ({ temas, progreso, dias }, conMeta) => cambiar(['temas', 'progreso', 'dias', 'meta'], s => {
      Object.entries(conMeta || {}).forEach(([k, v]) => s('meta').put(v, k));
      for (const n of ['temas', 'progreso', 'dias']) s(n).clear();
      temas.forEach(t => s('temas').put(sinProgreso(t)));
      Object.entries(progreso).forEach(([id, p]) => s('progreso').put(p, id)); Object.entries(dias).forEach(([d, v]) => s('dias').put(v, d));
    })
  };
})();
