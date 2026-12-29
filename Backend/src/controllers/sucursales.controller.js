"use strict";

const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { esRolGlobal } = require("../utils/sucursal.util");
const { neurona } = require("../core/neurona");

async function listarSucursales(req, res) {
    try {
        const pool = await sql.connect(config);
        if (esRolGlobal(req.usuario.rol)) {
            const r = await pool.request().query(`
                SELECT IdSucursal, Nombre, Ubicacion, Telefono, Horario, Notas, Activa, FechaCreacion
                FROM dbo.Sucursales
                ORDER BY IdSucursal ASC
            `);
            return res.json(r.recordset || []);
        }

        const idSucursal = Number(req.usuario.idSucursal);
        if (!Number.isInteger(idSucursal) || idSucursal <= 0) {
            return res.json([]);
        }
        const r = await pool.request()
            .input("id", sql.Int, idSucursal)
            .query(`
                SELECT IdSucursal, Nombre, Ubicacion, Telefono, Horario, Notas, Activa, FechaCreacion
                FROM dbo.Sucursales
                WHERE IdSucursal = @id
            `);
        return res.json(r.recordset || []);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener las sucursales", error);
    }
}

async function crearSucursal(req, res) {
    try {
        const nombre = typeof req.body?.nombre === "string" ? req.body.nombre.trim().slice(0, 80) : "";
        const ubicacion = typeof req.body?.ubicacion === "string" ? req.body.ubicacion.trim().slice(0, 150) : "";
        const telefono = typeof req.body?.telefono === "string" ? req.body.telefono.trim().slice(0, 30) : "";
        const horario = typeof req.body?.horario === "string" ? req.body.horario.trim().slice(0, 120) : "";
        const notas = typeof req.body?.notas === "string" ? req.body.notas.trim().slice(0, 300) : "";
        if (!nombre) {
            return res.status(400).json({ mensaje: "El nombre de la sucursal es obligatorio." });
        }

        const pool = await sql.connect(config);
        const q = isSqlite
            ? "INSERT INTO Sucursales (Nombre, Ubicacion, Telefono, Horario, Notas, Activa) VALUES (@nombre, @ubicacion, @telefono, @horario, @notas, 1) RETURNING *"
            : "INSERT INTO dbo.Sucursales (Nombre, Ubicacion, Telefono, Horario, Notas, Activa) OUTPUT INSERTED.* VALUES (@nombre, @ubicacion, @telefono, @horario, @notas, 1)";

        const ins = await pool.request()
            .input("nombre", sql.NVarChar(80), nombre)
            .input("ubicacion", sql.NVarChar(150), ubicacion || null)
            .input("telefono", sql.NVarChar(30), telefono || null)
            .input("horario", sql.NVarChar(120), horario || null)
            .input("notas", sql.NVarChar(300), notas || null)
            .query(q);

        neurona.emitir("sucursal:creada", { nombre }, { origen: "sucursales.controller", idUsuario: req.usuario.id });
        res.status(201).json({ mensaje: "Sucursal creada correctamente.", sucursal: ins.recordset[0] });
    } catch (error) {
        if (error.number === 2627 || error.number === 2601 || String(error.message || "").includes("UNIQUE")) {
            return res.status(409).json({ mensaje: "Ya existe una sucursal con ese nombre." });
        }
        return responderErrorInterno(res, "No se pudo crear la sucursal", error);
    }
}

