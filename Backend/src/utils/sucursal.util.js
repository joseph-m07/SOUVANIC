"use strict";

const { sql, config } = require("../config/database");

const ROLES_GLOBALES = ["Duena", "Encargada", "Administrador"];
const ROLES_ADMIN_TIENDA = ["AdministradorTienda"];
const ROLES_OPERATIVOS = ["Vendedor"];
const TODOS_ROLES = [...ROLES_GLOBALES, ...ROLES_ADMIN_TIENDA, ...ROLES_OPERATIVOS];

function esRolGlobal(rol) {
    return ROLES_GLOBALES.includes(rol);
}

function esRolAdminLocal(rol) {
    return ROLES_ADMIN_TIENDA.includes(rol);
}

function esRolAdminCualquiera(rol) {
    return esRolGlobal(rol) || esRolAdminLocal(rol);
}

/**
 * Resuelve la sucursal de la petición con validación estricta de permisos.
 * - Usuarios locales (AdministradorTienda, Vendedor): SIEMPRE bloqueados a req.usuario.idSucursal.
 *   Si intentan enviar otro idSucursal en query, headers o body, lanza 403.
 * - Usuarios globales (Duena, Encargada, Administrador): pueden operar en cualquier sucursal
 *   activa o en modo consolidado (null) si requerirConcreta=false.
 */
async function resolverSucursalPeticion(req, { requerirConcreta = false } = {}) {
    const usuario = req.usuario;
    if (!usuario) {
        const err = new Error("Debe iniciar sesión.");
        err.status = 401;
        throw err;
    }

    const rawHeader = req.headers["x-sucursal-id"];
    const rawQuery = req.query?.idSucursal;
    const rawBody = req.body?.idSucursal;
    const rawValor = rawBody !== undefined && rawBody !== null && rawBody !== ""
        ? rawBody
        : (rawQuery !== undefined && rawQuery !== null && rawQuery !== "" ? rawQuery : rawHeader);

    const textoValor = rawValor !== undefined && rawValor !== null ? String(rawValor).trim() : "";

    if (!esRolGlobal(usuario.rol)) {
        const idAsignada = Number(usuario.idSucursal);
        if (!Number.isInteger(idAsignada) || idAsignada <= 0) {
            const err = new Error("Tu usuario no tiene una sucursal asignada. Solicitá a la administración general que te asigne una tienda.");
            err.status = 403;
            throw err;
        }

        if (textoValor && textoValor.toLowerCase() !== "todas") {
            const idSolicitada = Number(textoValor);
            if (!Number.isInteger(idSolicitada) || idSolicitada !== idAsignada) {
                const err = new Error("No tenés permisos para operar ni consultar otra sucursal.");
                err.status = 403;
                throw err;
            }
        } else if (textoValor.toLowerCase() === "todas") {
            const err = new Error("No tenés permisos para consultar vista consolidada de todas las sucursales.");
            err.status = 403;
            throw err;
        }

        return idAsignada;
    }

    // Usuario global
    if (!textoValor || textoValor.toLowerCase() === "todas") {
        if (requerirConcreta) {
            const err = new Error("Seleccioná una sucursal específica para realizar esta operación.");
            err.status = 400;
            throw err;
        }
        return null;
    }

    const idSucursal = Number(textoValor);
    if (!Number.isInteger(idSucursal) || idSucursal <= 0) {
        const err = new Error("La sucursal indicada no es válida.");
        err.status = 400;
        throw err;
    }

    const pool = await sql.connect(config);
    const resSuc = await pool.request()
        .input("id", sql.Int, idSucursal)
        .query("SELECT IdSucursal, Nombre, Activa FROM dbo.Sucursales WHERE IdSucursal = @id");

    if (resSuc.recordset.length === 0) {
        const err = new Error("La sucursal indicada no existe.");
        err.status = 404;
        throw err;
    }
    if (!resSuc.recordset[0].Activa && requerirConcreta) {
        const err = new Error("La sucursal seleccionada está inactiva.");
        err.status = 400;
        throw err;
    }

    return idSucursal;
}

module.exports = {
    ROLES_GLOBALES,
    ROLES_ADMIN_TIENDA,
    ROLES_OPERATIVOS,
    TODOS_ROLES,
    esRolGlobal,
    esRolAdminLocal,
    esRolAdminCualquiera,
    resolverSucursalPeticion
};
