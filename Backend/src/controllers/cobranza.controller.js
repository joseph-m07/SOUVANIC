"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { neurona } = require("../core/neurona");

function redondear(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

async function listarCuentasPorCobrar(req, res) {
    try {
        const pool = await sql.connect(config);
        const resFacturas = await pool.request().query(`
            SELECT
                f.IdFactura,
                f.IdCliente,
                c.Nombre AS ClienteNombre,
                c.Telefono AS ClienteTelefono,
                f.Fecha,
                f.Total,
                f.Estado,
                COALESCE(SUM(CASE WHEN p.Estado <> 'Anulado' THEN p.Monto ELSE 0 END), 0) AS Pagado
            FROM dbo.Facturas f
            INNER JOIN dbo.Clientes c ON f.IdCliente = c.IdCliente
            LEFT JOIN dbo.Pagos p ON f.IdFactura = p.IdFactura
            WHERE f.Estado <> 'Anulada'
            GROUP BY f.IdFactura, f.IdCliente, c.Nombre, c.Telefono, f.Fecha, f.Total, f.Estado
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
        const pool = await sql.connect(config);
        const idFactura = req.query?.idFactura ? Number(req.query.idFactura) : null;
        const request = pool.request();
        let filtro = "";
        if (idFactura && Number.isInteger(idFactura)) {
            request.input("idFactura", sql.Int, idFactura);
            filtro = "WHERE a.IdFactura = @idFactura";
        }

        const resAbonos = await request.query(`
            SELECT a.*, c.Nombre AS ClienteNombre
            FROM dbo.Abonos a
            LEFT JOIN dbo.Clientes c ON a.IdCliente = c.IdCliente
            ${filtro}
            ORDER BY a.IdAbono DESC
        `);

        res.json(resAbonos.recordset || []);
    } catch (error) {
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
                SELECT f.IdFactura, f.IdCliente, f.Total, f.Estado,
                       COALESCE(SUM(CASE WHEN p.Estado <> 'Anulado' THEN p.Monto ELSE 0 END), 0) AS Pagado
                FROM dbo.Facturas f
                LEFT JOIN dbo.Pagos p ON f.IdFactura = p.IdFactura
                WHERE f.IdFactura = @idFactura
                GROUP BY f.IdFactura, f.IdCliente, f.Total, f.Estado
            `);

        if (resFac.recordset.length === 0) {
            await transaccion.rollback();
            return res.status(404).json({ mensaje: "Factura no encontrada." });
        }

        const fac = resFac.recordset[0];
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
                INSERT INTO Abonos (IdFactura, IdCliente, Monto, Metodo, Referencia, Observaciones, IdUsuario)
                VALUES (@idFactura, @idCliente, @monto, @metodo, @ref, @obs, @idUsuario)
                RETURNING IdAbono, Fecha
            `
            : `
                INSERT INTO dbo.Abonos (IdFactura, IdCliente, Monto, Metodo, Referencia, Observaciones, IdUsuario)
                OUTPUT INSERTED.IdAbono, INSERTED.Fecha
                VALUES (@idFactura, @idCliente, @monto, @metodo, @ref, @obs, @idUsuario)
            `;

        const insAbono = await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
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

        if (metodo === "Efectivo") {
            const resTurno = await new sql.Request(transaccion).query(`
                SELECT TOP 1 IdTurno FROM dbo.TurnosCaja WHERE Estado = 'Abierto' ORDER BY IdTurno DESC
            `);
            if (resTurno.recordset.length > 0) {
                await new sql.Request(transaccion)
                    .input("idTurno", sql.Int, resTurno.recordset[0].IdTurno)
                    .input("concepto", sql.NVarChar(150), `Abono #${idAbono} Factura #${idFactura}`)
                    .input("monto", sql.Decimal(12, 2), monto)
                    .input("idFactura", sql.Int, idFactura)
                    .input("idUsuario", sql.Int, req.usuario.id)
                    .query(`
                        INSERT INTO dbo.MovimientosCaja (IdTurno, Tipo, Concepto, Monto, Metodo, IdFactura, IdUsuario)
                        VALUES (@idTurno, 'Venta', @concepto, @monto, 'Efectivo', @idFactura, @idUsuario)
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
