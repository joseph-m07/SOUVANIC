"use strict";

const { sql, config } = require("../config/database");
const { resolverSucursalPeticion, esRolAdminCualquiera } = require("../utils/sucursal.util");
const { responderErrorInterno } = require("../utils/http-error");

function redondearMoneda(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

async function obtenerDashboard(req, res) {
    try {
        const idSucursal = await resolverSucursalPeticion(req, { requerirConcreta: false });
        const pool = await sql.connect(config);

        const hoy = new Date();
        const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
        const finHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1);
        const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
        const finMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);

        const reqStats = pool.request()
            .input("inicioHoy", sql.DateTime2, inicioHoy)
            .input("finHoy", sql.DateTime2, finHoy)
            .input("inicioMes", sql.DateTime2, inicioMes)
            .input("finMes", sql.DateTime2, finMes);

        const filtroFac = idSucursal ? "AND IdSucursal = @idSuc" : "";
        if (idSucursal) reqStats.input("idSuc", sql.Int, idSucursal);

        const stockQueries = idSucursal
            ? `
                (
                    SELECT COUNT(*)
                    FROM dbo.Productos p
                    LEFT JOIN dbo.InventarioSucursal isuc ON p.CodigoProducto = isuc.CodigoProducto AND isuc.IdSucursal = @idSuc
                    WHERE p.Activo = 1 AND COALESCE(isuc.Stock, 0) > 0 AND COALESCE(isuc.Stock, 0) <= COALESCE(isuc.StockMinimo, p.StockMinimo)
                ) AS StockBajo,
                (
                    SELECT COUNT(*)
                    FROM dbo.Productos p
                    LEFT JOIN dbo.InventarioSucursal isuc ON p.CodigoProducto = isuc.CodigoProducto AND isuc.IdSucursal = @idSuc
                    WHERE p.Activo = 1 AND COALESCE(isuc.Stock, 0) <= 0
                ) AS StockAgotado,
                (
                    SELECT ISNULL(SUM(Stock), 0)
                    FROM dbo.InventarioSucursal
                    WHERE IdSucursal = @idSuc
                ) AS TotalUnidades
            `
            : `
                (
                    SELECT COUNT(*)
                    FROM dbo.Sucursales s
                    CROSS JOIN dbo.Productos p
                    LEFT JOIN dbo.InventarioSucursal isuc ON p.CodigoProducto = isuc.CodigoProducto AND s.IdSucursal = isuc.IdSucursal
                    WHERE s.Activa = 1 AND p.Activo = 1 AND COALESCE(isuc.Stock, 0) > 0 AND COALESCE(isuc.Stock, 0) <= COALESCE(isuc.StockMinimo, p.StockMinimo)
                ) AS StockBajo,
                (
                    SELECT COUNT(*)
                    FROM dbo.Sucursales s
                    CROSS JOIN dbo.Productos p
                    LEFT JOIN dbo.InventarioSucursal isuc ON p.CodigoProducto = isuc.CodigoProducto AND s.IdSucursal = isuc.IdSucursal
                    WHERE s.Activa = 1 AND p.Activo = 1 AND COALESCE(isuc.Stock, 0) <= 0
                ) AS StockAgotado,
                (
                    SELECT ISNULL(SUM(Stock), 0)
                    FROM dbo.InventarioSucursal
                ) AS TotalUnidades
            `;

        const resultado = await reqStats.query(`
            SELECT
                (SELECT COUNT(*) FROM Facturas WHERE 1=1 ${filtroFac}) AS TotalFacturas,
                (SELECT COUNT(*) FROM Productos) AS TotalProductos,
                (SELECT COUNT(*) FROM Clientes) AS TotalClientes,
                (SELECT ISNULL(SUM(Total), 0) FROM Facturas WHERE Fecha >= @inicioHoy AND Fecha < @finHoy AND ISNULL(Estado, 'Registrada') <> 'Anulada' ${filtroFac}) AS VentasHoy,
                (SELECT COUNT(*) FROM Facturas WHERE Fecha >= @inicioHoy AND Fecha < @finHoy AND ISNULL(Estado, 'Registrada') <> 'Anulada' ${filtroFac}) AS FacturasHoy,
                (SELECT ISNULL(SUM(Total), 0) FROM Facturas WHERE Fecha >= @inicioMes AND Fecha < @finMes AND ISNULL(Estado, 'Registrada') <> 'Anulada' ${filtroFac}) AS VentasMes,
                (SELECT ISNULL(AVG(Total), 0) FROM Facturas WHERE ISNULL(Estado, 'Registrada') <> 'Anulada' ${filtroFac}) AS TicketPromedio,
                ${stockQueries}
        `);

        const estadisticas = resultado.recordset[0];

        let topProductos = [];
        try {
            const reqTop = pool.request();
            if (idSucursal) reqTop.input("idSuc", sql.Int, idSucursal);
            const topQuery = await reqTop.query(`
                SELECT TOP 5
                    d.CodigoProducto,
                    ISNULL(p.Nombre, d.CodigoProducto) AS Nombre,
                    ISNULL(p.Categoria, 'Souvenirs') AS Categoria,
                    SUM(d.Cantidad) AS CantidadVendida,
                    SUM(ISNULL(d.Subtotal, d.Cantidad * d.PrecioUnitario)) AS TotalRecaudado
                FROM DetalleFactura d
                INNER JOIN Facturas f ON d.IdFactura = f.IdFactura
                LEFT JOIN Productos p ON d.CodigoProducto = p.CodigoProducto
                WHERE ISNULL(f.Estado, 'Registrada') <> 'Anulada' ${idSucursal ? "AND f.IdSucursal = @idSuc" : ""}
                GROUP BY d.CodigoProducto, p.Nombre, p.Categoria
                ORDER BY CantidadVendida DESC
            `);
            topProductos = topQuery.recordset;
        } catch (eTop) {
            console.log("Aviso: Top productos no disponible:", eTop.message);
        }

        const ventasTendencia = [];
        try {
            const ahora = new Date();
            const inicioRango = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 6);
            const finRango = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1);

            const reqTrend = pool.request()
                .input("inicioRango", sql.DateTime2, inicioRango)
                .input("finRango", sql.DateTime2, finRango);
            if (idSucursal) reqTrend.input("idSuc", sql.Int, idSucursal);

            const tendenciaQuery = await reqTrend.query(`
                SELECT
                    CAST(Fecha AS DATE) AS FechaDia,
                    ISNULL(SUM(Total), 0) AS TotalVenta,
                    COUNT(*) AS CantidadFacturas
                FROM Facturas
                WHERE Fecha >= @inicioRango
                  AND Fecha < @finRango
                  AND ISNULL(Estado, 'Registrada') <> 'Anulada'
                  ${idSucursal ? "AND IdSucursal = @idSuc" : ""}
                GROUP BY CAST(Fecha AS DATE)
                ORDER BY FechaDia ASC
            `);

            const claveFecha = fecha => {
                const f = new Date(fecha);
                const anio = f.getFullYear();
                const mes = String(f.getMonth() + 1).padStart(2, "0");
                const dia = String(f.getDate()).padStart(2, "0");
                return `${anio}-${mes}-${dia}`;
            };

            const acumulado = new Map();
            for (const fila of tendenciaQuery.recordset) {
                const clave = typeof fila.FechaDia === "string"
                    ? fila.FechaDia.slice(0, 10)
                    : claveFecha(fila.FechaDia);
                acumulado.set(clave, {
                    total: Number(fila.TotalVenta) || 0,
                    facturas: Number(fila.CantidadFacturas) || 0
                });
            }

            const nombresDia = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
            for (let i = 6; i >= 0; i--) {
                const dia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - i);
                const clave = claveFecha(dia);
                const datos = acumulado.get(clave) || { total: 0, facturas: 0 };
                ventasTendencia.push({
                    FechaDia: clave,
                    DiaSemana: nombresDia[dia.getDay()],
                    TotalVenta: redondearMoneda(datos.total),
                    CantidadFacturas: datos.facturas,
                    EsHoy: i === 0
                });
            }
        } catch (eTrend) {
            console.log("Aviso: Tendencia no disponible:", eTrend.message);
        }

        let lotesVencidos = 0;
        let lotesPorVencer = 0;
        try {
            const reqLotes = pool.request();
            if (idSucursal) reqLotes.input("idSuc", sql.Int, idSucursal);
            const resLotes = await reqLotes.query(`
                SELECT FechaVencimiento
                FROM dbo.LotesVencimiento
                WHERE Activo = 1 ${idSucursal ? "AND (IdSucursal = @idSuc OR IdSucursal IS NULL)" : ""}
            `);
            const ahoraLote = new Date();
            const en30Lote = new Date();
            en30Lote.setDate(ahoraLote.getDate() + 30);
            for (const row of resLotes.recordset || []) {
                const fv = new Date(String(row.FechaVencimiento).slice(0, 10) + "T23:59:59");
                if (Number.isNaN(fv.getTime())) continue;
                if (fv < ahoraLote) lotesVencidos += 1;
                else if (fv <= en30Lote) lotesPorVencer += 1;
            }
        } catch (_) {}

        const respuesta = {
            IdSucursal: idSucursal,
            TotalFacturas: estadisticas.TotalFacturas ?? 0,
            TotalProductos: estadisticas.TotalProductos ?? 0,
            TotalClientes: estadisticas.TotalClientes ?? 0,
            StockBajo: estadisticas.StockBajo ?? 0,
            StockAgotado: estadisticas.StockAgotado ?? 0,
            TotalUnidades: estadisticas.TotalUnidades ?? 0,
            LotesVencidos: lotesVencidos,
            LotesPorVencer: lotesPorVencer,
            TopProductos: topProductos
        };

        if (esRolAdminCualquiera(req.usuario.rol)) {
            respuesta.VentasHoy = estadisticas.VentasHoy ?? 0;
            respuesta.FacturasHoy = estadisticas.FacturasHoy ?? 0;
            respuesta.VentasMes = estadisticas.VentasMes ?? 0;
            respuesta.TicketPromedio = estadisticas.TicketPromedio ?? 0;
            respuesta.VentasTendencia = ventasTendencia;

            if (!idSucursal) {
                const resPorSuc = await pool.request()
                    .input("inicioMes", sql.DateTime2, inicioMes)
                    .input("finMes", sql.DateTime2, finMes)
                    .query(`
                        SELECT s.IdSucursal, s.Nombre,
                               COALESCE(SUM(CASE WHEN f.Fecha >= @inicioMes AND f.Fecha < @finMes AND ISNULL(f.Estado, 'Registrada') <> 'Anulada' THEN f.Total ELSE 0 END), 0) AS VentasMes,
                               COUNT(CASE WHEN f.Fecha >= @inicioMes AND f.Fecha < @finMes AND ISNULL(f.Estado, 'Registrada') <> 'Anulada' THEN f.IdFactura END) AS FacturasMes
                        FROM dbo.Sucursales s
                        LEFT JOIN dbo.Facturas f ON s.IdSucursal = f.IdSucursal
                        WHERE s.Activa = 1
                        GROUP BY s.IdSucursal, s.Nombre
                        ORDER BY s.IdSucursal ASC
                    `);
                const resRecPend = await pool.request().query(`
                    SELECT COUNT(*) AS Total FROM dbo.RecepcionesMercancia WHERE Estado IN ('PendienteDistribucion', 'ParcialmenteDistribuida')
                `);
                const resTrasPend = await pool.request().query(`
                    SELECT COUNT(*) AS Total FROM dbo.Traslados WHERE Estado IN ('Borrador', 'PendienteAutorizacion', 'Despachado')
                `);
                respuesta.VentasPorSucursal = resPorSuc.recordset || [];
                respuesta.RecepcionesPendientes = Number(resRecPend.recordset[0]?.Total || 0);
                respuesta.TrasladosPendientes = Number(resTrasPend.recordset[0]?.Total || 0);
            }
        }

        return res.json(respuesta);
    } catch (error) {
        if (error && error.status) return res.status(error.status).json({ mensaje: error.message });
        return responderErrorInterno(res, "No se pudieron obtener las estadísticas", error);
    }
}

module.exports = {
    obtenerDashboard
};
