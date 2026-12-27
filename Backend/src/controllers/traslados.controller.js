"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { esRolGlobal } = require("../utils/sucursal.util");
const { ajustarStockSucursal } = require("../utils/inventario-sucursal.util");
const { neurona } = require("../core/neurona");

async function listarTraslados(req, res) {
    try {
        const pool = await sql.connect(config);
        const esGlobal = esRolGlobal(req.usuario.rol);
        const reqSql = pool.request();
        let filtro = "";
        if (!esGlobal) {
            const idSuc = Number(req.usuario.idSucursal);
            if (!idSuc) return res.json([]);
            reqSql.input("idSuc", sql.Int, idSuc);
            filtro = "WHERE t.IdSucursalOrigen = @idSuc OR t.IdSucursalDestino = @idSuc";
        }
        const r = await reqSql.query(`
            SELECT
                t.*,
                so.Nombre AS SucursalOrigenNombre,
                sd.Nombre AS SucursalDestinoNombre,
                uc.Nombre AS UsuarioCreaNombre
            FROM dbo.Traslados t
            LEFT JOIN dbo.Sucursales so ON t.IdSucursalOrigen = so.IdSucursal
            LEFT JOIN dbo.Sucursales sd ON t.IdSucursalDestino = sd.IdSucursal
            LEFT JOIN dbo.Usuarios uc ON t.IdUsuarioCrea = uc.IdUsuario
            ${filtro}
            ORDER BY t.IdTraslado DESC
        `);
        res.json(r.recordset || []);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener los traslados", error);
    }
}

async function obtenerDetalleTraslado(req, res) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ mensaje: "ID de traslado inválido." });
        }
        const pool = await sql.connect(config);
        const cab = await pool.request()
            .input("id", sql.Int, id)
            .query(`
                SELECT t.*, so.Nombre AS SucursalOrigenNombre, sd.Nombre AS SucursalDestinoNombre
                FROM dbo.Traslados t
                LEFT JOIN dbo.Sucursales so ON t.IdSucursalOrigen = so.IdSucursal
                LEFT JOIN dbo.Sucursales sd ON t.IdSucursalDestino = sd.IdSucursal
                WHERE t.IdTraslado = @id
            `);
        if (cab.recordset.length === 0) {
            return res.status(404).json({ mensaje: "Traslado no encontrado." });
        }
        const tr = cab.recordset[0];
        if (!esRolGlobal(req.usuario.rol)) {
            const idSuc = Number(req.usuario.idSucursal);
            if (Number(tr.IdSucursalOrigen) !== idSuc && Number(tr.IdSucursalDestino) !== idSuc) {
                return res.status(403).json({ mensaje: "No tenés permisos para consultar este traslado." });
            }
        }
        const det = await pool.request()
            .input("id", sql.Int, id)
            .query(`
                SELECT d.*, p.Nombre AS ProductoNombre
                FROM dbo.DetalleTraslado d
                LEFT JOIN dbo.Productos p ON d.CodigoProducto = p.CodigoProducto
                WHERE d.IdTraslado = @id
            `);
        res.json({ traslado: tr, detalle: det.recordset || [] });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo obtener el detalle del traslado", error);
    }
}

