"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const {
    obtenerNegocio,
    actualizarNegocio,
    listarUsuarios,
    crearUsuario,
    cambiarEstadoUsuario,
    descargarRespaldoBd
} = require("../controllers/configuracion.controller");

const router = express.Router();

router.get("/negocio", verificarToken, obtenerNegocio);
router.put("/negocio", verificarToken, verificarRol("Administrador"), actualizarNegocio);
router.get("/usuarios", verificarToken, verificarRol("Administrador"), listarUsuarios);
router.post("/usuarios", verificarToken, verificarRol("Administrador"), crearUsuario);
router.patch("/usuarios/:id/estado", verificarToken, verificarRol("Administrador"), cambiarEstadoUsuario);
router.get("/respaldo", verificarToken, verificarRol("Administrador"), descargarRespaldoBd);

module.exports = router;
