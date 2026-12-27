"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const { obtenerEstadoResultados } = require("../controllers/reportes.controller");

const router = express.Router();

router.get("/estado-resultados", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), obtenerEstadoResultados);

module.exports = router;
