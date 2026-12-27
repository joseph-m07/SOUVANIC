"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const {
    listarZonas,
    crearZona,
    actualizarZona,
    listarEnvios,
    crearEnvio,
    actualizarEstadoEnvio
} = require("../controllers/delivery.controller");

const router = express.Router();

router.get("/zonas", verificarToken, listarZonas);
router.post("/zonas", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), crearZona);
router.patch("/zonas/:id", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), actualizarZona);
router.get("/envios", verificarToken, listarEnvios);
router.post("/envios", verificarToken, crearEnvio);
router.patch("/envios/:id/estado", verificarToken, actualizarEstadoEnvio);

module.exports = router;
