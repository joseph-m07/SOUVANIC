"use strict";

const { sql, config, isSqlite, isPostgres } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");
const { neurona } = require("../core/neurona");
const { redondearMoneda, errorHttp, validarPagoManual } = require("../services/pagos.service");
const { resolverSucursalPeticion, esRolGlobal, esRolAdminCualquiera } = require("../utils/sucursal.util");
const { obtenerStockSucursal, ajustarStockSucursal, ajustarStockVarianteSucursal } = require("../utils/inventario-sucursal.util");

function cantidadValida(valor, maxDecimales = 3) {
    if (!Number.isFinite(valor) || valor <= 0) return false;
    const factor = 10 ** maxDecimales;
    return Math.abs(valor * factor - Math.round(valor * factor)) < 1e-6;
}

async function crearFactura(req, res) {

    const {
        idCliente,
        productos,
        pagos,
        descuentoGeneral,
        impuestoPorcentaje,
        claveIdempotencia
    } = req.body;

    if (
        typeof idCliente !== "string" ||
        idCliente.trim() === "" ||
        !Array.isArray(productos) ||
        productos.length === 0 ||
        productos.length > 100
    ) {
        return res.status(400).json({
            mensaje: "Seleccioná un cliente y agregá productos."
        });
    }

    const pagosEntrada = pagos === undefined || pagos === null
        ? []
        : pagos;

    if (!Array.isArray(pagosEntrada) || pagosEntrada.length > 10) {
        return res.status(400).json({
            mensaje: "Los pagos enviados no son válidos."
        });
    }

    const descuentoGeneralNumero = descuentoGeneral === undefined
        ? 0
        : Number(descuentoGeneral);

    const impuestoNumero = impuestoPorcentaje === undefined
        ? 0
        : Number(impuestoPorcentaje);

    if (
        !Number.isFinite(descuentoGeneralNumero) ||
        descuentoGeneralNumero < 0 ||
        !Number.isFinite(impuestoNumero) ||
        impuestoNumero < 0 ||
        impuestoNumero > 100
    ) {
        return res.status(400).json({
            mensaje: "Los descuentos o impuestos no son válidos."
        });
    }

    if (
        claveIdempotencia !== undefined &&
        (typeof claveIdempotencia !== "string" ||
            claveIdempotencia.length > 64)
    ) {
        return res.status(400).json({
            mensaje: "La clave de idempotencia no es válida."
        });
    }

    let idSucursal;
    try {
        idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: true });
    } catch (err) {
        return res.status(err.status || 403).json({ mensaje: err.message });
    }

    if (
        !esRolAdminCualquiera(req.usuario.rol) &&
        (descuentoGeneralNumero > 0 ||
            impuestoNumero > 0 ||
            productos.some(item => Number(item.descuentoPorcentaje) > 0))
    ) {
        return res.status(403).json({
            mensaje: "No tenés permisos para aplicar descuentos o impuestos."
        });
    }

    const clavesItems = new Set();
    const productosNormalizados = [];

    for (const producto of productos) {

        const descuentoProducto = producto && producto.descuentoPorcentaje !== undefined
            ? Number(producto.descuentoPorcentaje)
            : 0;
        const idVariante = producto && producto.idVariante !== undefined && producto.idVariante !== null && producto.idVariante !== ""
            ? Number(producto.idVariante)
            : null;

        if (
            !producto ||
            typeof producto.codigo !== "string" ||
            producto.codigo.trim() === "" ||
            !cantidadValida(producto.cantidad) ||
            !Number.isFinite(descuentoProducto) ||
            descuentoProducto < 0 ||
            descuentoProducto > 100 ||
            (idVariante !== null && (!Number.isInteger(idVariante) || idVariante <= 0))
        ) {
            return res.status(400).json({
                mensaje: "Los productos, cantidades o descuentos no son válidos."
            });
        }

        const claveItem = `${producto.codigo.trim()}::${idVariante || 0}`;
        if (clavesItems.has(claveItem)) {
            return res.status(400).json({
                mensaje: "No podés repetir el mismo producto/variante en dos líneas."
            });
        }

        clavesItems.add(claveItem);
        productosNormalizados.push({
            codigo: producto.codigo.trim(),
            idVariante,
            cantidad: producto.cantidad,
            descuentoPorcentaje: descuentoProducto
        });
    }

    let pagosNormalizados;

    try {
        pagosNormalizados = pagosEntrada.map(validarPagoManual);
    } catch (error) {
        return res.status(error.status || 400).json({
            mensaje: error.message
        });
    }

    const clave = typeof claveIdempotencia === "string"
        ? claveIdempotencia.trim()
        : null;

    let transaccion;

    try {
        const pool = await sql.connect(config);

        transaccion = new sql.Transaction(pool);
        await transaccion.begin(isSqlite ? undefined : sql.ISOLATION_LEVEL.SERIALIZABLE);

        // Reintento: devolver la factura ya registrada sin duplicar nada
        if (clave) {

            const existente = await new sql.Request(transaccion)
                .input("clave", sql.VarChar(64), clave)
                .query(`
                    SELECT
                        f.IdFactura,
                        f.Total,
                        f.Estado,
                        ISNULL((
                            SELECT SUM(p.Monto)
                            FROM Pagos p
                            WHERE p.IdFactura = f.IdFactura
                              AND p.Estado <> 'Anulado'
                        ), 0) AS Pagado
                    FROM Facturas f WITH (UPDLOCK, HOLDLOCK)
                    WHERE f.ClaveIdempotencia = @clave
                `);

            if (existente.recordset.length > 0) {

                const facturaExistente = existente.recordset[0];

                await transaccion.rollback();

                return res.status(200).json({
                    mensaje: "La factura ya estaba registrada.",
                    duplicado: true,
                    idFactura: facturaExistente.IdFactura,
                    total: Number(facturaExistente.Total),
                    estado: facturaExistente.Estado,
                    pagado: Number(facturaExistente.Pagado),
                    saldo: redondearMoneda(
                        Number(facturaExistente.Total) -
                        Number(facturaExistente.Pagado)
                    ),
                    vuelto: 0
                });
            }
        }

        const cliente = await new sql.Request(transaccion)
            .input("idCliente", sql.VarChar(29), idCliente.trim())
            .query(`
                SELECT IdCliente
                FROM Clientes WITH (UPDLOCK, HOLDLOCK)
                WHERE IdCliente = @idCliente
            `);

        if (cliente.recordset.length === 0) {
            throw errorHttp("El cliente seleccionado no existe.", 404);
        }

        let subtotalBruto = 0;
        let descuentoProductos = 0;
        const detalle = [];

        for (const producto of productosNormalizados) {

            const resultado = await new sql.Request(transaccion)
                .input("codigo", sql.VarChar(29), producto.codigo)
                .query(`
                    SELECT
                        Nombre,
                        Precio,
                        COALESCE(Costo, 0) AS Costo,
                        Stock,
                        Activo
                    FROM Productos WITH (UPDLOCK, HOLDLOCK)
                    WHERE CodigoProducto = @codigo
                `);

            if (resultado.recordset.length === 0) {
                throw errorHttp(
                    `El producto ${producto.codigo} no existe.`,
                    404
                );
            }

            const datos = resultado.recordset[0];

            if (!datos.Activo) {
                throw errorHttp(
                    `El producto ${datos.Nombre} está inactivo y no se puede vender.`
                );
            }

            const stockSuc = await obtenerStockSucursal(transaccion, producto.codigo, idSucursal);
            if (stockSuc < producto.cantidad) {
                throw errorHttp(
                    `Stock insuficiente de ${datos.Nombre} en esta sucursal. ` +
                    `Disponible: ${stockSuc}. Solicitado: ${producto.cantidad}.`
                );
            }

            if (producto.idVariante) {
                const resVar = await new sql.Request(transaccion)
                    .input("idVar", sql.Int, producto.idVariante)
                    .input("codigo", sql.VarChar(29), producto.codigo)
                    .input("idSuc", sql.Int, idSucursal)
                    .query(`
                        SELECT pv.IdVariante, pv.Talla, pv.Color, COALESCE(ivs.Stock, 0) AS Stock
                        FROM ProductoVariantes pv
                        LEFT JOIN InventarioVarianteSucursal ivs
                            ON pv.IdVariante = ivs.IdVariante AND ivs.IdSucursal = @idSuc
                        WHERE pv.IdVariante = @idVar AND pv.CodigoProducto = @codigo
                    `);
                if (resVar.recordset.length === 0) {
                    throw errorHttp(`La variante seleccionada no pertenece a ${datos.Nombre}.`, 400);
                }
                const varRow = resVar.recordset[0];
                if (Number(varRow.Stock) < producto.cantidad) {
                    throw errorHttp(
                        `Stock insuficiente de ${datos.Nombre} (${[varRow.Talla, varRow.Color].filter(Boolean).join(" / ")}) en esta sucursal. Disponible: ${varRow.Stock}.`
                    );
                }
            }

            const precio = Number(datos.Precio);
            const subtotalLinea = redondearMoneda(precio * producto.cantidad);
            const descuentoLinea = redondearMoneda(
                subtotalLinea * (producto.descuentoPorcentaje / 100)
            );

            subtotalBruto = redondearMoneda(subtotalBruto + subtotalLinea);
            descuentoProductos = redondearMoneda(
                descuentoProductos + descuentoLinea
            );

            detalle.push({
                codigo: producto.codigo,
                idVariante: producto.idVariante || null,
                nombre: datos.Nombre,
                cantidad: producto.cantidad,
                precio,
                costoUnitario: Number(datos.Costo || 0),
                subtotal: subtotalLinea,
                descuento: descuentoLinea
            });
        }

        const descuentoGeneralAplicado = redondearMoneda(
            descuentoGeneralNumero
        );

        if (
            descuentoGeneralAplicado >
            redondearMoneda(subtotalBruto - descuentoProductos)
        ) {
            throw errorHttp("El descuento general supera el subtotal.");
        }

        const descuentoTotal = redondearMoneda(
            descuentoProductos + descuentoGeneralAplicado
        );

        const baseImpuesto = redondearMoneda(
            subtotalBruto - descuentoTotal
        );

        const impuesto = redondearMoneda(
            baseImpuesto * (impuestoNumero / 100)
        );

        const total = redondearMoneda(baseImpuesto + impuesto);

        if (total <= 0) {
            throw errorHttp("El total de la factura debe ser mayor que cero.");
        }

        const totalPagado = redondearMoneda(
            pagosNormalizados.reduce((suma, pago) => suma + pago.monto, 0)
        );

        if (totalPagado > total) {
            throw errorHttp(
                `El total de pagos (C$ ${totalPagado.toFixed(2)}) ` +
                `supera el total de la factura (C$ ${total.toFixed(2)}).`
            );
        }

        // Referencias repetidas de tarjeta o transferencia
        for (const pago of pagosNormalizados) {

            if (!pago.referencia) continue;

            const repetida = await new sql.Request(transaccion)
                .input("metodo", sql.VarChar(20), pago.metodo)
                .input("banco", sql.VarChar(40), pago.banco)
                .input("referencia", sql.VarChar(60), pago.referencia)
                .query(`
                    SELECT TOP 1 IdPago
                    FROM Pagos WITH (UPDLOCK, HOLDLOCK)
                    WHERE Metodo = @metodo
                      AND ISNULL(Banco, '') = ISNULL(@banco, '')
                      AND Referencia = @referencia
                      AND Estado <> 'Anulado'
                `);

            if (repetida.recordset.length > 0) {
                throw errorHttp(
                    `La referencia ${pago.referencia} ya fue registrada en otro pago.`,
                    409
                );
            }
        }

        const vueltoTotal = redondearMoneda(
            pagosNormalizados.reduce(
                (suma, pago) => suma + (pago.vuelto || 0),
                0
            )
        );

        const estado = pagosNormalizados.length === 0
            ? "Registrada"
            : totalPagado >= redondearMoneda(total - 0.009)
                ? "Pagada"
                : "Pendiente";

        const factura = await new sql.Request(transaccion)
            .input("idCliente", sql.VarChar(29), idCliente.trim())
            .input("idSucursal", sql.Int, idSucursal)
            .input("subtotal", sql.Decimal(12, 2), subtotalBruto)
            .input("descuento", sql.Decimal(12, 2), descuentoTotal)
            .input("impuesto", sql.Decimal(12, 2), impuesto)
            .input("total", sql.Decimal(12, 2), total)
            .input("estado", sql.VarChar(16), estado)
            .input("idUsuario", sql.Int, req.usuario.id)
            .input("clave", sql.VarChar(64), clave || null)
            .query(isSqlite ? `
                INSERT INTO Facturas
                    (IdCliente, IdSucursal, Subtotal, Descuento, Impuesto, Total,
                     Estado, IdUsuario, ClaveIdempotencia)
                VALUES
                    (@idCliente, @idSucursal, @subtotal, @descuento, @impuesto, @total,
                     @estado, @idUsuario, @clave)
                RETURNING IdFactura
            ` : `
                INSERT INTO Facturas
                    (IdCliente, IdSucursal, Subtotal, Descuento, Impuesto, Total,
                     Estado, IdUsuario, ClaveIdempotencia)
                OUTPUT INSERTED.IdFactura
                VALUES
                    (@idCliente, @idSucursal, @subtotal, @descuento, @impuesto, @total,
                     @estado, @idUsuario, @clave)
            `);

        const idFactura = factura.recordset[0].IdFactura;

        for (const item of detalle) {

            await new sql.Request(transaccion)
                .input("idFactura", sql.Int, idFactura)
                .input("codigo", sql.VarChar(29), item.codigo)
                .input("cantidad", sql.Decimal(12, 3), item.cantidad)
                .input("precio", sql.Decimal(10, 2), item.precio)
                .input("descuento", sql.Decimal(12, 2), item.descuento)
                .input("idVariante", sql.Int, item.idVariante)
                .input("costoUnitario", sql.Decimal(12, 2), item.costoUnitario)
                .query(`
                    INSERT INTO DetalleFactura
                        (IdFactura, CodigoProducto, Cantidad,
                         PrecioUnitario, DescuentoAplicado, IdVariante, CostoUnitario)
                    VALUES
                        (@idFactura, @codigo, @cantidad,
                         @precio, @descuento, @idVariante, @costoUnitario)
                `);
        }

        // Descontar stock de la sucursal y dejar el movimiento vinculado a la factura
        for (const item of detalle) {
            const { stockAnterior, stockNuevo } = await ajustarStockSucursal(transaccion, {
                codigoProducto: item.codigo,
                idSucursal,
                delta: -item.cantidad
            });

            if (item.idVariante) {
                await ajustarStockVarianteSucursal(transaccion, {
                    codigoProducto: item.codigo,
                    idVariante: item.idVariante,
                    idSucursal,
                    delta: -item.cantidad
                });
            }

            await new sql.Request(transaccion)
                .input("codigo", sql.VarChar(29), item.codigo)
                .input("tipo", sql.VarChar(20), "Salida")
                .input("cantidad", sql.Decimal(12, 3), item.cantidad)
                .input("anterior", sql.Decimal(12, 3), stockAnterior)
                .input("nuevo", sql.Decimal(12, 3), stockNuevo)
                .input("motivo", sql.VarChar(255), `Venta factura N° ${idFactura}`)
                .input("usuario", sql.Int, req.usuario.id)
                .input("factura", sql.Int, idFactura)
                .input("idVariante", sql.Int, item.idVariante)
                .input("idSucursal", sql.Int, idSucursal)
                .query(`
                    INSERT INTO MovimientosInventario
                        (CodigoProducto, TipoMovimiento, Cantidad,
                         StockAnterior, StockNuevo, Motivo,
                         IdUsuario, IdFactura, IdVariante, IdSucursal)
                    VALUES
                        (@codigo, @tipo, @cantidad,
                         @anterior, @nuevo, @motivo,
                         @usuario, @factura, @idVariante, @idSucursal)
                `);
        }

        for (const pago of pagosNormalizados) {

            await new sql.Request(transaccion)
                .input("idFactura", sql.Int, idFactura)
                .input("metodo", sql.VarChar(20), pago.metodo)
                .input("monto", sql.Decimal(12, 2), pago.monto)
                .input("montoRecibido", sql.Decimal(12, 2), pago.montoRecibido)
                .input("vuelto", sql.Decimal(12, 2), pago.vuelto)
                .input("banco", sql.VarChar(40), pago.banco)
                .input("bancoDestino", sql.VarChar(60), pago.bancoDestino)
                .input("cuentaDestino", sql.VarChar(60), pago.cuentaDestino)
                .input("referencia", sql.VarChar(60), pago.referencia)
                .input("observaciones", sql.NVarChar(255), pago.observaciones)
                .input("usuario", sql.Int, req.usuario.id)
                .query(`
                    INSERT INTO Pagos
                        (IdFactura, Metodo, Monto, MontoRecibido, Vuelto,
                         Banco, BancoDestino, CuentaDestino, Referencia,
                         Observaciones, Estado, IdUsuario)
                    VALUES
                        (@idFactura, @metodo, @monto, @montoRecibido, @vuelto,
                         @banco, @bancoDestino, @cuentaDestino, @referencia,
                         @observaciones, 'Registrado', @usuario)
                `);
        }

        await transaccion.commit();

        const efectivoAplicado = redondearMoneda(
            pagosNormalizados
                .filter(p => p.metodo === "Efectivo")
                .reduce((acc, p) => acc + p.monto, 0)
        );

        neurona.emitir("factura:emitida", {
            idFactura,
            idSucursal,
            total,
            estado,
            efectivoAplicado,
            productos: Array.isArray(productos) ? productos.map(p => p.codigo) : []
        }, { origen: "facturas.controller", idUsuario: req.usuario?.id });

        res.status(201).json({
            mensaje: "Factura guardada correctamente",
            idFactura,
            idSucursal,
            subtotal: subtotalBruto,
            descuento: descuentoTotal,
            impuesto,
            total,
            estado,
            pagado: totalPagado,
            saldo: redondearMoneda(total - totalPagado),
            vuelto: vueltoTotal
        });

    } catch (error) {

        if (transaccion) {
            try {
                await transaccion.rollback();
            } catch (rollbackError) {
                console.error("Error al revertir:", rollbackError);
            }
        }

        console.error("Error al guardar factura:", error);

        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({
                mensaje: "Se detectó un registro duplicado. " +
                    "Revisá el historial antes de volver a intentar."
            });
        }

        res.status(error.status || 400).json({
            mensaje: error.message
        });
    }
}

