"use strict";

const { sql, config } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { neurona } = require("../core/neurona");
const { resolverSucursalPeticion } = require("../utils/sucursal.util");
const { ajustarStockSucursal } = require("../utils/inventario-sucursal.util");
const { esErrorConflictoUnico, insertarConCodigoAutomatico } = require("../utils/codigo-secuencial.util");

function cantidadValida(valor, maxDecimales = 3) {
    if (!Number.isFinite(valor) || valor < 0) return false;
    const factor = 10 ** maxDecimales;
    return Math.abs(valor * factor - Math.round(valor * factor)) < 1e-6;
}

async function listarProductos(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);

        if (idSucursal) {
            const resultado = await pool.request()
                .input("idSuc", sql.Int, idSucursal)
                .query(`
                    SELECT p.CodigoProducto, p.Nombre, p.Categoria, p.Precio,
                           COALESCE(isuc.Stock, 0) AS Stock, p.Stock AS StockLegado,
                           p.Descripcion, p.Activo,
                           COALESCE(isuc.StockMinimo, p.StockMinimo) AS StockMinimo,
                           p.CodigoBarras, p.Costo, @idSuc AS IdSucursal
                    FROM dbo.Productos p
                    LEFT JOIN dbo.InventarioSucursal isuc
                        ON p.CodigoProducto = isuc.CodigoProducto AND isuc.IdSucursal = @idSuc
                `);
            return res.json(resultado.recordset);
        }

        const resultado = await pool.request().query(`
            SELECT p.CodigoProducto, p.Nombre, p.Categoria, p.Precio,
                   COALESCE((SELECT SUM(Stock) FROM dbo.InventarioSucursal isuc WHERE isuc.CodigoProducto = p.CodigoProducto), 0) AS Stock,
                   p.Stock AS StockLegado, p.Descripcion, p.Activo, p.StockMinimo,
                   p.CodigoBarras, p.Costo, NULL AS IdSucursal
            FROM dbo.Productos p
        `);
        res.json(resultado.recordset);
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "Error al consultar los productos", error);
    }
}

async function crearProducto(req, res) {
    try {
        const {
            codigo,
            nombre,
            categoria,
            precio,
            stock,
            costo,
            codigoBarras,
            descripcion,
            stockMinimo
        } = req.body;

        const descripcionTexto = typeof descripcion === "string"
            ? descripcion.trim()
            : "";

        const codigoBarrasTexto = typeof codigoBarras === "string"
            ? codigoBarras.trim()
            : "";

        const stockNumero = Number(stock);
        const costoNumero = costo === undefined || costo === null || costo === ""
            ? 0
            : Number(costo);

        const stockMinimoNumero = stockMinimo === undefined
            ? 5
            : Number(stockMinimo);

        const codigoManual = typeof codigo === "string" ? codigo.trim() : "";

        if (
            codigoManual.length > 20 ||
            typeof nombre !== "string" || !nombre.trim() ||
            typeof categoria !== "string" || !categoria.trim() ||
            nombre.trim().length > 100 ||
            categoria.trim().length > 50 ||
            precio === undefined || stock === undefined ||
            !Number.isFinite(Number(precio)) ||
            Number(precio) <= 0 ||
            !cantidadValida(stockNumero, 3) ||
            !cantidadValida(costoNumero, 2) ||
            !Number.isInteger(stockMinimoNumero) ||
            stockMinimoNumero < 0 ||
            descripcionTexto.length > 255 ||
            codigoBarrasTexto.length > 60
        ) {
            return res.status(400).json({
                mensaje: "Datos del producto inválidos"
            });
        }

        const pool = await sql.connect(config);

        const codigoFinal = await insertarConCodigoAutomatico(
            pool,
            {
                tabla: "Productos",
                columna: "CodigoProducto",
                prefijo: "PRD",
                longitud: 6,
                codigoManual: codigoManual || null
            },
            async (tx, codigoGenerado) => {
                await tx.request()
                    .input("codigo", sql.VarChar(20), codigoGenerado)
                    .input("nombre", sql.VarChar(100), nombre.trim())
                    .input("categoria", sql.VarChar(50), categoria.trim())
                    .input("precio", sql.Decimal(10, 2), Number(precio))
                    .input("stock", sql.Decimal(12, 3), stockNumero)
                    .input("costo", sql.Decimal(12, 2), costoNumero)
                    .input("codigoBarras", sql.VarChar(60), codigoBarrasTexto || null)
                    .input("stockMinimo", sql.Int, stockMinimoNumero)
                    .input("descripcion", sql.NVarChar(255), descripcionTexto || null)
                    .query(`
                        INSERT INTO Productos
                        (CodigoProducto, Nombre, Categoria, Precio, Stock, Costo,
                         CodigoBarras, Descripcion, Activo, StockMinimo)
                        VALUES
                        (@codigo, @nombre, @categoria, @precio, @stock, @costo,
                         @codigoBarras, @descripcion, 1, @stockMinimo)
                    `);
            }
        );

        neurona.emitir("producto:creado", {
            codigo: codigoFinal,
            nombre: nombre.trim(),
            categoria: categoria.trim(),
            stock: stockNumero,
            costo: costoNumero
        }, { origen: "productos.controller", idUsuario: req.usuario?.id });

        res.status(201).json({
            mensaje: "Producto registrado correctamente",
            codigo: codigoFinal
        });

    } catch (error) {
        console.error("Error al registrar producto:", error);

        if (esErrorConflictoUnico(error)) {
            return res.status(409).json({
                mensaje: "Ya existe un producto con ese código o código de barras"
            });
        }

        return responderErrorInterno(res, "No se pudo registrar el producto", error);
    }
}

