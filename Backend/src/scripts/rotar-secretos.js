"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const envPath = path.resolve(__dirname, "../../.env");
const nuevoJwtSecret = crypto.randomBytes(48).toString("hex");

if (!fs.existsSync(envPath)) {
    console.error("No se encontró el archivo Backend/.env");
    process.exit(1);
}

let contenido = fs.readFileSync(envPath, "utf8");
if (/^JWT_SECRET=.*$/m.test(contenido)) {
    contenido = contenido.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${nuevoJwtSecret}`);
} else {
    contenido += `\nJWT_SECRET=${nuevoJwtSecret}\n`;
}

fs.writeFileSync(envPath, contenido, "utf8");
console.log("JWT_SECRET rotado correctamente en Backend/.env (96 caracteres hex).");
console.log("Recuerda actualizar ADMIN_PASSWORD y VENDEDOR_PASSWORD en Backend/.env antes de desplegar a producción.");