async function crearTraslado(req, res) {
    const idSucursalOrigen = esRolGlobal(req.usuario.rol)
        ? Number(req.body?.idSucursalOrigen)
        : Number(req.usuario.idSucursal);
    const idSucursalDestino = Number(req.body?.idSucursalDestino);
    const observaciones = typeof req.body?.observaciones === "string" ? req.body.observaciones.trim().slice(0, 255) : "";
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!Number.isInteger(idSucursalOrigen) || !Number.isInteger(idSucursalDestino) || idSucursalOrigen <= 0 || idSucursalDestino <= 0) {
        return res.status(400).json({ mensaje: "Indicá sucursal de origen y de destino válidas." });
    }
    if (idSucursalOrigen === idSucursalDestino) {
        return res.status(400).json({ mensaje: "La sucursal de origen y destino deben ser distintas." });
    }
    if (items.length === 0) {
        return res.status(400).json({ mensaje: "Agregá al menos un producto al traslado." });
    }

    const itemsLimpios = [];
    for (const it of items) {
        const codigo = typeof it?.codigo === "string" ? it.codigo.trim() : "";
        const cantidad = Number(it?.cantidad);
        if (!codigo || !Number.isFinite(cantidad) || cantidad <= 0) {
            return res.status(400).json({ mensaje: "Los productos y cantidades del traslado deben ser válidos." });
        }
        itemsLimpios.push({ codigo, cantidad });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin();

        const estadoInicial = esRolGlobal(req.usuario.rol) ? "Borrador" : "PendienteAutorizacion";
        const qIns = isSqlite
            ? "INSERT INTO Traslados (IdSucursalOrigen, IdSucursalDestino, Estado, IdUsuarioCrea, Observaciones) VALUES (@orig, @dest, @est, @user, @obs) RETURNING IdTraslado"
            : "INSERT INTO dbo.Traslados (IdSucursalOrigen, IdSucursalDestino, Estado, IdUsuarioCrea, Observaciones) OUTPUT INSERTED.IdTraslado VALUES (@orig, @dest, @est, @user, @obs)";

        const ins = await new sql.Request(transaccion)
            .input("orig", sql.Int, idSucursalOrigen)
            .input("dest", sql.Int, idSucursalDestino)
            .input("est", sql.VarChar(30), estadoInicial)
            .input("user", sql.Int, req.usuario.id)
            .input("obs", sql.NVarChar(255), observaciones || null)
            .query(qIns);

        const idTraslado = ins.recordset[0].IdTraslado;
        for (const it of itemsLimpios) {
            await new sql.Request(transaccion)
                .input("idTras", sql.Int, idTraslado)
                .input("cod", sql.VarChar(20), it.codigo)
                .input("cant", sql.Decimal(12, 3), it.cantidad)
                .query("INSERT INTO dbo.DetalleTraslado (IdTraslado, CodigoProducto, CantidadSolicitada, CantidadDespachada) VALUES (@idTras, @cod, @cant, @cant)");
        }

        await transaccion.commit();
        neurona.emitir("traslado:creado", { idTraslado, idSucursalOrigen, idSucursalDestino }, { origen: "traslados.controller", idUsuario: req.usuario.id });
        res.status(201).json({ mensaje: "Traslado registrado correctamente.", idTraslado, estado: estadoInicial });
    } catch (error) {
        if (transaccion) {
            try { await transaccion.rollback(); } catch (_) {}
        }
        return responderErrorInterno(res, "No se pudo crear el traslado", error);
    }
}