async function listarFacturas(req, res) {

    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);
        const reqSql = pool.request();
        let filtroSuc = "";
        if (idSucursal) {
            reqSql.input("idSuc", sql.Int, idSucursal);
            filtroSuc = "WHERE f.IdSucursal = @idSuc";
        }

        const resultado = await reqSql.query(`
            SELECT
                f.IdFactura,
                f.IdSucursal,
                COALESCE(s.Nombre, 'Sin asignar (Histórico)') AS SucursalNombre,
                f.Fecha,
                c.Nombre AS Cliente,
                f.Subtotal,
                f.Descuento,
                f.Impuesto,
                f.Total,
                f.Estado,
                f.FechaAnulacion,
                f.MotivoAnulacion,
                u.Nombre AS Responsable,
                ISNULL((
                    SELECT SUM(p.Monto)
                    FROM Pagos p
                    WHERE p.IdFactura = f.IdFactura
                      AND p.Estado <> 'Anulado'
                ), 0) AS Pagado,
                ${isSqlite ? `
                COALESCE((
                    SELECT GROUP_CONCAT(DISTINCT p.Metodo)
                    FROM Pagos p
                    WHERE p.IdFactura = f.IdFactura
                      AND p.Estado <> 'Anulado'
                ), '') AS MetodosPago` : isPostgres ? `
                COALESCE((
                    SELECT STRING_AGG(DISTINCT p.Metodo, ',')
                    FROM Pagos p
                    WHERE p.IdFactura = f.IdFactura
                      AND p.Estado <> 'Anulado'
                ), '') AS MetodosPago` : `
                ISNULL(STUFF((
                    SELECT DISTINCT ', ' + p.Metodo
                    FROM Pagos p
                    WHERE p.IdFactura = f.IdFactura
                      AND p.Estado <> 'Anulado'
                    FOR XML PATH('')
                ), 1, 2, ''), '') AS MetodosPago`}
            FROM Facturas f
            INNER JOIN Clientes c
                ON f.IdCliente = c.IdCliente
            LEFT JOIN Sucursales s
                ON f.IdSucursal = s.IdSucursal
            LEFT JOIN Usuarios u
                ON f.IdUsuario = u.IdUsuario
            ${filtroSuc}
            ORDER BY f.IdFactura DESC
        `);

        res.json(resultado.recordset);

    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        console.error("Error al consultar facturas:", error);

        res.status(500).json({
            mensaje: "No se pudieron obtener las facturas"
        });
    }
}

