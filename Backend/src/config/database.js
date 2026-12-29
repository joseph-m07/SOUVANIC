"use strict";

const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const dbClient = (process.env.DB_CLIENT || (process.env.DB_DATABASE ? "sqlserver" : "sqlite")).toLowerCase();
const isSqlite = dbClient === "sqlite";
const isPostgres = dbClient === "postgres" || dbClient === "postgresql" || dbClient === "supabase";

let sql;
let config;

if (isSqlite) {
    const { DatabaseSync } = require("node:sqlite");

    const dbPath = process.env.SQLITE_PATH
        ? path.resolve(process.env.SQLITE_PATH)
        : path.resolve(__dirname, "../../data/souvanic.db");

    fs.mkdirSync(path.dirname(dbPath), { recursive: true });

    const db = new DatabaseSync(dbPath);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");

    function formatearFechaLocal(d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        const hh = String(d.getHours()).padStart(2, "0");
        const mm = String(d.getMinutes()).padStart(2, "0");
        const ss = String(d.getSeconds()).padStart(2, "0");
        return `${y}-${m}-${day} ${hh}:${mm}:${ss}`;
    }

    function normalizarParametro(valor) {
        if (valor === undefined || valor === null) return null;
        if (typeof valor === "boolean") return valor ? 1 : 0;
        if (valor instanceof Date) return formatearFechaLocal(valor);
        return valor;
    }

    function convertirQuerySqlite(sqlText) {
        let q = sqlText;
        // Convertir dbo.Tabla -> Tabla
        q = q.replace(/\bdbo\./gi, "");
        // Convertir ISNULL( -> COALESCE(
        q = q.replace(/\bISNULL\s*\(/gi, "COALESCE(");
        // Convertir SYSDATETIME() / GETDATE() -> datetime('now', 'localtime')
        q = q.replace(/\bSYSDATETIME\s*\(\s*\)/gi, "datetime('now', 'localtime')");
        q = q.replace(/\bGETDATE\s*\(\s*\)/gi, "datetime('now', 'localtime')");
        // Quitar hints de bloqueo de SQL Server: WITH (UPDLOCK, HOLDLOCK), WITH (NOLOCK), etc.
        q = q.replace(
            /\s+WITH\s*\(\s*(?:UPDLOCK|HOLDLOCK|NOLOCK|ROWLOCK|TABLOCKX|TABLOCK|READPAST|READCOMMITTED|READUNCOMMITTED|REPEATABLEREAD|SERIALIZABLE|XLOCK)(?:\s*,\s*(?:UPDLOCK|HOLDLOCK|NOLOCK|ROWLOCK|TABLOCKX|TABLOCK|READPAST|READCOMMITTED|READUNCOMMITTED|REPEATABLEREAD|SERIALIZABLE|XLOCK))*\s*\)/gi,
            ""
        );
        // Convertir SELECT TOP N ... -> SELECT ... LIMIT N (cuando es una consulta simple)
        const topMatch = q.match(/^\s*SELECT\s+TOP\s+(\d+)\b/i);
        if (topMatch) {
            const limitN = topMatch[1];
            q = q.replace(/^\s*SELECT\s+TOP\s+\d+\b/i, "SELECT");
            if (!/\bLIMIT\s+\d+\b/i.test(q)) {
                q = `${q.trim().replace(/;$/, "")} LIMIT ${limitN}`;
            }
        }
        return q;
    }

    function extraerNombresParametros(sqlText) {
        const nombres = new Set();
        const regex = /@([a-zA-Z0-9_]+)/g;
        let m;
        while ((m = regex.exec(sqlText)) !== null) {
            nombres.add(m[1]);
        }
        return nombres;
    }

    class SqliteRequest {
        constructor() {
            this._inputs = {};
        }

        input(nombre, _tipo, valor) {
            this._inputs[nombre] = normalizarParametro(valor);
            return this;
        }

        async query(sqlText) {
            const querySql = convertirQuerySqlite(sqlText);
            const usados = extraerNombresParametros(querySql);
            const params = {};
            for (const nombre of usados) {
                params[nombre] = Object.prototype.hasOwnProperty.call(this._inputs, nombre)
                    ? this._inputs[nombre]
                    : null;
            }

            try {
                const stmt = db.prepare(querySql);
                const esLectura = /^\s*(SELECT|WITH|PRAGMA)\b/i.test(querySql) || /\bRETURNING\b/i.test(querySql);

                if (esLectura) {
                    const rows = stmt.all(params);
                    return {
                        recordset: rows,
                        rowsAffected: [rows.length]
                    };
                }

                const info = stmt.run(params);
                return {
                    recordset: [],
                    rowsAffected: [Number(info.changes || 0)]
                };
            } catch (error) {
                if (error && typeof error.message === "string" && error.message.includes("UNIQUE constraint failed")) {
                    error.number = 2627;
                }
                throw error;
            }
        }
    }

    class SqliteTransaction {
        constructor() {
            this._activa = false;
        }

        async begin() {
            db.exec("BEGIN IMMEDIATE");
            this._activa = true;
        }

        async commit() {
            if (this._activa) {
                db.exec("COMMIT");
                this._activa = false;
            }
        }

        async rollback() {
            if (this._activa) {
                db.exec("ROLLBACK");
                this._activa = false;
            }
        }
    }

    const poolSqlite = {
        request: () => new SqliteRequest(),
        _db: db,
        _dbPath: dbPath
    };

    const tipoNoop = () => ({});
    sql = {
        connect: async () => poolSqlite,
        close: async () => { },
        Request: SqliteRequest,
        Transaction: SqliteTransaction,
        Int: tipoNoop,
        BigInt: tipoNoop,
        Bit: tipoNoop,
        Decimal: tipoNoop,
        Float: tipoNoop,
        DateTime2: tipoNoop,
        DateTime: tipoNoop,
        VarChar: tipoNoop,
        NVarChar: tipoNoop,
        Text: tipoNoop
    };

    config = {
        client: "sqlite",
        dbPath
    };
} else if (isPostgres) {
    const { Pool } = require("pg");

    const connectionString = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
    if (!connectionString) {
        throw new Error("Falta DATABASE_URL en las variables de entorno para DB_CLIENT=postgres.");
    }

    const usarSsl = String(process.env.PG_SSL ?? "true").toLowerCase() !== "false";
    const pgPool = new Pool({
        connectionString,
        ssl: usarSsl ? { rejectUnauthorized: false } : false,
        max: Number(process.env.PG_POOL_MAX || 5),
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000
    });

    const COLUMNAS_CONOCIDAS_PG = [
        "IdSucursal", "Nombre", "Ubicacion", "Telefono", "Horario", "Notas", "Activa", "FechaCreacion",
        "IdUsuario", "Usuario", "PasswordHash", "Rol", "Activo", "SucursalNombre",
        "IdNegocio", "NombreNegocio", "RUC", "Direccion", "MensajeVoucher",
        "CodigoProducto", "Categoria", "Precio", "Stock", "Costo", "CodigoBarras", "Descripcion", "StockMinimo",
        "IdVariante", "Talla", "Color", "SKU", "VarianteClave",
        "IdLote", "NumeroLote", "FechaVencimiento", "Cantidad",
        "IdInventarioSucursal", "FechaActualizacion",
        "IdCliente", "Correo", "EsCliente", "EsProveedor", "EsEmpleado", "Latitud", "Longitud", "ZonaBarrio", "ReferenciaUbicacion",
        "IdFactura", "Fecha", "Total", "Subtotal", "Descuento", "Impuesto", "Estado", "ClaveIdempotencia",
        "IdUsuarioAnulacion", "FechaAnulacion", "MotivoAnulacion", "TotalPagado", "SaldoPendiente", "TipoVenta",
        "IdDetalle", "IdDeatlle", "PrecioUnitario", "DescuentoAplicado", "CostoUnitario",
        "IdPago", "Metodo", "Monto", "MontoRecibido", "Vuelto", "Referencia",
        "IdTurno", "NombreUsuario", "FechaApertura", "FechaCierre", "MontoInicial", "MontoFinal", "ObservacionesApertura", "ObservacionesCierre",
        "IdMovimientoCaja", "Tipo", "Concepto", "Observaciones",
        "IdCompra", "IdProveedor", "NumeroFactura", "TotalCompra",
        "IdRecepcion", "Modalidad", "IdUsuarioRecibe", "FechaRecepcion",
        "IdDistribucion", "IdUsuarioEntrega", "FechaEntrega",
        "IdTraslado", "IdSucursalOrigen", "IdSucursalDestino", "IdUsuarioCrea", "IdUsuarioDespacha", "IdUsuarioRecibeDestino", "FechaDespacho",
        "CantidadEnviada", "CantidadRecibida", "Diferencia",
        "IdGasto", "IdAbono", "IdDevolucion", "Motivo", "TotalDevuelto", "IdEnvio", "IdRepartidor",
        "IdMovimiento", "StockAnterior", "StockNuevo", "Codigo", "Total"
    ].reduce((acc, col) => {
        acc[col.toLowerCase()] = col;
        return acc;
    }, {});

    function extraerMapaAliasSql(sqlText) {
        const mapa = { ...COLUMNAS_CONOCIDAS_PG };
        const regexAlias = /\bAS\s+([a-zA-Z_][a-zA-Z0-9_]*)\b/gi;
        let m;
        while ((m = regexAlias.exec(sqlText)) !== null) {
            mapa[m[1].toLowerCase()] = m[1];
        }
        const regexCol = /\b([A-Z][a-zA-Z0-9_]*)\b/g;
        while ((m = regexCol.exec(sqlText)) !== null) {
            const lc = m[1].toLowerCase();
            if (!mapa[lc]) mapa[lc] = m[1];
        }
        return mapa;
    }

    function normalizarFilasPostgres(rows, sqlOriginal) {
        if (!Array.isArray(rows) || rows.length === 0) return rows;
        const mapa = extraerMapaAliasSql(sqlOriginal);
        return rows.map(row => {
            const out = {};
            for (const [k, v] of Object.entries(row)) {
                const clave = mapa[k.toLowerCase()] || k;
                out[clave] = v;
            }
            return out;
        });
    }

    function convertirQueryPostgres(sqlText, inputs = {}) {
        let q = String(sqlText || "");
        q = q.replace(/\bdbo\./gi, "");
        q = q.replace(/\bISNULL\s*\(/gi, "COALESCE(");
        q = q.replace(/\bSYSDATETIME\s*\(\s*\)/gi, "NOW()");
        q = q.replace(/\bGETDATE\s*\(\s*\)/gi, "NOW()");
        q = q.replace(/datetime\s*\(\s*'now'\s*,\s*'localtime'\s*\)/gi, "NOW()");
        q = q.replace(
            /\s+WITH\s*\(\s*(?:UPDLOCK|HOLDLOCK|NOLOCK|ROWLOCK|TABLOCKX|TABLOCK|READPAST|READCOMMITTED|READUNCOMMITTED|REPEATABLEREAD|SERIALIZABLE|XLOCK)(?:\s*,\s*(?:UPDLOCK|HOLDLOCK|NOLOCK|ROWLOCK|TABLOCKX|TABLOCK|READPAST|READCOMMITTED|READUNCOMMITTED|REPEATABLEREAD|SERIALIZABLE|XLOCK))*\s*\)/gi,
            ""
        );

        const outInsertMatch = q.match(/\bOUTPUT\s+INSERTED\.([a-zA-Z0-9_,\s*]+?)\s+(VALUES\b[\s\S]*)$/i);
        if (outInsertMatch) {
            const cols = outInsertMatch[1].replace(/\bINSERTED\./gi, "").trim();
            q = q.replace(outInsertMatch[0], `${outInsertMatch[2].trim().replace(/;$/, "")} RETURNING ${cols}`);
        } else {
            const outUpdateMatch = q.match(/\bOUTPUT\s+INSERTED\.([a-zA-Z0-9_,\s*]+?)\s+(WHERE\b[\s\S]*)$/i);
            if (outUpdateMatch) {
                const cols = outUpdateMatch[1].replace(/\bINSERTED\./gi, "").trim();
                q = q.replace(outUpdateMatch[0], `${outUpdateMatch[2].trim().replace(/;$/, "")} RETURNING ${cols}`);
            }
        }

        const topMatch = q.match(/^\s*SELECT\s+TOP\s+(\d+)\b/i);
        if (topMatch) {
            const limitN = topMatch[1];
            q = q.replace(/^\s*SELECT\s+TOP\s+\d+\b/i, "SELECT");
            if (!/\bLIMIT\s+\d+\b/i.test(q)) {
                q = `${q.trim().replace(/;$/, "")} LIMIT ${limitN}`;
            }
        }

        const valores = [];
        const indices = new Map();
        const textoFinal = q.replace(/@([a-zA-Z0-9_]+)/g, (_, nombre) => {
            if (!indices.has(nombre)) {
                valores.push(Object.prototype.hasOwnProperty.call(inputs, nombre) ? inputs[nombre] : null);
                indices.set(nombre, valores.length);
            }
            return `$${indices.get(nombre)}`;
        });

        return { text: textoFinal, values: valores };
    }

    function normalizarParametroPg(valor) {
        if (valor === undefined || valor === null) return null;
        if (typeof valor === "boolean") return valor ? 1 : 0;
        return valor;
    }

    class PostgresRequest {
        constructor(executor = pgPool) {
            this._executor = executor;
            this._inputs = {};
        }

        input(nombre, _tipo, valor) {
            this._inputs[nombre] = normalizarParametroPg(valor);
            return this;
        }

        async query(sqlText) {
            const { text, values } = convertirQueryPostgres(sqlText, this._inputs);
            try {
                const res = await this._executor.query(text, values);
                return {
                    recordset: normalizarFilasPostgres(res.rows || [], sqlText),
                    rowsAffected: [Number(res.rowCount || 0)]
                };
            } catch (error) {
                if (error && error.code === "23505") {
                    error.number = 2627;
                }
                throw error;
            }
        }
    }

    class PostgresTransaction {
        constructor() {
            this._client = null;
            this._activa = false;
        }

        async begin() {
            this._client = await pgPool.connect();
            await this._client.query("BEGIN");
            this._activa = true;
        }

        request() {
            return new PostgresRequest(this._client || pgPool);
        }

        async commit() {
            try {
                if (this._activa && this._client) {
                    await this._client.query("COMMIT");
                }
            } finally {
                this._activa = false;
                if (this._client) {
                    this._client.release();
                    this._client = null;
                }
            }
        }

        async rollback() {
            try {
                if (this._activa && this._client) {
                    await this._client.query("ROLLBACK");
                }
            } finally {
                this._activa = false;
                if (this._client) {
                    this._client.release();
                    this._client = null;
                }
            }
        }
    }

    const poolPostgres = {
        request: () => new PostgresRequest(pgPool),
        _pgPool: pgPool
    };

    const tipoNoop = () => ({});
    sql = {
        connect: async () => poolPostgres,
        close: async () => pgPool.end(),
        Request: PostgresRequest,
        Transaction: PostgresTransaction,
        ISOLATION_LEVEL: {
            SERIALIZABLE: "SERIALIZABLE",
            READ_COMMITTED: "READ COMMITTED"
        },
        Int: tipoNoop,
        BigInt: tipoNoop,
        Bit: tipoNoop,
        Decimal: tipoNoop,
        Float: tipoNoop,
        DateTime2: tipoNoop,
        DateTime: tipoNoop,
        VarChar: tipoNoop,
        NVarChar: tipoNoop,
        Text: tipoNoop,
        _convertirQueryPostgres: convertirQueryPostgres,
        _normalizarFilasPostgres: normalizarFilasPostgres
    };

    config = {
        client: "postgres",
        ssl: usarSsl
    };
} else {
    const mssql = require("mssql/msnodesqlv8");

    config = {
        connectionString:
            `Driver={ODBC Driver 18 for SQL Server};` +
            `Server=tcp:${process.env.DB_SERVER || "127.0.0.1"},${process.env.DB_PORT || "56238"};` +
            `Database=${process.env.DB_DATABASE};` +
            `Trusted_Connection=Yes;` +
            `Encrypt=Yes;` +
            `TrustServerCertificate=Yes;` +
            `Connection Timeout=5;`
    };

    let poolSingleton = null;
    let poolPromesa = null;

    async function obtenerPoolSingleton() {
        if (poolSingleton && poolSingleton.connected) {
            return poolSingleton;
        }
        if (!poolPromesa) {
            poolPromesa = new mssql.ConnectionPool(config)
                .connect()
                .then(pool => {
                    poolSingleton = pool;
                    pool.on("error", () => {
                        poolSingleton = null;
                        poolPromesa = null;
                    });
                    return pool;
                })
                .catch(err => {
                    poolSingleton = null;
                    poolPromesa = null;
                    throw err;
                });
        }
        return poolPromesa;
    }

    sql = {
        ...mssql,
        connect: async () => obtenerPoolSingleton()
    };
}

module.exports = {
    sql,
    config,
    isSqlite,
    isPostgres,
    dbClient
};
