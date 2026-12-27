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

function esCuentaDuena(usuarioBD) {
    if (!usuarioBD) return false;
    return String(usuarioBD.Usuario || "").trim().toLowerCase() === "cmairena" || usuarioBD.Rol === "Duena";
}

function validarAlcanceSobreUsuario(req, target) {
    if (req.usuario?.rol !== "AdministradorTienda") return;
    if (["Duena", "Encargada", "Administrador"].includes(target.Rol) ||
        Number(target.IdSucursal) !== Number(req.usuario.idSucursal)) {
        const err = new Error("No tenés permisos para administrar usuarios de otra sucursal o de administración general.");
        err.status = 403;
        throw err;
    }
}

async function listarUsuarios(req, res) {
    try {
        const pool = await sql.connect(config);
        const reqSql = pool.request();
        let filtro = "";
        if (req.usuario?.rol === "AdministradorTienda") {
            reqSql.input("idSuc", sql.Int, Number(req.usuario.idSucursal));
            filtro = "WHERE u.IdSucursal = @idSuc AND u.Rol IN ('AdministradorTienda', 'Vendedor')";
        }
        const resUsers = await reqSql.query(`
            SELECT u.IdUsuario, u.Nombre, u.Usuario, u.Rol, u.Activo, u.IdSucursal, s.Nombre AS SucursalNombre, u.FechaCreacion
            FROM dbo.Usuarios u
            LEFT JOIN dbo.Sucursales s ON u.IdSucursal = s.IdSucursal
            ${filtro}
            ORDER BY u.IdUsuario ASC
        `);
        res.json(resUsers.recordset || []);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener los usuarios", error);
    }
}

async function crearUsuario(req, res) {
    try {
        const rolesValidos = ["Duena", "Encargada", "AdministradorTienda", "Vendedor", "Administrador"];
        const nombre = typeof req.body?.nombre === "string" ? req.body.nombre.trim().slice(0, 100) : "";
        const usuario = typeof req.body?.usuario === "string" ? req.body.usuario.trim().slice(0, 50) : "";
        const password = typeof req.body?.password === "string" ? req.body.password : "";
        const rol = rolesValidos.includes(req.body?.rol) ? req.body.rol : "Vendedor";
        const esLocal = ["AdministradorTienda", "Vendedor"].includes(rol);
        const idSucursal = esLocal ? Number(req.body?.idSucursal) : null;

        if (req.usuario?.rol === "AdministradorTienda") {
            if (rol !== "Vendedor" || idSucursal !== Number(req.usuario.idSucursal)) {
                return res.status(403).json({
                    mensaje: "Solo podés crear cajeros/vendedores asignados a tu propia sucursal."
                });
            }
        }

        if (!nombre || !usuario || password.length < 6) {
            return res.status(400).json({
                mensaje: "Completá nombre, usuario y una contraseña de al menos 6 caracteres."
            });
        }
        if (esLocal && (!Number.isInteger(idSucursal) || idSucursal <= 0)) {
            return res.status(400).json({
                mensaje: "Los usuarios de tienda (AdministradorTienda o Vendedor) deben tener una sucursal asignada."
            });
        }

        const hash = await bcrypt.hash(password, 10);
        const pool = await sql.connect(config);
        const q = isSqlite
            ? "INSERT INTO Usuarios (Nombre, Usuario, PasswordHash, Rol, IdSucursal, Activo) VALUES (@nombre, @usuario, @hash, @rol, @idSucursal, 1) RETURNING IdUsuario, Nombre, Usuario, Rol, IdSucursal, Activo"
            : "INSERT INTO dbo.Usuarios (Nombre, Usuario, PasswordHash, Rol, IdSucursal, Activo) OUTPUT INSERTED.IdUsuario, INSERTED.Nombre, INSERTED.Usuario, INSERTED.Rol, INSERTED.IdSucursal, INSERTED.Activo VALUES (@nombre, @usuario, @hash, @rol, @idSucursal, 1)";

        const ins = await pool.request()
            .input("nombre", sql.NVarChar(100), nombre)
            .input("usuario", sql.NVarChar(50), usuario)
            .input("hash", sql.NVarChar(255), hash)
            .input("rol", sql.NVarChar(30), rol)
            .input("idSucursal", sql.Int, idSucursal)
            .query(q);

        res.status(201).json({ mensaje: "Usuario creado correctamente.", usuario: ins.recordset[0] });
    } catch (error) {
        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ mensaje: "Ese nombre de usuario ya existe." });
        }
        return responderErrorInterno(res, "No se pudo crear el usuario", error);
    }
}

