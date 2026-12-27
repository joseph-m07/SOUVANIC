"use strict";

const { sql, config } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { neurona } = require("../core/neurona");

function normalizarClasificacion(body = {}) {
    const tieneBanderas =
        body.esCliente !== undefined ||
        body.esProveedor !== undefined ||
        body.esEmpleado !== undefined;

    if (!tieneBanderas) {
        return {
            esCliente: true,
            esProveedor: false,
            esEmpleado: false
        };
    }

    return {
        esCliente: Boolean(body.esCliente),
        esProveedor: Boolean(body.esProveedor),
        esEmpleado: Boolean(body.esEmpleado)
    };
}

function normalizarUbicacion(body = {}) {
    const latitudEnviada = body.latitud !== undefined && body.latitud !== null && body.latitud !== "";
    const longitudEnviada = body.longitud !== undefined && body.longitud !== null && body.longitud !== "";

    if (latitudEnviada !== longitudEnviada) {
        return {
            error: "La ubicación debe incluir latitud y longitud juntas."
        };
    }

    let latitud = null;
    let longitud = null;

    if (latitudEnviada && longitudEnviada) {
        latitud = Number(body.latitud);
        longitud = Number(body.longitud);

        if (!Number.isFinite(latitud) || latitud < -90 || latitud > 90) {
            return { error: "La latitud debe ser un número entre -90 y 90." };
        }

        if (!Number.isFinite(longitud) || longitud < -180 || longitud > 180) {
            return { error: "La longitud debe ser un número entre -180 y 180." };
        }
    }

    const zonaBarrio = typeof body.zonaBarrio === "string" ? body.zonaBarrio.trim() : "";
    const referenciaUbicacion = typeof body.referenciaUbicacion === "string"
        ? body.referenciaUbicacion.trim()
        : "";

    if (zonaBarrio.length > 100) {
        return { error: "La zona o barrio no puede superar los 100 caracteres." };
    }

    if (referenciaUbicacion.length > 255) {
        return { error: "La referencia de ubicación no puede superar los 255 caracteres." };
    }

    return {
        latitud,
        longitud,
        zonaBarrio: zonaBarrio || null,
        referenciaUbicacion: referenciaUbicacion || null
    };
}

async function listarClientes(req, res) {
    try {
        const pool = await sql.connect(config);
        const tipo = String(req.query?.tipo || "").trim().toLowerCase();

        let filtro = "";
        if (tipo === "cliente") {
            filtro = "WHERE ISNULL(EsCliente, 1) = 1";
        } else if (tipo === "proveedor") {
            filtro = "WHERE ISNULL(EsProveedor, 0) = 1";
        } else if (tipo === "empleado") {
            filtro = "WHERE ISNULL(EsEmpleado, 0) = 1";
        }

        const resultado = await pool.request().query(`
            SELECT
                IdCliente,
                Nombre,
                Telefono,
                Correo,
                Direccion,
                ISNULL(EsCliente, 1) AS EsCliente,
                ISNULL(EsProveedor, 0) AS EsProveedor,
                ISNULL(EsEmpleado, 0) AS EsEmpleado,
                Latitud,
                Longitud,
                ZonaBarrio,
                ReferenciaUbicacion
            FROM Clientes
            ${filtro}
            ORDER BY Nombre ASC
        `);

        res.json(resultado.recordset);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener los socios", error);
    }
}

async function generarSiguienteIdCliente(pool) {
    const resultado = await pool.request().query(`
        SELECT IdCliente
        FROM dbo.Clientes
        WHERE IdCliente LIKE 'CLI-%'
    `);

    let maxNumero = 0;
    const existentes = new Set();

    for (const fila of resultado.recordset || []) {
        const codigo = String(fila.IdCliente || "").trim();
        if (!codigo) continue;
        existentes.add(codigo.toUpperCase());

        const match = /^CLI-(\d+)$/i.exec(codigo);
        if (match) {
            const num = Number.parseInt(match[1], 10);
            if (Number.isFinite(num) && num > maxNumero) {
                maxNumero = num;
            }
        }
    }

    let siguiente = maxNumero + 1;
    let candidato = `CLI-${String(siguiente).padStart(4, "0")}`;
    while (existentes.has(candidato) || candidato === "CONSUMIDOR-FINAL") {
        siguiente += 1;
        candidato = `CLI-${String(siguiente).padStart(4, "0")}`;
    }

    return candidato;
}

