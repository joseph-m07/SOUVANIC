"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { resolverSucursalPeticion } = require("../utils/sucursal.util");
const { neurona } = require("../core/neurona");

function redondear(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

async function listarCategoriasGasto(req, res) {
    try {
        const pool = await sql.connect(config);
        const resCat = await pool.request().query(`
            SELECT IdCategoriaGasto, Nombre, Activa
            FROM dbo.CategoriasGasto
            WHERE Activa = 1
            ORDER BY Nombre ASC
        `);
        res.json(resCat.recordset || []);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener las categorías", error);
    }
}

async function crearCategoriaGasto(req, res) {
    try {
        const nombre = typeof req.body?.nombre === "string" ? req.body.nombre.trim() : "";
        if (!nombre || nombre.length > 100) {
            return res.status(400).json({ mensaje: "Indicá un nombre válido (máximo 100 caracteres)." });
        }

        const pool = await sql.connect(config);
        const q = isSqlite
            ? "INSERT INTO CategoriasGasto (Nombre, Activa) VALUES (@nombre, 1) RETURNING IdCategoriaGasto, Nombre, Activa"
            : "INSERT INTO dbo.CategoriasGasto (Nombre, Activa) OUTPUT INSERTED.IdCategoriaGasto, INSERTED.Nombre, INSERTED.Activa VALUES (@nombre, 1)";

        const ins = await pool.request()
            .input("nombre", sql.NVarChar(100), nombre)
            .query(q);

        res.status(201).json({ mensaje: "Categoría creada.", categoria: ins.recordset[0] });
    } catch (error) {
        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ mensaje: "Esa categoría de gasto ya existe." });
        }
        return responderErrorInterno(res, "No se pudo crear la categoría", error);
    }
}

async function listarGastos(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);
        const reqSql = pool.request();
        let filtro = "";
        if (idSucursal) {
            reqSql.input("idSuc", sql.Int, idSucursal);
            filtro = "WHERE g.IdSucursal = @idSuc";
        }
        const resGastos = await reqSql.query(`
            SELECT
                g.IdGasto,
                g.IdSucursal,
                COALESCE(s.Nombre, 'Sin asignar (Histórico)') AS SucursalNombre,
                g.IdCategoriaGasto,
                g.CategoriaNombre,
                g.Concepto,
                g.Monto,
                g.Metodo,
                g.DesdeCaja,
                g.IdEmpleado,
                e.Nombre AS EmpleadoNombre,
                g.Fecha,
                g.Observaciones
            FROM dbo.Gastos g
            LEFT JOIN dbo.Clientes e ON g.IdEmpleado = e.IdCliente
            LEFT JOIN dbo.Sucursales s ON g.IdSucursal = s.IdSucursal
            ${filtro}
            ORDER BY g.IdGasto DESC
        `);
        res.json(resGastos.recordset || []);
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudieron obtener los gastos", error);
    }
}

