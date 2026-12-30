// Crea la clave una sola vez. Nunca la enseña en pantalla.
const fs = require("fs"), path = require("path");
const f = path.join(__dirname, "..", "privado", "clave.txt");
if (fs.existsSync(f)) console.log("La clave ya existe; no la cambio.");
else { fs.writeFileSync(f, require("crypto").randomBytes(32).toString("base64url") + "\n", { flag: "wx" }); console.log("Clave creada en privado/."); }