async function despacharTraslado(req, res) {
    const idTraslado = Number(req.params.id);
    if (!Number.isInteger(idTraslado) || idTraslado <= 0) {
        return res.status(400).json({ mensaje: "ID de traslado inválido." });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin(isSqlite ? undefined : sql.ISOLATION_LEVEL.SERIALIZABLE);

        const resTr = await new sql.Request(transaccion)
            .input("id", sql.Int, idTraslado)
            .query("SELECT * FROM dbo.Traslados WHERE IdTraslado = @id");
        if (resTr.recordset.length === 0) {
            await transaccion.rollback();
            return res.status(404).json({ mensaje: "Traslado no encontrado." });
        }
        const tr = resTr.recordset[0];
        if (!esRolGlobal(req.usuario.rol) && Number(req.usuario.idSucursal) !== Number(tr.IdSucursalOrigen)) {
            await transaccion.rollback();
            return res.status(403).json({ mensaje: "Solo la administración general o la sucursal de origen puede despachar este traslado." });
        }
        if (!["Borrador", "PendienteAutorizacion"].includes(tr.Estado)) {
            await transaccion.rollback();
            return res.status(400).json({ mensaje: `El traslado está en estado ${tr.Estado} y no puede despacharse.` });
        }

        const detRes = await new sql.Request(transaccion)
            .input("id", sql.Int, idTraslado)
            .query("SELECT * FROM dbo.DetalleTraslado WHERE IdTraslado = @id");

        for (const it of detRes.recordset) {
            const cant = Number(it.CantidadDespachada || it.CantidadSolicitada);
            const { stockAnterior, stockNuevo } = await ajustarStockSucursal(transaccion, {
                codigoProducto: it.CodigoProducto,
                idSucursal: tr.IdSucursalOrigen,
                delta: -cant
            });

            await new sql.Request(transaccion)
                .input("cod", sql.VarChar(20), it.CodigoProducto)
                .input("cant", sql.Decimal(12, 3), cant)
                .input("ant", sql.Decimal(12, 3), stockAnterior)
                .input("nvo", sql.Decimal(12, 3), stockNuevo)
                .input("motivo", sql.NVarChar(255), `Despacho traslado #${idTraslado} hacia sucursal #${tr.IdSucursalDestino}`)
                .input("user", sql.Int, req.usuario.id)
                .input("idSuc", sql.Int, tr.IdSucursalOrigen)
                .query(`
                    INSERT INTO dbo.MovimientosInventario (CodigoProducto, TipoMovimiento, Cantidad, StockAnterior, StockNuevo, Motivo, IdUsuario, IdSucursal)
                    VALUES (@cod, 'Salida', @cant, @ant, @nvo, @motivo, @user, @idSuc)
                `);
        }

        await new sql.Request(transaccion)
            .input("id", sql.Int, idTraslado)
            .input("user", sql.Int, req.usuario.id)
            .query(`
                UPDATE dbo.Traslados
                SET Estado = 'Despachado',
                    IdUsuarioDespacha = @user,
                    IdUsuarioAutoriza = COALESCE(IdUsuarioAutoriza, @user),
                    FechaDespacho = ${isSqlite ? "datetime('now', 'localtime')" : "SYSDATETIME()"}
                WHERE IdTraslado = @id
            `);

        await transaccion.commit();
        neurona.emitir("traslado:despachado", { idTraslado }, { origen: "traslados.controller", idUsuario: req.usuario.id });
        res.json({ mensaje: "Traslado despachado y stock descontado de origen.", estado: "Despachado" });
    } catch (error) {
        if (transaccion) {
            try { await transaccion.rollback(); } catch (_) {}
        }
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo despachar el traslado", error);
    }
}