async function crearGasto(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: true });
        const idCategoriaGasto = req.body?.idCategoriaGasto ? Number(req.body.idCategoriaGasto) : null;
        let categoriaNombre = typeof req.body?.categoriaNombre === "string" ? req.body.categoriaNombre.trim() : "";
        const concepto = typeof req.body?.concepto === "string" ? req.body.concepto.trim() : "";
        const monto = redondear(req.body?.monto);
        const metodo = ["Efectivo", "Transferencia", "Tarjeta"].includes(req.body?.metodo) ? req.body.metodo : "Efectivo";
        const desdeCaja = metodo === "Efectivo" && Boolean(req.body?.desdeCaja);
        const idEmpleado = typeof req.body?.idEmpleado === "string" && req.body.idEmpleado.trim()
            ? req.body.idEmpleado.trim()
            : null;
        const observaciones = typeof req.body?.observaciones === "string"
            ? req.body.observaciones.trim().slice(0, 255)
            : "";

        if (!concepto || concepto.length > 150) {
            return res.status(400).json({ mensaje: "Indicá el concepto del gasto (máximo 150 caracteres)." });
        }
        if (!Number.isFinite(monto) || monto <= 0) {
            return res.status(400).json({ mensaje: "El monto debe ser mayor que cero." });
        }

        const pool = await sql.connect(config);
        if (idCategoriaGasto && !categoriaNombre) {
            const resCat = await pool.request()
                .input("idCat", sql.Int, idCategoriaGasto)
                .query("SELECT Nombre FROM dbo.CategoriasGasto WHERE IdCategoriaGasto = @idCat");
            categoriaNombre = resCat.recordset[0]?.Nombre || "General";
        }
        if (!categoriaNombre) categoriaNombre = "General";

        let idTurnoActivo = null;
        if (desdeCaja) {
            const resTurno = await pool.request()
                .input("idSuc", sql.Int, idSucursal)
                .query(`
                    SELECT TOP 1 IdTurno FROM dbo.TurnosCaja
                    WHERE Estado = 'Abierto' AND IdSucursal = @idSuc
                    ORDER BY IdTurno DESC
                `);
            if (resTurno.recordset.length === 0) {
                return res.status(409).json({
                    mensaje: "No hay turno de caja abierto en esta sucursal para descontar este gasto en efectivo."
                });
            }
            idTurnoActivo = resTurno.recordset[0].IdTurno;
        }

        const qInsert = isSqlite
            ? `
                INSERT INTO Gastos (IdSucursal, IdCategoriaGasto, CategoriaNombre, Concepto, Monto, Metodo, DesdeCaja, IdEmpleado, Observaciones, IdUsuario)
                VALUES (@idSuc, @idCat, @catNombre, @concepto, @monto, @metodo, @desdeCaja, @idEmp, @obs, @idUsuario)
                RETURNING IdGasto, IdSucursal, CategoriaNombre, Concepto, Monto, Metodo, DesdeCaja, Fecha
            `
            : `
                INSERT INTO dbo.Gastos (IdSucursal, IdCategoriaGasto, CategoriaNombre, Concepto, Monto, Metodo, DesdeCaja, IdEmpleado, Observaciones, IdUsuario)
                OUTPUT INSERTED.IdGasto, INSERTED.IdSucursal, INSERTED.CategoriaNombre, INSERTED.Concepto, INSERTED.Monto, INSERTED.Metodo, INSERTED.DesdeCaja, INSERTED.Fecha
                VALUES (@idSuc, @idCat, @catNombre, @concepto, @monto, @metodo, @desdeCaja, @idEmp, @obs, @idUsuario)
            `;

        const ins = await pool.request()
            .input("idSuc", sql.Int, idSucursal)
            .input("idCat", sql.Int, idCategoriaGasto)
            .input("catNombre", sql.NVarChar(100), categoriaNombre)
            .input("concepto", sql.NVarChar(150), concepto)
            .input("monto", sql.Decimal(12, 2), monto)
            .input("metodo", sql.VarChar(20), metodo)
            .input("desdeCaja", sql.Bit, desdeCaja)
            .input("idEmp", sql.VarChar(29), idEmpleado)
            .input("obs", sql.NVarChar(255), observaciones || null)
            .input("idUsuario", sql.Int, req.usuario.id)
            .query(qInsert);

        const gasto = ins.recordset[0];

        if (desdeCaja && idTurnoActivo) {
            await pool.request()
                .input("idTurno", sql.Int, idTurnoActivo)
                .input("idSuc", sql.Int, idSucursal)
                .input("concepto", sql.NVarChar(150), `Gasto (${categoriaNombre}): ${concepto}`.slice(0, 150))
                .input("monto", sql.Decimal(12, 2), monto)
                .input("idUsuario", sql.Int, req.usuario.id)
                .input("obs", sql.NVarChar(255), observaciones || null)
                .query(`
                    INSERT INTO dbo.MovimientosCaja (IdTurno, IdSucursal, Tipo, Concepto, Monto, Metodo, IdUsuario, Observaciones)
                    VALUES (@idTurno, @idSuc, 'Egreso', @concepto, @monto, 'Efectivo', @idUsuario, @obs)
                `);
        }

        neurona.emitir("gasto:registrado", {
            idGasto: gasto.IdGasto,
            categoria: categoriaNombre,
            concepto,
            monto,
            desdeCaja
        }, { origen: "gastos.controller", idUsuario: req.usuario.id });

        res.status(201).json({
            mensaje: desdeCaja
                ? "Gasto registrado y descontado de la caja activa."
                : "Gasto registrado correctamente.",
            gasto
        });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo registrar el gasto", error);
    }
}

module.exports = {
    listarCategoriasGasto,
    crearCategoriaGasto,
    listarGastos,
    crearGasto
};
