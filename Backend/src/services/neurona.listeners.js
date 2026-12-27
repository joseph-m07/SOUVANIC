"use strict";

const { neurona } = require("../core/neurona");
const { sql, config } = require("../config/database");

let sinapsisRegistradas = false;

/**
 * Conecta las sinapsis de dominio en el núcleo Neurona:
 *  - Al emitir factura o registrar movimiento, evalúa productos con stock bajo/crítico
 *    y emite eventos `inventario:stock_bajo_detectado`.
 *  - Registra trazabilidad de eventos críticos de negocio.
 */
function registrarSinapsis() {
    if (sinapsisRegistradas) return;
    sinapsisRegistradas = true;

    async function evaluarStockBajo(productosAfectados = []) {
        if (!Array.isArray(productosAfectados) || productosAfectados.length === 0) {
            return;
        }

        const codigos = [
            ...new Set(
                productosAfectados
                    .map(item => (typeof item === "string" ? item : item?.codigo))
                    .filter(Boolean)
            )
        ];

        if (codigos.length === 0) return;

        const pool = await sql.connect(config);
        for (const codigo of codigos) {
            const res = await pool.request()
                .input("codigo", sql.VarChar(20), codigo)
                .query(`
                    SELECT CodigoProducto, Nombre, Stock, StockMinimo, Activo
                    FROM dbo.Productos
                    WHERE CodigoProducto = @codigo AND Activo = 1
                `);

            if (res.recordset.length === 0) continue;

            const prod = res.recordset[0];
            if (Number(prod.Stock) <= Number(prod.StockMinimo)) {
                neurona.emitir("inventario:stock_bajo_detectado", {
                    codigo: prod.CodigoProducto,
                    nombre: prod.Nombre,
                    stock: prod.Stock,
                    stockMinimo: prod.StockMinimo,
                    nivel: Number(prod.Stock) <= 0 ? "agotado" : "bajo"
                }, { origen: "neurona.listeners" });
            }
        }
    }

    neurona.conectar("factura:emitida", async registro => {
        await evaluarStockBajo(registro.payload?.productos || []);

        const efectivo = Number(registro.payload?.efectivoAplicado || 0);
        const idFactura = registro.payload?.idFactura;
        const idSucursal = registro.payload?.idSucursal ? Number(registro.payload.idSucursal) : null;
        if (efectivo > 0 && idFactura && idSucursal) {
            const pool = await sql.connect(config);
            const resTurno = await pool.request()
                .input("idSuc", sql.Int, idSucursal)
                .query(`
                    SELECT TOP 1 IdTurno FROM dbo.TurnosCaja
                    WHERE Estado = 'Abierto' AND IdSucursal = @idSuc
                    ORDER BY IdTurno DESC
                `);
            if (resTurno.recordset.length > 0) {
                await pool.request()
                    .input("idTurno", sql.Int, resTurno.recordset[0].IdTurno)
                    .input("idSuc", sql.Int, idSucursal)
                    .input("concepto", sql.NVarChar(150), `Venta Factura #${idFactura}`)
                    .input("monto", sql.Decimal(12, 2), efectivo)
                    .input("idFactura", sql.Int, idFactura)
                    .input("idUsuario", sql.Int, registro.idUsuario ?? null)
                    .query(`
                        INSERT INTO dbo.MovimientosCaja (IdTurno, IdSucursal, Tipo, Concepto, Monto, Metodo, IdFactura, IdUsuario)
                        VALUES (@idTurno, @idSuc, 'Venta', @concepto, @monto, 'Efectivo', @idFactura, @idUsuario)
                    `);
            }
        }
    }, { nombre: "evaluar_stock_y_caja_post_factura" });

    neurona.conectar("caja:abierta", registro => {
        console.info(`[Neurona Caja] Turno #${registro.payload?.idTurno} abierto por ${registro.payload?.usuario}`);
    }, { nombre: "auditoria_caja_abierta" });

    neurona.conectar("caja:cerrada", registro => {
        console.info(`[Neurona Caja] Turno #${registro.payload?.idTurno} cerrado. Diferencia: C$ ${registro.payload?.diferencia}`);
    }, { nombre: "auditoria_caja_cerrada" });

    neurona.conectar("delivery:envio_creado", registro => {
        console.info(`[Neurona Delivery] Envío #${registro.payload?.idEnvio} creado para Factura #${registro.payload?.idFactura}`);
    }, { nombre: "auditoria_delivery_creado" });

    neurona.conectar("delivery:estado_actualizado", registro => {
        console.info(`[Neurona Delivery] Envío #${registro.payload?.idEnvio}: ${registro.payload?.estadoAnterior} -> ${registro.payload?.estadoNuevo}`);
    }, { nombre: "auditoria_delivery_estado" });

    neurona.conectar("compra:registrada", registro => {
        console.info(`[Neurona Compras] Compra #${registro.payload?.idCompra} registrada (Total: C$ ${registro.payload?.total})`);
    }, { nombre: "auditoria_compra_registrada" });

    neurona.conectar("gasto:registrado", registro => {
        console.info(`[Neurona Gastos] Gasto #${registro.payload?.idGasto} (${registro.payload?.categoria}): C$ ${registro.payload?.monto}`);
    }, { nombre: "auditoria_gasto_registrado" });

    neurona.conectar("cobranza:abono_registrado", registro => {
        console.info(`[Neurona Cobranza] Abono #${registro.payload?.idAbono} a Factura #${registro.payload?.idFactura}: C$ ${registro.payload?.monto}`);
    }, { nombre: "auditoria_cobranza_abono" });

    neurona.conectar("inventario:movimiento_registrado", async registro => {
        if (registro.payload?.codigo) {
            await evaluarStockBajo([registro.payload.codigo]);
        }
    }, { nombre: "evaluar_stock_post_movimiento" });

    neurona.conectar("producto:stock_minimo_actualizado", async registro => {
        if (registro.payload?.codigo) {
            await evaluarStockBajo([registro.payload.codigo]);
        }
    }, { nombre: "evaluar_stock_post_minimo" });

    neurona.conectar("inventario:stock_bajo_detectado", registro => {
        const p = registro.payload;
        console.warn(
            `[Neurona Alerta] Stock ${p.nivel}: ${p.nombre} (${p.codigo}) ` +
            `[Stock: ${p.stock} / Mínimo: ${p.stockMinimo}]`
        );
    }, { nombre: "log_alerta_stock_bajo" });

    neurona.conectar("factura:anulada", registro => {
        console.info(
            `[Neurona Auditoría] Factura #${registro.payload?.idFactura} anulada ` +
            `por usuario ${registro.idUsuario ?? "desconocido"}`
        );
    }, { nombre: "auditoria_anulacion_factura" });
}

module.exports = {
    registrarSinapsis
};
