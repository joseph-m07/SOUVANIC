"use strict";

const express = require("express");
const { verificarToken } = require("../middlewares/auth.middleware");
const {
    listarCuentasPorCobrar,
    listarAbonos,
    registrarAbono
} = require("../controllers/cobranza.controller");

const router = express.Router();

router.get("/pendientes", verificarToken, listarCuentasPorCobrar);
router.get("/abonos", verificarToken, listarAbonos);
router.post("/abonos", verificarToken, registrarAbono);

module.exports = router;
