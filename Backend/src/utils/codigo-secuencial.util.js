"use strict";

const { sql } = require("../config/database");

function esErrorConflictoUnico(error) {
    const msg = String(error?.message || "").toUpperCase();
    return (
        error?.number === 2627 ||
        error?.number === 2601 ||
        msg.includes("UNIQUE") ||
        msg.includes("PRIMARY KEY")
    );
}

/**
 * Calcula el siguiente código secuencial con formato PREFIJO-000001
 * a partir de los registros existentes en la tabla indicada.
 * @param {object} requestFactory - Pool o Transaction con método .request()
 * @param {{ tabla: string, columna: string, prefijo: string, longitud?: number, excluir?: string[] }} opts
 * @returns {Promise<string>}
 */
async function calcularSiguienteCodigo(requestFactory, { tabla, columna, prefijo, longitud = 6, excluir = [] }) {
    const patron = `${prefijo}-%`;
    const r = await requestFactory.request()
        .input("patron", sql.VarChar(30), patron)
        .query(`
            SELECT ${columna} AS Codigo
            FROM dbo.${tabla}
            WHERE ${columna} LIKE @patron
        `);

    const regex = new RegExp(`^${prefijo}-(\\d+)$`, "i");
    const existentes = new Set(excluir.map(x => String(x).toUpperCase()));
    let maxNumero = 0;

    for (const fila of r.recordset || []) {
        const codigo = String(fila.Codigo || "").trim();
        if (!codigo) continue;
        existentes.add(codigo.toUpperCase());
        const m = regex.exec(codigo);
        if (m) {
            const num = Number.parseInt(m[1], 10);
            if (Number.isFinite(num) && num > maxNumero) {
                maxNumero = num;
            }
        }
    }

    let siguiente = maxNumero + 1;
    let candidato = `${prefijo}-${String(siguiente).padStart(longitud, "0")}`;
    while (existentes.has(candidato.toUpperCase())) {
        siguiente += 1;
        candidato = `${prefijo}-${String(siguiente).padStart(longitud, "0")}`;
    }

    return candidato;
}

/**
 * Ejecuta una inserción transaccional generando código automático con reintento
 * ante colisión UNIQUE/PRIMARY KEY (concurrencia multisucursal).
 */
async function insertarConCodigoAutomatico(pool, opts, ejecutarInsert) {
    const maxIntentos = opts.codigoManual ? 1 : 5;
    let ultimoError = null;

    for (let intento = 0; intento < maxIntentos; intento += 1) {
        const tx = new sql.Transaction(pool);
        await tx.begin();
        try {
            const codigo = opts.codigoManual
                ? opts.codigoManual
                : await calcularSiguienteCodigo(tx, opts);

            await ejecutarInsert(tx, codigo);
            await tx.commit();
            return codigo;
        } catch (error) {
            try { await tx.rollback(); } catch (_) {}
            ultimoError = error;
            if (!opts.codigoManual && esErrorConflictoUnico(error) && intento < maxIntentos - 1) {
                continue;
            }
            throw error;
        }
    }

    throw ultimoError;
}

module.exports = {
    esErrorConflictoUnico,
    calcularSiguienteCodigo,
    insertarConCodigoAutomatico
};
