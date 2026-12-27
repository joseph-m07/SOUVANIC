"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const {
    obtenerNegocio,
    actualizarNegocio,
    listarUsuarios,
    crearUsuario,
    actualizarUsuario,
    cambiarEstadoUsuario,
    eliminarUsuario,
    descargarRespaldoBd
} = require("../controllers/configuracion.controller");

const router = express.Router();

router.get("/negocio", verificarToken, obtenerNegocio);
router.put("/negocio", verificarToken, verificarRol("Duena", "Administrador"), actualizarNegocio);
router.get("/usuarios", verificarToken, verificarRol("Duena", "Administrador", "AdministradorTienda"), listarUsuarios);
router.post("/usuarios", verificarToken, verificarRol("Duena", "Administrador", "AdministradorTienda"), crearUsuario);
router.patch("/usuarios/:id", verificarToken, verificarRol("Duena", "Administrador", "AdministradorTienda"), actualizarUsuario);
router.patch("/usuarios/:id/estado", verificarToken, verificarRol("Duena", "Administrador", "AdministradorTienda"), cambiarEstadoUsuario);
router.delete("/usuarios/:id", verificarToken, verificarRol("Duena", "Administrador", "AdministradorTienda"), eliminarUsuario);
router.get("/respaldo", verificarToken, verificarRol("Duena", "Administrador"), descargarRespaldoBd);

module.exports = router;
