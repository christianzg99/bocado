// Sube el script a Google y actualiza siempre la misma dirección.
const { execSync } = require("child_process");
const { createHash } = require("crypto");
const fs = require("fs");
const path = require("path");
const dist = path.join(__dirname, "dist"), privado = path.join(__dirname, "..", "privado");
const archivo = path.join(privado, "despliegue.json");
const correr = orden => execSync(orden, { cwd: __dirname, encoding: "utf8", stdio: ["inherit", "pipe", "inherit"] });

const clave = fs.readFileSync(path.join(privado, "clave.txt"), "utf8").trim();
if (!/^[A-Za-z0-9_-]{43}$/.test(clave)) throw new Error("La clave de privado/clave.txt no es válida.");
fs.mkdirSync(dist, { recursive: true });
for (const f of ["Codigo.js", "appsscript.json"]) fs.copyFileSync(path.join(__dirname, f), path.join(dist, f));
fs.writeFileSync(path.join(dist, "Clave.js"), `var HUELLA = "${createHash("sha256").update(clave).digest("hex")}";\n`);

correr("npx clasp push -f");
const nota = "Bocado " + new Date().toISOString().slice(0, 16).replace("T", " ");
if (fs.existsSync(archivo)) {
  correr(`npx clasp deploy -i ${JSON.parse(fs.readFileSync(archivo, "utf8")).id} -d "${nota}"`);
} else {
  const id = (correr(`npx clasp deploy -d "${nota}"`).match(/- (\S+) @\d+/) || [])[1];
  if (!id) throw new Error("No he encontrado el identificador de la publicación.");
  fs.writeFileSync(archivo, JSON.stringify({ id }, null, 2) + "\n");
}
console.log("Script publicado.");
