"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { resolverSucursalPeticion, esRolGlobal } = require("../utils/sucursal.util");
const { ajustarStockSucursal } = require("../utils/inventario-sucursal.util");
const { neurona } = require("../core/neurona");

function redondear(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

async function listarCompras(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);
        const reqSql = pool.request();
        let filtro = "";
        if (idSucursal) {
            reqSql.input("idSuc", sql.Int, idSucursal);
            filtro = "WHERE c.IdSucursal = @idSuc";
        }
        const resCompras = await reqSql.query(`
            SELECT
                c.IdCompra,
                c.IdSucursal,
                COALESCE(s.Nombre, 'Sin asignar (Histórico)') AS SucursalNombre,
                c.IdProveedor,
                p.Nombre AS ProveedorNombre,
                c.NumeroDocumento,
                c.Fecha,
                c.Total,
                c.Estado,
                c.Observaciones
            FROM dbo.Compras c
            LEFT JOIN dbo.Clientes p ON c.IdProveedor = p.IdCliente
            LEFT JOIN dbo.Sucursales s ON c.IdSucursal = s.IdSucursal
            ${filtro}
            ORDER BY c.IdCompra DESC
        `);

        res.json(resCompras.recordset || []);
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudieron obtener las compras", error);
    }
}

async function obtenerDetalleCompra(req, res) {
    try {
        const idCompra = Number(req.params.id);
        if (!Number.isInteger(idCompra) || idCompra <= 0) {
            return res.status(400).json({ mensaje: "ID de compra inválido." });
        }

        const pool = await sql.connect(config);
        const resCompra = await pool.request()
            .input("id", sql.Int, idCompra)
            .query(`
                SELECT c.*, p.Nombre AS ProveedorNombre
                FROM dbo.Compras c
                LEFT JOIN dbo.Clientes p ON c.IdProveedor = p.IdCliente
                WHERE c.IdCompra = @id
            `);

        if (resCompra.recordset.length === 0) {
            return res.status(404).json({ mensaje: "Compra no encontrada." });
        }

        const resDet = await pool.request()
            .input("id", sql.Int, idCompra)
            .query(`
                SELECT d.*, pr.Nombre AS ProductoNombre
                FROM dbo.DetalleCompra d
                LEFT JOIN dbo.Productos pr ON d.CodigoProducto = pr.CodigoProducto
                WHERE d.IdCompra = @id
            `);

        res.json({
            compra: resCompra.recordset[0],
            detalle: resDet.recordset || []
        });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo obtener el detalle", error);
    }
}

