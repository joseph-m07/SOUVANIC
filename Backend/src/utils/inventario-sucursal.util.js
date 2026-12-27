"use strict";

const { sql, isSqlite } = require("../config/database");

function redondearCantidad(v) {
    return Math.round((Number(v) + Number.EPSILON) * 1000) / 1000;
}

async function obtenerStockSucursal(txOrPool, codigoProducto, idSucursal) {
    const res = await new sql.Request(txOrPool)
        .input("cod", sql.VarChar(29), codigoProducto)
        .input("suc", sql.Int, idSucursal)
        .query(`
            SELECT Stock
            FROM dbo.InventarioSucursal
            WHERE CodigoProducto = @cod AND IdSucursal = @suc
        `);
    if (res.recordset.length === 0) return 0;
    return Number(res.recordset[0].Stock || 0);
}

async function ajustarStockSucursal(txOrPool, { codigoProducto, idSucursal, delta, permitirNegativo = false }) {
    const existe = await new sql.Request(txOrPool)
        .input("cod", sql.VarChar(29), codigoProducto)
        .input("suc", sql.Int, idSucursal)
        .query(`
            SELECT IdInventarioSucursal, Stock
            FROM dbo.InventarioSucursal WITH (UPDLOCK, HOLDLOCK)
            WHERE CodigoProducto = @cod AND IdSucursal = @suc
        `);

    let stockAnterior = 0;
    if (existe.recordset.length === 0) {
        await new sql.Request(txOrPool)
            .input("cod", sql.VarChar(29), codigoProducto)
            .input("suc", sql.Int, idSucursal)
            .query(`
                INSERT INTO dbo.InventarioSucursal (CodigoProducto, IdSucursal, Stock)
                VALUES (@cod, @suc, 0)
            `);
    } else {
        stockAnterior = Number(existe.recordset[0].Stock || 0);
    }

    const stockNuevo = redondearCantidad(stockAnterior + Number(delta));
    if (!permitirNegativo && stockNuevo < 0) {
        const err = new Error(
            `Stock insuficiente del producto ${codigoProducto} en la sucursal. Disponible: ${stockAnterior}.`
        );
        err.status = 409;
        throw err;
    }

    await new sql.Request(txOrPool)
        .input("cod", sql.VarChar(29), codigoProducto)
        .input("suc", sql.Int, idSucursal)
        .input("stock", sql.Decimal(12, 3), stockNuevo)
        .query(`
            UPDATE dbo.InventarioSucursal
            SET Stock = @stock,
                FechaActualizacion = ${isSqlite ? "datetime('now', 'localtime')" : "SYSDATETIME()"}
            WHERE CodigoProducto = @cod AND IdSucursal = @suc
        `);

    return { stockAnterior, stockNuevo };
}

async function ajustarStockVarianteSucursal(txOrPool, { codigoProducto, idVariante, idSucursal, delta, permitirNegativo = false }) {
    if (!idVariante) return null;

    const existe = await new sql.Request(txOrPool)
        .input("var", sql.Int, idVariante)
        .input("suc", sql.Int, idSucursal)
        .query(`
            SELECT IdInventarioVariante, Stock
            FROM dbo.InventarioVarianteSucursal WITH (UPDLOCK, HOLDLOCK)
            WHERE IdVariante = @var AND IdSucursal = @suc
        `);

    let stockAnterior = 0;
    if (existe.recordset.length === 0) {
        await new sql.Request(txOrPool)
            .input("cod", sql.VarChar(29), codigoProducto)
            .input("var", sql.Int, idVariante)
            .input("suc", sql.Int, idSucursal)
            .query(`
                INSERT INTO dbo.InventarioVarianteSucursal (CodigoProducto, IdVariante, IdSucursal, Stock)
                VALUES (@cod, @var, @suc, 0)
            `);
    } else {
        stockAnterior = Number(existe.recordset[0].Stock || 0);
    }

    const stockNuevo = redondearCantidad(stockAnterior + Number(delta));
    if (!permitirNegativo && stockNuevo < 0) {
        const err = new Error(
            `Stock insuficiente de la variante seleccionada en esta sucursal. Disponible: ${stockAnterior}.`
        );
        err.status = 409;
        throw err;
    }

    await new sql.Request(txOrPool)
        .input("var", sql.Int, idVariante)
        .input("suc", sql.Int, idSucursal)
        .input("stock", sql.Decimal(12, 3), stockNuevo)
        .query(`
            UPDATE dbo.InventarioVarianteSucursal
            SET Stock = @stock
            WHERE IdVariante = @var AND IdSucursal = @suc
        `);

    return { stockAnterior, stockNuevo };
}

module.exports = {
    redondearCantidad,
    obtenerStockSucursal,
    ajustarStockSucursal,
    ajustarStockVarianteSucursal
};