async function obtenerDetalleFactura(req, res) {

    try {
        const idFactura = Number(req.params.id);

        // Validar el número de factura
        if (!Number.isInteger(idFactura) || idFactura <= 0) {
            return res.status(400).json({
                mensaje: "Número de factura no válido."
            });
        }

        const pool = await sql.connect(config);

        const resultado = await pool.request()
            .input("idFactura", sql.Int, idFactura)
            .query(`
                SELECT
                    d.IdFactura,
                    d.CodigoProducto,
                    d.IdVariante,
                    pv.Talla,
                    pv.Color,
                    pv.SKU,
                    p.Nombre AS Producto,
                    d.Cantidad,
                    d.PrecioUnitario,
                    ISNULL(d.DescuentoAplicado, 0) AS DescuentoAplicado,
                    ISNULL(
                        d.Subtotal,
                        d.Cantidad * d.PrecioUnitario
                    ) AS Subtotal
                FROM DetalleFactura d
                INNER JOIN Productos p
                    ON d.CodigoProducto = p.CodigoProducto
                LEFT JOIN ProductoVariantes pv
                    ON d.IdVariante = pv.IdVariante
                WHERE d.IdFactura = @idFactura
                ORDER BY ${isSqlite ? "d.IdDetalle" : "d.IdDeatlle"} ASC
            `);

        res.json(resultado.recordset);

    } catch (error) {

        console.error("Error al consultar detalle:", error);

        res.status(500).json({
            mensaje: "No se pudo consultar el detalle de la factura."
        });
    }
}

