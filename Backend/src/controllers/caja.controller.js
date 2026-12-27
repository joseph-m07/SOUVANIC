"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { resolverSucursalPeticion } = require("../utils/sucursal.util");
const { neurona } = require("../core/neurona");

function redondear(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

async function calcularResumenTurno(pool, idTurno, montoInicial) {
    const resMovs = await pool.request()
        .input("idTurno", sql.Int, idTurno)
        .query(`
            SELECT IdMovimientoCaja, IdTurno, IdSucursal, Tipo, Concepto, Monto, Metodo, IdFactura, IdUsuario, Fecha, Observaciones
            FROM dbo.MovimientosCaja
            WHERE IdTurno = @idTurno
            ORDER BY Fecha DESC, IdMovimientoCaja DESC
        `);

    const movimientos = resMovs.recordset || [];
    let totalVentasEfectivo = 0;
    let totalIngresos = 0;
    let totalEgresos = 0;

    for (const m of movimientos) {
        const monto = Number(m.Monto) || 0;
        if (m.Tipo === "Venta") {
            totalVentasEfectivo = redondear(totalVentasEfectivo + monto);
        } else if (m.Tipo === "Ingreso") {
            totalIngresos = redondear(totalIngresos + monto);
        } else if (m.Tipo === "Egreso") {
            totalEgresos = redondear(totalEgresos + monto);
        }
    }

    const montoEsperado = redondear(Number(montoInicial || 0) + totalVentasEfectivo + totalIngresos - totalEgresos);

    return {
        totalVentasEfectivo,
        totalIngresos,
        totalEgresos,
        montoEsperado,
        movimientos
    };
}

async function obtenerCajaActiva(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);

        if (!idSucursal) {
            // Vista consolidada (solo roles globales): lista cajas abiertas por sucursal sin mezclarlas
            const resTurnos = await pool.request().query(`
                SELECT t.IdTurno, t.IdSucursal, s.Nombre AS SucursalNombre,
                       t.IdUsuario, t.NombreUsuario, t.FechaApertura, t.MontoInicial, t.Estado
                FROM dbo.TurnosCaja t
                LEFT JOIN dbo.Sucursales s ON t.IdSucursal = s.IdSucursal
                WHERE t.Estado = 'Abierto'
                ORDER BY t.IdTurno DESC
            `);
            return res.json({
                abierta: resTurnos.recordset.length > 0,
                consolidado: true,
                turnosAbiertos: resTurnos.recordset || [],
                turno: resTurnos.recordset[0] || null
            });
        }

        const resTurno = await pool.request()
            .input("idSuc", sql.Int, idSucursal)
            .query(`
                SELECT TOP 1
                    t.IdTurno, t.IdSucursal, s.Nombre AS SucursalNombre,
                    t.IdUsuario, t.NombreUsuario, t.FechaApertura, t.MontoInicial,
                    t.FechaCierre, t.MontoEsperado, t.MontoContado, t.Diferencia, t.Estado,
                    t.ObservacionesApertura, t.ObservacionesCierre
                FROM dbo.TurnosCaja t
                LEFT JOIN dbo.Sucursales s ON t.IdSucursal = s.IdSucursal
                WHERE t.Estado = 'Abierto' AND t.IdSucursal = @idSuc
                ORDER BY t.IdTurno DESC
            `);

        if (resTurno.recordset.length === 0) {
            return res.json({ abierta: false, turno: null, idSucursal });
        }

        const turno = resTurno.recordset[0];
        const resumen = await calcularResumenTurno(pool, turno.IdTurno, turno.MontoInicial);

        res.json({
            abierta: true,
            idSucursal,
            turno: {
                ...turno,
                ...resumen
            }
        });
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo consultar el estado de la caja", error);
    }
}

async function listarHistorialCaja(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);
        const reqSql = pool.request();
        let filtro = "";
        if (idSucursal) {
            reqSql.input("idSuc", sql.Int, idSucursal);
            filtro = "WHERE t.IdSucursal = @idSuc";
        }
        const resTurnos = await reqSql.query(`
            SELECT TOP 50
                t.IdTurno, t.IdSucursal, COALESCE(s.Nombre, 'Sin asignar (Histórico)') AS SucursalNombre,
                t.IdUsuario, t.NombreUsuario, t.FechaApertura, t.MontoInicial,
                t.FechaCierre, t.MontoEsperado, t.MontoContado, t.Diferencia, t.Estado,
                t.ObservacionesApertura, t.ObservacionesCierre
            FROM dbo.TurnosCaja t
            LEFT JOIN dbo.Sucursales s ON t.IdSucursal = s.IdSucursal
            ${filtro}
            ORDER BY t.IdTurno DESC
        `);

        res.json(resTurnos.recordset || []);
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo obtener el historial de caja", error);
    }
}

