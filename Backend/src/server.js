"use strict";

const os = require("node:os");
const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const express = require("express");
const cors = require("cors");

const { asegurarEsquemaIntegral } = require("./services/schema.service");
const { registrarSinapsis } = require("./services/neurona.listeners");

const authRoutes = require("./routes/auth.routes");
const productosRoutes = require("./routes/productos.routes");
const clientesRoutes = require("./routes/clientes.routes");
const facturasRoutes = require("./routes/facturas.routes");
const dashboardRoutes = require("./routes/dashboard.routes");
const inventarioRoutes = require("./routes/inventario.routes");
const neuronaRoutes = require("./routes/neurona.routes");
const cajaRoutes = require("./routes/caja.routes");
const deliveryRoutes = require("./routes/delivery.routes");
const comprasRoutes = require("./routes/compras.routes");
const gastosRoutes = require("./routes/gastos.routes");
const cobranzaRoutes = require("./routes/cobranza.routes");
const catalogoRoutes = require("./routes/catalogo.routes");
const reportesRoutes = require("./routes/reportes.routes");
const configuracionRoutes = require("./routes/configuracion.routes");
const sucursalesRoutes = require("./routes/sucursales.routes");
const recepcionesRoutes = require("./routes/recepciones.routes");
const trasladosRoutes = require("./routes/traslados.routes");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const FRONTEND_DIR = path.resolve(__dirname, "../../frontend");

const origenesPermitidos = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map(o => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

function origenAutorizadoCors(origin) {
    if (!origin) return true;
    const limpio = String(origin).trim().replace(/\/+$/, "");
    if (origenesPermitidos.includes("*")) return true;
    if (origenesPermitidos.includes(limpio)) return true;
    for (const patron of origenesPermitidos) {
        if (patron.includes("*")) {
            const regex = new RegExp(`^${patron.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]+")}$`, "i");
            if (regex.test(limpio)) return true;
        }
    }
    return false;
}

app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    next();
});

app.use(cors((req, cb) => {
    const origin = req.headers.origin;
    const hostHeader = req.headers.host;
    const esMismoHost = Boolean(
        origin &&
        hostHeader &&
        (origin === `http://${hostHeader}` || origin === `https://${hostHeader}`)
    );

    if (!origin || esMismoHost) {
        return cb(null, { origin: true });
    }
    if (origenAutorizadoCors(origin)) {
        return cb(null, { origin: true });
    }
    if (origenesPermitidos.length === 0 && process.env.NODE_ENV !== "production") {
        return cb(null, { origin: true });
    }
    return cb(new Error("Origen no permitido por CORS"));
}));
app.use(express.json());

// Servir frontend estático (permite abrir la app directamente en http://localhost:3000 o IP LAN)
app.use(express.static(FRONTEND_DIR));

app.get("/", (req, res) => {
    res.redirect("/pages/index.html");
});

app.get("/health", (req, res) => {
    res.json({ ok: true, servicio: "SOUVANIC" });
});

app.use("/", authRoutes);
app.use("/productos", productosRoutes);
app.use("/clientes", clientesRoutes);
app.use("/socios", clientesRoutes);
app.use("/facturas", facturasRoutes);
app.use("/dashboard", dashboardRoutes);
app.use("/inventario", inventarioRoutes);
app.use("/neurona", neuronaRoutes);
app.use("/caja", cajaRoutes);
app.use("/delivery", deliveryRoutes);
app.use("/compras", comprasRoutes);
app.use("/gastos", gastosRoutes);
app.use("/cobranza", cobranzaRoutes);
app.use("/catalogo", catalogoRoutes);
app.use("/reportes", reportesRoutes);
app.use("/configuracion", configuracionRoutes);
app.use("/sucursales", sucursalesRoutes);
app.use("/recepciones", recepcionesRoutes);
app.use("/traslados", trasladosRoutes);

function obtenerIpsLocales() {
    const interfaces = os.networkInterfaces();
    const ips = [];
    for (const lista of Object.values(interfaces)) {
        for (const info of lista || []) {
            if (info.family === "IPv4" && !info.internal) {
                ips.push(info.address);
            }
        }
    }
    return ips;
}

async function iniciarServidor() {
    registrarSinapsis();

    app.listen(PORT, HOST, () => {
        console.log(`Servidor SOUVANIC funcionando en http://localhost:${PORT}`);
        const ips = obtenerIpsLocales();
        for (const ip of ips) {
            console.log(`Acceso en red local (LAN): http://${ip}:${PORT}`);
        }
    });

    // Verificar esquema sin bloquear el arranque si la BD aún no está disponible
    asegurarEsquemaIntegral().catch(err => {
        console.error("Error inesperado al verificar esquema:", err.message);
    });
}

if (require.main === module) {
    iniciarServidor();
}

module.exports = { app, iniciarServidor };

