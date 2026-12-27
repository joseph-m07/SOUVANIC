"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { resolverSucursalPeticion, esRolGlobal } = require("../utils/sucursal.util");
const { neurona } = require("../core/neurona");

const ESTADOS_ENVIO = ["Pendiente", "Preparando", "En camino", "Entregado", "Cancelado"];

function redondear(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

async function listarZonas(req, res) {
    try {
        const pool = await sql.connect(config);
        const soloActivas = String(req.query?.activas || "") === "1";

        const resZonas = await pool.request().query(`
            SELECT IdZona, Nombre, Tarifa, TiempoEstimado, Activa
            FROM dbo.ZonasDelivery
            ${soloActivas ? "WHERE Activa = 1" : ""}
            ORDER BY Nombre ASC
        `);

        res.json(resZonas.recordset || []);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener las zonas de delivery", error);
    }
}

async function crearZona(req, res) {
    try {
        const nombre = typeof req.body?.nombre === "string" ? req.body.nombre.trim() : "";
        const tarifa = redondear(req.body?.tarifa ?? 0);
        const tiempoEstimado = typeof req.body?.tiempoEstimado === "string"
            ? req.body.tiempoEstimado.trim().slice(0, 50)
            : "";

        if (!nombre || nombre.length > 100) {
            return res.status(400).json({
                mensaje: "Indicá un nombre válido para la zona (máximo 100 caracteres)."
            });
        }

        if (!Number.isFinite(tarifa) || tarifa < 0) {
            return res.status(400).json({
                mensaje: "La tarifa debe ser mayor o igual a cero."
            });
        }

        const pool = await sql.connect(config);
        const queryInsert = isSqlite
            ? `
                INSERT INTO ZonasDelivery (Nombre, Tarifa, TiempoEstimado, Activa)
                VALUES (@nombre, @tarifa, @tiempo, 1)
                RETURNING IdZona, Nombre, Tarifa, TiempoEstimado, Activa
            `
            : `
                INSERT INTO dbo.ZonasDelivery (Nombre, Tarifa, TiempoEstimado, Activa)
                OUTPUT INSERTED.IdZona, INSERTED.Nombre, INSERTED.Tarifa, INSERTED.TiempoEstimado, INSERTED.Activa
                VALUES (@nombre, @tarifa, @tiempo, 1)
            `;

        const inserted = await pool.request()
            .input("nombre", sql.NVarChar(100), nombre)
            .input("tarifa", sql.Decimal(12, 2), tarifa)
            .input("tiempo", sql.NVarChar(50), tiempoEstimado || null)
            .query(queryInsert);

        const zona = inserted.recordset[0];

        neurona.emitir("delivery:zona_creada", {
            idZona: zona.IdZona,
            nombre: zona.Nombre,
            tarifa: zona.Tarifa
        }, { origen: "delivery.controller", idUsuario: req.usuario?.id });

        res.status(201).json({
            mensaje: "Zona de delivery creada correctamente.",
            zona
        });
    } catch (error) {
        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({
                mensaje: "Ya existe una zona de delivery con ese nombre."
            });
        }
        return responderErrorInterno(res, "No se pudo crear la zona de delivery", error);
    }
}

