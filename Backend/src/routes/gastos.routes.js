"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const {
    listarCategoriasGasto,
    crearCategoriaGasto,
    listarGastos,
    crearGasto
} = require("../controllers/gastos.controller");

const router = express.Router();

router.get("/categorias", verificarToken, listarCategoriasGasto);
router.post("/categorias", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), crearCategoriaGasto);
router.get("/", verificarToken, listarGastos);
router.post("/", verificarToken, crearGasto);

module.exports = router;