async function obtenerFacturaCompleta(req, res) {

    try {
        const idFactura = Number(req.params.id);

        if (!Number.isInteger(idFactura) || idFactura <= 0) {
            return res.status(400).json({
                mensaje: "Número de factura no válido."
            });
        }

        const pool = await sql.connect(config);

        const cabecera = await pool.request()
            .input("idFactura", sql.Int, idFactura)
            .query(`
                SELECT
                    f.IdFactura,
                    f.Fecha,
                    f.IdCliente,
                    c.Nombre AS Cliente,
                    c.Telefono,
                    c.Correo,
                    c.Direccion,
                    f.Subtotal,
                    f.Descuento,
                    f.Impuesto,
                    f.Total,
                    f.Estado,
                    f.FechaAnulacion,
                    f.MotivoAnulacion,
                    f.IdUsuario,
                    u.Nombre AS Responsable,
                    ua.Nombre AS UsuarioAnulacion
                FROM Facturas f
                INNER JOIN Clientes c
                    ON f.IdCliente = c.IdCliente
                LEFT JOIN Usuarios u
                    ON f.IdUsuario = u.IdUsuario
                LEFT JOIN Usuarios ua
                    ON f.IdUsuarioAnulacion = ua.IdUsuario
                WHERE f.IdFactura = @idFactura
            `);

        if (cabecera.recordset.length === 0) {
            return res.status(404).json({
                mensaje: "La factura no existe."
            });
        }

        const detalle = await pool.request()
            .input("idFactura", sql.Int, idFactura)
            .query(`
                SELECT
                    d.CodigoProducto,
                    d.IdVariante,
                    pv.Talla,
                    pv.Color,
                    pv.SKU,
                    p.Nombre AS Producto,
                    d.Cantidad,
                    d.PrecioUnitario,
                    ISNULL(d.DescuentoAplicado, 0) AS DescuentoAplicado,
                    ISNULL(
                        d.Subtotal,
                        d.Cantidad * d.PrecioUnitario
                    ) AS Subtotal
                FROM DetalleFactura d
                INNER JOIN Productos p
                    ON d.CodigoProducto = p.CodigoProducto
                LEFT JOIN ProductoVariantes pv
                    ON d.IdVariante = pv.IdVariante
                WHERE d.IdFactura = @idFactura
                ORDER BY ${isSqlite ? "d.IdDetalle" : "d.IdDeatlle"} ASC
            `);

        const pagos = await pool.request()
            .input("idFactura", sql.Int, idFactura)
            .query(`
                SELECT
                    p.IdPago,
                    p.Metodo,
                    p.Monto,
                    p.MontoRecibido,
                    p.Vuelto,
                    p.Banco,
                    p.BancoDestino,
                    p.CuentaDestino,
                    p.Referencia,
                    p.Observaciones,
                    p.Estado,
                    p.Fecha,
                    u.Nombre AS Responsable
                FROM Pagos p
                LEFT JOIN Usuarios u
                    ON p.IdUsuario = u.IdUsuario
                WHERE p.IdFactura = @idFactura
                ORDER BY p.IdPago ASC
            `);

        res.json({
            factura: cabecera.recordset[0],
            detalle: detalle.recordset,
            pagos: pagos.recordset
        });

    } catch (error) {

        console.error("Error al consultar factura completa:", error);

        res.status(500).json({
            mensaje: "No se pudo consultar la factura."
        });
    }
}

