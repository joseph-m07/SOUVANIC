"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { neurona } = require("../core/neurona");
const { resolverSucursalPeticion } = require("../utils/sucursal.util");
const { ajustarStockSucursal, ajustarStockVarianteSucursal } = require("../utils/inventario-sucursal.util");
const { responderErrorInterno } = require("../utils/http-error");

async function obtenerAlertas(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);

        if (idSucursal) {
            const resultado = await pool.request()
                .input("idSuc", sql.Int, idSucursal)
                .query(`
                    SELECT
                        p.CodigoProducto,
                        p.Nombre,
                        p.Categoria,
                        COALESCE(isuc.Stock, 0) AS Stock,
                        COALESCE(isuc.StockMinimo, p.StockMinimo) AS StockMinimo,
                        p.Activo,
                        @idSuc AS IdSucursal
                    FROM dbo.Productos p
                    LEFT JOIN dbo.InventarioSucursal isuc
                        ON p.CodigoProducto = isuc.CodigoProducto
                       AND isuc.IdSucursal = @idSuc
                    WHERE p.Activo = 1
                      AND (COALESCE(isuc.Stock, 0) <= 0 OR COALESCE(isuc.Stock, 0) <= COALESCE(isuc.StockMinimo, p.StockMinimo))
                    ORDER BY Stock ASC, p.Nombre ASC
                `);
            return res.json(resultado.recordset);
        }

        const resultado = await pool.request().query(`
            SELECT
                p.CodigoProducto,
                p.Nombre,
                p.Categoria,
                COALESCE(isuc.Stock, 0) AS Stock,
                COALESCE(isuc.StockMinimo, p.StockMinimo) AS StockMinimo,
                p.Activo,
                s.IdSucursal,
                s.Nombre AS SucursalNombre
            FROM dbo.Sucursales s
            CROSS JOIN dbo.Productos p
            LEFT JOIN dbo.InventarioSucursal isuc
                ON p.CodigoProducto = isuc.CodigoProducto
               AND s.IdSucursal = isuc.IdSucursal
            WHERE s.Activa = 1 AND p.Activo = 1
              AND (COALESCE(isuc.Stock, 0) <= 0 OR COALESCE(isuc.Stock, 0) <= COALESCE(isuc.StockMinimo, p.StockMinimo))
            ORDER BY Stock ASC, p.Nombre ASC, s.IdSucursal ASC
        `);
        res.json(resultado.recordset);
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudieron obtener las alertas de inventario", error);
    }
}

async function listarMatrizSucursales(req, res) {
    try {
        const pool = await sql.connect(config);
        const resSuc = await pool.request().query("SELECT IdSucursal, Nombre, Ubicacion, Activa FROM dbo.Sucursales ORDER BY IdSucursal ASC");
        const resInv = await pool.request().query(`
            SELECT
                p.CodigoProducto,
                p.Nombre,
                p.Categoria,
                p.Precio,
                p.Costo,
                isuc.IdSucursal,
                COALESCE(isuc.Stock, 0) AS Stock
            FROM dbo.Productos p
            LEFT JOIN dbo.InventarioSucursal isuc ON p.CodigoProducto = isuc.CodigoProducto
            WHERE p.Activo = 1
            ORDER BY p.Nombre ASC
        `);
        res.json({
            sucursales: resSuc.recordset || [],
            existencias: resInv.recordset || []
        });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo consultar el inventario consolidado por sucursal", error);
    }
}

