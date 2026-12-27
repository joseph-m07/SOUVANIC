"use strict";

if (!sessionStorage.getItem("token")) {
    window.location.replace("index.html");
}

const repDesde = document.getElementById("repDesde");
const repHasta = document.getElementById("repHasta");
const btnFiltrarReporte = document.getElementById("btnFiltrarReporte");
const btnExportarReporte = document.getElementById("btnExportarReporte");

const repVentasNetas = document.getElementById("repVentasNetas");
const repCostoVentas = document.getElementById("repCostoVentas");
const repUtilidadBruta = document.getElementById("repUtilidadBruta");
const repGastos = document.getElementById("repGastos");
const repUtilidadNeta = document.getElementById("repUtilidadNeta");

const tbodyVendedores = document.getElementById("tbodyVendedores");
const tbodyRepartidores = document.getElementById("tbodyRepartidores");

let ultimoReporte = null;

function formatoMoneda(v) {
    return `C$ ${Number(v || 0).toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function cargarReporte() {
    try {
        const params = new URLSearchParams();
        if (repDesde.value) params.set("desde", repDesde.value);
        if (repHasta.value) params.set("hasta", repHasta.value);

        const res = await fetchAutenticado(`/reportes/estado-resultados?${params.toString()}`);
        if (!res.ok) throw new Error("No se pudo generar el reporte (solo Administradores).");
        const data = await res.json();
        ultimoReporte = data;

        repVentasNetas.textContent = formatoMoneda(data.ventasNetas);
        repCostoVentas.textContent = formatoMoneda(data.costoVentas);
        repUtilidadBruta.textContent = formatoMoneda(data.utilidadBruta);
        repGastos.textContent = formatoMoneda(data.gastosOperativos);
        repUtilidadNeta.textContent = formatoMoneda(data.utilidadNeta);

        tbodyVendedores.innerHTML = "";
        if (!Array.isArray(data.ventasPorVendedor) || data.ventasPorVendedor.length === 0) {
            mostrarEstadoTabla(tbodyVendedores, { columnas: 3, tipo: "vacio", titulo: "Sin ventas en el período" });
        } else {
            data.ventasPorVendedor.forEach(v => {
                const tr = document.createElement("tr");
                const t1 = document.createElement("td"); t1.textContent = v.Vendedor;
                const t2 = document.createElement("td"); t2.style.textAlign = "right"; t2.textContent = v.CantidadFacturas;
                const t3 = document.createElement("td"); t3.style.textAlign = "right"; t3.className = "celda-dinero"; t3.textContent = formatoMoneda(v.TotalVendido);
                tr.append(t1, t2, t3);
                tbodyVendedores.appendChild(tr);
            });
        }

        tbodyRepartidores.innerHTML = "";
        if (!Array.isArray(data.entregasPorRepartidor) || data.entregasPorRepartidor.length === 0) {
            mostrarEstadoTabla(tbodyRepartidores, { columnas: 4, tipo: "vacio", titulo: "Sin envíos registrados" });
        } else {
            data.entregasPorRepartidor.forEach(r => {
                const tr = document.createElement("tr");
                const t1 = document.createElement("td"); t1.textContent = r.Repartidor;
                const t2 = document.createElement("td"); t2.style.textAlign = "right"; t2.textContent = r.TotalEnvios;
                const t3 = document.createElement("td"); t3.style.textAlign = "right"; t3.textContent = r.Entregados;
                const t4 = document.createElement("td"); t4.style.textAlign = "right"; t4.className = "celda-dinero"; t4.textContent = formatoMoneda(r.TotalTarifas);
                tr.append(t1, t2, t3, t4);
                tbodyRepartidores.appendChild(tr);
            });
        }
    } catch (e) {
        SouvanicUI.notificar(e.message, "warning");
    }
}

btnExportarReporte?.addEventListener("click", () => {
    if (!ultimoReporte || typeof window.exportarXlsx !== "function") {
        SouvanicUI.notificar("Generá el reporte primero antes de exportar.", "warning");
        return;
    }
    window.exportarXlsx("EstadoResultados_SOUVANIC.xlsx", [
        {
            nombre: "Estado de Resultados",
            filas: [
                ["Concepto", "Monto (C$)"],
                ["Ventas Brutas", ultimoReporte.ventasBrutas],
                ["Devoluciones", ultimoReporte.totalDevoluciones],
                ["Ventas Netas", ultimoReporte.ventasNetas],
                ["Costo de Ventas", ultimoReporte.costoVentas],
                ["Utilidad Bruta", ultimoReporte.utilidadBruta],
                ["Gastos Operativos", ultimoReporte.gastosOperativos],
                ["Utilidad Neta Real", ultimoReporte.utilidadNeta]
            ]
        },
        {
            nombre: "Ventas por Vendedor",
            filas: [
                ["Vendedor", "Facturas", "Total Vendido (C$)"],
                ...(ultimoReporte.ventasPorVendedor || []).map(v => [v.Vendedor, v.CantidadFacturas, v.TotalVendido])
            ]
        },
        {
            nombre: "Entregas por Repartidor",
            filas: [
                ["Repartidor", "Total Envíos", "Entregados", "Tarifas (C$)"],
                ...(ultimoReporte.entregasPorRepartidor || []).map(r => [r.Repartidor, r.TotalEnvios, r.Entregados, r.TotalTarifas])
            ]
        }
    ]);
});

btnFiltrarReporte?.addEventListener("click", cargarReporte);

document.addEventListener("DOMContentLoaded", () => {
    cargarReporte();
});
