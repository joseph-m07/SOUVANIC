"use strict";

/**
 * Script de importación de prueba: SQLite local -> Supabase (PostgreSQL)
 * Uso:
 *   DATABASE_URL="postgresql://postgres:PASS@db.xxx.supabase.co:5432/postgres" node src/scripts/importar-supabase.js
 *
 * - Lee de SQLITE_PATH (por defecto Backend/data/souvanic.db).
 * - Inserta en orden de dependencias con ON CONFLICT DO NOTHING.
 * - Reinicia todas las secuencias IDENTITY al máximo ID importado.
 */

const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { Pool } = require("pg");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const sqlitePath = process.env.SQLITE_PATH
    ? path.resolve(process.env.SQLITE_PATH)
    : path.resolve(__dirname, "../../data/souvanic.db");

const databaseUrl = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
if (!databaseUrl) {
    console.error("ERROR: Definí DATABASE_URL para conectar con Supabase.");
    process.exit(1);
}

const TABLAS_EN_ORDEN = [
    { tabla: "Sucursales", pk: "IdSucursal", identity: true },
    { tabla: "Usuarios", pk: "IdUsuario", identity: true },
    { tabla: "ConfiguracionNegocio", pk: "IdNegocio", identity: false },
    { tabla: "Productos", pk: "CodigoProducto", identity: false },
    { tabla: "ProductoVariantes", pk: "IdVariante", identity: true },
    { tabla: "LotesVencimiento", pk: "IdLote", identity: true },
    { tabla: "InventarioSucursal", pk: "IdInventarioSucursal", identity: true },
    { tabla: "Clientes", pk: "IdCliente", identity: false },
    { tabla: "Facturas", pk: "IdFactura", identity: true },
    { tabla: "DetalleFactura", pk: "IdDeatlle", identity: true },
    { tabla: "PagosFactura", pk: "IdPago", identity: true },
    { tabla: "TurnosCaja", pk: "IdTurno", identity: true },
    { tabla: "MovimientosCaja", pk: "IdMovimientoCaja", identity: true },
    { tabla: "Compras", pk: "IdCompra", identity: true },
    { tabla: "DetalleCompra", pk: "IdDetalleCompra", identity: true },
    { tabla: "Recepciones", pk: "IdRecepcion", identity: true },
    { tabla: "DetalleRecepcion", pk: "IdDetalleRecepcion", identity: true },
    { tabla: "RecepcionDistribucion", pk: "IdDistribucion", identity: true },
    { tabla: "Traslados", pk: "IdTraslado", identity: true },
    { tabla: "DetalleTraslado", pk: "IdDetalleTraslado", identity: true },
    { tabla: "Gastos", pk: "IdGasto", identity: true },
    { tabla: "Abonos", pk: "IdAbono", identity: true },
    { tabla: "Devoluciones", pk: "IdDevolucion", identity: true },
    { tabla: "DetalleDevolucion", pk: "IdDetalleDevolucion", identity: true },
    { tabla: "Envios", pk: "IdEnvio", identity: true },
    { tabla: "MovimientosInventario", pk: "IdMovimiento", identity: true },
    { tabla: "CargasInicialesInventario", pk: "IdCarga", identity: true }
];

async function main() {
    const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
    const pg = new Pool({
        connectionString: databaseUrl,
        ssl: String(process.env.PG_SSL ?? "true").toLowerCase() !== "false"
            ? { rejectUnauthorized: false }
            : false
    });

    const client = await pg.connect();
    try {
        await client.query("BEGIN");

        for (const item of TABLAS_EN_ORDEN) {
            const existe = sqlite
                .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
                .get(item.tabla);
            if (!existe) continue;

            const filas = sqlite.prepare(`SELECT * FROM ${item.tabla}`).all();
            if (filas.length === 0) {
                console.log(`[SKIP] ${item.tabla}: 0 filas`);
                continue;
            }

            const cols = Object.keys(filas[0]);
            const colsSql = cols.map(c => c.toLowerCase()).join(", ");
            const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(", ");
            const insertSql = `INSERT INTO ${item.tabla.toLowerCase()} (${colsSql}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;

            let insertadas = 0;
            for (const fila of filas) {
                const valores = cols.map(c => (fila[c] === undefined ? null : fila[c]));
                const res = await client.query(insertSql, valores);
                insertadas += Number(res.rowCount || 0);
            }

            if (item.identity) {
                const tLow = item.tabla.toLowerCase();
                const pkLow = item.pk.toLowerCase();
                await client.query(
                    `SELECT setval(pg_get_serial_sequence('${tLow}', '${pkLow}'), COALESCE((SELECT MAX(${pkLow}) FROM ${tLow}), 1), true)`
                );
            }

            console.log(`[OK] ${item.tabla}: ${insertadas}/${filas.length} importadas`);
        }

        await client.query("COMMIT");
        console.log("Importación a Supabase completada con secuencias sincronizadas.");
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("Error durante la importación:", err.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pg.end();
        sqlite.close();
    }
}

main();