async function registrarMovimiento(req, res) {
    let idSucursal;
    try {
        idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: true });
    } catch (err) {
        return res.status(err.status || 403).json({ mensaje: err.message });
    }

    const {
        codigoProducto,
        tipoMovimiento,
        cantidad,
        motivo,
        observaciones,
        autorizarNegativo
    } = req.body;

    const cantidadNumero = Number(cantidad);
    const tiposValidos = [
        "Entrada",
        "Salida",
        "Ajuste positivo",
        "Ajuste negativo"
    ];
    const observacionesTexto = typeof observaciones === "string"
        ? observaciones.trim()
        : "";

    if (
        !codigoProducto ||
        !tiposValidos.includes(tipoMovimiento) ||
        !Number.isFinite(cantidadNumero) ||
        cantidadNumero <= 0 ||
        typeof motivo !== "string" ||
        !motivo.trim() ||
        motivo.trim().length > 255 ||
        observacionesTexto.length > 255
    ) {
        return res.status(400).json({
            mensaje: "Los datos del movimiento no son válidos."
        });
    }

    const esSuma = tipoMovimiento === "Entrada" || tipoMovimiento === "Ajuste positivo";
    const delta = esSuma ? cantidadNumero : -cantidadNumero;
    const permitirNegativo = Boolean(autorizarNegativo) && ["Duena", "Encargada", "Administrador"].includes(req.usuario.rol);

    let transaction;
    try {
        const pool = await sql.connect(config);
        transaction = new sql.Transaction(pool);
        await transaction.begin(isSqlite ? undefined : sql.ISOLATION_LEVEL.SERIALIZABLE);

        const prod = await new sql.Request(transaction)
            .input("codigo", sql.VarChar(29), codigoProducto)
            .query("SELECT CodigoProducto FROM dbo.Productos WHERE CodigoProducto = @codigo");

        if (prod.recordset.length === 0) {
            await transaction.rollback();
            return res.status(404).json({ mensaje: "El producto no existe." });
        }

        const { stockAnterior, stockNuevo } = await ajustarStockSucursal(transaction, {
            codigoProducto,
            idSucursal,
            delta,
            permitirNegativo
        });

        await new sql.Request(transaction)
            .input("codigo", sql.VarChar(29), codigoProducto)
            .input("tipo", sql.VarChar(20), tipoMovimiento)
            .input("cantidad", sql.Decimal(12, 3), cantidadNumero)
            .input("anterior", sql.Decimal(12, 3), stockAnterior)
            .input("nuevo", sql.Decimal(12, 3), stockNuevo)
            .input("motivo", sql.VarChar(255), motivo.trim())
            .input("observaciones", sql.NVarChar(255), observacionesTexto || null)
            .input("usuario", sql.Int, req.usuario.id)
            .input("idSuc", sql.Int, idSucursal)
            .query(`
                INSERT INTO MovimientosInventario
                    (CodigoProducto, TipoMovimiento, Cantidad,
                     StockAnterior, StockNuevo, Motivo,
                     Observaciones, IdUsuario, IdSucursal)
                VALUES
                    (@codigo, @tipo, @cantidad,
                     @anterior, @nuevo, @motivo,
                     @observaciones, @usuario, @idSuc)
            `);

        await transaction.commit();

        neurona.emitir("inventario:movimiento_registrado", {
            codigo: codigoProducto,
            idSucursal,
            tipoMovimiento,
            cantidad: cantidadNumero,
            stockAnterior,
            stockNuevo
        }, { origen: "inventario.controller", idUsuario: req.usuario?.id });

        res.status(201).json({
            mensaje: "Movimiento registrado correctamente.",
            idSucursal,
            stockAnterior,
            stockNuevo,
            tipoMovimiento,
            cantidad: cantidadNumero
        });
    } catch (error) {
        if (transaction) {
            try { await transaction.rollback(); } catch (_) {}
        }
        if (error && error.status) {
            return res.status(error.status).json({ mensaje: error.message });
        }
        return responderErrorInterno(res, "No se pudo registrar el movimiento.", error);
    }
}

async function listarMovimientos(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);

        const reqSql = pool.request();
        let filtro = "";
        if (idSucursal) {
            reqSql.input("idSuc", sql.Int, idSucursal);
            filtro = "WHERE m.IdSucursal = @idSuc";
        }

        const resultado = await reqSql.query(`
            SELECT
                m.IdMovimiento,
                m.CodigoProducto,
                p.Nombre AS Producto,
                m.TipoMovimiento,
                m.Cantidad,
                m.StockAnterior,
                m.StockNuevo,
                m.Motivo,
                m.Observaciones,
                m.IdFactura,
                m.IdSucursal,
                COALESCE(s.Nombre, 'Sin asignar (Histórico)') AS SucursalNombre,
                u.Nombre AS Responsable,
                f.Estado AS EstadoFactura,
                m.Fecha
            FROM MovimientosInventario m
            INNER JOIN Productos p
                ON m.CodigoProducto = p.CodigoProducto
            LEFT JOIN Sucursales s
                ON m.IdSucursal = s.IdSucursal
            LEFT JOIN Usuarios u
                ON m.IdUsuario = u.IdUsuario
            LEFT JOIN Facturas f
                ON m.IdFactura = f.IdFactura
            ${filtro}
            ORDER BY m.Fecha DESC, m.IdMovimiento DESC
        `);

        res.json(resultado.recordset);
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo consultar el historial de inventario.", error);
    }
}