async function anularFactura(req, res) {

    const idFactura = Number(req.params.id);
    const motivo = typeof req.body.motivo === "string"
        ? req.body.motivo.trim()
        : "";

    if (!Number.isInteger(idFactura) || idFactura <= 0) {
        return res.status(400).json({
            mensaje: "Número de factura no válido."
        });
    }

    if (!motivo || motivo.length > 255) {
        return res.status(400).json({
            mensaje: "El motivo de anulación es obligatorio."
        });
    }

    let transaccion;

    try {
        const pool = await sql.connect(config);

        transaccion = new sql.Transaction(pool);
        await transaccion.begin(isSqlite ? undefined : sql.ISOLATION_LEVEL.SERIALIZABLE);

        const factura = await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .query(`
                SELECT
                    IdFactura,
                    IdSucursal,
                    Estado,
                    Total
                FROM Facturas WITH (UPDLOCK, HOLDLOCK)
                WHERE IdFactura = @idFactura
            `);

        if (factura.recordset.length === 0) {
            throw errorHttp("La factura no existe.", 404);
        }

        const idSucFactura = factura.recordset[0].IdSucursal ? Number(factura.recordset[0].IdSucursal) : null;
        if (!esRolGlobal(req.usuario.rol) && idSucFactura !== Number(req.usuario.idSucursal)) {
            throw errorHttp("No tenés permisos para anular facturas de otra sucursal.", 403);
        }

        if (factura.recordset[0].Estado === "Anulada") {
            throw errorHttp("La factura ya fue anulada.", 409);
        }

        const detalle = await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .query(`
                SELECT
                    d.CodigoProducto,
                    d.IdVariante,
                    p.Nombre,
                    d.Cantidad
                FROM DetalleFactura d
                INNER JOIN Productos p
                    ON d.CodigoProducto = p.CodigoProducto
                WHERE d.IdFactura = @idFactura
            `);

        for (const item of detalle.recordset) {
            let stockAnterior = 0;
            let stockNuevo = 0;
            if (idSucFactura) {
                const resAdj = await ajustarStockSucursal(transaccion, {
                    codigoProducto: item.CodigoProducto,
                    idSucursal: idSucFactura,
                    delta: Number(item.Cantidad)
                });
                stockAnterior = resAdj.stockAnterior;
                stockNuevo = resAdj.stockNuevo;
                if (item.IdVariante) {
                    await ajustarStockVarianteSucursal(transaccion, {
                        codigoProducto: item.CodigoProducto,
                        idVariante: item.IdVariante,
                        idSucursal: idSucFactura,
                        delta: Number(item.Cantidad)
                    });
                }
            } else {
                const stock = await new sql.Request(transaccion)
                    .input("codigo", sql.VarChar(29), item.CodigoProducto)
                    .input("cantidad", sql.Decimal(12, 3), item.Cantidad)
                    .query((isSqlite || isPostgres) ? `
                        UPDATE Productos SET Stock = Stock + @cantidad WHERE CodigoProducto = @codigo
                        RETURNING (Stock - @cantidad) AS StockAnterior, Stock AS StockNuevo
                    ` : `
                        UPDATE Productos SET Stock = Stock + @cantidad
                        OUTPUT deleted.Stock AS StockAnterior, inserted.Stock AS StockNuevo
                        WHERE CodigoProducto = @codigo
                    `);
                stockAnterior = Number(stock.recordset[0]?.StockAnterior || 0);
                stockNuevo = Number(stock.recordset[0]?.StockNuevo || 0);
            }

            await new sql.Request(transaccion)
                .input("codigo", sql.VarChar(29), item.CodigoProducto)
                .input("tipo", sql.VarChar(20), "Entrada")
                .input("cantidad", sql.Decimal(12, 3), item.Cantidad)
                .input("anterior", sql.Decimal(12, 3), stockAnterior)
                .input("nuevo", sql.Decimal(12, 3), stockNuevo)
                .input("motivo", sql.VarChar(255), `Anulación factura N° ${idFactura}`)
                .input("observaciones", sql.NVarChar(255), motivo)
                .input("usuario", sql.Int, req.usuario.id)
                .input("factura", sql.Int, idFactura)
                .input("idVariante", sql.Int, item.IdVariante || null)
                .input("idSuc", sql.Int, idSucFactura)
                .query(`
                    INSERT INTO MovimientosInventario
                        (CodigoProducto, TipoMovimiento, Cantidad,
                         StockAnterior, StockNuevo, Motivo,
                         Observaciones, IdUsuario, IdFactura, IdVariante, IdSucursal)
                    VALUES
                        (@codigo, @tipo, @cantidad,
                         @anterior, @nuevo, @motivo,
                         @observaciones, @usuario, @factura, @idVariante, @idSuc)
                `);
        }

        const resEfectivoAnulado = await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .query(`
                SELECT COALESCE(SUM(Monto), 0) AS TotalEfectivo
                FROM dbo.Pagos
                WHERE IdFactura = @idFactura
                  AND Metodo = 'Efectivo'
                  AND Estado IN ('Registrado', 'Verificado')
            `);
        const totalEfectivoAnulado = redondearMoneda(resEfectivoAnulado.recordset[0]?.TotalEfectivo || 0);

        await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .query(`
                UPDATE Pagos
                SET Estado = CASE
                    WHEN Metodo = 'Efectivo' THEN 'Anulado'
                    ELSE 'Reversión pendiente'
                END
                WHERE IdFactura = @idFactura
                  AND Estado IN ('Registrado', 'Verificado')
            `);

        if (totalEfectivoAnulado > 0) {
            const resTurnoAbierto = idSucFactura ? await new sql.Request(transaccion)
                .input("idSuc", sql.Int, idSucFactura)
                .query(`
                    SELECT TOP 1 IdTurno FROM dbo.TurnosCaja
                    WHERE Estado = 'Abierto' AND IdSucursal = @idSuc
                    ORDER BY IdTurno DESC
                `) : { recordset: [] };
            if (resTurnoAbierto.recordset.length > 0) {
                await new sql.Request(transaccion)
                    .input("idTurno", sql.Int, resTurnoAbierto.recordset[0].IdTurno)
                    .input("concepto", sql.NVarChar(150), `Anulación Factura #${idFactura}`.slice(0, 150))
                    .input("monto", sql.Decimal(12, 2), totalEfectivoAnulado)
                    .input("idFactura", sql.Int, idFactura)
                    .input("idUsuario", sql.Int, req.usuario.id)
                    .input("obs", sql.NVarChar(255), motivo)
                    .query(`
                        INSERT INTO dbo.MovimientosCaja (IdTurno, Tipo, Concepto, Monto, Metodo, IdFactura, IdUsuario, Observaciones)
                        VALUES (@idTurno, 'Egreso', @concepto, @monto, 'Efectivo', @idFactura, @idUsuario, @obs)
                    `);
            }
        }

        await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .input("fechaAct", sql.DateTime2, new Date())
            .query(`
                UPDATE dbo.Envios
                SET Estado = 'Cancelado',
                    FechaActualizacion = @fechaAct
                WHERE IdFactura = @idFactura
                  AND Estado NOT IN ('Entregado', 'Cancelado')
            `);

        await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .input("usuario", sql.Int, req.usuario.id)
            .input("motivo", sql.NVarChar(255), motivo)
            .query(`
                UPDATE Facturas
                SET Estado = 'Anulada',
                    FechaAnulacion = SYSDATETIME(),
                    IdUsuarioAnulacion = @usuario,
                    MotivoAnulacion = @motivo
                WHERE IdFactura = @idFactura
            `);

        await transaccion.commit();

        neurona.emitir("factura:anulada", {
            idFactura,
            motivo
        }, { origen: "facturas.controller", idUsuario: req.usuario?.id });

        res.json({
            mensaje: `Factura N.° ${idFactura} anulada. El stock fue restaurado y los pagos quedaron marcados para revisión.`,
            idFactura
        });

    } catch (error) {

        if (transaccion) {
            try {
                await transaccion.rollback();
            } catch (rollbackError) {
                console.error("Error al revertir anulación:", rollbackError);
            }
        }

        console.error("Error al anular factura:", error);

        res.status(error.status || 500).json({
            mensaje: error.status
                ? error.message
                : "No se pudo anular la factura."
        });
    }
}

