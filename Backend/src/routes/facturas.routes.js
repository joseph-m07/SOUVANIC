"use strict";

const express = require("express");
const facturasController = require("../controllers/facturas.controller");
const { verificarToken, verificarRol } = require("../middlewares/auth.middleware");

const router = express.Router();

router.post("/", verificarToken, facturasController.crearFactura);
router.put("/:id", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), facturasController.actualizarFactura);
router.get("/", verificarToken, facturasController.listarFacturas);
router.get("/:id/detalle", verificarToken, facturasController.obtenerDetalleFactura);
router.get("/:id/completo", verificarToken, facturasController.obtenerFacturaCompleta);
router.post("/:id/anular", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), facturasController.anularFactura);
router.get("/:id/devoluciones", verificarToken, facturasController.listarDevolucionesFactura);
router.post("/:id/devoluciones", verificarToken, verificarRol("Duena", "Encargada", "AdministradorTienda", "Administrador"), facturasController.registrarDevolucionParcial);

module.exports = router;