async function listarCargasIniciales(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);
        const reqSql = pool.request();
        let filtro = "";
        if (idSucursal) {
            reqSql.input("idSuc", sql.Int, idSucursal);
            filtro = "WHERE ci.IdSucursal = @idSuc";
        }
        const r = await reqSql.query(`
            SELECT
                ci.IdCargaInicial,
                ci.IdSucursal,
                s.Nombre AS SucursalNombre,
                ci.CodigoProducto,
                p.Nombre AS ProductoNombre,
                ci.IdVariante,
                pv.Talla,
                pv.Color,
                pv.SKU,
                ci.Cantidad,
                ci.Observaciones,
                ci.Fecha,
                u.Nombre AS Responsable
            FROM dbo.CargasInicialesInventario ci
            LEFT JOIN dbo.Sucursales s ON ci.IdSucursal = s.IdSucursal
            LEFT JOIN dbo.Productos p ON ci.CodigoProducto = p.CodigoProducto
            LEFT JOIN dbo.ProductoVariantes pv ON ci.IdVariante = pv.IdVariante
            LEFT JOIN dbo.Usuarios u ON ci.IdUsuario = u.IdUsuario
            ${filtro}
            ORDER BY ci.IdCargaInicial DESC
        `);
        res.json(r.recordset || []);
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudieron obtener las cargas iniciales.", error);
    }
}

