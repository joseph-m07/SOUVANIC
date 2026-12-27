"use strict";

const express = require("express");
const authController = require("../controllers/auth.controller");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");

const router = express.Router();

// Rate limiter en memoria para POST /login (máx. 20 intentos cada 15 min por IP)
const intentosLogin = new Map();
function limitarLogin(req, res, next) {
    const ip = req.ip || req.connection?.remoteAddress || "desconocida";
    const ahora = Date.now();
    const ventanaMs = 15 * 60 * 1000;
    const registro = intentosLogin.get(ip);

    if (!registro || ahora > registro.expira) {
        intentosLogin.set(ip, { conteo: 1, expira: ahora + ventanaMs });
        return next();
    }

    registro.conteo += 1;
    if (registro.conteo > 20) {
        return res.status(429).json({
            mensaje: "Demasiados intentos de inicio de sesión. Esperá unos minutos e intentá de nuevo."
        });
    }
    return next();
}

router.post("/login", limitarLogin, authController.login);
router.get("/test-db", verificarToken, verificarRol("Administrador"), authController.testDb);

module.exports = router;

