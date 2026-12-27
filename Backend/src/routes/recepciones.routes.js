"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const {
    listarRecepciones,
    obtenerDetalleRecepcion,
    crearRecepcion,
    distribuirRecepcion
} = require("../controllers/recepciones.controller");

const router = express.Router();

router.get("/", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), listarRecepciones);
router.get("/:id", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), obtenerDetalleRecepcion);
router.post("/", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), crearRecepcion);
router.post("/:id/distribuir", verificarToken, verificarRol("Duena", "Encargada", "Administrador"), distribuirRecepcion);

module.exports = router;
