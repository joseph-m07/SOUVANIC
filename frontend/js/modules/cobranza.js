"use strict";

if (!sessionStorage.getItem("token")) {
    window.location.replace("index.html");
}

const kpiCobranzaFacturas = document.getElementById("kpiCobranzaFacturas");
const kpiCobranzaSaldo = document.getElementById("kpiCobranzaSaldo");
const buscarCobranza = document.getElementById("buscarCobranza");
const contadorCobranza = document.getElementById("contadorCobranza");
const tbodyCobranza = document.getElementById("tbodyCobranza");
const tbodyHistorialAbonos = document.getElementById("tbodyHistorialAbonos");

const modalAbono = document.getElementById("modalAbono");
const resumenFacturaAbono = document.getElementById("resumenFacturaAbono");
const formAbono = document.getElementById("formAbono");
const abonoMonto = document.getElementById("abonoMonto");
const abonoMetodo = document.getElementById("abonoMetodo");
const abonoReferencia = document.getElementById("abonoReferencia");
const abonoObservaciones = document.getElementById("abonoObservaciones");

let pendientesLista = [];
let facturaSeleccionada = null;
let guardando = false;

function formatoMoneda(v) {
    return `C$ ${Number(v || 0).toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function formatoFecha(v) {
    if (!v) return "—";
    const d = new Date(String(v).replace(" ", "T"));
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString("es-NI");
}
function abrirModal(m) { if (m) { m.hidden = false; m.classList.add("active"); } }
function cerrarModal(m) { if (m) { m.classList.remove("active"); m.hidden = true; } }

document.getElementById("cerrarModalAbono")?.addEventListener("click", () => cerrarModal(modalAbono));
document.getElementById("cancelarAbono")?.addEventListener("click", () => cerrarModal(modalAbono));
window.registrarCierreModal?.(modalAbono);

async function cargarPendientes() {
    mostrarEstadoTabla(tbodyCobranza, { columnas: 7, tipo: "cargando", titulo: "Cargando cuentas por cobrar..." });
    try {
        const res = await fetchAutenticado("/cobranza/pendientes");
        if (!res.ok) throw new Error("No se pudieron cargar las cuentas por cobrar.");
        pendientesLista = await res.json();
        kpiCobranzaFacturas.textContent = pendientesLista.length;
        const suma = pendientesLista.reduce((acc, f) => acc + Number(f.Saldo || 0), 0);
        kpiCobranzaSaldo.textContent = formatoMoneda(suma);
        renderPendientes();
    } catch (e) {
        mostrarEstadoTabla(tbodyCobranza, { columnas: 7, tipo: "error", titulo: "Error", descripcion: e.message });
    }
}

function renderPendientes() {
    const q = (buscarCobranza.value || "").trim().toLowerCase();
    const filtradas = pendientesLista.filter(f => {
        if (!q) return true;
        return [`#${f.IdFactura}`, f.ClienteNombre, f.IdCliente].join(" ").toLowerCase().includes(q);
    });
    contadorCobranza.textContent = `${filtradas.length} de ${pendientesLista.length} facturas pendientes`;

    if (filtradas.length === 0) {
        mostrarEstadoTabla(tbodyCobranza, { columnas: 7, tipo: "vacio", titulo: "Sin saldos pendientes", descripcion: "Todas las facturas están saldadas." });
        return;
    }

    tbodyCobranza.innerHTML = "";
    filtradas.forEach(f => {
        const tr = document.createElement("tr");
        tr.className = "socio-fila";
        tr.tabIndex = 0;
        tr.setAttribute("role", "button");

        const tdId = document.createElement("td"); tdId.textContent = `#${f.IdFactura}`;
        const tdCli = document.createElement("td"); tdCli.textContent = f.ClienteNombre || f.IdCliente;
        const tdFec = document.createElement("td"); tdFec.textContent = formatoFecha(f.Fecha);
        const tdTot = document.createElement("td"); tdTot.style.textAlign = "right"; tdTot.textContent = formatoMoneda(f.Total);
        const tdPag = document.createElement("td"); tdPag.style.textAlign = "right"; tdPag.textContent = formatoMoneda(f.Pagado);
        const tdSal = document.createElement("td"); tdSal.style.textAlign = "right"; tdSal.className = "celda-dinero"; tdSal.textContent = formatoMoneda(f.Saldo);
        const tdChev = document.createElement("td"); tdChev.className = "col-chevron";
        tdChev.innerHTML = '<button type="button" class="socio-chevron-btn" aria-label="Registrar abono"><i class="bi bi-chevron-right"></i></button>';

        tr.addEventListener("click", () => {
            facturaSeleccionada = f;
            resumenFacturaAbono.innerHTML = "";
            [
                ["Factura", `#${f.IdFactura}`],
                ["Cliente", f.ClienteNombre || f.IdCliente],
                ["Total factura", formatoMoneda(f.Total)],
                ["Pagado", formatoMoneda(f.Pagado)],
                ["Saldo pendiente", formatoMoneda(f.Saldo)]
            ].forEach(([k, v]) => {
                const p = document.createElement("p");
                const s = document.createElement("strong"); s.textContent = `${k}: `;
                const sp = document.createElement("span"); sp.textContent = v;
                p.append(s, sp);
                resumenFacturaAbono.appendChild(p);
            });
            formAbono.reset();
            abonoMonto.value = Number(f.Saldo).toFixed(2);
            abonoMonto.max = Number(f.Saldo).toFixed(2);
            abrirModal(modalAbono);
            abonoMonto.focus();
        });

        tr.append(tdId, tdCli, tdFec, tdTot, tdPag, tdSal, tdChev);
        tbodyCobranza.appendChild(tr);
    });
}

