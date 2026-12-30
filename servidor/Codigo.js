// Pieza de Bocado que vive en la cuenta de Google de Christian (sale de la de Gym Zeta).
// Responde sin iniciar sesión, pero no hace nada sin la clave. De la clave solo guarda la
// huella (HUELLA, en Clave.js, que crea publicar.js). Solo ve los archivos que crea ella misma:
//   Bocado/datos.json                  lo último de todos los dispositivos
//   Bocado/copias/AAAA-MM-DD.json      cómo quedó cada día: las 30 últimas y, para siempre, la última de cada mes
//   Bocado/copias/antes-de-recuperar-….json   lo que había justo antes de volver a una copia

var LIMITE = 5 * 1024 * 1024, DIAS = 30, APARTES = 20;
var API = "https://www.googleapis.com/drive/v3/files";
var SUBIDA = "https://www.googleapis.com/upload/drive/v3/files";
var CARPETA = "application/vnd.google-apps.folder", JSONM = "application/json";
var DIARIA = /^\d{4}-\d\d-\d\d\.json$/;
var PARTES = ["progreso", "dias"];

function doGet() { return salida_({ ok: true, app: "Bocado" }); }

function doPost(e) {
  var p;
  try {
    var cuerpo = (e && e.postData && e.postData.contents) || "";
    if (cuerpo.length > LIMITE) return salida_({ ok: false, error: "tamano" });
    p = JSON.parse(cuerpo);
  } catch (err) { return salida_({ ok: false, error: "peticion" }); }
  if (!p || !claveBuena_(p.clave)) return salida_({ ok: false, error: "clave" });
  var acciones = { leer: leer_, guardar: guardar_, copias: copias_, copia: copia_ };
  if (!Object.prototype.hasOwnProperty.call(acciones, p.accion)) return salida_({ ok: false, error: "accion" });
  try { return salida_(conCerrojo_(function () { return acciones[p.accion](p); })); }
  catch (err) {
    console.error(err);
    return salida_({ ok: false, error: "servidor", detalle: String((err && err.message) || err).slice(0, 200) });
  }
}

// Christian la ejecuta una vez desde el editor para dar el permiso.
function autorizar() { carpeta_(); console.log("Todo listo: ya puedes cerrar esta página."); }

// ---------- acciones ----------

// Devuelve los datos, o «igual» si el dispositivo ya tiene esa versión.
function leer_(p) {
  var t = actual_(), v = version_(t);
  if (v && v === p.tengo) return { ok: true, igual: true, version: v };
  return { ok: true, version: v, datos: t || null };
}

// Solo guarda si nadie ha cambiado los datos desde la versión que conoce el dispositivo.
// Si han cambiado, los devuelve para que el dispositivo los una y lo intente otra vez.
function guardar_(p) {
  var nuevo = validar_(p.datos), t = actual_(), v = version_(t);
  if (!nuevo) return { ok: false, error: "datos" };
  if (v !== (p.esperado || null)) return { ok: true, distinto: true, version: v, datos: t || null };
  if (p.recuperar === true) { if (t) crear_("antes-de-recuperar-" + fecha_("yyyy-MM-dd-HHmmss") + ".json", t, carpetaCopias_()); }
  else if (t && faltan_(validar_(t), nuevo)) return { ok: false, error: "faltan" };
  escribir_(archivoDatos_(true), p.datos);
  copiaDelDia_(p.datos);
  return { ok: true, version: version_(p.datos) };
}

function copias_() {
  return { ok: true, copias: lista_().map(function (f) { return { id: f.id, nombre: f.name.replace(/\.json$/, ""), bytes: +f.size || 0 }; }) };
}

function copia_(p) {
  var f = lista_().filter(function (f) { return f.id === p.id; })[0];
  return f ? { ok: true, datos: pedir_("get", API + "/" + f.id + "?alt=media") } : { ok: false, error: "copia" };
}

// ---------- datos ----------

function validar_(texto) {
  if (typeof texto !== "string") return null;
  try { var d = JSON.parse(texto); } catch (e) { return null; }
  if (!d || typeof d.formato !== "number") return null;
  return PARTES.every(function (k) { return d[k] && typeof d[k] === "object" && !Array.isArray(d[k]); }) ? d : null;
}

// Ningún tema ni día puede desaparecer sin más: si falta, algo va mal.
function faltan_(antes, nuevo) {
  if (!antes) return false;
  if (nuevo.formato < antes.formato) return true; // una app sin actualizar no puede pisar datos más nuevos
  return PARTES.some(function (k) { return Object.keys(antes[k] || {}).some(function (id) { return !(nuevo[k] || {})[id]; }); });
}

function actual_() { var id = archivoDatos_(false); return id ? pedir_("get", API + "/" + id + "?alt=media") : ""; }
function version_(t) { return t ? huella_(t) : null; }