async function actualizarProducto(req, res) {
    try {
        const codigoOriginal = req.params.codigo;
        const {
            codigo,
            nombre,
            categoria,
            precio,
            stock,
            costo,
            codigoBarras,
            descripcion,
            stockMinimo
        } = req.body;

        const descripcionTexto = typeof descripcion === "string"
            ? descripcion.trim()
            : "";

        const codigoBarrasTexto = typeof codigoBarras === "string"
            ? codigoBarras.trim()
            : "";

        const actualizarCosto = costo !== undefined;
        const costoNumero = actualizarCosto ? Number(costo) : 0;
        const actualizarCodigoBarras = codigoBarras !== undefined;
        const stockNumero = Number(stock);

        const stockMinimoNumero = stockMinimo === undefined
            ? null
            : Number(stockMinimo);

        if (
            typeof codigo !== "string" || !codigo.trim() ||
            typeof nombre !== "string" || !nombre.trim() ||
            typeof categoria !== "string" || !categoria.trim() ||
            codigo.length > 20 ||
            nombre.length > 100 ||
            categoria.length > 50 ||
            descripcionTexto.length > 255 ||
            codigoBarrasTexto.length > 60 ||
            precio === "" || precio === null ||
            stock === "" || stock === null ||
            !Number.isFinite(Number(precio)) ||
            Number(precio) <= 0 ||
            !cantidadValida(stockNumero, 3) ||
            (actualizarCosto && !cantidadValida(costoNumero, 2)) ||
            (stockMinimoNumero !== null &&
                (!Number.isInteger(stockMinimoNumero) ||
                    stockMinimoNumero < 0))
        ) {
            return res.status(400).json({
                mensaje: "Datos del producto inválidos"
            });
        }

        const pool = await sql.connect(config);

        const resultado = await pool.request()
            .input("codigoOriginal", sql.VarChar(20), codigoOriginal)
            .input("codigo", sql.VarChar(20), codigo.trim())
            .input("nombre", sql.VarChar(100), nombre.trim())
            .input("categoria", sql.VarChar(50), categoria.trim())
            .input("precio", sql.Decimal(10, 2), Number(precio))
            .input("stock", sql.Decimal(12, 3), stockNumero)
            .input("actualizarCosto", sql.Bit, actualizarCosto)
            .input("costo", sql.Decimal(12, 2), costoNumero)
            .input("actualizarCodigoBarras", sql.Bit, actualizarCodigoBarras)
            .input("codigoBarras", sql.VarChar(60), codigoBarrasTexto || null)
            .input("stockMinimo", sql.Int, stockMinimoNumero)
            .input("descripcion", sql.NVarChar(255), descripcionTexto || null)
            .query(`
                UPDATE Productos
                SET CodigoProducto = @codigo,
                    Nombre = @nombre,
                    Categoria = @categoria,
                    Precio = @precio,
                    Stock = @stock,
                    Costo = CASE WHEN @actualizarCosto = 1 THEN @costo ELSE Costo END,
                    CodigoBarras = CASE WHEN @actualizarCodigoBarras = 1 THEN @codigoBarras ELSE CodigoBarras END,
                    Descripcion = @descripcion,
                    StockMinimo = COALESCE(@stockMinimo, StockMinimo)
                WHERE CodigoProducto = @codigoOriginal
            `);

        if (resultado.rowsAffected[0] === 0) {
            return res.status(404).json({
                mensaje: "Producto no encontrado"
            });
        }

        res.json({
            mensaje: "Producto actualizado correctamente"
        });

    } catch (error) {
        console.error("Error al editar producto:", error);

        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({
                mensaje: "Ya existe un producto con ese código"
            });
        }

        return responderErrorInterno(res, "No se pudo actualizar el producto", error);
    }
}

