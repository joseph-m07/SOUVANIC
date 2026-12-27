"use strict";

const { sql, config } = require("../config/database");
const { responderErrorInterno } = require("../utils/http-error");

function redondear(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

async function obtenerEstadoResultados(req, res) {
    try {
        const desde = typeof req.query?.desde === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.desde)
            ? `${req.query.desde} 00:00:00`
            : null;
        const hasta = typeof req.query?.hasta === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.hasta)
            ? `${req.query.hasta} 23:59:59`
            : null;

        const pool = await sql.connect(config);

        const reqVentas = pool.request();
        let filtroFechaF = "WHERE f.Estado <> 'Anulada'";
        if (desde) {
            reqVentas.input("desde", sql.VarChar(25), desde);
            filtroFechaF += " AND f.Fecha >= @desde";
        }
        if (hasta) {
            reqVentas.input("hasta", sql.VarChar(25), hasta);
            filtroFechaF += " AND f.Fecha <= @hasta";
        }

        const resVentas = await reqVentas.query(`
            SELECT
                COUNT(*) AS TotalFacturas,
                COALESCE(SUM(f.Total), 0) AS VentasBrutas
            FROM dbo.Facturas f
            ${filtroFechaF}
        `);

        const reqDev = pool.request();
        let filtroDev = "WHERE 1=1";
        if (desde) {
            reqDev.input("desde", sql.VarChar(25), desde);
            filtroDev += " AND d.Fecha >= @desde";
        }
        if (hasta) {
            reqDev.input("hasta", sql.VarChar(25), hasta);
            filtroDev += " AND d.Fecha <= @hasta";
        }
        const resDev = await reqDev.query(`
            SELECT COALESCE(SUM(d.MontoDevuelto), 0) AS TotalDevoluciones
            FROM dbo.Devoluciones d
            ${filtroDev}
        `);

        const reqCosto = pool.request();
        if (desde) reqCosto.input("desde", sql.VarChar(25), desde);
        if (hasta) reqCosto.input("hasta", sql.VarChar(25), hasta);
        const resCosto = await reqCosto.query(`
            SELECT COALESCE(SUM(df.Cantidad * COALESCE(df.CostoUnitario, p.Costo, 0)), 0) AS CostoBruto
            FROM dbo.DetalleFactura df
            INNER JOIN dbo.Facturas f ON df.IdFactura = f.IdFactura
            LEFT JOIN dbo.Productos p ON df.CodigoProducto = p.CodigoProducto
            ${filtroFechaF}
        `);

        const reqCostoDev = pool.request();
        if (desde) reqCostoDev.input("desde", sql.VarChar(25), desde);
        if (hasta) reqCostoDev.input("hasta", sql.VarChar(25), hasta);
        const resCostoDev = await reqCostoDev.query(`
            SELECT COALESCE(SUM(dd.Cantidad * COALESCE(p.Costo, 0)), 0) AS CostoDevuelto
            FROM dbo.DetalleDevolucion dd
            INNER JOIN dbo.Devoluciones d ON dd.IdDevolucion = d.IdDevolucion
            LEFT JOIN dbo.Productos p ON dd.CodigoProducto = p.CodigoProducto
            ${filtroDev}
        `);

        const reqGastos = pool.request();
        let filtroGastos = "WHERE 1=1";
        if (desde) {
            reqGastos.input("desde", sql.VarChar(25), desde);
            filtroGastos += " AND g.Fecha >= @desde";
        }
        if (hasta) {
            reqGastos.input("hasta", sql.VarChar(25), hasta);
            filtroGastos += " AND g.Fecha <= @hasta";
        }
        const resGastos = await reqGastos.query(`
            SELECT COALESCE(SUM(g.Monto), 0) AS GastosOperativos
            FROM dbo.Gastos g
            ${filtroGastos}
        `);

        const reqVendedores = pool.request();
        if (desde) reqVendedores.input("desde", sql.VarChar(25), desde);
        if (hasta) reqVendedores.input("hasta", sql.VarChar(25), hasta);
        const resVendedores = await reqVendedores.query(`
            SELECT
                COALESCE(u.Nombre, 'Sistema') AS Vendedor,
                COUNT(f.IdFactura) AS CantidadFacturas,
                COALESCE(SUM(f.Total), 0) AS TotalVendido
            FROM dbo.Facturas f
            LEFT JOIN dbo.Usuarios u ON f.IdUsuario = u.IdUsuario
            ${filtroFechaF}
            GROUP BY u.Nombre
            ORDER BY TotalVendido DESC
        `);

        const reqRep = pool.request();
        let filtroRep = "WHERE 1=1";
        if (desde) {
            reqRep.input("desde", sql.VarChar(25), desde);
            filtroRep += " AND e.FechaCreacion >= @desde";
        }
        if (hasta) {
            reqRep.input("hasta", sql.VarChar(25), hasta);
            filtroRep += " AND e.FechaCreacion <= @hasta";
        }
        const resRepartidores = await reqRep.query(`
            SELECT
                COALESCE(c.Nombre, 'Sin asignar') AS Repartidor,
                COUNT(e.IdEnvio) AS TotalEnvios,
                SUM(CASE WHEN e.Estado = 'Entregado' THEN 1 ELSE 0 END) AS Entregados,
                COALESCE(SUM(e.CostoEnvio), 0) AS TotalTarifas
            FROM dbo.Envios e
            LEFT JOIN dbo.Clientes c ON e.IdRepartidor = c.IdCliente
            ${filtroRep}
            GROUP BY c.Nombre
            ORDER BY TotalEnvios DESC
        `);

        const ventasBrutas = redondear(resVentas.recordset[0]?.VentasBrutas || 0);
        const totalDevoluciones = redondear(resDev.recordset[0]?.TotalDevoluciones || 0);
        const ventasNetas = redondear(ventasBrutas - totalDevoluciones);
        const costoBruto = redondear(resCosto.recordset[0]?.CostoBruto || 0);
        const costoDevuelto = redondear(resCostoDev.recordset[0]?.CostoDevuelto || 0);
        const costoVentas = redondear(Math.max(0, costoBruto - costoDevuelto));
        const utilidadBruta = redondear(ventasNetas - costoVentas);
        const gastosOperativos = redondear(resGastos.recordset[0]?.GastosOperativos || 0);
        const utilidadNeta = redondear(utilidadBruta - gastosOperativos);

        res.json({
            totalFacturas: Number(resVentas.recordset[0]?.TotalFacturas || 0),
            ventasBrutas,
            totalDevoluciones,
            ventasNetas,
            costoVentas,
            utilidadBruta,
            gastosOperativos,
            utilidadNeta,
            ventasPorVendedor: resVendedores.recordset || [],
            entregasPorRepartidor: resRepartidores.recordset || []
        });
    } catch (error) {
        return responderErrorInterno(res, "No se pudo generar el reporte", error);
    }
}

module.exports = {
    obtenerEstadoResultados
};
