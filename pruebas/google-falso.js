// Ejecuta servidor/Codigo.js con un Drive en memoria y lo sirve como Google: POST a un dominio,
// respuesta con redirección a otro, y cabeceras que solo permiten peticiones sencillas.
const fs = require("fs"), path = require("path"), vm = require("vm"), http = require("http"), { createHash, randomBytes } = require("crypto");
const CLAVE = "K".repeat(43), ID = "AKfycbPRUEBA_0123456789-abcdef";
function crearScript() {
  const archivos = new Map(), props = new Map(), accesos = []; let reloj = 0; const hoy = { v: null };
  const responder = (codigo, o) => ({ getResponseCode: () => codigo, getContent: () => o, getContentText: () => typeof o === "string" ? o : JSON.stringify(o) });
  const contexto = {
    console: { log() {}, error() {} },
    HUELLA: createHash("sha256").update(CLAVE).digest("hex"),
    ScriptApp: { getOAuthToken: () => "t" },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: k => props.delete(k), getProperties: () => Object.fromEntries(props) }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
    Utilities: {
      formatDate: (d, z, f) => { const p = Object.fromEntries(new Intl.DateTimeFormat("sv", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(hoy.v || d).map(x => [x.type, x.value])); return f.replace("yyyy", p.year).replace("MM", p.month).replace("dd", p.day).replace("HH", p.hour).replace("mm", p.minute).replace("ss", p.second); },
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, base64Decode: t => [...new Int8Array(Buffer.from(t, "base64"))], base64Encode: b => Buffer.from(Int8Array.from(b)).toString("base64"), computeDigest: (a, t) => [...new Int8Array(createHash("sha256").update(t, "utf8").digest())] },
    UrlFetchApp: { fetch(url, o) {
      accesos.push(o.method + " " + url);
      const u = new URL(url), id = u.pathname.split("/files/")[1];
      if (u.pathname.startsWith("/upload/")) { const f = archivos.get(id); if (!f) return responder(404, "no"); f.texto = o.payload; return responder(200, { id }); }
      if (id && o.method === "patch") { const f = archivos.get(id); if (!f) return responder(404, "no"); if (JSON.parse(o.payload).trashed) f.papelera = true; return responder(200, { id }); }
      if (id) { const f = archivos.get(id); if (!f) return responder(404, "no"); return u.searchParams.get("alt") === "media" ? responder(200, f.texto) : responder(200, { id, trashed: !!f.papelera }); }
      if (o.method === "post") { const n = randomBytes(8).toString("hex"); archivos.set(n, { ...JSON.parse(o.payload), texto: "", n: ++reloj }); return responder(200, { id: n }); }
      const q = u.searchParams.get("q"), nombre = (/name='([^']+)'/.exec(q) || [])[1], padre = (/'([^']+)' in parents/.exec(q) || [])[1], desc = /desc/.test(u.searchParams.get("orderBy"));
      return responder(200, { files: [...archivos].filter(([, f]) => !f.papelera && (!nombre || f.name === nombre) && (!padre || (f.parents || []).includes(padre))).sort((a, b) => (a[1].n - b[1].n) * (desc ? -1 : 1)).map(([id, f]) => ({ id, name: f.name, size: String(f.texto.length) })) });
    } }
  };
  vm.createContext(contexto);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "servidor", "Codigo.js"), "utf8"), contexto);
  const uno = n => { const f = [...archivos.values()].find(f => f.name === n && !f.papelera); return f && f.texto; };
  return { archivos, props, accesos, hoy, uno, nombres: () => [...archivos.values()].filter(f => !f.papelera).map(f => f.name), datos: () => JSON.parse(uno("datos.json") || "null"), doPost: t => JSON.parse(contexto.doPost({ postData: { contents: t } }).t) };
}
const oir = s => new Promise(r => s.listen(0, "127.0.0.1", () => r("http://127.0.0.1:" + s.address().port)));
async function arrancar() {
  const script = crearScript(), salidas = new Map(), estado = { modo: "bien", previas: 0, pedidas: [] };
  const contenido = http.createServer((q, r) => {
    const t = salidas.get(q.url); salidas.delete(q.url);
    r.writeHead(t ? 200 : 404, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }); r.end(t || "");
  });
  const origenContenido = await oir(contenido);
  const google = http.createServer((q, r) => {
    r.setHeader("Connection", "close"); // si no, Chrome repite solo el envío cortado
    if (q.method === "OPTIONS") { estado.previas++; r.writeHead(405); return r.end(); }
    const trozos = []; q.on("data", c => trozos.push(c)).on("end", () => {
      if (estado.modo === "permiso") { r.writeHead(200, { "Content-Type": "text/html", "Access-Control-Allow-Origin": "*" }); return r.end("<html>Hace falta permiso</html>"); }
      if (estado.modo === "corte") return r.destroy();
      if (estado.modo === "sinllegar") { estado.modo = "bien"; return r.destroy(); }
      const ruta = "/" + randomBytes(8).toString("hex"); const cuerpo = Buffer.concat(trozos).toString("utf8"), accion = JSON.parse(cuerpo).accion; estado.pedidas.push(accion);
      salidas.set(ruta, JSON.stringify(script.doPost(cuerpo)));
      if (estado.modo === "perdida") { estado.modo = "bien"; return r.destroy(); } // Google guarda, pero la respuesta no llega
      r.writeHead(302, { Location: origenContenido + ruta, "Access-Control-Allow-Origin": "*" }); r.end();
    });
  });
  const origenGoogle = await oir(google);
  // Cambia las direcciones de Google por las de mentira en una copia de la app
  const retocar = dir => { for (const f of ["index.html", "drive.js"]) { const r = path.join(dir, f); fs.writeFileSync(r, fs.readFileSync(r, "utf8").replaceAll("https://script.google.com", origenGoogle).replaceAll("https://script.googleusercontent.com", origenContenido)); } };
  return { script, estado, retocar, origen: origenGoogle, codigo: `BC1.${ID}.${CLAVE}`, cerrar: () => [google, contenido].forEach(s => { s.closeAllConnections(); s.close(); }) };
}
module.exports = { crearScript, arrancar, CLAVE, ID };
