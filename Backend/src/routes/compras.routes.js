"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const {
    listarCompras,
    obtenerDetalleCompra,
    crearCompra
} = require("../controllers/compras.controller");

const router = express.Router();

router.get("/", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), listarCompras);
router.get("/:id", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), obtenerDetalleCompra);
router.post("/", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), crearCompra);

module.exports = router;