async function actualizarZona(req, res) {
    try {
        const idZona = Number(req.params.id);
        if (!Number.isInteger(idZona) || idZona <= 0) {
            return res.status(400).json({ mensaje: "ID de zona inválido." });
        }

        const pool = await sql.connect(config);
        const resActual = await pool.request()
            .input("idZona", sql.Int, idZona)
            .query("SELECT IdZona, Nombre, Tarifa, TiempoEstimado, Activa FROM dbo.ZonasDelivery WHERE IdZona = @idZona");

        if (resActual.recordset.length === 0) {
            return res.status(404).json({ mensaje: "Zona de delivery no encontrada." });
        }

        const actual = resActual.recordset[0];
        const nombre = typeof req.body?.nombre === "string" && req.body.nombre.trim()
            ? req.body.nombre.trim().slice(0, 100)
            : actual.Nombre;
        const tarifa = req.body?.tarifa !== undefined ? redondear(req.body.tarifa) : Number(actual.Tarifa);
        const tiempoEstimado = req.body?.tiempoEstimado !== undefined
            ? (typeof req.body.tiempoEstimado === "string" ? req.body.tiempoEstimado.trim().slice(0, 50) || null : null)
            : actual.TiempoEstimado;
        const activa = req.body?.activa !== undefined ? Boolean(req.body.activa) : Boolean(actual.Activa);

        if (!Number.isFinite(tarifa) || tarifa < 0) {
            return res.status(400).json({ mensaje: "La tarifa debe ser mayor o igual a cero." });
        }

        await pool.request()
            .input("idZona", sql.Int, idZona)
            .input("nombre", sql.NVarChar(100), nombre)
            .input("tarifa", sql.Decimal(12, 2), tarifa)
            .input("tiempo", sql.NVarChar(50), tiempoEstimado)
            .input("activa", sql.Bit, activa)
            .query(`
                UPDATE dbo.ZonasDelivery
                SET Nombre = @nombre,
                    Tarifa = @tarifa,
                    TiempoEstimado = @tiempo,
                    Activa = @activa
                WHERE IdZona = @idZona
            `);

        neurona.emitir("delivery:zona_actualizada", {
            idZona,
            nombre,
            tarifa,
            activa
        }, { origen: "delivery.controller", idUsuario: req.usuario?.id });

        res.json({
            mensaje: "Zona actualizada correctamente.",
            zona: { IdZona: idZona, Nombre: nombre, Tarifa: tarifa, TiempoEstimado: tiempoEstimado, Activa: activa }
        });
    } catch (error) {
        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ mensaje: "Ya existe otra zona con ese nombre." });
        }
        return responderErrorInterno(res, "No se pudo actualizar la zona de delivery", error);
    }
}

async function listarEnvios(req, res) {
    try {
        const pool = await sql.connect(config);
        const estado = String(req.query?.estado || "").trim();

        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const request = pool.request();
        const conds = [];
        if (estado && ESTADOS_ENVIO.includes(estado)) {
            request.input("estado", sql.VarChar(20), estado);
            conds.push("e.Estado = @estado");
        }
        if (idSucursal) {
            request.input("idSuc", sql.Int, idSucursal);
            conds.push("e.IdSucursal = @idSuc");
        }
        const filtro = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";

        const resEnvios = await request.query(`
            SELECT
                e.IdEnvio,
                e.IdSucursal,
                COALESCE(s.Nombre, 'Sin asignar') AS SucursalNombre,
                e.IdFactura,
                e.IdCliente,
                c.Nombre AS ClienteNombre,
                c.Telefono AS ClienteTelefono,
                e.IdZona,
                COALESCE(e.ZonaNombre, z.Nombre) AS ZonaNombre,
                e.CostoEnvio,
                e.DireccionEntrega,
                e.ReferenciaEntrega,
                e.Latitud,
                e.Longitud,
                e.IdRepartidor,
                rep.Nombre AS RepartidorNombre,
                e.Estado,
                e.PagoContraEntrega,
                e.MontoCobrar,
                e.Cobrado,
                e.Observaciones,
                e.FechaCreacion,
                e.FechaActualizacion,
                f.Total AS TotalFactura,
                f.Estado AS EstadoFactura
            FROM dbo.Envios e
            LEFT JOIN dbo.Sucursales s ON e.IdSucursal = s.IdSucursal
            LEFT JOIN dbo.Clientes c ON e.IdCliente = c.IdCliente
            LEFT JOIN dbo.Clientes rep ON e.IdRepartidor = rep.IdCliente
            LEFT JOIN dbo.ZonasDelivery z ON e.IdZona = z.IdZona
            LEFT JOIN dbo.Facturas f ON e.IdFactura = f.IdFactura
            ${filtro}
            ORDER BY e.IdEnvio DESC
        `);

        res.json(resEnvios.recordset || []);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener los envíos", error);
    }
}

