"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const {
    listarCompras,
    obtenerDetalleCompra,
    crearCompra
} = require("../controllers/compras.controller");

const router = express.Router();

router.get("/", verificarToken, listarCompras);
router.get("/:id", verificarToken, obtenerDetalleCompra);
router.post("/", verificarToken, verificarRol("Administrador"), crearCompra);

module.exports = router;
