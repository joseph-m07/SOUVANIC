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

        let secComp = document.getElementById("secComparacionSucursales");
        if (Array.isArray(data.comparacionSucursales) && data.comparacionSucursales.length > 0) {
            if (!secComp) {
                secComp = document.createElement("section");
                secComp.id = "secComparacionSucursales";
                secComp.className = "products-table";
                secComp.style.marginTop = "24px";
                secComp.innerHTML = `
                    <div class="module-header-info" style="padding:16px 20px 8px;">
                        <h2 style="margin:0;font-size:17px;">Comparación por Sucursal</h2>
                    </div>
                    <div class="tabla-contenedor-responsiva">
                        <table class="tabla-moderna">
                            <thead>
                                <tr>
                                    <th>Sucursal</th>
                                    <th style="text-align:right;">Facturas</th>
                                    <th style="text-align:right;">Ventas Netas</th>
                                    <th style="text-align:right;">Costo</th>
                                    <th style="text-align:right;">Gastos</th>
                                    <th style="text-align:right;">Utilidad Neta</th>
                                </tr>
                            </thead>
                            <tbody id="tbodyComparacionSucursales"></tbody>
                        </table>
                    </div>
                `;
                document.querySelector(".main-content")?.appendChild(secComp);
            }
            const tbComp = secComp.querySelector("#tbodyComparacionSucursales");
            tbComp.innerHTML = "";
            data.comparacionSucursales.forEach(s => {
                const tr = document.createElement("tr");
                tr.innerHTML = `
                    <td><strong>${String(s.nombre).replace(/</g, "&lt;")}</strong></td>
                    <td style="text-align:right;">${s.totalFacturas}</td>
                    <td style="text-align:right;">${formatoMoneda(s.ventasNetas)}</td>
                    <td style="text-align:right;">${formatoMoneda(s.costoVentas)}</td>
                    <td style="text-align:right;">${formatoMoneda(s.gastosOperativos)}</td>
                    <td style="text-align:right;" class="celda-dinero"><strong>${formatoMoneda(s.utilidadNeta)}</strong></td>
                `;
                tbComp.appendChild(tr);
            });
            secComp.hidden = false;
        } else if (secComp) {
            secComp.hidden = true;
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
