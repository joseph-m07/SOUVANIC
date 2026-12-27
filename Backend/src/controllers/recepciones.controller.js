"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { esRolGlobal } = require("../utils/sucursal.util");
const { ajustarStockSucursal } = require("../utils/inventario-sucursal.util");
const { neurona } = require("../core/neurona");

function redondear(v) {
    return Math.round((Number(v) + Number.EPSILON) * 100) / 100;
}

async function listarRecepciones(req, res) {
    try {
        const pool = await sql.connect(config);
        const esGlobal = esRolGlobal(req.usuario.rol);
        const idSucursalUsuario = req.usuario.idSucursal;

        const reqSql = pool.request();
        let filtro = "";
        if (!esGlobal) {
            if (!idSucursalUsuario) return res.json([]);
            reqSql.input("idSuc", sql.Int, idSucursalUsuario);
            filtro = `
                WHERE r.IdSucursalDestino = @idSuc
                   OR EXISTS (SELECT 1 FROM dbo.DistribucionRecepcion d WHERE d.IdRecepcion = r.IdRecepcion AND d.IdSucursal = @idSuc)
            `;
        }

        const r = await reqSql.query(`
            SELECT
                r.IdRecepcion,
                r.Modalidad,
                r.IdProveedor,
                c.Nombre AS ProveedorNombre,
                r.IdCompra,
                r.NumeroDocumento,
                r.IdSucursalDestino,
                s.Nombre AS SucursalDestinoNombre,
                r.IdUsuarioRecibe,
                r.NombreRecibe,
                r.Estado,
                r.Total,
                r.Observaciones,
                r.FechaRecepcion
            FROM dbo.RecepcionesMercancia r
            LEFT JOIN dbo.Clientes c ON r.IdProveedor = c.IdCliente
            LEFT JOIN dbo.Sucursales s ON r.IdSucursalDestino = s.IdSucursal
            ${filtro}
            ORDER BY r.IdRecepcion DESC
        `);
        res.json(r.recordset || []);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener las recepciones", error);
    }
}

async function obtenerDetalleRecepcion(req, res) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ mensaje: "ID de recepción inválido." });
        }
        const pool = await sql.connect(config);
        const cab = await pool.request()
            .input("id", sql.Int, id)
            .query(`
                SELECT r.*, c.Nombre AS ProveedorNombre, s.Nombre AS SucursalDestinoNombre
                FROM dbo.RecepcionesMercancia r
                LEFT JOIN dbo.Clientes c ON r.IdProveedor = c.IdCliente
                LEFT JOIN dbo.Sucursales s ON r.IdSucursalDestino = s.IdSucursal
                WHERE r.IdRecepcion = @id
            `);
        if (cab.recordset.length === 0) {
            return res.status(404).json({ mensaje: "Recepción no encontrada." });
        }
        const rec = cab.recordset[0];
        if (!esRolGlobal(req.usuario.rol)) {
            const idSuc = req.usuario.idSucursal;
            const distCheck = await pool.request()
                .input("id", sql.Int, id)
                .input("suc", sql.Int, idSuc)
                .query("SELECT TOP 1 IdDistribucion FROM dbo.DistribucionRecepcion WHERE IdRecepcion = @id AND IdSucursal = @suc");
            if (Number(rec.IdSucursalDestino) !== Number(idSuc) && distCheck.recordset.length === 0) {
                return res.status(403).json({ mensaje: "No tenés permisos para consultar esta recepción." });
            }
        }

        const det = await pool.request()
            .input("id", sql.Int, id)
            .query(`
                SELECT d.*, p.Nombre AS ProductoNombre
                FROM dbo.DetalleRecepcion d
                LEFT JOIN dbo.Productos p ON d.CodigoProducto = p.CodigoProducto
                WHERE d.IdRecepcion = @id
            `);
        const dist = await pool.request()
            .input("id", sql.Int, id)
            .query(`
                SELECT dr.*, s.Nombre AS SucursalNombre, p.Nombre AS ProductoNombre,
                       ue.Nombre AS NombreEntrega, uc.Nombre AS NombreConfirma
                FROM dbo.DistribucionRecepcion dr
                LEFT JOIN dbo.Sucursales s ON dr.IdSucursal = s.IdSucursal
                LEFT JOIN dbo.Productos p ON dr.CodigoProducto = p.CodigoProducto
                LEFT JOIN dbo.Usuarios ue ON dr.IdUsuarioEntrega = ue.IdUsuario
                LEFT JOIN dbo.Usuarios uc ON dr.IdUsuarioConfirma = uc.IdUsuario
                WHERE dr.IdRecepcion = @id
                ORDER BY dr.IdDistribucion DESC
            `);

        res.json({
            recepcion: rec,
            detalle: det.recordset || [],
            distribuciones: dist.recordset || []
        });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo obtener el detalle de la recepción", error);
    }
}