function copiaDelDia_(texto) {
  var props = PropertiesService.getScriptProperties(), hoy = fecha_("yyyy-MM-dd"), g = JSON.parse(props.getProperty("COPIA_HOY") || "{}");
  if (g.dia === hoy && sirve_(g.id)) return escribir_(g.id, texto);
  props.setProperty("COPIA_HOY", JSON.stringify({ dia: hoy, id: crear_(hoy + ".json", texto, carpetaCopias_()) }));
  var dias = 0, apartes = 0, meses = {};
  lista_().forEach(function (f) {
    if (!DIARIA.test(f.name)) { if (++apartes > APARTES) aPapelera_(f.id); return; }
    var mes = f.name.slice(0, 7), ultimaDelMes = !meses[mes]; meses[mes] = true;
    if (++dias > DIAS && !ultimaDelMes) aPapelera_(f.id);
  });
}

function aPapelera_(id) { pedir_("patch", API + "/" + id + "?fields=id", JSON.stringify({ trashed: true })); }

// Copias de más nueva a más vieja: primero las diarias, por su fecha, y luego las demás
function lista_() {
  var q = "'" + carpetaCopias_() + "' in parents and trashed=false";
  return JSON.parse(pedir_("get", API + "?fields=files(id,name,size)&orderBy=createdTime%20desc&pageSize=1000&q=" + encodeURIComponent(q))).files.sort(function (a, b) {
    var x = DIARIA.test(a.name), y = DIARIA.test(b.name);
    return x && y ? (a.name < b.name ? 1 : a.name > b.name ? -1 : 0) : x ? -1 : y ? 1 : 0;
  });
}

// ---------- Drive ----------

function pedir_(metodo, url, cuerpo) { return respuesta_(metodo, url, cuerpo).getContentText("UTF-8"); }

function respuesta_(metodo, url, cuerpo, tipo) {
  var opciones = { method: metodo, muteHttpExceptions: true, headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() } };
  if (cuerpo !== undefined) { opciones.contentType = tipo || "application/json; charset=UTF-8"; opciones.payload = cuerpo; }
  var r = UrlFetchApp.fetch(url, opciones), codigo = r.getResponseCode();
  if (codigo >= 300) { var fallo = new Error("Drive " + codigo + ": " + r.getContentText("UTF-8").slice(0, 150)); fallo.codigo = codigo; throw fallo; }
  return r;
}

function sirve_(id) {
  if (!id) return false;
  try { return !JSON.parse(pedir_("get", API + "/" + id + "?fields=id,trashed")).trashed; }
  catch (err) { if (err.codigo === 404) return false; throw err; }
}

// Busca por identificador guardado; si no está, por nombre; si tampoco y se pide, lo crea.
function buscar_(propiedad, nombre, tipo, padre, crear) {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty(propiedad);
  if (sirve_(id)) return id;
  var dentro = padre ? padre() : null;
  var q = "name='" + nombre + "' and mimeType='" + tipo + "' and trashed=false" + (dentro ? " and '" + dentro + "' in parents" : "");
  var lista = JSON.parse(pedir_("get", API + "?fields=files(id)&orderBy=createdTime&q=" + encodeURIComponent(q))).files;
  if (lista.length) id = lista[0].id;
  else if (!crear) return null;
  else id = nuevo_(nombre, tipo, dentro);
  props.setProperty(propiedad, id);
  return id;
}

function nuevo_(nombre, tipo, padre) {
  var o = { name: nombre, mimeType: tipo };
  if (padre) o.parents = [padre];
  return JSON.parse(pedir_("post", API + "?fields=id", JSON.stringify(o))).id;
}

function carpeta_() { return buscar_("CARPETA", "Bocado", CARPETA, null, true); }
function carpetaCopias_() { return buscar_("COPIAS", "copias", CARPETA, carpeta_, true); }
function archivoDatos_(crear) { return buscar_("DATOS", "datos.json", JSONM, carpeta_, crear); }
function escribir_(id, texto) { pedir_("patch", SUBIDA + "/" + id + "?uploadType=media&fields=id", texto); }
function crear_(nombre, texto, padre) { var id = nuevo_(nombre, JSONM, padre); escribir_(id, texto); return id; }

// ---------- utilidades ----------

function conCerrojo_(tarea) {
  var cerrojo = LockService.getScriptLock();
  cerrojo.waitLock(20000);
  try { return tarea(); } finally { cerrojo.releaseLock(); }
}

function huella_(texto) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8)
    .map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join("");
}

function claveBuena_(clave) { return typeof clave === "string" && clave.length === 43 && huella_(clave) === HUELLA; }
function fecha_(formato) { return Utilities.formatDate(new Date(), "Europe/Madrid", formato); }
function salida_(objeto) { return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(ContentService.MimeType.JSON); }
