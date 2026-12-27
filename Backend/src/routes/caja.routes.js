"use strict";

const express = require("express");
const { verificarToken } = require("../middlewares/auth.middleware");
const {
    obtenerCajaActiva,
    listarHistorialCaja,
    abrirCaja,
    registrarMovimientoCaja,
    cerrarCaja
} = require("../controllers/caja.controller");

const router = express.Router();

router.get("/activa", verificarToken, obtenerCajaActiva);
router.get("/historial", verificarToken, listarHistorialCaja);
router.post("/abrir", verificarToken, abrirCaja);
router.post("/movimientos", verificarToken, registrarMovimientoCaja);
router.post("/cerrar", verificarToken, cerrarCaja);

module.exports = router;