async function recibirTraslado(req, res) {
    const idTraslado = Number(req.params.id);
    const itemsRecibidos = Array.isArray(req.body?.items) ? req.body.items : [];
    const observacionesRecepcion = typeof req.body?.observaciones === "string" ? req.body.observaciones.trim().slice(0, 255) : "";

    if (!Number.isInteger(idTraslado) || idTraslado <= 0) {
        return res.status(400).json({ mensaje: "ID de traslado inválido." });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin(isSqlite ? undefined : sql.ISOLATION_LEVEL.SERIALIZABLE);

        const resTr = await new sql.Request(transaccion)
            .input("id", sql.Int, idTraslado)
            .query("SELECT * FROM dbo.Traslados WHERE IdTraslado = @id");
        if (resTr.recordset.length === 0) {
            await transaccion.rollback();
            return res.status(404).json({ mensaje: "Traslado no encontrado." });
        }
        const tr = resTr.recordset[0];
        if (!esRolGlobal(req.usuario.rol) && Number(req.usuario.idSucursal) !== Number(tr.IdSucursalDestino)) {
            await transaccion.rollback();
            return res.status(403).json({ mensaje: "Solo la administración general o la sucursal de destino puede confirmar la recepción." });
        }
        if (tr.Estado !== "Despachado") {
            await transaccion.rollback();
            return res.status(400).json({ mensaje: `El traslado debe estar en estado Despachado para recibirse (actual: ${tr.Estado}).` });
        }

        const detRes = await new sql.Request(transaccion)
            .input("id", sql.Int, idTraslado)
            .query("SELECT * FROM dbo.DetalleTraslado WHERE IdTraslado = @id");

        const recMap = new Map();
        for (const it of itemsRecibidos) {
            if (it?.codigo) recMap.set(String(it.codigo).trim(), Number(it.cantidadRecibida));
        }

        let hayDiferencias = false;
        for (const det of detRes.recordset) {
            const desp = Number(det.CantidadDespachada);
            const rec = recMap.has(det.CodigoProducto) ? recMap.get(det.CodigoProducto) : desp;
            if (!Number.isFinite(rec) || rec < 0 || rec > desp) {
                await transaccion.rollback();
                return res.status(400).json({ mensaje: `Cantidad recibida inválida para ${det.CodigoProducto}.` });
            }
            const dif = Math.round((desp - rec) * 1000) / 1000;
            if (Math.abs(dif) > 1e-6) hayDiferencias = true;

            await new sql.Request(transaccion)
                .input("idDet", sql.Int, det.IdDetalleTraslado)
                .input("rec", sql.Decimal(12, 3), rec)
                .input("dif", sql.Decimal(12, 3), dif)
                .query("UPDATE dbo.DetalleTraslado SET CantidadRecibida = @rec, Diferencia = @dif WHERE IdDetalleTraslado = @idDet");

            if (rec > 0) {
                const { stockAnterior, stockNuevo } = await ajustarStockSucursal(transaccion, {
                    codigoProducto: det.CodigoProducto,
                    idSucursal: tr.IdSucursalDestino,
                    delta: rec
                });

                await new sql.Request(transaccion)
                    .input("cod", sql.VarChar(20), det.CodigoProducto)
                    .input("cant", sql.Decimal(12, 3), rec)
                    .input("ant", sql.Decimal(12, 3), stockAnterior)
                    .input("nvo", sql.Decimal(12, 3), stockNuevo)
                    .input("motivo", sql.NVarChar(255), `Recepción traslado #${idTraslado} desde sucursal #${tr.IdSucursalOrigen}`)
                    .input("user", sql.Int, req.usuario.id)
                    .input("idSuc", sql.Int, tr.IdSucursalDestino)
                    .query(`
                        INSERT INTO dbo.MovimientosInventario (CodigoProducto, TipoMovimiento, Cantidad, StockAnterior, StockNuevo, Motivo, IdUsuario, IdSucursal)
                        VALUES (@cod, 'Entrada', @cant, @ant, @nvo, @motivo, @user, @idSuc)
                    `);
            }
        }

        const estadoFinal = hayDiferencias ? "RecibidoConDiferencias" : "Recibido";
        await new sql.Request(transaccion)
            .input("id", sql.Int, idTraslado)
            .input("est", sql.VarChar(30), estadoFinal)
            .input("user", sql.Int, req.usuario.id)
            .input("obs", sql.NVarChar(255), observacionesRecepcion || null)
            .query(`
                UPDATE dbo.Traslados
                SET Estado = @est,
                    IdUsuarioRecibe = @user,
                    ObservacionesRecepcion = @obs,
                    FechaRecepcion = ${isSqlite ? "datetime('now', 'localtime')" : "SYSDATETIME()"}
                WHERE IdTraslado = @id
            `);

        await transaccion.commit();
        neurona.emitir("traslado:recibido", { idTraslado, estado: estadoFinal }, { origen: "traslados.controller", idUsuario: req.usuario.id });
        res.json({ mensaje: hayDiferencias ? "Traslado recibido con diferencias registradas." : "Traslado recibido completo.", estado: estadoFinal });
    } catch (error) {
        if (transaccion) {
            try { await transaccion.rollback(); } catch (_) {}
        }
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo recibir el traslado", error);
    }
}

async function cancelarTraslado(req, res) {
    const idTraslado = Number(req.params.id);
    if (!Number.isInteger(idTraslado) || idTraslado <= 0) {
        return res.status(400).json({ mensaje: "ID de traslado inválido." });
    }
    try {
        const pool = await sql.connect(config);
        const resTr = await pool.request().input("id", sql.Int, idTraslado).query("SELECT Estado FROM dbo.Traslados WHERE IdTraslado = @id");
        if (resTr.recordset.length === 0) return res.status(404).json({ mensaje: "Traslado no encontrado." });
        if (!["Borrador", "PendienteAutorizacion"].includes(resTr.recordset[0].Estado)) {
            return res.status(400).json({ mensaje: "Solo se pueden cancelar traslados que aún no han sido despachados." });
        }
        await pool.request().input("id", sql.Int, idTraslado).query("UPDATE dbo.Traslados SET Estado = 'Cancelado' WHERE IdTraslado = @id");
        res.json({ mensaje: "Traslado cancelado." });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo cancelar el traslado", error);
    }
}

module.exports = {
    listarTraslados,
    obtenerDetalleTraslado,
    crearTraslado,
    despacharTraslado,
    recibirTraslado,
    cancelarTraslado
};
