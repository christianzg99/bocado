// Crea privado/conectar.html: el QR (y el mismo código en texto) para conectar un dispositivo.
const fs = require("fs"), path = require("path"), QRCode = require("../servidor/node_modules/qrcode");
const privado = path.join(__dirname, "..", "privado");
const clave = fs.readFileSync(path.join(privado, "clave.txt"), "utf8").trim();
const { id } = JSON.parse(fs.readFileSync(path.join(privado, "despliegue.json"), "utf8"));
const codigo = `BC1.${id}.${clave}`;
QRCode.toString(codigo, { type: "svg", errorCorrectionLevel: "M", margin: 4 }).then(svg => {
  fs.writeFileSync(path.join(privado, "conectar.html"), `<!DOCTYPE html><html lang="es"><meta charset="utf-8"><title>Conectar Bocado</title>
<style>body{font:18px/1.5 system-ui;max-width:560px;margin:32px auto;padding:0 20px;text-align:center}svg{width:min(100%,460px)}textarea{width:100%;height:90px;font:14px monospace}</style>
<h1>Conectar Bocado</h1><p>Abre Bocado en el iPhone, entra en Estadísticas → Ajustes y pulsa «Leer el código QR» y apunta aquí.</p>${svg}
<p><b>No compartas este código ni le hagas capturas:</b> quien lo tenga puede leer y cambiar tu progreso.</p>
<p>En el PC, copia este texto y pégalo en la app:</p><textarea readonly onclick="this.select()">${codigo}</textarea></html>`);
  console.log("QR creado en privado/conectar.html");
});