async function crearCliente(req, res) {
    try {
        const body = req.body || {};
        const rawId = body.id ?? body.codigo ?? body.idCliente;
        const rawName = body.name ?? body.nombre;
        const rawPhone = body.phone ?? body.telefono;
        const rawEmail = body.email ?? body.correo;
        const rawAddress = body.address ?? body.direccion;

        let idLimpio = typeof rawId === "string" ? rawId.trim() : "";
        const nombreLimpio = typeof rawName === "string" ? rawName.trim() : "";
        const telefonoLimpio = typeof rawPhone === "string" ? rawPhone.trim() : "";
        const emailLimpio = typeof rawEmail === "string" ? rawEmail.trim() : "";
        const direccionLimpia = typeof rawAddress === "string" ? rawAddress.trim() : "";
        const { esCliente, esProveedor, esEmpleado } = normalizarClasificacion(body);
        const ubicacion = normalizarUbicacion(body);

        if (ubicacion.error) {
            return res.status(400).json({ mensaje: ubicacion.error });
        }

        if (!nombreLimpio) {
            return res.status(400).json({
                mensaje: "El nombre del socio es obligatorio."
            });
        }

        if (idLimpio.length > 29) {
            return res.status(400).json({
                mensaje: "El ID o código del socio no puede superar los 29 caracteres."
            });
        }

        if (nombreLimpio.length > 100) {
            return res.status(400).json({
                mensaje: "El nombre del socio no puede superar los 100 caracteres."
            });
        }

        if (telefonoLimpio.length > 20) {
            return res.status(400).json({
                mensaje: "El teléfono no puede superar los 20 caracteres."
            });
        }

        if (emailLimpio.length > 100) {
            return res.status(400).json({
                mensaje: "El correo no puede superar los 100 caracteres."
            });
        }

        if (direccionLimpia.length > 200) {
            return res.status(400).json({
                mensaje: "La dirección no puede superar los 200 caracteres."
            });
        }

        if (!esCliente && !esProveedor && !esEmpleado) {
            return res.status(400).json({
                mensaje: "Seleccioná al menos una clasificación (Cliente, Proveedor o Empleado)."
            });
        }

        const pool = await sql.connect(config);

        if (!idLimpio) {
            idLimpio = await generarSiguienteIdCliente(pool);
        }

        await pool.request()
            .input("id", sql.VarChar(29), idLimpio)
            .input("nombre", sql.VarChar(100), nombreLimpio)
            .input("telefono", sql.VarChar(20), telefonoLimpio || null)
            .input("correo", sql.VarChar(100), emailLimpio || null)
            .input("direccion", sql.VarChar(200), direccionLimpia || null)
            .input("esCliente", sql.Bit, esCliente)
            .input("esProveedor", sql.Bit, esProveedor)
            .input("esEmpleado", sql.Bit, esEmpleado)
            .input("latitud", sql.Decimal(9, 6), ubicacion.latitud)
            .input("longitud", sql.Decimal(9, 6), ubicacion.longitud)
            .input("zonaBarrio", sql.NVarChar(100), ubicacion.zonaBarrio)
            .input("referenciaUbicacion", sql.NVarChar(255), ubicacion.referenciaUbicacion)
            .query(`
                INSERT INTO Clientes
                    (IdCliente, Nombre, Telefono, Correo, Direccion, EsCliente, EsProveedor, EsEmpleado,
                     Latitud, Longitud, ZonaBarrio, ReferenciaUbicacion)
                VALUES
                    (@id, @nombre, @telefono, @correo, @direccion, @esCliente, @esProveedor, @esEmpleado,
                     @latitud, @longitud, @zonaBarrio, @referenciaUbicacion)
            `);

        neurona.emitir("socio:creado", {
            idSocio: idLimpio,
            nombre: nombreLimpio,
            esCliente,
            esProveedor,
            esEmpleado,
            tieneUbicacion: ubicacion.latitud !== null && ubicacion.longitud !== null
        }, { origen: "clientes.controller", idUsuario: req.usuario?.id });

        res.status(201).json({
            mensaje: "Socio registrado correctamente",
            idCliente: idLimpio,
            cliente: {
                IdCliente: idLimpio,
                Nombre: nombreLimpio,
                Telefono: telefonoLimpio || null,
                Correo: emailLimpio || null,
                Direccion: direccionLimpia || null,
                EsCliente: esCliente,
                EsProveedor: esProveedor,
                EsEmpleado: esEmpleado
            }
        });
    } catch (error) {
        console.error("Error al registrar socio:", error);

        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({
                mensaje: "Ya existe un socio con ese ID"
            });
        }

        return responderErrorInterno(res, "No se pudo registrar el socio", error);
    }
}