async function actualizarFactura(req, res) {
    const idFactura = Number(req.params.id);
    if (!Number.isInteger(idFactura) || idFactura <= 0) {
        return res.status(400).json({ mensaje: "Número de factura no válido." });
    }

    const {
        idCliente,
        productos,
        pagos,
        descuentoGeneral,
        impuestoPorcentaje
    } = req.body;

    if (
        typeof idCliente !== "string" ||
        idCliente.trim() === "" ||
        !Array.isArray(productos) ||
        productos.length === 0 ||
        productos.length > 100
    ) {
        return res.status(400).json({
            mensaje: "Seleccioná un cliente y agregá productos."
        });
    }

    const pagosEntrada = pagos === undefined || pagos === null ? [] : pagos;
    if (!Array.isArray(pagosEntrada) || pagosEntrada.length > 10) {
        return res.status(400).json({ mensaje: "Los pagos enviados no son válidos." });
    }

    const descuentoGeneralNumero = descuentoGeneral === undefined ? 0 : Number(descuentoGeneral);
    const impuestoNumero = impuestoPorcentaje === undefined ? 0 : Number(impuestoPorcentaje);

    if (
        !Number.isFinite(descuentoGeneralNumero) ||
        descuentoGeneralNumero < 0 ||
        !Number.isFinite(impuestoNumero) ||
        impuestoNumero < 0 ||
        impuestoNumero > 100
    ) {
        return res.status(400).json({ mensaje: "Los descuentos o impuestos no son válidos." });
    }

    const codigos = new Set();
    const productosNormalizados = [];
    for (const producto of productos) {
        const descuentoProducto = producto && producto.descuentoPorcentaje !== undefined
            ? Number(producto.descuentoPorcentaje)
            : 0;

        if (
            !producto ||
            typeof producto.codigo !== "string" ||
            producto.codigo.trim() === "" ||
            !cantidadValida(producto.cantidad) ||
            !Number.isFinite(descuentoProducto) ||
            descuentoProducto < 0 ||
            descuentoProducto > 100 ||
            codigos.has(producto.codigo)
        ) {
            return res.status(400).json({
                mensaje: "Los productos, cantidades o descuentos no son válidos."
            });
        }

        codigos.add(producto.codigo.trim());
        productosNormalizados.push({
            codigo: producto.codigo.trim(),
            cantidad: producto.cantidad,
            descuentoPorcentaje: descuentoProducto
        });
    }

    let pagosNormalizados;
    try {
        pagosNormalizados = pagosEntrada.map((pago, indice) => validarPagoManual(pago, indice));
    } catch (errorValidacion) {
        return res.status(errorValidacion.status || 400).json({ mensaje: errorValidacion.message });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin();

        const facturaExistente = await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .query("SELECT IdFactura, Estado FROM Facturas WHERE IdFactura = @idFactura");

        if (facturaExistente.recordset.length === 0) {
            throw errorHttp("La factura no existe.", 404);
        }

        if (facturaExistente.recordset[0].Estado === "Anulada") {
            throw errorHttp("No se puede editar una factura anulada.", 409);
        }

        const clienteRes = await new sql.Request(transaccion)
            .input("idCliente", sql.VarChar(29), idCliente.trim())
            .query("SELECT IdCliente FROM Clientes WHERE IdCliente = @idCliente");

        if (clienteRes.recordset.length === 0) {
            throw errorHttp("El cliente seleccionado no existe.", 404);
        }

        // 1. Restaurar stock del detalle anterior
        const detalleAnterior = await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .query("SELECT CodigoProducto, Cantidad FROM DetalleFactura WHERE IdFactura = @idFactura");

        for (const itemAnt of detalleAnterior.recordset) {
            const rest = await new sql.Request(transaccion)
                .input("codigo", sql.VarChar(29), itemAnt.CodigoProducto)
                .input("cantidad", sql.Int, itemAnt.Cantidad)
                .query((isSqlite || isPostgres) ? `
                    UPDATE Productos
                    SET Stock = Stock + @cantidad
                    WHERE CodigoProducto = @codigo
                    RETURNING (Stock - @cantidad) AS StockAnterior, Stock AS StockNuevo
                ` : `
                    UPDATE Productos
                    SET Stock = Stock + @cantidad
                    OUTPUT deleted.Stock AS StockAnterior, inserted.Stock AS StockNuevo
                    WHERE CodigoProducto = @codigo
                `);

            if (rest.recordset.length > 0) {
                await new sql.Request(transaccion)
                    .input("codigo", sql.VarChar(29), itemAnt.CodigoProducto)
                    .input("tipo", sql.VarChar(20), "Entrada")
                    .input("cantidad", sql.Int, itemAnt.Cantidad)
                    .input("anterior", sql.Int, rest.recordset[0].StockAnterior)
                    .input("nuevo", sql.Int, rest.recordset[0].StockNuevo)
                    .input("motivo", sql.VarChar(255), `Edición factura N° ${idFactura}`)
                    .input("usuario", sql.Int, req.usuario.id)
                    .input("factura", sql.Int, idFactura)
                    .query(`
                        INSERT INTO MovimientosInventario
                            (CodigoProducto, TipoMovimiento, Cantidad, StockAnterior, StockNuevo, Motivo, IdUsuario, IdFactura)
                        VALUES
                            (@codigo, @tipo, @cantidad, @anterior, @nuevo, @motivo, @usuario, @factura)
                    `);
            }
        }

        // 2. Limpiar detalle y pagos anteriores
        await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .query("DELETE FROM DetalleFactura WHERE IdFactura = @idFactura");

        await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .query("DELETE FROM Pagos WHERE IdFactura = @idFactura");

        // 3. Validar nuevos productos y calcular totales
        let subtotalBruto = 0;
        let descuentoProductos = 0;
        const detalleNuevo = [];

        for (const item of productosNormalizados) {
            const prodRes = await new sql.Request(transaccion)
                .input("codigo", sql.VarChar(29), item.codigo)
                .query("SELECT CodigoProducto, Nombre, Precio, Stock, Activo FROM Productos WHERE CodigoProducto = @codigo");

            if (prodRes.recordset.length === 0) {
                throw errorHttp(`El producto ${item.codigo} no existe.`, 404);
            }

            const prod = prodRes.recordset[0];
            if (!prod.Activo) {
                throw errorHttp(`El producto ${prod.Nombre} está desactivado.`, 409);
            }
            if (Number(prod.Stock) < item.cantidad) {
                throw errorHttp(`Stock insuficiente para ${prod.Nombre}. Disponible: ${prod.Stock}.`, 409);
            }

            const precio = redondearMoneda(prod.Precio);
            const lineaBruto = redondearMoneda(precio * item.cantidad);
            const descuentoLinea = redondearMoneda(lineaBruto * (item.descuentoPorcentaje / 100));

            subtotalBruto = redondearMoneda(subtotalBruto + lineaBruto);
            descuentoProductos = redondearMoneda(descuentoProductos + descuentoLinea);

            detalleNuevo.push({
                codigo: prod.CodigoProducto,
                nombre: prod.Nombre,
                cantidad: item.cantidad,
                precio,
                descuento: descuentoLinea
            });
        }

        const descuentoGeneral = redondearMoneda(descuentoGeneralNumero);
        const subtotalConDescuentoProductos = redondearMoneda(subtotalBruto - descuentoProductos);
        if (descuentoGeneral > subtotalConDescuentoProductos) {
            throw errorHttp("El descuento general supera el subtotal disponible.");
        }

        const baseImponible = redondearMoneda(subtotalConDescuentoProductos - descuentoGeneral);
        const descuentoTotal = redondearMoneda(descuentoProductos + descuentoGeneral);
        const impuesto = redondearMoneda(baseImponible * (impuestoNumero / 100));
        const total = redondearMoneda(baseImponible + impuesto);

        if (total <= 0) {
            throw errorHttp("El total de la factura debe ser mayor que cero.");
        }

        const totalPagado = redondearMoneda(pagosNormalizados.reduce((acc, p) => acc + p.monto, 0));
        if (totalPagado > redondearMoneda(total + 0.01)) {
            throw errorHttp("La suma de los pagos supera el total de la factura.");
        }

        const vueltoTotal = redondearMoneda(pagosNormalizados.reduce((acc, p) => acc + Number(p.vuelto || 0), 0));
        const saldo = redondearMoneda(total - totalPagado);
        const estado = pagosNormalizados.length === 0 ? "Registrada" : saldo <= 0.01 ? "Pagada" : "Pendiente";

        // 4. Actualizar Factura, insertar nuevo Detalle, descontar stock e insertar Pagos
        await new sql.Request(transaccion)
            .input("idFactura", sql.Int, idFactura)
            .input("idCliente", sql.VarChar(29), idCliente.trim())
            .input("subtotal", sql.Decimal(12, 2), subtotalBruto)
            .input("descuento", sql.Decimal(12, 2), descuentoTotal)
            .input("impuesto", sql.Decimal(12, 2), impuesto)
            .input("total", sql.Decimal(12, 2), total)
            .input("estado", sql.VarChar(16), estado)
            .query(`
                UPDATE Facturas
                SET IdCliente = @idCliente,
                    Subtotal = @subtotal,
                    Descuento = @descuento,
                    Impuesto = @impuesto,
                    Total = @total,
                    Estado = @estado
                WHERE IdFactura = @idFactura
            `);

        for (const item of detalleNuevo) {
            await new sql.Request(transaccion)
                .input("idFactura", sql.Int, idFactura)
                .input("codigo", sql.VarChar(29), item.codigo)
                .input("cantidad", sql.Decimal(12, 3), item.cantidad)
                .input("precio", sql.Decimal(10, 2), item.precio)
                .input("descuento", sql.Decimal(12, 2), item.descuento)
                .query(`
                    INSERT INTO DetalleFactura (IdFactura, CodigoProducto, Cantidad, PrecioUnitario, DescuentoAplicado)
                    VALUES (@idFactura, @codigo, @cantidad, @precio, @descuento)
                `);

            const stock = await new sql.Request(transaccion)
                .input("codigo", sql.VarChar(29), item.codigo)
                .input("cantidad", sql.Decimal(12, 3), item.cantidad)
                .query((isSqlite || isPostgres) ? `
                    UPDATE Productos
                    SET Stock = Stock - @cantidad
                    WHERE CodigoProducto = @codigo AND Activo = 1 AND Stock >= @cantidad
                    RETURNING (Stock + @cantidad) AS StockAnterior, Stock AS StockNuevo
                ` : `
                    UPDATE Productos
                    SET Stock = Stock - @cantidad
                    OUTPUT deleted.Stock AS StockAnterior, inserted.Stock AS StockNuevo
                    WHERE CodigoProducto = @codigo AND Activo = 1 AND Stock >= @cantidad
                `);

            if (stock.recordset.length === 0) {
                throw errorHttp(`Stock insuficiente de ${item.nombre}.`, 409);
            }

            await new sql.Request(transaccion)
                .input("codigo", sql.VarChar(29), item.codigo)
                .input("tipo", sql.VarChar(20), "Salida")
                .input("cantidad", sql.Decimal(12, 3), item.cantidad)
                .input("anterior", sql.Decimal(12, 3), stock.recordset[0].StockAnterior)
                .input("nuevo", sql.Decimal(12, 3), stock.recordset[0].StockNuevo)
                .input("motivo", sql.VarChar(255), `Edición factura N° ${idFactura}`)
                .input("usuario", sql.Int, req.usuario.id)
                .input("factura", sql.Int, idFactura)
                .query(`
                    INSERT INTO MovimientosInventario
                        (CodigoProducto, TipoMovimiento, Cantidad, StockAnterior, StockNuevo, Motivo, IdUsuario, IdFactura)
                    VALUES
                        (@codigo, @tipo, @cantidad, @anterior, @nuevo, @motivo, @usuario, @factura)
                `);
        }

        for (const pago of pagosNormalizados) {
            await new sql.Request(transaccion)
                .input("idFactura", sql.Int, idFactura)
                .input("metodo", sql.VarChar(20), pago.metodo)
                .input("monto", sql.Decimal(12, 2), pago.monto)
                .input("montoRecibido", sql.Decimal(12, 2), pago.montoRecibido)
                .input("vuelto", sql.Decimal(12, 2), pago.vuelto)
                .input("banco", sql.VarChar(40), pago.banco)
                .input("bancoDestino", sql.VarChar(60), pago.bancoDestino)
                .input("cuentaDestino", sql.VarChar(60), pago.cuentaDestino)
                .input("referencia", sql.VarChar(60), pago.referencia)
                .input("observaciones", sql.NVarChar(255), pago.observaciones)
                .input("estado", sql.VarChar(20), "Registrado")
                .input("usuario", sql.Int, req.usuario.id)
                .query(`
                    INSERT INTO Pagos
                        (IdFactura, Metodo, Monto, MontoRecibido, Vuelto, Banco, BancoDestino, CuentaDestino, Referencia, Observaciones, Estado, IdUsuario)
                    VALUES
                        (@idFactura, @metodo, @monto, @montoRecibido, @vuelto, @banco, @bancoDestino, @cuentaDestino, @referencia, @observaciones, @estado, @usuario)
                `);
        }

        await transaccion.commit();

        neurona.emitir("factura:actualizada", {
            idFactura,
            total,
            estado,
            productos: detalleNuevo.map(d => d.codigo)
        }, { origen: "facturas.controller", idUsuario: req.usuario?.id });

        res.json({
            mensaje: `Factura N.° ${idFactura} actualizada correctamente.`,
            idFactura,
            subtotal: subtotalBruto,
            descuento: descuentoTotal,
            impuesto,
            total,
            estado,
            pagado: totalPagado,
            saldo,
            vuelto: vueltoTotal
        });
    } catch (error) {
        if (transaccion) {
            try {
                await transaccion.rollback();
            } catch (rollbackError) {
                console.error("Error al revertir edición:", rollbackError);
            }
        }
        console.error("Error al editar factura:", error);
        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ mensaje: "Ya existe un pago con esa referencia." });
        }
        res.status(error.status || 500).json({
            mensaje: error.status ? error.message : "No se pudo actualizar la factura."
        });
    }
}