async function crearCompra(req, res) {
    let idSucursal;
    try {
        idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: true });
    } catch (err) {
        return res.status(err.status || 403).json({ mensaje: err.message });
    }

    const idProveedor = typeof req.body?.idProveedor === "string" ? req.body.idProveedor.trim() : "";
    const numeroDocumento = typeof req.body?.numeroDocumento === "string"
        ? req.body.numeroDocumento.trim().slice(0, 60)
        : "";
    const observaciones = typeof req.body?.observaciones === "string"
        ? req.body.observaciones.trim().slice(0, 255)
        : "";
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!idProveedor || items.length === 0) {
        return res.status(400).json({
            mensaje: "Seleccioná un proveedor y agregá al menos un producto."
        });
    }

    const itemsLimpios = [];
    let totalCompra = 0;

    for (const it of items) {
        const codigo = typeof it?.codigo === "string" ? it.codigo.trim() : "";
        const cantidad = Number(it?.cantidad);
        const costoUnitario = redondear(it?.costoUnitario);

        if (!codigo || !Number.isFinite(cantidad) || cantidad <= 0 || !Number.isFinite(costoUnitario) || costoUnitario < 0) {
            return res.status(400).json({
                mensaje: "Cada producto debe tener código, cantidad mayor a cero y costo válido."
            });
        }

        const subtotal = redondear(cantidad * costoUnitario);
        totalCompra = redondear(totalCompra + subtotal);
        itemsLimpios.push({ codigo, cantidad, costoUnitario, subtotal });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin();

        const resProv = await new sql.Request(transaccion)
            .input("id", sql.VarChar(29), idProveedor)
            .query("SELECT IdCliente, Nombre FROM dbo.Clientes WHERE IdCliente = @id AND ISNULL(EsProveedor, 0) = 1");

        if (resProv.recordset.length === 0) {
            await transaccion.rollback();
            return res.status(404).json({ mensaje: "Proveedor no encontrado o no clasificado como proveedor." });
        }

        const queryInsertCompra = isSqlite
            ? `
                INSERT INTO Compras (IdSucursal, IdProveedor, NumeroDocumento, Total, Estado, Observaciones, IdUsuario)
                VALUES (@idSuc, @idProv, @doc, @total, 'Registrada', @obs, @idUsuario)
                RETURNING IdCompra
            `
            : `
                INSERT INTO dbo.Compras (IdSucursal, IdProveedor, NumeroDocumento, Total, Estado, Observaciones, IdUsuario)
                OUTPUT INSERTED.IdCompra
                VALUES (@idSuc, @idProv, @doc, @total, 'Registrada', @obs, @idUsuario)
            `;

        const insCompra = await new sql.Request(transaccion)
            .input("idSuc", sql.Int, idSucursal)
            .input("idProv", sql.VarChar(29), idProveedor)
            .input("doc", sql.NVarChar(60), numeroDocumento || null)
            .input("total", sql.Decimal(12, 2), totalCompra)
            .input("obs", sql.NVarChar(255), observaciones || null)
            .input("idUsuario", sql.Int, req.usuario.id)
            .query(queryInsertCompra);

        const idCompra = insCompra.recordset[0].IdCompra;

        for (const it of itemsLimpios) {
            const resProd = await new sql.Request(transaccion)
                .input("codigo", sql.VarChar(20), it.codigo)
                .query("SELECT CodigoProducto, Stock FROM dbo.Productos WHERE CodigoProducto = @codigo");

            if (resProd.recordset.length === 0) {
                throw new Error(`El producto ${it.codigo} no existe.`);
            }

            const { stockAnterior, stockNuevo } = await ajustarStockSucursal(transaccion, {
                codigoProducto: it.codigo,
                idSucursal,
                delta: it.cantidad
            });

            await new sql.Request(transaccion)
                .input("idCompra", sql.Int, idCompra)
                .input("codigo", sql.VarChar(20), it.codigo)
                .input("cantidad", sql.Decimal(12, 3), it.cantidad)
                .input("costo", sql.Decimal(12, 2), it.costoUnitario)
                .input("subtotal", sql.Decimal(12, 2), it.subtotal)
                .query(`
                    INSERT INTO dbo.DetalleCompra (IdCompra, CodigoProducto, Cantidad, CostoUnitario, Subtotal)
                    VALUES (@idCompra, @codigo, @cantidad, @costo, @subtotal)
                `);

            await new sql.Request(transaccion)
                .input("codigo", sql.VarChar(20), it.codigo)
                .input("costo", sql.Decimal(12, 2), it.costoUnitario)
                .query(`
                    UPDATE dbo.Productos
                    SET Costo = @costo
                    WHERE CodigoProducto = @codigo
                `);

            await new sql.Request(transaccion)
                .input("codigo", sql.VarChar(20), it.codigo)
                .input("cantidad", sql.Decimal(12, 3), it.cantidad)
                .input("anterior", sql.Decimal(12, 3), stockAnterior)
                .input("nuevo", sql.Decimal(12, 3), stockNuevo)
                .input("motivo", sql.NVarChar(255), `Compra #${idCompra}${numeroDocumento ? ` (${numeroDocumento})` : ""}`)
                .input("usuario", sql.Int, req.usuario.id)
                .input("idSuc", sql.Int, idSucursal)
                .query(`
                    INSERT INTO dbo.MovimientosInventario
                        (CodigoProducto, TipoMovimiento, Cantidad, StockAnterior, StockNuevo, Motivo, IdUsuario, IdSucursal)
                    VALUES
                        (@codigo, 'Entrada', @cantidad, @anterior, @nuevo, @motivo, @usuario, @idSuc)
                `);
        }

        await transaccion.commit();

        neurona.emitir("compra:registrada", {
            idCompra,
            idProveedor,
            total: totalCompra,
            productos: itemsLimpios.map(i => i.codigo)
        }, { origen: "compras.controller", idUsuario: req.usuario.id });

        res.status(201).json({
            mensaje: "Compra registrada y stock actualizado correctamente.",
            idCompra,
            total: totalCompra
        });
    } catch (error) {
        if (transaccion) {
            try { await transaccion.rollback(); } catch (_) {}
        }
        if (error && error.status) {
            return res.status(error.status).json({ mensaje: error.message });
        }
        return responderErrorInterno(res, "No se pudo registrar la compra", error);
    }
}

module.exports = {
    listarCompras,
    obtenerDetalleCompra,
    crearCompra
};