async function crearRecepcion(req, res) {
    const modalidad = req.body?.modalidad === "Directa" ? "Directa" : "Encargada";
    const idProveedor = typeof req.body?.idProveedor === "string" ? req.body.idProveedor.trim() : "";
    const numeroDocumento = typeof req.body?.numeroDocumento === "string" ? req.body.numeroDocumento.trim().slice(0, 60) : "";
    const observaciones = typeof req.body?.observaciones === "string" ? req.body.observaciones.trim().slice(0, 255) : "";
    const nombreRecibe = typeof req.body?.nombreRecibe === "string" && req.body.nombreRecibe.trim()
        ? req.body.nombreRecibe.trim().slice(0, 100)
        : req.usuario.nombre;
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    let idSucursalDestino = null;
    if (modalidad === "Directa") {
        idSucursalDestino = esRolGlobal(req.usuario.rol)
            ? Number(req.body?.idSucursalDestino || req.body?.idSucursal)
            : Number(req.usuario.idSucursal);
        if (!Number.isInteger(idSucursalDestino) || idSucursalDestino <= 0) {
            return res.status(400).json({ mensaje: "Para entrega directa debés indicar la sucursal destinataria." });
        }
    } else if (!esRolGlobal(req.usuario.rol)) {
        return res.status(403).json({ mensaje: "Solo la administración general (Dueña o Encargada) puede registrar recepciones para distribución." });
    }

    if (!idProveedor || items.length === 0) {
        return res.status(400).json({ mensaje: "Seleccioná un proveedor e incluí al menos un producto." });
    }

    const itemsLimpios = [];
    let total = 0;
    for (const it of items) {
        const codigo = typeof it?.codigo === "string" ? it.codigo.trim() : "";
        const cantidad = Number(it?.cantidad);
        const costoUnitario = Number(it?.costoUnitario ?? 0);
        if (!codigo || !Number.isFinite(cantidad) || cantidad <= 0 || !Number.isFinite(costoUnitario) || costoUnitario < 0) {
            return res.status(400).json({ mensaje: "Revisá códigos, cantidades (>0) y costos de los productos." });
        }
        const subtotal = redondear(cantidad * costoUnitario);
        total = redondear(total + subtotal);
        itemsLimpios.push({ codigo, cantidad, costoUnitario, subtotal });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin(isSqlite ? undefined : sql.ISOLATION_LEVEL.SERIALIZABLE);

        const prov = await new sql.Request(transaccion)
            .input("id", sql.VarChar(20), idProveedor)
            .query("SELECT IdCliente FROM dbo.Clientes WHERE IdCliente = @id");
        if (prov.recordset.length === 0) {
            await transaccion.rollback();
            return res.status(404).json({ mensaje: "El proveedor indicado no existe." });
        }

        if (modalidad === "Directa") {
            const suc = await new sql.Request(transaccion)
                .input("idSuc", sql.Int, idSucursalDestino)
                .query("SELECT IdSucursal FROM dbo.Sucursales WHERE IdSucursal = @idSuc AND Activa = 1");
            if (suc.recordset.length === 0) {
                await transaccion.rollback();
                return res.status(404).json({ mensaje: "La sucursal destinataria no existe o está inactiva." });
            }
        }

        const estadoInicial = modalidad === "Directa" ? "RecibidaDirecta" : "PendienteDistribucion";
        const qRec = isSqlite
            ? `INSERT INTO RecepcionesMercancia (Modalidad, IdProveedor, NumeroDocumento, IdSucursalDestino, IdUsuarioRecibe, NombreRecibe, Estado, Total, Observaciones)
               VALUES (@mod, @prov, @doc, @suc, @idUser, @nomRec, @est, @tot, @obs) RETURNING IdRecepcion`
            : `INSERT INTO dbo.RecepcionesMercancia (Modalidad, IdProveedor, NumeroDocumento, IdSucursalDestino, IdUsuarioRecibe, NombreRecibe, Estado, Total, Observaciones)
               OUTPUT INSERTED.IdRecepcion
               VALUES (@mod, @prov, @doc, @suc, @idUser, @nomRec, @est, @tot, @obs)`;

        const insRec = await new sql.Request(transaccion)
            .input("mod", sql.VarChar(20), modalidad)
            .input("prov", sql.VarChar(20), idProveedor)
            .input("doc", sql.VarChar(60), numeroDocumento || null)
            .input("suc", sql.Int, idSucursalDestino)
            .input("idUser", sql.Int, req.usuario.id)
            .input("nomRec", sql.NVarChar(100), nombreRecibe)
            .input("est", sql.VarChar(30), estadoInicial)
            .input("tot", sql.Decimal(12, 2), total)
            .input("obs", sql.NVarChar(255), observaciones || null)
            .query(qRec);

        const idRecepcion = insRec.recordset[0].IdRecepcion;

        for (const it of itemsLimpios) {
            const cantDist = modalidad === "Directa" ? it.cantidad : 0;
            await new sql.Request(transaccion)
                .input("idRec", sql.Int, idRecepcion)
                .input("cod", sql.VarChar(20), it.codigo)
                .input("cant", sql.Decimal(12, 3), it.cantidad)
                .input("dist", sql.Decimal(12, 3), cantDist)
                .input("costo", sql.Decimal(12, 2), it.costoUnitario)
                .input("sub", sql.Decimal(12, 2), it.subtotal)
                .query(`
                    INSERT INTO dbo.DetalleRecepcion (IdRecepcion, CodigoProducto, CantidadRecibida, CantidadDistribuida, CostoUnitario, Subtotal)
                    VALUES (@idRec, @cod, @cant, @dist, @costo, @sub)
                `);

            if (it.costoUnitario > 0) {
                await new sql.Request(transaccion)
                    .input("cod", sql.VarChar(20), it.codigo)
                    .input("costo", sql.Decimal(12, 2), it.costoUnitario)
                    .query("UPDATE dbo.Productos SET Costo = @costo WHERE CodigoProducto = @cod");
            }

            if (modalidad === "Directa") {
                const { stockAnterior, stockNuevo } = await ajustarStockSucursal(transaccion, {
                    codigoProducto: it.codigo,
                    idSucursal: idSucursalDestino,
                    delta: it.cantidad
                });

                await new sql.Request(transaccion)
                    .input("cod", sql.VarChar(20), it.codigo)
                    .input("cant", sql.Decimal(12, 3), it.cantidad)
                    .input("ant", sql.Decimal(12, 3), stockAnterior)
                    .input("nvo", sql.Decimal(12, 3), stockNuevo)
                    .input("motivo", sql.NVarChar(255), `Recepción directa #${idRecepcion}${numeroDocumento ? ` (${numeroDocumento})` : ""}`)
                    .input("user", sql.Int, req.usuario.id)
                    .input("idSuc", sql.Int, idSucursalDestino)
                    .query(`
                        INSERT INTO dbo.MovimientosInventario (CodigoProducto, TipoMovimiento, Cantidad, StockAnterior, StockNuevo, Motivo, IdUsuario, IdSucursal)
                        VALUES (@cod, 'Entrada', @cant, @ant, @nvo, @motivo, @user, @idSuc)
                    `);
            }
        }

        await transaccion.commit();

        neurona.emitir("recepcion:creada", {
            idRecepcion,
            modalidad,
            idSucursalDestino,
            total
        }, { origen: "recepciones.controller", idUsuario: req.usuario.id });

        res.status(201).json({
            mensaje: modalidad === "Directa"
                ? "Entrega directa recibida e inventario de sucursal actualizado."
                : "Recepción registrada como pendiente de distribución a sucursales.",
            idRecepcion,
            estado: estadoInicial
        });
    } catch (error) {
        if (transaccion) {
            try { await transaccion.rollback(); } catch (_) {}
        }
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo registrar la recepción", error);
    }
}

