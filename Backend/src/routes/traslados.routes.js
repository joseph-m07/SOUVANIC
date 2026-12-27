"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const {
    listarTraslados,
    obtenerDetalleTraslado,
    crearTraslado,
    despacharTraslado,
    recibirTraslado,
    cancelarTraslado
} = require("../controllers/traslados.controller");

const router = express.Router();

router.get("/", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), listarTraslados);
router.get("/:id", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), obtenerDetalleTraslado);
router.post("/", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), crearTraslado);
router.post("/:id/despachar", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), despacharTraslado);
router.post("/:id/recibir", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), recibirTraslado);
router.post("/:id/cancelar", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), cancelarTraslado);

module.exports = router;
