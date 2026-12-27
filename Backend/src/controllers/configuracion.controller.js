"use strict";

const fs = require("node:fs");
const bcrypt = require("bcrypt");
const { sql, config, isSqlite } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { neurona } = require("../core/neurona");

async function obtenerNegocio(req, res) {
    try {
        const pool = await sql.connect(config);
        const resConf = await pool.request().query(`
            SELECT TOP 1 IdConfig, NombreNegocio, RUC, Telefono, Direccion, MensajeVoucher
            FROM dbo.ConfiguracionNegocio
            WHERE IdConfig = 1
        `);
        res.json(resConf.recordset[0] || {
            IdConfig: 1,
            NombreNegocio: "Nicaragua Souvenir (SOUVANIC)",
            RUC: "",
            Telefono: "",
            Direccion: "",
            MensajeVoucher: "¡Gracias por su compra!"
        });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo obtener la configuración", error);
    }
}

async function actualizarNegocio(req, res) {
    try {
        const nombreNegocio = typeof req.body?.nombreNegocio === "string" ? req.body.nombreNegocio.trim().slice(0, 120) : "";
        const ruc = typeof req.body?.ruc === "string" ? req.body.ruc.trim().slice(0, 40) : "";
        const telefono = typeof req.body?.telefono === "string" ? req.body.telefono.trim().slice(0, 30) : "";
        const direccion = typeof req.body?.direccion === "string" ? req.body.direccion.trim().slice(0, 255) : "";
        const mensajeVoucher = typeof req.body?.mensajeVoucher === "string" ? req.body.mensajeVoucher.trim().slice(0, 255) : "";

        if (!nombreNegocio) {
            return res.status(400).json({ mensaje: "El nombre del negocio es obligatorio." });
        }

        const pool = await sql.connect(config);
        await pool.request()
            .input("nombre", sql.NVarChar(120), nombreNegocio)
            .input("ruc", sql.VarChar(40), ruc || null)
            .input("tel", sql.VarChar(30), telefono || null)
            .input("dir", sql.NVarChar(255), direccion || null)
            .input("msg", sql.NVarChar(255), mensajeVoucher || null)
            .query(`
                UPDATE dbo.ConfiguracionNegocio
                SET NombreNegocio = @nombre,
                    RUC = @ruc,
                    Telefono = @tel,
                    Direccion = @dir,
                    MensajeVoucher = @msg
                WHERE IdConfig = 1
            `);

        neurona.emitir("configuracion:negocio_actualizado", { nombreNegocio }, {
            origen: "configuracion.controller",
            idUsuario: req.usuario?.id
        });

        res.json({ mensaje: "Configuración del negocio actualizada." });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo actualizar la configuración", error);
    }
}

async function listarUsuarios(req, res) {
    try {
        const pool = await sql.connect(config);
        const resUsers = await pool.request().query(`
            SELECT IdUsuario, Nombre, Usuario, Rol, Activo, FechaCreacion
            FROM dbo.Usuarios
            ORDER BY IdUsuario ASC
        `);
        res.json(resUsers.recordset || []);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener los usuarios", error);
    }
}

async function crearUsuario(req, res) {
    try {
        const nombre = typeof req.body?.nombre === "string" ? req.body.nombre.trim().slice(0, 100) : "";
        const usuario = typeof req.body?.usuario === "string" ? req.body.usuario.trim().slice(0, 50) : "";
        const password = typeof req.body?.password === "string" ? req.body.password : "";
        const rol = ["Administrador", "Vendedor"].includes(req.body?.rol) ? req.body.rol : "Vendedor";

        if (!nombre || !usuario || password.length < 6) {
            return res.status(400).json({
                mensaje: "Completá nombre, usuario y una contraseña de al menos 6 caracteres."
            });
        }

        const hash = await bcrypt.hash(password, 10);
        const pool = await sql.connect(config);
        const q = isSqlite
            ? "INSERT INTO Usuarios (Nombre, Usuario, PasswordHash, Rol, Activo) VALUES (@nombre, @usuario, @hash, @rol, 1) RETURNING IdUsuario, Nombre, Usuario, Rol, Activo"
            : "INSERT INTO dbo.Usuarios (Nombre, Usuario, PasswordHash, Rol, Activo) OUTPUT INSERTED.IdUsuario, INSERTED.Nombre, INSERTED.Usuario, INSERTED.Rol, INSERTED.Activo VALUES (@nombre, @usuario, @hash, @rol, 1)";

        const ins = await pool.request()
            .input("nombre", sql.NVarChar(100), nombre)
            .input("usuario", sql.NVarChar(50), usuario)
            .input("hash", sql.NVarChar(255), hash)
            .input("rol", sql.NVarChar(20), rol)
            .query(q);

        res.status(201).json({ mensaje: "Usuario creado correctamente.", usuario: ins.recordset[0] });
    } catch (error) {
        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ mensaje: "Ese nombre de usuario ya existe." });
        }
        return responderErrorInterno(res, "No se pudo crear el usuario", error);
    }
}

async function cambiarEstadoUsuario(req, res) {
    try {
        const id = Number(req.params.id);
        const activo = Boolean(req.body?.activo);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ mensaje: "ID inválido." });
        }
        if (id === req.usuario?.id && !activo) {
            return res.status(400).json({ mensaje: "No podés desactivar tu propio usuario." });
        }
        const pool = await sql.connect(config);
        await pool.request()
            .input("id", sql.Int, id)
            .input("activo", sql.Bit, activo)
            .query("UPDATE dbo.Usuarios SET Activo = @activo WHERE IdUsuario = @id");
        res.json({ mensaje: activo ? "Usuario activado." : "Usuario desactivado." });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo actualizar el usuario", error);
    }
}

async function descargarRespaldoBd(req, res) {
    try {
        if (!isSqlite || !config.dbPath || !fs.existsSync(config.dbPath)) {
            return res.status(400).json({
                mensaje: "La descarga directa de archivo aplica solo en modo SQLite local."
            });
        }
        const pool = await sql.connect(config);
        if (pool._db && typeof pool._db.exec === "function") {
            pool._db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
        }
        const fecha = new Date().toISOString().slice(0, 10);
        res.setHeader("Content-Type", "application/octet-stream");
        res.setHeader("Content-Disposition", `attachment; filename="souvanic-respaldo-${fecha}.db"`);
        fs.createReadStream(config.dbPath).pipe(res);
    } catch (error) {
        return responderErrorInterno(res, "No se pudo generar el respaldo", error);
    }
}

module.exports = {
    obtenerNegocio,
    actualizarNegocio,
    listarUsuarios,
    crearUsuario,
    cambiarEstadoUsuario,
    descargarRespaldoBd
};