async function distribuirRecepcion(req, res) {
    const idRecepcion = Number(req.params.id);
    const distribuciones = Array.isArray(req.body?.distribuciones) ? req.body.distribuciones : [];
    if (!Number.isInteger(idRecepcion) || idRecepcion <= 0 || distribuciones.length === 0) {
        return res.status(400).json({ mensaje: "Indicá las distribuciones a sucursales." });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin(isSqlite ? undefined : sql.ISOLATION_LEVEL.SERIALIZABLE);

        const recRes = await new sql.Request(transaccion)
            .input("id", sql.Int, idRecepcion)
            .query("SELECT * FROM dbo.RecepcionesMercancia WHERE IdRecepcion = @id");
        if (recRes.recordset.length === 0) {
            await transaccion.rollback();
            return res.status(404).json({ mensaje: "Recepción no encontrada." });
        }
        const rec = recRes.recordset[0];
        if (rec.Modalidad === "Directa" || rec.Estado === "Distribuida") {
            await transaccion.rollback();
            return res.status(400).json({ mensaje: "Esta recepción ya fue completamente distribuida." });
        }

        const detRes = await new sql.Request(transaccion)
            .input("id", sql.Int, idRecepcion)
            .query("SELECT * FROM dbo.DetalleRecepcion WHERE IdRecepcion = @id");
        const detMap = new Map();
        for (const d of detRes.recordset) {
            detMap.set(Number(d.IdDetalleRecepcion), {
                ...d,
                pendiente: Math.round((Number(d.CantidadRecibida) - Number(d.CantidadDistribuida)) * 1000) / 1000
            });
        }

        for (const dist of distribuciones) {
            const idDet = Number(dist?.idDetalleRecepcion);
            const idSuc = Number(dist?.idSucursal);
            const cant = Number(dist?.cantidad);
            const detItem = detMap.get(idDet);

            if (!detItem || !Number.isInteger(idSuc) || idSuc <= 0 || !Number.isFinite(cant) || cant <= 0) {
                await transaccion.rollback();
                return res.status(400).json({ mensaje: "Datos de distribución inválidos." });
            }
            if (cant > detItem.pendiente + 1e-6) {
                await transaccion.rollback();
                return res.status(400).json({
                    mensaje: `La cantidad a distribuir de ${detItem.CodigoProducto} (${cant}) supera el pendiente (${detItem.pendiente}).`
                });
            }

            detItem.pendiente = Math.round((detItem.pendiente - cant) * 1000) / 1000;
            const nuevaDistribuida = Math.round((Number(detItem.CantidadRecibida) - detItem.pendiente) * 1000) / 1000;
            detItem.CantidadDistribuida = nuevaDistribuida;

            await new sql.Request(transaccion)
                .input("idDet", sql.Int, idDet)
                .input("cantDist", sql.Decimal(12, 3), nuevaDistribuida)
                .query("UPDATE dbo.DetalleRecepcion SET CantidadDistribuida = @cantDist WHERE IdDetalleRecepcion = @idDet");

            await new sql.Request(transaccion)
                .input("idRec", sql.Int, idRecepcion)
                .input("idDet", sql.Int, idDet)
                .input("cod", sql.VarChar(20), detItem.CodigoProducto)
                .input("idSuc", sql.Int, idSuc)
                .input("cant", sql.Decimal(12, 3), cant)
                .input("idEntrega", sql.Int, req.usuario.id)
                .input("idConfirma", sql.Int, req.usuario.id)
                .query(`
                    INSERT INTO dbo.DistribucionRecepcion
                        (IdRecepcion, IdDetalleRecepcion, CodigoProducto, IdSucursal, Cantidad, IdUsuarioEntrega, IdUsuarioConfirma, Estado, FechaConfirmacion)
                    VALUES
                        (@idRec, @idDet, @cod, @idSuc, @cant, @idEntrega, @idConfirma, 'Confirmada', ${isSqlite ? "datetime('now', 'localtime')" : "SYSDATETIME()"})
                `);

            const { stockAnterior, stockNuevo } = await ajustarStockSucursal(transaccion, {
                codigoProducto: detItem.CodigoProducto,
                idSucursal: idSuc,
                delta: cant
            });

            await new sql.Request(transaccion)
                .input("cod", sql.VarChar(20), detItem.CodigoProducto)
                .input("cant", sql.Decimal(12, 3), cant)
                .input("ant", sql.Decimal(12, 3), stockAnterior)
                .input("nvo", sql.Decimal(12, 3), stockNuevo)
                .input("motivo", sql.NVarChar(255), `Distribución de recepción #${idRecepcion}`)
                .input("user", sql.Int, req.usuario.id)
                .input("idSuc", sql.Int, idSuc)
                .query(`
                    INSERT INTO dbo.MovimientosInventario (CodigoProducto, TipoMovimiento, Cantidad, StockAnterior, StockNuevo, Motivo, IdUsuario, IdSucursal)
                    VALUES (@cod, 'Entrada', @cant, @ant, @nvo, @motivo, @user, @idSuc)
                `);
        }

        const todoDistribuido = Array.from(detMap.values()).every(d => d.pendiente <= 1e-6);
        const nuevoEstado = todoDistribuido ? "Distribuida" : "ParcialmenteDistribuida";

        await new sql.Request(transaccion)
            .input("id", sql.Int, idRecepcion)
            .input("est", sql.VarChar(30), nuevoEstado)
            .query("UPDATE dbo.RecepcionesMercancia SET Estado = @est WHERE IdRecepcion = @id");

        await transaccion.commit();

        neurona.emitir("recepcion:distribuida", { idRecepcion, estado: nuevoEstado }, { origen: "recepciones.controller", idUsuario: req.usuario.id });
        res.json({ mensaje: "Distribución aplicada al inventario de cada sucursal.", estado: nuevoEstado });
    } catch (error) {
        if (transaccion) {
            try { await transaccion.rollback(); } catch (_) {}
        }
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo distribuir la recepción", error);
    }
}

module.exports = {
    listarRecepciones,
    obtenerDetalleRecepcion,
    crearRecepcion,
    distribuirRecepcion
};
