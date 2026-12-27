"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { resolverSucursalPeticion, esRolGlobal } = require("../utils/sucursal.util");
const { neurona } = require("../core/neurona");

function redondear(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

async function listarCuentasPorCobrar(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);
        const reqSql = pool.request();
        let filtroSuc = "";
        if (idSucursal) {
            reqSql.input("idSuc", sql.Int, idSucursal);
            filtroSuc = "AND f.IdSucursal = @idSuc";
        }
        const resFacturas = await reqSql.query(`
            SELECT
                f.IdFactura,
                f.IdSucursal,
                COALESCE(s.Nombre, 'Sin asignar (Histórico)') AS SucursalNombre,
                f.IdCliente,
                c.Nombre AS ClienteNombre,
                c.Telefono AS ClienteTelefono,
                f.Fecha,
                f.Total,
                f.Estado,
                COALESCE(SUM(CASE WHEN p.Estado <> 'Anulado' THEN p.Monto ELSE 0 END), 0) AS Pagado
            FROM dbo.Facturas f
            INNER JOIN dbo.Clientes c ON f.IdCliente = c.IdCliente
            LEFT JOIN dbo.Sucursales s ON f.IdSucursal = s.IdSucursal
            LEFT JOIN dbo.Pagos p ON f.IdFactura = p.IdFactura
            WHERE f.Estado <> 'Anulada' ${filtroSuc}
            GROUP BY f.IdFactura, f.IdSucursal, s.Nombre, f.IdCliente, c.Nombre, c.Telefono, f.Fecha, f.Total, f.Estado
            ORDER BY f.IdFactura DESC
        `);

        const pendientes = (resFacturas.recordset || [])
            .map(f => {
                const total = redondear(f.Total);
                const pagado = redondear(f.Pagado);
                const saldo = redondear(total - pagado);
                return { ...f, Total: total, Pagado: pagado, Saldo: saldo > 0 ? saldo : 0 };
            })
            .filter(f => f.Saldo > 0.009);

        res.json(pendientes);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener las cuentas por cobrar", error);
    }
}

async function listarAbonos(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);
        const idFactura = req.query?.idFactura ? Number(req.query.idFactura) : null;
        const request = pool.request();
        const conds = [];
        if (idFactura && Number.isInteger(idFactura)) {
            request.input("idFactura", sql.Int, idFactura);
            conds.push("a.IdFactura = @idFactura");
        }
        if (idSucursal) {
            request.input("idSuc", sql.Int, idSucursal);
            conds.push("a.IdSucursal = @idSuc");
        }
        const filtro = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";

        const resAbonos = await request.query(`
            SELECT a.*, c.Nombre AS ClienteNombre, COALESCE(s.Nombre, 'Sin asignar') AS SucursalNombre
            FROM dbo.Abonos a
            LEFT JOIN dbo.Clientes c ON a.IdCliente = c.IdCliente
            LEFT JOIN dbo.Sucursales s ON a.IdSucursal = s.IdSucursal
            ${filtro}
            ORDER BY a.IdAbono DESC
        `);

        res.json(resAbonos.recordset || []);
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudieron obtener los abonos", error);
    }
}