async function actualizarCliente(req, res) {
    try {
        const idOriginal = req.params.id;
        const body = req.body || {};
        const rawId = body.id ?? body.codigo ?? body.idCliente;
        const rawName = body.name ?? body.nombre;
        const rawPhone = body.phone ?? body.telefono;
        const rawEmail = body.email ?? body.correo;
        const rawAddress = body.address ?? body.direccion;

        const idLimpio = typeof rawId === "string" && rawId.trim()
            ? rawId.trim()
            : String(idOriginal || "").trim();
        const nombreLimpio = typeof rawName === "string" ? rawName.trim() : "";
        const telefonoLimpio = typeof rawPhone === "string" ? rawPhone.trim() : "";
        const emailLimpio = typeof rawEmail === "string" ? rawEmail.trim() : "";
        const direccionLimpia = typeof rawAddress === "string" ? rawAddress.trim() : "";
        const { esCliente, esProveedor, esEmpleado } = normalizarClasificacion(body);
        const ubicacion = normalizarUbicacion(body);

        if (ubicacion.error) {
            return res.status(400).json({ mensaje: ubicacion.error });
        }

        if (!nombreLimpio) {
            return res.status(400).json({
                mensaje: "El nombre del socio es obligatorio."
            });
        }

        if (idLimpio.length > 29) {
            return res.status(400).json({
                mensaje: "El ID o código del socio no puede superar los 29 caracteres."
            });
        }

        if (nombreLimpio.length > 100) {
            return res.status(400).json({
                mensaje: "El nombre del socio no puede superar los 100 caracteres."
            });
        }

        if (telefonoLimpio.length > 20) {
            return res.status(400).json({
                mensaje: "El teléfono no puede superar los 20 caracteres."
            });
        }

        if (emailLimpio.length > 100) {
            return res.status(400).json({
                mensaje: "El correo no puede superar los 100 caracteres."
            });
        }

        if (direccionLimpia.length > 200) {
            return res.status(400).json({
                mensaje: "La dirección no puede superar los 200 caracteres."
            });
        }

        if (!esCliente && !esProveedor && !esEmpleado) {
            return res.status(400).json({
                mensaje: "Seleccioná al menos una clasificación (Cliente, Proveedor o Empleado)."
            });
        }

        const pool = await sql.connect(config);

        const resultado = await pool.request()
            .input("idOriginal", sql.VarChar(29), idOriginal)
            .input("id", sql.VarChar(29), idLimpio)
            .input("nombre", sql.VarChar(100), nombreLimpio)
            .input("telefono", sql.VarChar(20), telefonoLimpio || null)
            .input("correo", sql.VarChar(100), emailLimpio || null)
            .input("direccion", sql.VarChar(200), direccionLimpia || null)
            .input("esCliente", sql.Bit, esCliente)
            .input("esProveedor", sql.Bit, esProveedor)
            .input("esEmpleado", sql.Bit, esEmpleado)
            .input("latitud", sql.Decimal(9, 6), ubicacion.latitud)
            .input("longitud", sql.Decimal(9, 6), ubicacion.longitud)
            .input("zonaBarrio", sql.NVarChar(100), ubicacion.zonaBarrio)
            .input("referenciaUbicacion", sql.NVarChar(255), ubicacion.referenciaUbicacion)
            .query(`
                UPDATE Clientes
                SET IdCliente = @id,
                    Nombre = @nombre,
                    Telefono = @telefono,
                    Correo = @correo,
                    Direccion = @direccion,
                    EsCliente = @esCliente,
                    EsProveedor = @esProveedor,
                    EsEmpleado = @esEmpleado,
                    Latitud = @latitud,
                    Longitud = @longitud,
                    ZonaBarrio = @zonaBarrio,
                    ReferenciaUbicacion = @referenciaUbicacion
                WHERE IdCliente = @idOriginal
            `);

        if (resultado.rowsAffected[0] === 0) {
            return res.status(404).json({
                mensaje: "Socio no encontrado"
            });
        }

        neurona.emitir("socio:actualizado", {
            idSocio: idLimpio,
            nombre: nombreLimpio,
            esCliente,
            esProveedor,
            esEmpleado,
            tieneUbicacion: ubicacion.latitud !== null && ubicacion.longitud !== null
        }, { origen: "clientes.controller", idUsuario: req.usuario?.id });

        res.json({
            mensaje: "Socio actualizado correctamente"
        });
    } catch (error) {
        console.error("Error al editar socio:", error);

        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({
                mensaje: "Ya existe un socio con ese ID"
            });
        }

        return responderErrorInterno(res, "No se pudo actualizar el socio", error);
    }
}

async function eliminarCliente(req, res) {
    try {
        const id = req.params.id;
        const pool = await sql.connect(config);

        const resultado = await pool.request()
            .input("id", sql.VarChar(29), id)
            .query(`
                DELETE FROM Clientes
                WHERE IdCliente = @id
            `);

        if (resultado.rowsAffected[0] === 0) {
            return res.status(404).json({
                mensaje: "Socio no encontrado"
            });
        }

        res.json({
            mensaje: "Socio eliminado correctamente"
        });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo eliminar el socio", error);
    }
}

module.exports = {
    listarClientes,
    crearCliente,
    actualizarCliente,
    eliminarCliente
};