async function registrarCargaInicial(req, res) {
    let idSucursal;
    try {
        idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: true });
    } catch (err) {
        return res.status(err.status || 403).json({ mensaje: err.message });
    }

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const observaciones = typeof req.body?.observaciones === "string"
        ? req.body.observaciones.trim().slice(0, 255)
        : "";

    if (items.length === 0) {
        return res.status(400).json({ mensaje: "Agregá al menos un producto para confirmar la carga inicial." });
    }

    const claves = new Set();
    const itemsLimpios = [];
    for (const it of items) {
        const codigoProducto = typeof it?.codigoProducto === "string" ? it.codigoProducto.trim() : "";
        const idVariante = it?.idVariante !== undefined && it?.idVariante !== null && it?.idVariante !== ""
            ? Number(it.idVariante)
            : null;
        const cantidad = Number(it?.cantidad);
        if (
            !codigoProducto ||
            !Number.isFinite(cantidad) ||
            cantidad < 0 ||
            (idVariante !== null && (!Number.isInteger(idVariante) || idVariante <= 0))
        ) {
            return res.status(400).json({ mensaje: "Revisá los códigos y cantidades (>= 0) de la carga inicial." });
        }
        const varClave = idVariante || 0;
        const k = `${codigoProducto}::${varClave}`;
        if (claves.has(k)) {
            return res.status(400).json({ mensaje: `Producto/variante repetido en la misma carga: ${codigoProducto}.` });
        }
        claves.add(k);
        itemsLimpios.push({ codigoProducto, idVariante, varClave, cantidad });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin(isSqlite ? undefined : sql.ISOLATION_LEVEL.SERIALIZABLE);

        for (const it of itemsLimpios) {
            const resProd = await new sql.Request(transaccion)
                .input("cod", sql.VarChar(29), it.codigoProducto)
                .query("SELECT CodigoProducto, Nombre FROM dbo.Productos WHERE CodigoProducto = @cod");
            if (resProd.recordset.length === 0) {
                await transaccion.rollback();
                return res.status(404).json({ mensaje: `El producto ${it.codigoProducto} no existe.` });
            }

            if (it.idVariante) {
                const resVar = await new sql.Request(transaccion)
                    .input("idVar", sql.Int, it.idVariante)
                    .input("cod", sql.VarChar(29), it.codigoProducto)
                    .query("SELECT IdVariante FROM dbo.ProductoVariantes WHERE IdVariante = @idVar AND CodigoProducto = @cod");
                if (resVar.recordset.length === 0) {
                    await transaccion.rollback();
                    return res.status(400).json({ mensaje: `La variante indicada no pertenece a ${it.codigoProducto}.` });
                }
            }

            const yaExiste = await new sql.Request(transaccion)
                .input("idSuc", sql.Int, idSucursal)
                .input("cod", sql.VarChar(29), it.codigoProducto)
                .input("varClave", sql.Int, it.varClave)
                .query(`
                    SELECT IdCargaInicial FROM dbo.CargasInicialesInventario
                    WHERE IdSucursal = @idSuc AND CodigoProducto = @cod AND VarianteClave = @varClave
                `);
            if (yaExiste.recordset.length > 0) {
                await transaccion.rollback();
                return res.status(409).json({
                    mensaje: `Ya existe una carga inicial confirmada para ${it.codigoProducto} en esta sucursal. No se puede duplicar.`
                });
            }

            await new sql.Request(transaccion)
                .input("idSuc", sql.Int, idSucursal)
                .input("cod", sql.VarChar(29), it.codigoProducto)
                .input("idVar", sql.Int, it.idVariante)
                .input("varClave", sql.Int, it.varClave)
                .input("cant", sql.Decimal(12, 3), it.cantidad)
                .input("user", sql.Int, req.usuario.id)
                .input("obs", sql.NVarChar(255), observaciones || null)
                .query(`
                    INSERT INTO dbo.CargasInicialesInventario
                        (IdSucursal, CodigoProducto, IdVariante, VarianteClave, Cantidad, IdUsuario, Observaciones)
                    VALUES
                        (@idSuc, @cod, @idVar, @varClave, @cant, @user, @obs)
                `);

            if (it.cantidad > 0) {
                const { stockAnterior, stockNuevo } = await ajustarStockSucursal(transaccion, {
                    codigoProducto: it.codigoProducto,
                    idSucursal,
                    delta: it.cantidad
                });

                if (it.idVariante) {
                    await ajustarStockVarianteSucursal(transaccion, {
                        codigoProducto: it.codigoProducto,
                        idVariante: it.idVariante,
                        idSucursal,
                        delta: it.cantidad
                    });
                }

                await new sql.Request(transaccion)
                    .input("cod", sql.VarChar(29), it.codigoProducto)
                    .input("cant", sql.Decimal(12, 3), it.cantidad)
                    .input("ant", sql.Decimal(12, 3), stockAnterior)
                    .input("nvo", sql.Decimal(12, 3), stockNuevo)
                    .input("motivo", sql.NVarChar(255), "Carga inicial de inventario por sucursal")
                    .input("obs", sql.NVarChar(255), observaciones || null)
                    .input("user", sql.Int, req.usuario.id)
                    .input("idSuc", sql.Int, idSucursal)
                    .input("idVar", sql.Int, it.idVariante)
                    .query(`
                        INSERT INTO dbo.MovimientosInventario
                            (CodigoProducto, TipoMovimiento, Cantidad, StockAnterior, StockNuevo, Motivo, Observaciones, IdUsuario, IdSucursal, IdVariante)
                        VALUES
                            (@cod, 'CargaInicial', @cant, @ant, @nvo, @motivo, @obs, @user, @idSuc, @idVar)
                    `);
            }
        }

        await transaccion.commit();

        neurona.emitir("inventario:carga_inicial_confirmada", {
            idSucursal,
            cantidadItems: itemsLimpios.length
        }, { origen: "inventario.controller", idUsuario: req.usuario.id });

        res.status(201).json({
            mensaje: `Carga inicial confirmada (${itemsLimpios.length} registro(s)) en la sucursal.`,
            idSucursal
        });
    } catch (error) {
        if (transaccion) {
            try { await transaccion.rollback(); } catch (_) {}
        }
        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ mensaje: "Ya existe una carga inicial confirmada para uno de los productos." });
        }
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo registrar la carga inicial.", error);
    }
}

module.exports = {
    obtenerAlertas,
    listarMatrizSucursales,
    registrarMovimiento,
    listarMovimientos,
    listarCargasIniciales,
    registrarCargaInicial
};