async function abrirCaja(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: true });
        const montoInicial = Number(req.body?.montoInicial ?? 0);
        const observaciones = typeof req.body?.observaciones === "string"
            ? req.body.observaciones.trim().slice(0, 255)
            : "";

        if (!Number.isFinite(montoInicial) || montoInicial < 0) {
            return res.status(400).json({
                mensaje: "El monto inicial debe ser un número válido mayor o igual a cero."
            });
        }

        const pool = await sql.connect(config);
        const existente = await pool.request()
            .input("idSuc", sql.Int, idSucursal)
            .query(`
                SELECT TOP 1 IdTurno FROM dbo.TurnosCaja
                WHERE Estado = 'Abierto' AND IdSucursal = @idSuc
            `);

        if (existente.recordset.length > 0) {
            return res.status(409).json({
                mensaje: "Ya existe un turno de caja abierto en esta sucursal. Cerralo antes de abrir uno nuevo."
            });
        }

        const queryInsert = isSqlite
            ? `
                INSERT INTO TurnosCaja
                    (IdSucursal, IdUsuario, NombreUsuario, MontoInicial, Estado, ObservacionesApertura)
                VALUES
                    (@idSuc, @idUsuario, @nombreUsuario, @montoInicial, 'Abierto', @obs)
                RETURNING IdTurno, IdSucursal, IdUsuario, NombreUsuario, FechaApertura, MontoInicial, Estado, ObservacionesApertura
            `
            : `
                INSERT INTO dbo.TurnosCaja
                    (IdSucursal, IdUsuario, NombreUsuario, MontoInicial, Estado, ObservacionesApertura)
                OUTPUT INSERTED.IdTurno, INSERTED.IdSucursal, INSERTED.IdUsuario, INSERTED.NombreUsuario,
                       INSERTED.FechaApertura, INSERTED.MontoInicial, INSERTED.Estado,
                       INSERTED.ObservacionesApertura
                VALUES
                    (@idSuc, @idUsuario, @nombreUsuario, @montoInicial, 'Abierto', @obs)
            `;

        const inserted = await pool.request()
            .input("idSuc", sql.Int, idSucursal)
            .input("idUsuario", sql.Int, req.usuario.id)
            .input("nombreUsuario", sql.NVarChar(100), req.usuario.nombre || req.usuario.usuario || "Usuario")
            .input("montoInicial", sql.Decimal(12, 2), redondear(montoInicial))
            .input("obs", sql.NVarChar(255), observaciones || null)
            .query(queryInsert);

        const turno = inserted.recordset[0];

        neurona.emitir("caja:abierta", {
            idTurno: turno.IdTurno,
            idSucursal,
            montoInicial: turno.MontoInicial,
            usuario: turno.NombreUsuario
        }, { origen: "caja.controller", idUsuario: req.usuario.id });

        res.status(201).json({
            mensaje: "Turno de caja abierto correctamente.",
            turno
        });
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo abrir la caja", error);
    }
}

async function registrarMovimientoCaja(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: true });
        const tipo = String(req.body?.tipo || "").trim();
        const concepto = typeof req.body?.concepto === "string" ? req.body.concepto.trim() : "";
        const monto = redondear(req.body?.monto);
        const observaciones = typeof req.body?.observaciones === "string"
            ? req.body.observaciones.trim().slice(0, 255)
            : "";

        if (!["Ingreso", "Egreso"].includes(tipo)) {
            return res.status(400).json({
                mensaje: "El tipo de movimiento debe ser Ingreso o Egreso."
            });
        }

        if (!concepto || concepto.length > 150) {
            return res.status(400).json({
                mensaje: "Indicá un concepto válido (máximo 150 caracteres)."
            });
        }

        if (!Number.isFinite(monto) || monto <= 0) {
            return res.status(400).json({
                mensaje: "El monto debe ser mayor que cero."
            });
        }

        const pool = await sql.connect(config);
        const resTurno = await pool.request()
            .input("idSuc", sql.Int, idSucursal)
            .query(`
                SELECT TOP 1 IdTurno, MontoInicial
                FROM dbo.TurnosCaja
                WHERE Estado = 'Abierto' AND IdSucursal = @idSuc
                ORDER BY IdTurno DESC
            `);

        if (resTurno.recordset.length === 0) {
            return res.status(409).json({
                mensaje: "No hay ningún turno de caja abierto en esta sucursal."
            });
        }

        const idTurno = resTurno.recordset[0].IdTurno;

        if (tipo === "Egreso") {
            const resumen = await calcularResumenTurno(pool, idTurno, resTurno.recordset[0].MontoInicial);
            if (monto > resumen.montoEsperado) {
                return res.status(400).json({
                    mensaje: `Efectivo insuficiente en caja (disponible: C$ ${resumen.montoEsperado.toFixed(2)}).`
                });
            }
        }

        const queryInsert = isSqlite
            ? `
                INSERT INTO MovimientosCaja (IdTurno, IdSucursal, Tipo, Concepto, Monto, Metodo, IdUsuario, Observaciones)
                VALUES (@idTurno, @idSuc, @tipo, @concepto, @monto, 'Efectivo', @idUsuario, @obs)
                RETURNING IdMovimientoCaja, IdTurno, IdSucursal, Tipo, Concepto, Monto, Metodo, Fecha, Observaciones
            `
            : `
                INSERT INTO dbo.MovimientosCaja (IdTurno, IdSucursal, Tipo, Concepto, Monto, Metodo, IdUsuario, Observaciones)
                OUTPUT INSERTED.IdMovimientoCaja, INSERTED.IdTurno, INSERTED.IdSucursal, INSERTED.Tipo,
                       INSERTED.Concepto, INSERTED.Monto, INSERTED.Metodo,
                       INSERTED.Fecha, INSERTED.Observaciones
                VALUES (@idTurno, @idSuc, @tipo, @concepto, @monto, 'Efectivo', @idUsuario, @obs)
            `;

        const inserted = await pool.request()
            .input("idTurno", sql.Int, idTurno)
            .input("idSuc", sql.Int, idSucursal)
            .input("tipo", sql.VarChar(20), tipo)
            .input("concepto", sql.NVarChar(150), concepto)
            .input("monto", sql.Decimal(12, 2), monto)
            .input("idUsuario", sql.Int, req.usuario.id)
            .input("obs", sql.NVarChar(255), observaciones || null)
            .query(queryInsert);

        const movimiento = inserted.recordset[0];

        neurona.emitir("caja:movimiento_registrado", {
            idTurno,
            idSucursal,
            idMovimientoCaja: movimiento.IdMovimientoCaja,
            tipo,
            concepto,
            monto
        }, { origen: "caja.controller", idUsuario: req.usuario.id });

        res.status(201).json({
            mensaje: `${tipo} registrado correctamente.`,
            movimiento
        });
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo registrar el movimiento de caja", error);
    }
}