async function actualizarUsuario(req, res) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ mensaje: "ID de usuario inválido." });
        }
        const rolesValidos = ["Duena", "Encargada", "AdministradorTienda", "Vendedor", "Administrador"];
        const rol = rolesValidos.includes(req.body?.rol) ? req.body.rol : null;
        if (!rol) {
            return res.status(400).json({ mensaje: "Rol no válido." });
        }
        const esLocal = ["AdministradorTienda", "Vendedor"].includes(rol);
        const idSucursal = esLocal ? Number(req.body?.idSucursal) : null;
        if (esLocal && (!Number.isInteger(idSucursal) || idSucursal <= 0)) {
            return res.status(400).json({ mensaje: "Indicá la sucursal asignada para este rol local." });
        }

        const pool = await sql.connect(config);
        const resTarget = await pool.request()
            .input("id", sql.Int, id)
            .query("SELECT IdUsuario, Nombre, Usuario, Rol, IdSucursal FROM dbo.Usuarios WHERE IdUsuario = @id");
        if (resTarget.recordset.length === 0) {
            return res.status(404).json({ mensaje: "Usuario no encontrado." });
        }
        const target = resTarget.recordset[0];
        validarAlcanceSobreUsuario(req, target);

        if (req.usuario?.rol === "AdministradorTienda" && (esLocal ? idSucursal !== Number(req.usuario.idSucursal) : true)) {
            return res.status(403).json({ mensaje: "No podés mover usuarios a otra sucursal ni otorgar roles generales." });
        }
        if (esCuentaDuena(target) && !["Duena", "Administrador"].includes(rol)) {
            return res.status(403).json({ mensaje: "No se permite degradar el rol de la cuenta de la dueña." });
        }

        const nombre = typeof req.body?.nombre === "string" && req.body.nombre.trim()
            ? req.body.nombre.trim().slice(0, 100)
            : target.Nombre;
        const password = typeof req.body?.password === "string" ? req.body.password : "";

        if (password) {
            if (password.length < 6) {
                return res.status(400).json({ mensaje: "La nueva contraseña debe tener al menos 6 caracteres." });
            }
            const hash = await bcrypt.hash(password, 10);
            await pool.request()
                .input("id", sql.Int, id)
                .input("nombre", sql.NVarChar(100), nombre)
                .input("rol", sql.NVarChar(30), rol)
                .input("idSucursal", sql.Int, idSucursal)
                .input("hash", sql.NVarChar(255), hash)
                .query("UPDATE dbo.Usuarios SET Nombre = @nombre, Rol = @rol, IdSucursal = @idSucursal, PasswordHash = @hash WHERE IdUsuario = @id");
        } else {
            await pool.request()
                .input("id", sql.Int, id)
                .input("nombre", sql.NVarChar(100), nombre)
                .input("rol", sql.NVarChar(30), rol)
                .input("idSucursal", sql.Int, idSucursal)
                .query("UPDATE dbo.Usuarios SET Nombre = @nombre, Rol = @rol, IdSucursal = @idSucursal WHERE IdUsuario = @id");
        }

        neurona.emitir("configuracion:usuario_actualizado", {
            idUsuario: id,
            usuario: target.Usuario,
            rol,
            idSucursal
        }, { origen: "configuracion.controller", idUsuario: req.usuario?.id });

        res.json({ mensaje: "Usuario actualizado correctamente." });
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo actualizar el usuario", error);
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
        const resTarget = await pool.request()
            .input("id", sql.Int, id)
            .query("SELECT IdUsuario, Usuario, Rol, IdSucursal FROM dbo.Usuarios WHERE IdUsuario = @id");
        if (resTarget.recordset.length === 0) {
            return res.status(404).json({ mensaje: "Usuario no encontrado." });
        }
        const target = resTarget.recordset[0];
        validarAlcanceSobreUsuario(req, target);
        if (esCuentaDuena(target) && !activo) {
            return res.status(403).json({ mensaje: "No se permite desactivar la cuenta de la dueña." });
        }

        await pool.request()
            .input("id", sql.Int, id)
            .input("activo", sql.Bit, activo)
            .query("UPDATE dbo.Usuarios SET Activo = @activo WHERE IdUsuario = @id");
        res.json({ mensaje: activo ? "Usuario activado." : "Usuario desactivado." });
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo actualizar el usuario", error);
    }
}