formAbono?.addEventListener("submit", async e => {
    e.preventDefault();
    if (guardando || !facturaSeleccionada) return;
    guardando = true;
    const btn = document.getElementById("guardarAbonoBtn");
    btn.disabled = true;

    try {
        const res = await fetchAutenticado("/cobranza/abonos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                idFactura: facturaSeleccionada.IdFactura,
                monto: Number(abonoMonto.value),
                metodo: abonoMetodo.value,
                referencia: abonoReferencia.value.trim(),
                observaciones: abonoObservaciones.value.trim()
            })
        });
        const datos = await res.json();
        if (!res.ok) throw new Error(datos.mensaje || "No se pudo registrar el abono.");

        cerrarModal(modalAbono);
        SouvanicUI.notificar(
            `Abono registrado. Nuevo saldo: ${formatoMoneda(datos.abono?.saldoNuevo || 0)}`,
            "success"
        );
        const imprimir = await SouvanicUI.confirmar({
            titulo: "Recibo de abono 80mm",
            mensaje: "¿Deseás imprimir el recibo 80mm de este abono?",
            confirmar: "Imprimir recibo",
            cancelar: "No imprimir"
        });
        if (imprimir && datos.abono) {
            imprimirReciboAbono80mm(facturaSeleccionada, datos.abono);
        }
        await Promise.all([cargarPendientes(), cargarHistorialAbonos()]);
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        guardando = false;
        btn.disabled = false;
    }
});

buscarCobranza?.addEventListener("input", renderPendientes);
document.addEventListener("DOMContentLoaded", () => {
    cargarPendientes();
    cargarHistorialAbonos();
});

async function cargarHistorialAbonos() {
    if (!tbodyHistorialAbonos) return;
    try {
        const res = await fetchAutenticado("/cobranza/abonos");
        if (!res.ok) return;
        const abonos = await res.json();
        if (!Array.isArray(abonos) || abonos.length === 0) {
            mostrarEstadoTabla(tbodyHistorialAbonos, { columnas: 7, tipo: "vacio", titulo: "Sin abonos registrados" });
            return;
        }
        tbodyHistorialAbonos.innerHTML = "";
        abonos.slice(0, 30).forEach(a => {
            const tr = document.createElement("tr");
            const t1 = document.createElement("td"); t1.textContent = `#${a.IdAbono}`;
            const t2 = document.createElement("td"); t2.textContent = `#${a.IdFactura}`;
            const t3 = document.createElement("td"); t3.textContent = a.ClienteNombre || a.IdCliente;
            const t4 = document.createElement("td"); t4.textContent = a.Metodo;
            const t5 = document.createElement("td"); t5.textContent = formatoFecha(a.Fecha);
            const t6 = document.createElement("td"); t6.style.textAlign = "right"; t6.className = "celda-dinero"; t6.textContent = formatoMoneda(a.Monto);
            const t7 = document.createElement("td");
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-accion-mini";
            btn.innerHTML = '<i class="bi bi-printer"></i> 80mm';
            btn.addEventListener("click", () => {
                imprimirReciboAbono80mm(
                    { ClienteNombre: a.ClienteNombre, IdCliente: a.IdCliente },
                    { idAbono: a.IdAbono, idFactura: a.IdFactura, metodo: a.Metodo, monto: a.Monto, saldoAnterior: a.Monto, saldoNuevo: 0 }
                );
            });
            t7.appendChild(btn);
            tr.append(t1, t2, t3, t4, t5, t6, t7);
            tbodyHistorialAbonos.appendChild(tr);
        });
    } catch (e) {}
}

async function imprimirReciboAbono80mm(fac, abono) {
    let neg = { NombreNegocio: "NICARAGUA SOUVENIR", MensajeVoucher: "¡Gracias por su abono!" };
    try {
        const r = await fetchAutenticado("/configuracion/negocio");
        if (r.ok) neg = await r.json();
    } catch (_) {}

    const win = window.open("", "_blank", "width=340,height=520");
    if (!win) return;
    win.document.write(`
        <!DOCTYPE html>
        <html lang="es"><head><meta charset="UTF-8"><title>Recibo Abono #${abono.idAbono}</title>
        <style>
            @page { size: 80mm auto; margin: 4mm; }
            body { font-family: monospace; font-size: 12px; width: 72mm; margin: 0 auto; color: #000; }
            h3, p { margin: 3px 0; text-align: center; }
            hr { border: none; border-top: 1px dashed #000; margin: 6px 0; }
            .row { display: flex; justify-content: space-between; margin: 2px 0; }
        </style></head><body>
        <h3>${neg.NombreNegocio || "SOUVANIC"}</h3>
        <p>${neg.Telefono ? "Tel: " + neg.Telefono : ""}</p>
        <p><strong>RECIBO DE ABONO #${abono.idAbono}</strong></p>
        <hr>
        <div class="row"><span>Factura:</span><span>#${abono.idFactura}</span></div>
        <div class="row"><span>Cliente:</span><span>${fac.ClienteNombre || fac.IdCliente}</span></div>
        <div class="row"><span>Método:</span><span>${abono.metodo}</span></div>
        <hr>
        <div class="row"><span>Saldo anterior:</span><span>${formatoMoneda(abono.saldoAnterior)}</span></div>
        <div class="row"><strong>Abono:</strong><strong>${formatoMoneda(abono.monto)}</strong></div>
        <div class="row"><strong>Saldo nuevo:</strong><strong>${formatoMoneda(abono.saldoNuevo)}</strong></div>
        <hr>
        <p>${neg.MensajeVoucher || "¡Gracias por su pago!"}</p>
        <script>window.onload = () => { window.print(); setTimeout(() => window.close(), 400); };</script>
        </body></html>
    `);
    win.document.close();
}
