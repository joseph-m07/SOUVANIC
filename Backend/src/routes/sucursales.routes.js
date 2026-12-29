"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const {
    listarSucursales,
    crearSucursal,
    actualizarSucursal,
    resumenHistoricosSinSucursal,
    asignarHistoricosASucursal
} = require("../controllers/sucursales.controller");

const router = express.Router();

router.get("/", verificarToken, listarSucursales);
router.post("/", verificarToken, verificarRol("Duena", "Encargada", "Administrador"), crearSucursal);
router.put("/:id", verificarToken, verificarRol("Duena", "Encargada", "Administrador"), actualizarSucursal);
router.patch("/:id", verificarToken, verificarRol("Duena", "Encargada", "Administrador"), actualizarSucursal);
router.get("/historicos/resumen", verificarToken, verificarRol("Duena", "Encargada", "Administrador"), resumenHistoricosSinSucursal);
router.post("/historicos/asignar", verificarToken, verificarRol("Duena", "Encargada", "Administrador"), asignarHistoricosASucursal);

module.exports = router;