async function cerrarCaja(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: true });
        const montoContado = redondear(req.body?.montoContado);
        const observaciones = typeof req.body?.observaciones === "string"
            ? req.body.observaciones.trim().slice(0, 255)
            : "";

        if (!Number.isFinite(montoContado) || montoContado < 0) {
            return res.status(400).json({
                mensaje: "Ingresá el monto contado válido para el arqueo."
            });
        }

        const pool = await sql.connect(config);
        const resTurno = await pool.request()
            .input("idSuc", sql.Int, idSucursal)
            .query(`
                SELECT TOP 1 IdTurno, MontoInicial
                FROM dbo.TurnosCaja
                WHERE Estado = 'Abierto' AND IdSucursal = @idSuc
                ORDER BY IdTurno DESC
            `);

        if (resTurno.recordset.length === 0) {
            return res.status(409).json({
                mensaje: "No hay ningún turno de caja abierto para cerrar en esta sucursal."
            });
        }

        const turno = resTurno.recordset[0];
        const resumen = await calcularResumenTurno(pool, turno.IdTurno, turno.MontoInicial);
        const diferencia = redondear(montoContado - resumen.montoEsperado);

        await pool.request()
            .input("idTurno", sql.Int, turno.IdTurno)
            .input("fechaCierre", sql.DateTime2, new Date())
            .input("esperado", sql.Decimal(12, 2), resumen.montoEsperado)
            .input("contado", sql.Decimal(12, 2), montoContado)
            .input("diferencia", sql.Decimal(12, 2), diferencia)
            .input("obs", sql.NVarChar(255), observaciones || null)
            .query(`
                UPDATE dbo.TurnosCaja
                SET FechaCierre = @fechaCierre,
                    MontoEsperado = @esperado,
                    MontoContado = @contado,
                    Diferencia = @diferencia,
                    Estado = 'Cerrado',
                    ObservacionesCierre = @obs
                WHERE IdTurno = @idTurno
            `);

        neurona.emitir("caja:cerrada", {
            idTurno: turno.IdTurno,
            idSucursal,
            montoEsperado: resumen.montoEsperado,
            montoContado,
            diferencia
        }, { origen: "caja.controller", idUsuario: req.usuario.id });

        res.json({
            mensaje: "Caja cerrada correctamente.",
            arqueo: {
                idTurno: turno.IdTurno,
                idSucursal,
                montoInicial: turno.MontoInicial,
                totalVentasEfectivo: resumen.totalVentasEfectivo,
                totalIngresos: resumen.totalIngresos,
                totalEgresos: resumen.totalEgresos,
                montoEsperado: resumen.montoEsperado,
                montoContado,
                diferencia
            }
        });
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo cerrar la caja", error);
    }
}

module.exports = {
    obtenerCajaActiva,
    listarHistorialCaja,
    abrirCaja,
    registrarMovimientoCaja,
    cerrarCaja
};