async function crearEnvio(req, res) {
    try {
        const idFactura = Number(req.body?.idFactura);
        const idCliente = typeof req.body?.idCliente === "string" ? req.body.idCliente.trim() : "";
        const idZona = req.body?.idZona ? Number(req.body.idZona) : null;
        const costoEnvio = redondear(req.body?.costoEnvio ?? 0);
        const direccionEntrega = typeof req.body?.direccionEntrega === "string"
            ? req.body.direccionEntrega.trim().slice(0, 255)
            : "";
        const referenciaEntrega = typeof req.body?.referenciaEntrega === "string"
            ? req.body.referenciaEntrega.trim().slice(0, 255)
            : "";
        const latitud = req.body?.latitud !== undefined && req.body?.latitud !== null && req.body?.latitud !== ""
            ? Number(req.body.latitud)
            : null;
        const longitud = req.body?.longitud !== undefined && req.body?.longitud !== null && req.body?.longitud !== ""
            ? Number(req.body.longitud)
            : null;
        const idRepartidor = typeof req.body?.idRepartidor === "string" && req.body.idRepartidor.trim()
            ? req.body.idRepartidor.trim()
            : null;
        const pagoContraEntrega = Boolean(req.body?.pagoContraEntrega);
        const montoCobrar = pagoContraEntrega ? redondear(req.body?.montoCobrar ?? 0) : 0;
        const observaciones = typeof req.body?.observaciones === "string"
            ? req.body.observaciones.trim().slice(0, 255)
            : "";

        if (!Number.isInteger(idFactura) || idFactura <= 0 || !idCliente) {
            return res.status(400).json({
                mensaje: "Indicá una factura y cliente válidos para el envío."
            });
        }

        if (!Number.isFinite(costoEnvio) || costoEnvio < 0) {
            return res.status(400).json({
                mensaje: "El costo de envío no puede ser negativo."
            });
        }

        const pool = await sql.connect(config);
        const resFac = await pool.request()
            .input("idFac", sql.Int, idFactura)
            .query("SELECT IdSucursal FROM dbo.Facturas WHERE IdFactura = @idFac");
        if (resFac.recordset.length === 0) {
            return res.status(404).json({ mensaje: "La factura indicada no existe." });
        }
        const idSucFactura = resFac.recordset[0].IdSucursal ? Number(resFac.recordset[0].IdSucursal) : null;
        if (!esRolGlobal(req.usuario.rol) && idSucFactura !== Number(req.usuario.idSucursal)) {
            return res.status(403).json({ mensaje: "No tenés permisos para crear envíos de otra sucursal." });
        }
        const idSucursal = idSucFactura || await resolverSucursalPeticion(req, { requerirConcreta: true });

        let zonaNombre = null;
        if (idZona) {
            const resZ = await pool.request()
                .input("idZona", sql.Int, idZona)
                .query("SELECT Nombre FROM dbo.ZonasDelivery WHERE IdZona = @idZona");
            zonaNombre = resZ.recordset[0]?.Nombre || null;
        }

        const queryInsert = isSqlite
            ? `
                INSERT INTO Envios (
                    IdFactura, IdSucursal, IdCliente, IdZona, ZonaNombre, CostoEnvio,
                    DireccionEntrega, ReferenciaEntrega, Latitud, Longitud,
                    IdRepartidor, Estado, PagoContraEntrega, MontoCobrar, Cobrado, Observaciones
                )
                VALUES (
                    @idFactura, @idSuc, @idCliente, @idZona, @zonaNombre, @costoEnvio,
                    @direccion, @referencia, @latitud, @longitud,
                    @idRepartidor, 'Pendiente', @cod, @montoCobrar, 0, @obs
                )
                RETURNING IdEnvio, IdFactura, IdSucursal, IdCliente, Estado, FechaCreacion
            `
            : `
                INSERT INTO dbo.Envios (
                    IdFactura, IdSucursal, IdCliente, IdZona, ZonaNombre, CostoEnvio,
                    DireccionEntrega, ReferenciaEntrega, Latitud, Longitud,
                    IdRepartidor, Estado, PagoContraEntrega, MontoCobrar, Cobrado, Observaciones
                )
                OUTPUT INSERTED.IdEnvio, INSERTED.IdFactura, INSERTED.IdSucursal, INSERTED.IdCliente, INSERTED.Estado, INSERTED.FechaCreacion
                VALUES (
                    @idFactura, @idSuc, @idCliente, @idZona, @zonaNombre, @costoEnvio,
                    @direccion, @referencia, @latitud, @longitud,
                    @idRepartidor, 'Pendiente', @cod, @montoCobrar, 0, @obs
                )
            `;

        const inserted = await pool.request()
            .input("idFactura", sql.Int, idFactura)
            .input("idSuc", sql.Int, idSucursal)
            .input("idCliente", sql.VarChar(29), idCliente)
            .input("idZona", sql.Int, idZona)
            .input("zonaNombre", sql.NVarChar(100), zonaNombre)
            .input("costoEnvio", sql.Decimal(12, 2), costoEnvio)
            .input("direccion", sql.NVarChar(255), direccionEntrega || null)
            .input("referencia", sql.NVarChar(255), referenciaEntrega || null)
            .input("latitud", sql.Decimal(9, 6), Number.isFinite(latitud) ? latitud : null)
            .input("longitud", sql.Decimal(9, 6), Number.isFinite(longitud) ? longitud : null)
            .input("idRepartidor", sql.VarChar(29), idRepartidor)
            .input("cod", sql.Bit, pagoContraEntrega)
            .input("montoCobrar", sql.Decimal(12, 2), montoCobrar)
            .input("obs", sql.NVarChar(255), observaciones || null)
            .query(queryInsert);

        const envio = inserted.recordset[0];

        neurona.emitir("delivery:envio_creado", {
            idEnvio: envio.IdEnvio,
            idFactura,
            idCliente,
            zonaNombre,
            costoEnvio,
            pagoContraEntrega
        }, { origen: "delivery.controller", idUsuario: req.usuario?.id });

        res.status(201).json({
            mensaje: "Envío registrado correctamente.",
            envio
        });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo registrar el envío", error);
    }
}

