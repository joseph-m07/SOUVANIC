"use strict";

const express = require("express");
const inventarioController = require("../controllers/inventario.controller");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");

const router = express.Router();

router.get("/alertas", verificarToken, inventarioController.obtenerAlertas);
router.get("/sucursales", verificarToken, verificarRol("Duena", "Encargada", "Administrador"), inventarioController.listarMatrizSucursales);
router.get("/carga-inicial", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), inventarioController.listarCargasIniciales);
router.post("/carga-inicial", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), inventarioController.registrarCargaInicial);
router.post("/movimientos", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), inventarioController.registrarMovimiento);
router.get("/movimientos", verificarToken, inventarioController.listarMovimientos);

module.exports = router;