async function cambiarEstadoProducto(req, res) {
    try {
        const { activo } = req.body;

        if (typeof activo !== "boolean") {
            return res.status(400).json({
                mensaje: "El estado del producto no es válido."
            });
        }

        const pool = await sql.connect(config);

        const resultado = await pool.request()
            .input("codigo", sql.VarChar(20), req.params.codigo)
            .input("activo", sql.Bit, activo ? 1 : 0)
            .query(`
                UPDATE Productos
                SET Activo = @activo
                WHERE CodigoProducto = @codigo
            `);

        if (resultado.rowsAffected[0] === 0) {
            return res.status(404).json({
                mensaje: "Producto no encontrado"
            });
        }

        res.json({
            mensaje: activo
                ? "Producto activado correctamente."
                : "Producto desactivado correctamente.",
            activo
        });

    } catch (error) {
        console.error("Error al cambiar estado del producto:", error);

        res.status(500).json({
            mensaje: "No se pudo cambiar el estado del producto."
        });
    }
}

async function actualizarStockMinimo(req, res) {
    try {
        const stockMinimo = Number(req.body.stockMinimo);

        if (!Number.isInteger(stockMinimo) || stockMinimo < 0) {
            return res.status(400).json({
                mensaje: "El stock mínimo debe ser un entero mayor o igual a cero."
            });
        }

        const pool = await sql.connect(config);

        const resultado = await pool.request()
            .input("codigo", sql.VarChar(20), req.params.codigo)
            .input("stockMinimo", sql.Int, stockMinimo)
            .query(`
                UPDATE Productos
                SET StockMinimo = @stockMinimo
                WHERE CodigoProducto = @codigo
            `);

        if (resultado.rowsAffected[0] === 0) {
            return res.status(404).json({
                mensaje: "Producto no encontrado"
            });
        }

        neurona.emitir("producto:stock_minimo_actualizado", {
            codigo: req.params.codigo,
            stockMinimo
        }, { origen: "productos.controller", idUsuario: req.usuario?.id });

        res.json({
            mensaje: "Stock mínimo actualizado correctamente.",
            stockMinimo
        });

    } catch (error) {
        console.error("Error al actualizar stock mínimo:", error);

        res.status(500).json({
            mensaje: "No se pudo actualizar el stock mínimo."
        });
    }
}

async function eliminarProducto(req, res) {

    try {
        const codigo = req.params.codigo;

        const pool = await sql.connect(config);

        const resultado = await pool.request()
            .input("codigo", sql.VarChar(20), codigo)
            .query(`
                DELETE FROM Productos
                WHERE CodigoProducto = @codigo
            `);

        if (resultado.rowsAffected[0] === 0) {
            return res.status(404).json({
                mensaje: "Producto no encontrado"
            });
        }

        res.json({
            mensaje: "Producto eliminado correctamente"
        });

    } catch (error) {
        return responderErrorInterno(res, "No se pudo eliminar el producto", error);
    }
}

module.exports = {
    listarProductos,
    crearProducto,
    actualizarProducto,
    cambiarEstadoProducto,
    actualizarStockMinimo,
    eliminarProducto
};