async function listarDevolucionesFactura(req, res) {
    try {
        const idFactura = Number(req.params.id);
        if (!Number.isInteger(idFactura) || idFactura <= 0) {
            return res.status(400).json({ mensaje: "ID de factura inválido." });
        }
        const pool = await sql.connect(config);
        const resDev = await pool.request()
            .input("idFactura", sql.Int, idFactura)
            .query(`
                SELECT d.*, dd.CodigoProducto, dd.Cantidad, dd.PrecioUnitario, dd.Subtotal, p.Nombre AS ProductoNombre
                FROM dbo.Devoluciones d
                INNER JOIN dbo.DetalleDevolucion dd ON d.IdDevolucion = dd.IdDevolucion
                LEFT JOIN dbo.Productos p ON dd.CodigoProducto = p.CodigoProducto
                WHERE d.IdFactura = @idFactura
                ORDER BY d.IdDevolucion DESC
            `);
        res.json(resDev.recordset || []);
    } catch (error) {
        return responderErrorInterno(res, "No se pudieron obtener las devoluciones", error);
    }
}

async function registrarDevolucionParcial(req, res) {
    const idFactura = Number(req.params.id);
    const motivo = typeof req.body?.motivo === "string" ? req.body.motivo.trim().slice(0, 255) : "";
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!Number.isInteger(idFactura) || idFactura <= 0 || !motivo || items.length === 0) {
        return res.status(400).json({
            mensaje: "Indicá el motivo y al menos un producto a devolver."
        });
    }

    let transaccion;
    try {
        const pool = await sql.connect(config);
        transaccion = new sql.Transaction(pool);
        await transaccion.begin();

        const resFac = await new sql.Request(transaccion)
            .input("id", sql.Int, idFactura)
            .query("SELECT IdFactura, IdSucursal, Estado FROM dbo.Facturas WHERE IdFactura = @id");

        if (resFac.recordset.length === 0) {
            await transaccion.rollback();
            return res.status(404).json({ mensaje: "Factura no encontrada." });
        }
        const idSucFactura = resFac.recordset[0].IdSucursal ? Number(resFac.recordset[0].IdSucursal) : null;
        if (!esRolGlobal(req.usuario.rol) && idSucFactura !== Number(req.usuario.idSucursal)) {
            await transaccion.rollback();
            return res.status(403).json({ mensaje: "No tenés permisos para registrar devoluciones de otra sucursal." });
        }
        if (resFac.recordset[0].Estado === "Anulada") {
            await transaccion.rollback();
            return res.status(400).json({ mensaje: "No se pueden devolver ítems de una factura anulada." });
        }

        const resDet = await new sql.Request(transaccion)
            .input("id", sql.Int, idFactura)
            .query("SELECT CodigoProducto, IdVariante, Cantidad, PrecioUnitario FROM dbo.DetalleFactura WHERE IdFactura = @id");

        const resDevPrev = await new sql.Request(transaccion)
            .input("id", sql.Int, idFactura)
            .query(`
                SELECT dd.CodigoProducto, COALESCE(dd.IdVariante, 0) AS IdVarKey, COALESCE(SUM(dd.Cantidad), 0) AS YaDevuelto
                FROM dbo.DetalleDevolucion dd
                INNER JOIN dbo.Devoluciones d ON dd.IdDevolucion = d.IdDevolucion
                WHERE d.IdFactura = @id
                GROUP BY dd.CodigoProducto, COALESCE(dd.IdVariante, 0)
            `);

        const devueltosMap = new Map();
        for (const row of resDevPrev.recordset) {
            devueltosMap.set(`${row.CodigoProducto}::${row.IdVarKey}`, Number(row.YaDevuelto || 0));
        }

        const vendidosMap = new Map();
        for (const row of resDet.recordset) {
            const idVar = row.IdVariante ? Number(row.IdVariante) : 0;
            const clave = `${row.CodigoProducto}::${idVar}`;
            const yaDevuelto = devueltosMap.get(clave) || 0;
            const disponible = Math.round((Number(row.Cantidad) - yaDevuelto) * 1000) / 1000;
            vendidosMap.set(clave, {
                codigo: row.CodigoProducto,
                idVariante: idVar || null,
                cantidadVendida: Number(row.Cantidad),
                disponible: disponible > 0 ? disponible : 0,
                precio: Number(row.PrecioUnitario)
            });
        }

        let montoDevuelto = 0;
        const itemsValidos = [];
        for (const it of items) {
            const codigo = typeof it?.codigo === "string" ? it.codigo.trim() : "";
            const idVarReq = it?.idVariante ? Number(it.idVariante) : 0;
            const cant = Number(it?.cantidad);
            let vendido = vendidosMap.get(`${codigo}::${idVarReq}`);
            if (!vendido && !idVarReq) {
                for (const v of vendidosMap.values()) {
                    if (v.codigo === codigo && v.disponible > 0) {
                        vendido = v;
                        break;
                    }
                }
            }
            if (!vendido || !cantidadValida(cant) || cant > vendido.disponible) {
                await transaccion.rollback();
                return res.status(400).json({
                    mensaje: `Cantidad inválida para devolver del producto ${codigo} (disponible: ${vendido ? vendido.disponible : 0}).`
                });
            }
            vendido.disponible = Math.round((vendido.disponible - cant) * 1000) / 1000;
            const sub = redondearMoneda(cant * vendido.precio);
            montoDevuelto = redondearMoneda(montoDevuelto + sub);
            itemsValidos.push({ codigo, idVariante: vendido.idVariante, cantidad: cant, precio: vendido.precio, subtotal: sub });
        }

        const qDev = isSqlite
            ? "INSERT INTO Devoluciones (IdFactura, IdSucursal, Motivo, MontoDevuelto, IdUsuario) VALUES (@idFac, @idSuc, @motivo, @monto, @idUser) RETURNING IdDevolucion"
            : "INSERT INTO dbo.Devoluciones (IdFactura, IdSucursal, Motivo, MontoDevuelto, IdUsuario) OUTPUT INSERTED.IdDevolucion VALUES (@idFac, @idSuc, @motivo, @monto, @idUser)";

        const insDev = await new sql.Request(transaccion)
            .input("idFac", sql.Int, idFactura)
            .input("idSuc", sql.Int, idSucFactura)
            .input("motivo", sql.NVarChar(255), motivo)
            .input("monto", sql.Decimal(12, 2), montoDevuelto)
            .input("idUser", sql.Int, req.usuario.id)
            .query(qDev);

        const idDevolucion = insDev.recordset[0].IdDevolucion;

        for (const it of itemsValidos) {
            await new sql.Request(transaccion)
                .input("idDev", sql.Int, idDevolucion)
                .input("cod", sql.VarChar(20), it.codigo)
                .input("idVar", sql.Int, it.idVariante)
                .input("cant", sql.Decimal(12, 3), it.cantidad)
                .input("precio", sql.Decimal(12, 2), it.precio)
                .input("sub", sql.Decimal(12, 2), it.subtotal)
                .query(`
                    INSERT INTO dbo.DetalleDevolucion (IdDevolucion, CodigoProducto, IdVariante, Cantidad, PrecioUnitario, Subtotal)
                    VALUES (@idDev, @cod, @idVar, @cant, @precio, @sub)
                `);

            let stockAnt = 0;
            let stockNvo = 0;
            if (idSucFactura) {
                const resAdj = await ajustarStockSucursal(transaccion, {
                    codigoProducto: it.codigo,
                    idSucursal: idSucFactura,
                    delta: it.cantidad
                });
                stockAnt = resAdj.stockAnterior;
                stockNvo = resAdj.stockNuevo;
                if (it.idVariante) {
                    await ajustarStockVarianteSucursal(transaccion, {
                        codigoProducto: it.codigo,
                        idVariante: it.idVariante,
                        idSucursal: idSucFactura,
                        delta: it.cantidad
                    });
                }
            } else {
                const resProd = await new sql.Request(transaccion)
                    .input("cod", sql.VarChar(20), it.codigo)
                    .query("SELECT Stock FROM dbo.Productos WHERE CodigoProducto = @cod");
                stockAnt = Number(resProd.recordset[0]?.Stock || 0);
                stockNvo = Math.round((stockAnt + it.cantidad) * 1000) / 1000;
                await new sql.Request(transaccion)
                    .input("cod", sql.VarChar(20), it.codigo)
                    .input("stock", sql.Decimal(12, 3), stockNvo)
                    .query("UPDATE dbo.Productos SET Stock = @stock WHERE CodigoProducto = @cod");
            }

            await new sql.Request(transaccion)
                .input("cod", sql.VarChar(20), it.codigo)
                .input("cant", sql.Decimal(12, 3), it.cantidad)
                .input("ant", sql.Decimal(12, 3), stockAnt)
                .input("nvo", sql.Decimal(12, 3), stockNvo)
                .input("motivo", sql.NVarChar(255), `Devolución parcial #${idDevolucion} (Factura #${idFactura}): ${motivo}`.slice(0, 255))
                .input("user", sql.Int, req.usuario.id)
                .input("idFac", sql.Int, idFactura)
                .input("idVar", sql.Int, it.idVariante)
                .input("idSuc", sql.Int, idSucFactura)
                .query(`
                    INSERT INTO dbo.MovimientosInventario (CodigoProducto, TipoMovimiento, Cantidad, StockAnterior, StockNuevo, Motivo, IdUsuario, IdFactura, IdVariante, IdSucursal)
                    VALUES (@cod, 'Devolucion', @cant, @ant, @nvo, @motivo, @user, @idFac, @idVar, @idSuc)
                `);
        }

        await transaccion.commit();

        neurona.emitir("factura:devolucion_registrada", {
            idDevolucion,
            idFactura,
            montoDevuelto,
            productos: itemsValidos.map(i => i.codigo)
        }, { origen: "facturas.controller", idUsuario: req.usuario.id });

        res.status(201).json({
            mensaje: "Devolución parcial registrada y stock restaurado.",
            idDevolucion,
            montoDevuelto
        });
    } catch (error) {
        if (transaccion) {
            try { await transaccion.rollback(); } catch (_) {}
        }
        if (error && error.status) {
            return res.status(error.status).json({ mensaje: error.message });
        }
        return responderErrorInterno(res, "No se pudo registrar la devolución", error);
    }
}

module.exports = {
    crearFactura,
    actualizarFactura,
    listarFacturas,
    obtenerDetalleFactura,
    obtenerFacturaCompleta,
    anularFactura,
    listarDevolucionesFactura,
    registrarDevolucionParcial
};