async function actualizarEstadoEnvio(req, res) {
    try {
        const idEnvio = Number(req.params.id);
        const estado = typeof req.body?.estado === "string" ? req.body.estado.trim() : "";
        const idRepartidor = req.body?.idRepartidor !== undefined
            ? (typeof req.body.idRepartidor === "string" && req.body.idRepartidor.trim()
                ? req.body.idRepartidor.trim()
                : null)
            : undefined;
        const liquidarPago = Boolean(req.body?.liquidarPago);

        if (!Number.isInteger(idEnvio) || idEnvio <= 0) {
            return res.status(400).json({ mensaje: "ID de envío inválido." });
        }

        if (estado && !ESTADOS_ENVIO.includes(estado)) {
            return res.status(400).json({
                mensaje: `Estado inválido. Valores permitidos: ${ESTADOS_ENVIO.join(", ")}.`
            });
        }

        const pool = await sql.connect(config);
        const resActual = await pool.request()
            .input("idEnvio", sql.Int, idEnvio)
            .query("SELECT * FROM dbo.Envios WHERE IdEnvio = @idEnvio");

        if (resActual.recordset.length === 0) {
            return res.status(404).json({ mensaje: "Envío no encontrado." });
        }

        const envioActual = resActual.recordset[0];
        if (!esRolGlobal(req.usuario.rol) && envioActual.IdSucursal && Number(envioActual.IdSucursal) !== Number(req.usuario.idSucursal)) {
            return res.status(403).json({ mensaje: "No tenés permisos para modificar envíos de otra sucursal." });
        }
        const nuevoEstado = estado || envioActual.Estado;
        const nuevoRepartidor = idRepartidor !== undefined ? idRepartidor : envioActual.IdRepartidor;
        const nuevoCobrado = liquidarPago ? 1 : Number(envioActual.Cobrado || 0);

        await pool.request()
            .input("idEnvio", sql.Int, idEnvio)
            .input("estado", sql.VarChar(20), nuevoEstado)
            .input("idRepartidor", sql.VarChar(29), nuevoRepartidor)
            .input("cobrado", sql.Bit, Boolean(nuevoCobrado))
            .input("fechaAct", sql.DateTime2, new Date())
            .query(`
                UPDATE dbo.Envios
                SET Estado = @estado,
                    IdRepartidor = @idRepartidor,
                    Cobrado = @cobrado,
                    FechaActualizacion = @fechaAct
                WHERE IdEnvio = @idEnvio
            `);

        if (liquidarPago && Number(envioActual.PagoContraEntrega) === 1 && !Number(envioActual.Cobrado)) {
            const montoCobrar = redondear(envioActual.MontoCobrar || 0);
            if (montoCobrar > 0) {
                await pool.request()
                    .input("idFactura", sql.Int, envioActual.IdFactura)
                    .input("monto", sql.Decimal(12, 2), montoCobrar)
                    .input("obs", sql.NVarChar(255), `Liquidación contra entrega (Envío #${idEnvio})`)
                    .input("idUsuario", sql.Int, req.usuario.id)
                    .query(`
                        INSERT INTO dbo.Pagos
                            (IdFactura, Metodo, Monto, MontoRecibido, Vuelto, Observaciones, Estado, IdUsuario)
                        VALUES
                            (@idFactura, 'Efectivo', @monto, @monto, 0, @obs, 'Registrado', @idUsuario)
                    `);

                const resTurno = await pool.request().query(`
                    SELECT TOP 1 IdTurno FROM dbo.TurnosCaja WHERE Estado = 'Abierto' ORDER BY IdTurno DESC
                `);
                if (resTurno.recordset.length > 0) {
                    await pool.request()
                        .input("idTurno", sql.Int, resTurno.recordset[0].IdTurno)
                        .input("concepto", sql.NVarChar(150), `Cobro Delivery Envío #${idEnvio} (Factura #${envioActual.IdFactura})`)
                        .input("monto", sql.Decimal(12, 2), montoCobrar)
                        .input("idFactura", sql.Int, envioActual.IdFactura)
                        .input("idUsuario", sql.Int, req.usuario.id)
                        .query(`
                            INSERT INTO dbo.MovimientosCaja (IdTurno, Tipo, Concepto, Monto, Metodo, IdFactura, IdUsuario)
                            VALUES (@idTurno, 'Venta', @concepto, @monto, 'Efectivo', @idFactura, @idUsuario)
                        `);
                }
            }
        }

        neurona.emitir("delivery:estado_actualizado", {
            idEnvio,
            idFactura: envioActual.IdFactura,
            estadoAnterior: envioActual.Estado,
            estadoNuevo: nuevoEstado,
            liquidado: liquidarPago
        }, { origen: "delivery.controller", idUsuario: req.usuario?.id });

        res.json({
            mensaje: "Envío actualizado correctamente.",
            estado: nuevoEstado,
            cobrado: Boolean(nuevoCobrado)
        });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo actualizar el envío", error);
    }
}

module.exports = {
    listarZonas,
    crearZona,
    actualizarZona,
    listarEnvios,
    crearEnvio,
    actualizarEstadoEnvio
};