async function eliminarUsuario(req, res) {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ mensaje: "ID de usuario inválido." });
    }
    if (id === Number(req.usuario?.id)) {
        return res.status(403).json({
            mensaje: "No podés eliminar tu propia cuenta mientras tenés la sesión activa."
        });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin(isSqlite ? undefined : sql.ISOLATION_LEVEL.SERIALIZABLE);

        const resTarget = await new sql.Request(transaccion)
            .input("id", sql.Int, id)
            .query("SELECT IdUsuario, Nombre, Usuario, Rol, IdSucursal FROM dbo.Usuarios WHERE IdUsuario = @id");

        if (resTarget.recordset.length === 0) {
            await transaccion.rollback();
            return res.status(404).json({ mensaje: "El usuario no existe." });
        }

        const target = resTarget.recordset[0];

        if (esCuentaDuena(target)) {
            await transaccion.rollback();
            return res.status(403).json({
                mensaje: `No se permite eliminar la cuenta de la dueña (${target.Usuario}).`
            });
        }

        validarAlcanceSobreUsuario(req, target);

        const verificaciones = [
            { tabla: "Facturas", cond: "IdUsuario = @id OR IdUsuarioAnulacion = @id", label: "facturas" },
            { tabla: "Pagos", cond: "IdUsuario = @id", label: "pagos" },
            { tabla: "TurnosCaja", cond: "IdUsuario = @id", label: "turnos de caja" },
            { tabla: "MovimientosCaja", cond: "IdUsuario = @id", label: "movimientos de caja" },
            { tabla: "MovimientosInventario", cond: "IdUsuario = @id", label: "movimientos de inventario" },
            { tabla: "Compras", cond: "IdUsuario = @id", label: "compras" },
            { tabla: "Gastos", cond: "IdUsuario = @id", label: "gastos" },
            { tabla: "Abonos", cond: "IdUsuario = @id", label: "abonos de cobranza" },
            { tabla: "Devoluciones", cond: "IdUsuario = @id", label: "devoluciones" },
            { tabla: "RecepcionesMercancia", cond: "IdUsuarioRecibe = @id", label: "recepciones de mercancía" },
            { tabla: "DistribucionRecepcion", cond: "IdUsuarioEntrega = @id OR IdUsuarioConfirma = @id", label: "distribuciones de mercancía" },
            { tabla: "Traslados", cond: "IdUsuarioCrea = @id OR IdUsuarioAutoriza = @id OR IdUsuarioDespacha = @id OR IdUsuarioRecibe = @id", label: "traslados" }
        ];

        const dependencias = [];
        for (const v of verificaciones) {
            const r = await new sql.Request(transaccion)
                .input("id", sql.Int, id)
                .query(`SELECT COUNT(*) AS Total FROM dbo.${v.tabla} WHERE ${v.cond}`);
            if (Number(r.recordset[0]?.Total || 0) > 0) {
                dependencias.push(v.label);
            }
        }

        if (dependencias.length > 0) {
            await transaccion.rollback();
            return res.status(409).json({
                mensaje: `No se puede eliminar a ${target.Usuario} porque tiene registros históricos asociados (${dependencias.join(", ")}). Debés desactivarlo en lugar de eliminarlo para conservar el historial.`,
                dependencias
            });
        }

        await new sql.Request(transaccion)
            .input("id", sql.Int, id)
            .query("DELETE FROM dbo.Usuarios WHERE IdUsuario = @id");

        await transaccion.commit();

        neurona.emitir("configuracion:usuario_eliminado", {
            idUsuario: id,
            usuario: target.Usuario,
            nombre: target.Nombre,
            rol: target.Rol,
            idSucursal: target.IdSucursal || null
        }, { origen: "configuracion.controller", idUsuario: req.usuario?.id });

        res.json({
            mensaje: `Usuario "${target.Usuario}" eliminado definitivamente.`
        });
    } catch (error) {
        if (transaccion) {
            try { await transaccion.rollback(); } catch (_) {}
        }
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudo eliminar el usuario", error);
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
    actualizarUsuario,
    cambiarEstadoUsuario,
    eliminarUsuario,
    descargarRespaldoBd
};