async function registrarAbono(req, res) {
    const idFactura = Number(req.body?.idFactura);
    const monto = redondear(req.body?.monto);
    const metodo = ["Efectivo", "Tarjeta", "Transferencia"].includes(req.body?.metodo) ? req.body.metodo : "Efectivo";
    const referencia = typeof req.body?.referencia === "string" ? req.body.referencia.trim().slice(0, 60) : "";
    const observaciones = typeof req.body?.observaciones === "string" ? req.body.observaciones.trim().slice(0, 255) : "";

    if (!Number.isInteger(idFactura) || idFactura <= 0 || !Number.isFinite(monto) || monto <= 0) {
        return res.status(400).json({ mensaje: "Indicá una factura y un monto de abono válido mayor que cero." });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin();

        const resFac = await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .query(`
                SELECT f.IdFactura, f.IdSucursal, f.IdCliente, f.Total, f.Estado,
                       COALESCE(SUM(CASE WHEN p.Estado <> 'Anulado' THEN p.Monto ELSE 0 END), 0) AS Pagado
                FROM dbo.Facturas f
                LEFT JOIN dbo.Pagos p ON f.IdFactura = p.IdFactura
                WHERE f.IdFactura = @idFactura
                GROUP BY f.IdFactura, f.IdSucursal, f.IdCliente, f.Total, f.Estado
            `);

        if (resFac.recordset.length === 0) {
            await transaccion.rollback();
            return res.status(404).json({ mensaje: "Factura no encontrada." });
        }

        const fac = resFac.recordset[0];
        const idSucFactura = fac.IdSucursal ? Number(fac.IdSucursal) : null;
        if (!esRolGlobal(req.usuario.rol) && idSucFactura !== Number(req.usuario.idSucursal)) {
            await transaccion.rollback();
            return res.status(403).json({ mensaje: "No tenés permisos para registrar abonos de otra sucursal." });
        }
        if (fac.Estado === "Anulada") {
            await transaccion.rollback();
            return res.status(400).json({ mensaje: "No se pueden registrar abonos a una factura anulada." });
        }

        const saldoActual = redondear(Number(fac.Total) - Number(fac.Pagado));
        if (saldoActual <= 0) {
            await transaccion.rollback();
            return res.status(400).json({ mensaje: "Esta factura ya está pagada en su totalidad." });
        }
        if (monto > saldoActual + 0.01) {
            await transaccion.rollback();
            return res.status(400).json({
                mensaje: `El abono (C$ ${monto.toFixed(2)}) supera el saldo pendiente (C$ ${saldoActual.toFixed(2)}).`
            });
        }

        const qAbono = isSqlite
            ? `
                INSERT INTO Abonos (IdFactura, IdSucursal, IdCliente, Monto, Metodo, Referencia, Observaciones, IdUsuario)
                VALUES (@idFactura, @idSuc, @idCliente, @monto, @metodo, @ref, @obs, @idUsuario)
                RETURNING IdAbono, Fecha
            `
            : `
                INSERT INTO dbo.Abonos (IdFactura, IdSucursal, IdCliente, Monto, Metodo, Referencia, Observaciones, IdUsuario)
                OUTPUT INSERTED.IdAbono, INSERTED.Fecha
                VALUES (@idFactura, @idSuc, @idCliente, @monto, @metodo, @ref, @obs, @idUsuario)
            `;

        const insAbono = await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .input("idSuc", sql.Int, idSucFactura)
            .input("idCliente", sql.VarChar(29), fac.IdCliente)
            .input("monto", sql.Decimal(12, 2), monto)
            .input("metodo", sql.VarChar(20), metodo)
            .input("ref", sql.VarChar(60), referencia || null)
            .input("obs", sql.NVarChar(255), observaciones || null)
            .input("idUsuario", sql.Int, req.usuario.id)
            .query(qAbono);

        const idAbono = insAbono.recordset[0].IdAbono;
        const fechaAbono = insAbono.recordset[0].Fecha;

        await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .input("metodo", sql.VarChar(20), metodo)
            .input("monto", sql.Decimal(12, 2), monto)
            .input("montoRecibido", sql.Decimal(12, 2), metodo === "Efectivo" ? monto : null)
            .input("vuelto", sql.Decimal(12, 2), metodo === "Efectivo" ? 0 : null)
            .input("ref", sql.VarChar(60), referencia || null)
            .input("obs", sql.NVarChar(255), `Abono #${idAbono}${observaciones ? `: ${observaciones}` : ""}`.slice(0, 255))
            .input("idUsuario", sql.Int, req.usuario.id)
            .query(`
                INSERT INTO dbo.Pagos (IdFactura, Metodo, Monto, MontoRecibido, Vuelto, Referencia, Observaciones, Estado, IdUsuario)
                VALUES (@idFactura, @metodo, @monto, @montoRecibido, @vuelto, @ref, @obs, 'Registrado', @idUsuario)
            `);

        const nuevoSaldo = redondear(saldoActual - monto);
        const nuevoEstadoFactura = nuevoSaldo <= 0.01 ? "Pagada" : "Registrada";

        if (nuevoEstadoFactura === "Pagada") {
            await new sql.Request(transaccion)
                .input("idFactura", sql.Int, idFactura)
                .query("UPDATE dbo.Facturas SET Estado = 'Pagada' WHERE IdFactura = @idFactura");
        }

        if (metodo === "Efectivo" && idSucFactura) {
            const resTurno = await new sql.Request(transaccion)
                .input("idSuc", sql.Int, idSucFactura)
                .query(`
                    SELECT TOP 1 IdTurno FROM dbo.TurnosCaja
                    WHERE Estado = 'Abierto' AND IdSucursal = @idSuc
                    ORDER BY IdTurno DESC
                `);
            if (resTurno.recordset.length > 0) {
                await new sql.Request(transaccion)
                    .input("idTurno", sql.Int, resTurno.recordset[0].IdTurno)
                    .input("idSuc", sql.Int, idSucFactura)
                    .input("concepto", sql.NVarChar(150), `Abono #${idAbono} Factura #${idFactura}`)
                    .input("monto", sql.Decimal(12, 2), monto)
                    .input("idFactura", sql.Int, idFactura)
                    .input("idUsuario", sql.Int, req.usuario.id)
                    .query(`
                        INSERT INTO dbo.MovimientosCaja (IdTurno, IdSucursal, Tipo, Concepto, Monto, Metodo, IdFactura, IdUsuario)
                        VALUES (@idTurno, @idSuc, 'Venta', @concepto, @monto, 'Efectivo', @idFactura, @idUsuario)
                    `);
            }
        }

        await transaccion.commit();

        neurona.emitir("cobranza:abono_registrado", {
            idAbono,
            idFactura,
            idCliente: fac.IdCliente,
            monto,
            nuevoSaldo: nuevoSaldo > 0 ? nuevoSaldo : 0,
            estadoFactura: nuevoEstadoFactura
        }, { origen: "cobranza.controller", idUsuario: req.usuario.id });

        res.status(201).json({
            mensaje: "Abono registrado correctamente.",
            abono: {
                idAbono,
                idFactura,
                monto,
                metodo,
                fecha: fechaAbono,
                saldoAnterior: saldoActual,
                saldoNuevo: nuevoSaldo > 0 ? nuevoSaldo : 0,
                estadoFactura: nuevoEstadoFactura
            }
        });
    } catch (error) {
        if (transaccion) {
            try { await transaccion.rollback(); } catch (_) {}
        }
        return responderErrorInterno(res, "No se pudo registrar el abono", error);
    }
}

module.exports = {
    listarCuentasPorCobrar,
    listarAbonos,
    registrarAbono
};