async function actualizarSucursal(req, res) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ mensaje: "ID de sucursal inválido." });
        }
        const nombre = typeof req.body?.nombre === "string" ? req.body.nombre.trim().slice(0, 80) : "";
        const ubicacion = typeof req.body?.ubicacion === "string" ? req.body.ubicacion.trim().slice(0, 150) : "";
        const telefono = typeof req.body?.telefono === "string" ? req.body.telefono.trim().slice(0, 30) : "";
        const horario = typeof req.body?.horario === "string" ? req.body.horario.trim().slice(0, 120) : "";
        const notas = typeof req.body?.notas === "string" ? req.body.notas.trim().slice(0, 300) : "";
        const activa = req.body?.activa === undefined ? true : Boolean(req.body.activa);

        if (!nombre) {
            return res.status(400).json({ mensaje: "El nombre de la sucursal es obligatorio." });
        }

        const pool = await sql.connect(config);
        const existe = await pool.request()
            .input("id", sql.Int, id)
            .query("SELECT IdSucursal FROM dbo.Sucursales WHERE IdSucursal = @id");
        if (existe.recordset.length === 0) {
            return res.status(404).json({ mensaje: "Sucursal no encontrada." });
        }

        const qUpdate = isSqlite
            ? `UPDATE Sucursales
               SET Nombre = @nombre, Ubicacion = @ubicacion, Telefono = @telefono, Horario = @horario, Notas = @notas, Activa = @activa
               WHERE IdSucursal = @id RETURNING *`
            : `UPDATE dbo.Sucursales
               SET Nombre = @nombre, Ubicacion = @ubicacion, Telefono = @telefono, Horario = @horario, Notas = @notas, Activa = @activa
               OUTPUT INSERTED.*
               WHERE IdSucursal = @id`;

        const upd = await pool.request()
            .input("id", sql.Int, id)
            .input("nombre", sql.NVarChar(80), nombre)
            .input("ubicacion", sql.NVarChar(150), ubicacion || null)
            .input("telefono", sql.NVarChar(30), telefono || null)
            .input("horario", sql.NVarChar(120), horario || null)
            .input("notas", sql.NVarChar(300), notas || null)
            .input("activa", sql.Bit, activa ? 1 : 0)
            .query(qUpdate);

        neurona.emitir("sucursal:actualizada", { idSucursal: id, nombre, activa }, { origen: "sucursales.controller", idUsuario: req.usuario.id });
        res.json({ mensaje: "Sucursal actualizada correctamente.", sucursal: upd.recordset?.[0] || null });
    } catch (error) {
        if (error.number === 2627 || error.number === 2601 || String(error.message || "").includes("UNIQUE")) {
            return res.status(409).json({ mensaje: "Ya existe otra sucursal con ese nombre." });
        }
        return responderErrorInterno(res, "No se pudo actualizar la sucursal", error);
    }
}

async function resumenHistoricosSinSucursal(req, res) {
    try {
        const pool = await sql.connect(config);
        const r = await pool.request().query(`
            SELECT
                (SELECT COUNT(*) FROM dbo.Facturas WHERE IdSucursal IS NULL) AS Facturas,
                (SELECT COUNT(*) FROM dbo.TurnosCaja WHERE IdSucursal IS NULL) AS TurnosCaja,
                (SELECT COUNT(*) FROM dbo.Compras WHERE IdSucursal IS NULL) AS Compras,
                (SELECT COUNT(*) FROM dbo.Gastos WHERE IdSucursal IS NULL) AS Gastos,
                (SELECT COUNT(*) FROM dbo.MovimientosInventario WHERE IdSucursal IS NULL) AS MovimientosInventario
        `);
        res.json(r.recordset[0] || {});
    } catch (error) {
        return responderErrorInterno(res, "No se pudo consultar el resumen histórico", error);
    }
}

async function asignarHistoricosASucursal(req, res) {
    try {
        const idSucursal = Number(req.body?.idSucursal);
        const tabla = String(req.body?.tabla || "todas");
        if (!Number.isInteger(idSucursal) || idSucursal <= 0) {
            return res.status(400).json({ mensaje: "Seleccioná una sucursal válida." });
        }

        const permitidas = ["Facturas", "TurnosCaja", "MovimientosCaja", "Compras", "Gastos", "Abonos", "Devoluciones", "Envios", "MovimientosInventario"];
        const seleccion = tabla === "todas" ? permitidas : permitidas.filter(t => t === tabla);
        if (seleccion.length === 0) {
            return res.status(400).json({ mensaje: "Tabla no válida para asignación." });
        }

        const pool = await sql.connect(config);
        const suc = await pool.request().input("id", sql.Int, idSucursal).query("SELECT IdSucursal FROM dbo.Sucursales WHERE IdSucursal = @id");
        if (suc.recordset.length === 0) {
            return res.status(404).json({ mensaje: "La sucursal indicada no existe." });
        }

        for (const t of seleccion) {
            await pool.request()
                .input("idSuc", sql.Int, idSucursal)
                .query(`UPDATE dbo.${t} SET IdSucursal = @idSuc WHERE IdSucursal IS NULL`);
        }

        neurona.emitir("sucursal:historicos_asignados", { idSucursal, tabla }, { origen: "sucursales.controller", idUsuario: req.usuario.id });
        res.json({ mensaje: "Registros históricos asignados correctamente." });
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron asignar los registros históricos", error);
    }
}

module.exports = {
    listarSucursales,
    crearSucursal,
    actualizarSucursal,
    resumenHistoricosSinSucursal,
    asignarHistoricosASucursal
};
