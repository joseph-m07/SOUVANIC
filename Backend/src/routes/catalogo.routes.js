"use strict";

const express = require("express");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");
const {
    listarVariantes,
    crearVariante,
    eliminarVariante,
    listarLotes,
    crearLote
} = require("../controllers/catalogo.controller");

const router = express.Router();

router.get("/variantes/:codigo", verificarToken, listarVariantes);
router.post("/variantes", verificarToken, verificarRol("Administrador"), crearVariante);
router.delete("/variantes/:id", verificarToken, verificarRol("Administrador"), eliminarVariante);

router.get("/lotes", verificarToken, listarLotes);
router.post("/lotes", verificarToken, verificarRol("Administrador"), crearLote);

module.exports = router;
