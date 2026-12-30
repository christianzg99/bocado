// Lo que se pide al ordenador de Christian: temas, preguntas nuevas y «No lo entiendo». Va por el mismo script de Google que la copia.
// Los encargos viven en el script, así que se ven desde cualquier dispositivo conectado. Aquí solo se guarda la última lista.
const Encargos = (() => {
  const MARGEN = 20000;
  let yo = null, lista = [], encendido = null, reloj = 0, mirando = false; // encendido: null si aún no se sabe
  const azar = () => [...crypto.getRandomValues(new Uint8Array(10))].map(b => b.toString(36).padStart(2, '0')).join('');
  const vivo = t => t.estado === 'espera' || t.estado === 'haciendo';
  const poner = (L, on) => { const antes = lista; lista = L; encendido = on; yo.cambio(antes); };
  const puede = () => Sincro.conectado() && navigator.onLine !== false;
  function programar(ms) { clearTimeout(reloj); if (puede() && !document.hidden) reloj = setTimeout(mirar, ms); }
  async function mirar() {
    clearTimeout(reloj); if (mirando || !yo) return; if (!puede()) { if (encendido !== null || (!Sincro.conectado() && lista.length)) poner(Sincro.conectado() ? lista : [], null); return; }
    mirando = true;
    try { const r = await Sincro.pedir('trabajos'); poner(r.trabajos, r.encendido); } catch (e) { if (encendido !== null) poner(lista, null); }
    finally { mirando = false; }
    programar(lista.some(t => vivo(t) && t.tipo === 'duda') ? 4000 : lista.some(vivo) ? 12000 : yo.pendiente() ? 45000 : 240000);
  }
  // Devuelve 'ok', 'apagado' o lanza el fallo. El número lo pone la app: si se corta y se repite, no se encarga dos veces.
  async function encargar(trabajo) {
    const r = await Drive.pedir(yo.conexion(), 'encargar', { trabajo }, MARGEN);
    poner(r.trabajo ? [...lista.filter(t => t.id !== r.trabajo.id), r.trabajo] : lista, r.encendido);
    if (r.trabajo) programar(3000); return r.trabajo ? 'ok' : 'apagado';
  }
  async function quitar(id) { await Sincro.pedir('cancelar', { id }); poner(lista.filter(t => t.id !== id), encendido); }
  function iniciar(quien, guardada) {
    yo = quien; lista = Array.isArray(guardada) ? guardada : [];
    document.addEventListener('visibilitychange', () => programar(400)); addEventListener('online', () => programar(400)); addEventListener('offline', () => mirar()); mirar();
  }
  return { iniciar, mirar, encargar, quitar, azar, vivo, lista: () => lista, encendido: () => encendido === true, apagado: () => encendido === false };
})();
