"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { resolverSucursalPeticion } = require("../utils/sucursal.util");
const { ajustarStockVarianteSucursal } = require("../utils/inventario-sucursal.util");
const { neurona } = require("../core/neurona");

async function listarVariantes(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const codigo = String(req.params.codigo || "").trim();
        const pool = await sql.connect(config);

        if (idSucursal) {
            const resVar = await pool.request()
                .input("codigo", sql.VarChar(20), codigo)
                .input("idSuc", sql.Int, idSucursal)
                .query(`
                    SELECT pv.IdVariante, pv.CodigoProducto, pv.Talla, pv.Color, pv.SKU,
                           COALESCE(ivs.Stock, 0) AS Stock,
                           @idSuc AS IdSucursal
                    FROM dbo.ProductoVariantes pv
                    LEFT JOIN dbo.InventarioVarianteSucursal ivs
                        ON pv.IdVariante = ivs.IdVariante AND ivs.IdSucursal = @idSuc
                    WHERE pv.CodigoProducto = @codigo
                    ORDER BY pv.IdVariante ASC
                `);
            return res.json(resVar.recordset || []);
        }

        const resVar = await pool.request()
            .input("codigo", sql.VarChar(20), codigo)
            .query(`
                SELECT pv.IdVariante, pv.CodigoProducto, pv.Talla, pv.Color, pv.SKU,
                       COALESCE((SELECT SUM(Stock) FROM dbo.InventarioVarianteSucursal ivs WHERE ivs.IdVariante = pv.IdVariante), 0) AS Stock,
                       NULL AS IdSucursal
                FROM dbo.ProductoVariantes pv
                WHERE pv.CodigoProducto = @codigo
                ORDER BY pv.IdVariante ASC
            `);
        res.json(resVar.recordset || []);
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudieron obtener las variantes", error);
    }
}

async function crearVariante(req, res) {
    try {
        const codigoProducto = typeof req.body?.codigoProducto === "string" ? req.body.codigoProducto.trim() : "";
        const talla = typeof req.body?.talla === "string" ? req.body.talla.trim().slice(0, 30) : "";
        const color = typeof req.body?.color === "string" ? req.body.color.trim().slice(0, 40) : "";
        const sku = typeof req.body?.sku === "string" ? req.body.sku.trim().slice(0, 60) : "";
        const stock = Number(req.body?.stock ?? 0);

        if (!codigoProducto || (!talla && !color) || !Number.isFinite(stock) || stock < 0) {
            return res.status(400).json({ mensaje: "Indicá el producto, talla/color y un stock válido." });
        }

        const pool = await sql.connect(config);
        const q = isSqlite
            ? "INSERT INTO ProductoVariantes (CodigoProducto, Talla, Color, SKU, Stock) VALUES (@cod, @talla, @color, @sku, @stock) RETURNING *"
            : "INSERT INTO dbo.ProductoVariantes (CodigoProducto, Talla, Color, SKU, Stock) OUTPUT INSERTED.* VALUES (@cod, @talla, @color, @sku, @stock)";

        const ins = await pool.request()
            .input("cod", sql.VarChar(20), codigoProducto)
            .input("talla", sql.NVarChar(30), talla || null)
            .input("color", sql.NVarChar(40), color || null)
            .input("sku", sql.VarChar(60), sku || null)
            .input("stock", sql.Decimal(12, 3), stock)
            .query(q);

        neurona.emitir("catalogo:variante_creada", {
            codigoProducto,
            talla,
            color,
            stock
        }, { origen: "catalogo.controller", idUsuario: req.usuario?.id });

        res.status(201).json({ mensaje: "Variante agregada.", variante: ins.recordset[0] });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo crear la variante", error);
    }
}

async function eliminarVariante(req, res) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ mensaje: "ID de variante inválido." });
        }
        const pool = await sql.connect(config);
        await pool.request().input("id", sql.Int, id).query("DELETE FROM dbo.ProductoVariantes WHERE IdVariante = @id");
        res.json({ mensaje: "Variante eliminada." });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo eliminar la variante", error);
    }
}

async function listarLotes(req, res) {
    try {
        const pool = await sql.connect(config);
        const resLotes = await pool.request().query(`
            SELECT l.IdLote, l.CodigoProducto, p.Nombre AS ProductoNombre, l.NumeroLote, l.FechaVencimiento, l.Cantidad, l.Activo
            FROM dbo.LotesVencimiento l
            LEFT JOIN dbo.Productos p ON l.CodigoProducto = p.CodigoProducto
            WHERE l.Activo = 1
            ORDER BY l.FechaVencimiento ASC
        `);

        const hoy = new Date();
        const en30Dias = new Date();
        en30Dias.setDate(hoy.getDate() + 30);

        const lotes = (resLotes.recordset || []).map(l => {
            const fv = new Date(String(l.FechaVencimiento).slice(0, 10) + "T23:59:59");
            let estadoVencimiento = "Vigente";
            if (!Number.isNaN(fv.getTime())) {
                if (fv < hoy) estadoVencimiento = "Vencido";
                else if (fv <= en30Dias) estadoVencimiento = "Por vencer";
            }
            return { ...l, estadoVencimiento };
        });

        res.json(lotes);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener los lotes", error);
    }
}

async function crearLote(req, res) {
    try {
        const codigoProducto = typeof req.body?.codigoProducto === "string" ? req.body.codigoProducto.trim() : "";
        const numeroLote = typeof req.body?.numeroLote === "string" ? req.body.numeroLote.trim().slice(0, 60) : "";
        const fechaVencimiento = typeof req.body?.fechaVencimiento === "string" ? req.body.fechaVencimiento.trim().slice(0, 10) : "";
        const cantidad = Number(req.body?.cantidad ?? 0);

        if (!codigoProducto || !numeroLote || !/^\d{4}-\d{2}-\d{2}$/.test(fechaVencimiento) || !Number.isFinite(cantidad) || cantidad < 0) {
            return res.status(400).json({ mensaje: "Indicá producto, número de lote, fecha (YYYY-MM-DD) y cantidad válida." });
        }

        const pool = await sql.connect(config);
        const q = isSqlite
            ? "INSERT INTO LotesVencimiento (CodigoProducto, NumeroLote, FechaVencimiento, Cantidad, Activo) VALUES (@cod, @lote, @fecha, @cant, 1) RETURNING *"
            : "INSERT INTO dbo.LotesVencimiento (CodigoProducto, NumeroLote, FechaVencimiento, Cantidad, Activo) OUTPUT INSERTED.* VALUES (@cod, @lote, @fecha, @cant, 1)";

        const ins = await pool.request()
            .input("cod", sql.VarChar(20), codigoProducto)
            .input("lote", sql.NVarChar(60), numeroLote)
            .input("fecha", sql.VarChar(10), fechaVencimiento)
            .input("cant", sql.Decimal(12, 3), cantidad)
            .query(q);

        neurona.emitir("catalogo:lote_registrado", {
            codigoProducto,
            numeroLote,
            fechaVencimiento
        }, { origen: "catalogo.controller", idUsuario: req.usuario?.id });

        res.status(201).json({ mensaje: "Lote registrado correctamente.", lote: ins.recordset[0] });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo registrar el lote", error);
    }
}

module.exports = {
    listarVariantes,
    crearVariante,
    eliminarVariante,
    listarLotes,
    crearLote
};
