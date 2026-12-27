"use strict";

if (!sessionStorage.getItem("token")) {
    window.location.replace("index.html");
}

const badgeEstadoCaja = document.getElementById("badgeEstadoCaja");
const btnAbrirCaja = document.getElementById("btnAbrirCaja");
const btnMovimientoCaja = document.getElementById("btnMovimientoCaja");
const btnCerrarCaja = document.getElementById("btnCerrarCaja");

const kpiCajaInicial = document.getElementById("kpiCajaInicial");
const kpiCajaVentas = document.getElementById("kpiCajaVentas");
const kpiCajaIngresos = document.getElementById("kpiCajaIngresos");
const kpiCajaEgresos = document.getElementById("kpiCajaEgresos");
const kpiCajaEsperado = document.getElementById("kpiCajaEsperado");

const tbodyMovimientosCaja = document.getElementById("tbodyMovimientosCaja");
const tbodyHistorialCaja = document.getElementById("tbodyHistorialCaja");

const modalAbrirCaja = document.getElementById("modalAbrirCaja");
const formAbrirCaja = document.getElementById("formAbrirCaja");
const montoInicialCaja = document.getElementById("montoInicialCaja");
const obsAperturaCaja = document.getElementById("obsAperturaCaja");

const modalMovimientoCaja = document.getElementById("modalMovimientoCaja");
const formMovimientoCaja = document.getElementById("formMovimientoCaja");
const tipoMovimientoCaja = document.getElementById("tipoMovimientoCaja");
const conceptoMovimientoCaja = document.getElementById("conceptoMovimientoCaja");
const montoMovimientoCaja = document.getElementById("montoMovimientoCaja");
const obsMovimientoCaja = document.getElementById("obsMovimientoCaja");

const modalCerrarCaja = document.getElementById("modalCerrarCaja");
const formCerrarCaja = document.getElementById("formCerrarCaja");
const arqueoEsperadoTexto = document.getElementById("arqueoEsperadoTexto");
const arqueoDiferenciaTexto = document.getElementById("arqueoDiferenciaTexto");
const montoContadoCaja = document.getElementById("montoContadoCaja");
const obsCierreCaja = document.getElementById("obsCierreCaja");

const modalDetalleTurno = document.getElementById("modalDetalleTurno");
const contenidoDetalleTurno = document.getElementById("contenidoDetalleTurno");

let turnoActivo = null;
let enviandoPeticion = false;

function formatoMoneda(valor) {
    return `C$ ${Number(valor || 0).toLocaleString("es-NI", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function formatoFecha(valor) {
    if (!valor) return "—";
    const d = new Date(String(valor).replace(" ", "T"));
    if (Number.isNaN(d.getTime())) return String(valor);
    return d.toLocaleString("es-NI", { dateStyle: "short", timeStyle: "short" });
}

function abrirModal(modal) {
    if (!modal) return;
    modal.hidden = false;
    modal.classList.add("active");
}

function cerrarModal(modal) {
    if (!modal) return;
    modal.classList.remove("active");
    modal.hidden = true;
}

document.getElementById("cerrarModalAbrirCaja")?.addEventListener("click", () => cerrarModal(modalAbrirCaja));
document.getElementById("cancelarAbrirCaja")?.addEventListener("click", () => cerrarModal(modalAbrirCaja));
document.getElementById("cerrarModalMovCaja")?.addEventListener("click", () => cerrarModal(modalMovimientoCaja));
document.getElementById("cancelarMovCaja")?.addEventListener("click", () => cerrarModal(modalMovimientoCaja));
document.getElementById("cerrarModalCerrarCaja")?.addEventListener("click", () => cerrarModal(modalCerrarCaja));
document.getElementById("cancelarCerrarCaja")?.addEventListener("click", () => cerrarModal(modalCerrarCaja));
document.getElementById("cerrarDetalleTurno")?.addEventListener("click", () => cerrarModal(modalDetalleTurno));

[modalAbrirCaja, modalMovimientoCaja, modalCerrarCaja, modalDetalleTurno].forEach(m => {
    window.registrarCierreModal?.(m);
});

async function cargarEstadoCaja() {
    try {
        const res = await fetchAutenticado("/caja/activa");
        if (!res.ok) throw new Error("No se pudo consultar el estado de la caja.");
        const datos = await res.json();

        turnoActivo = datos.abierta ? datos.turno : null;

        if (turnoActivo) {
            badgeEstadoCaja.textContent = `Caja abierta · Turno #${turnoActivo.IdTurno}`;
            badgeEstadoCaja.className = "status disponible";
            btnAbrirCaja.hidden = true;
            btnMovimientoCaja.hidden = false;
            btnCerrarCaja.hidden = false;

            kpiCajaInicial.textContent = formatoMoneda(turnoActivo.MontoInicial);
            kpiCajaVentas.textContent = formatoMoneda(turnoActivo.totalVentasEfectivo);
            kpiCajaIngresos.textContent = formatoMoneda(turnoActivo.totalIngresos);
            kpiCajaEgresos.textContent = formatoMoneda(turnoActivo.totalEgresos);
            kpiCajaEsperado.textContent = formatoMoneda(turnoActivo.montoEsperado);

            renderMovimientos(turnoActivo.movimientos || []);
        } else {
            badgeEstadoCaja.textContent = "Caja cerrada";
            badgeEstadoCaja.className = "status agotado";
            btnAbrirCaja.hidden = false;
            btnMovimientoCaja.hidden = true;
            btnCerrarCaja.hidden = true;

            kpiCajaInicial.textContent = formatoMoneda(0);
            kpiCajaVentas.textContent = formatoMoneda(0);
            kpiCajaIngresos.textContent = formatoMoneda(0);
            kpiCajaEgresos.textContent = formatoMoneda(0);
            kpiCajaEsperado.textContent = formatoMoneda(0);

            mostrarEstadoTabla(tbodyMovimientosCaja, {
                columnas: 5,
                tipo: "vacio",
                titulo: "Sin turno abierto",
                descripcion: "Abrí un turno de caja para comenzar a registrar movimientos."
            });
        }
    } catch (error) {
        console.error("Error al cargar caja:", error);
        SouvanicUI.notificar(error.message || "Error al consultar caja.", "error");
    }
}

function renderMovimientos(movimientos) {
    if (!Array.isArray(movimientos) || movimientos.length === 0) {
        mostrarEstadoTabla(tbodyMovimientosCaja, {
            columnas: 5,
            tipo: "vacio",
            titulo: "Sin movimientos en este turno",
            descripcion: "Las ventas en efectivo y los ingresos/egresos aparecerán aquí."
        });
        return;
    }

    tbodyMovimientosCaja.innerHTML = "";
    movimientos.forEach(mov => {
        const tr = document.createElement("tr");

        const tdFecha = document.createElement("td");
        tdFecha.textContent = formatoFecha(mov.Fecha);

        const tdTipo = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = `status ${mov.Tipo === "Egreso" ? "agotado" : "disponible"}`;
        badge.textContent = mov.Tipo;
        tdTipo.appendChild(badge);

        const tdConcepto = document.createElement("td");
        tdConcepto.textContent = mov.Concepto || "—";

        const tdMetodo = document.createElement("td");
        tdMetodo.textContent = mov.Metodo || "Efectivo";

        const tdMonto = document.createElement("td");
        tdMonto.style.textAlign = "right";
        tdMonto.className = "celda-dinero";
        tdMonto.textContent = (mov.Tipo === "Egreso" ? "- " : "") + formatoMoneda(mov.Monto);

        tr.append(tdFecha, tdTipo, tdConcepto, tdMetodo, tdMonto);
        tbodyMovimientosCaja.appendChild(tr);
    });
}

async function cargarHistorialCaja() {
    try {
        const res = await fetchAutenticado("/caja/historial");
        if (!res.ok) throw new Error("No se pudo cargar el historial de turnos.");
        const turnos = await res.json();

        if (!Array.isArray(turnos) || turnos.length === 0) {
            mostrarEstadoTabla(tbodyHistorialCaja, {
                columnas: 8,
                tipo: "vacio",
                titulo: "Sin historial de turnos",
                descripcion: "Aquí se mostrarán los turnos abiertos y cerrados."
            });
            return;
        }

        tbodyHistorialCaja.innerHTML = "";
        turnos.forEach(t => {
            const tr = document.createElement("tr");
            tr.className = "socio-fila";
            tr.tabIndex = 0;
            tr.setAttribute("role", "button");

            const tdId = document.createElement("td");
            tdId.textContent = `#${t.IdTurno}`;

            const tdUser = document.createElement("td");
            tdUser.textContent = t.NombreUsuario || "Usuario";

            const tdFecha = document.createElement("td");
            tdFecha.textContent = formatoFecha(t.FechaApertura);

            const tdEsp = document.createElement("td");
            tdEsp.textContent = t.Estado === "Cerrado" ? formatoMoneda(t.MontoEsperado) : "En curso";

            const tdCont = document.createElement("td");
            tdCont.textContent = t.Estado === "Cerrado" ? formatoMoneda(t.MontoContado) : "—";

            const tdDif = document.createElement("td");
            tdDif.textContent = t.Estado === "Cerrado" ? formatoMoneda(t.Diferencia) : "—";

            const tdEst = document.createElement("td");
            const b = document.createElement("span");
            b.className = `status ${t.Estado === "Abierto" ? "disponible" : "bajo"}`;
            b.textContent = t.Estado;
            tdEst.appendChild(b);

            const tdChev = document.createElement("td");
            tdChev.className = "col-chevron";
            const btnChev = document.createElement("button");
            btnChev.type = "button";
            btnChev.className = "socio-chevron-btn";
            btnChev.setAttribute("aria-label", `Ver detalle de turno #${t.IdTurno}`);
            btnChev.innerHTML = '<i class="bi bi-chevron-right" aria-hidden="true"></i>';
            tdChev.appendChild(btnChev);

            const abrirDet = () => {
                contenidoDetalleTurno.innerHTML = "";
                const lista = document.createElement("div");
                lista.className = "socio-opciones-resumen";

                const campos = [
                    ["Turno", `#${t.IdTurno}`],
                    ["Responsable", t.NombreUsuario || "Usuario"],
                    ["Apertura", formatoFecha(t.FechaApertura)],
                    ["Monto inicial", formatoMoneda(t.MontoInicial)],
                    ["Cierre", t.FechaCierre ? formatoFecha(t.FechaCierre) : "Abierto"],
                    ["Esperado", t.Estado === "Cerrado" ? formatoMoneda(t.MontoEsperado) : "—"],
                    ["Contado", t.Estado === "Cerrado" ? formatoMoneda(t.MontoContado) : "—"],
                    ["Diferencia", t.Estado === "Cerrado" ? formatoMoneda(t.Diferencia) : "—"],
                    ["Obs. apertura", t.ObservacionesApertura || "—"],
                    ["Obs. cierre", t.ObservacionesCierre || "—"]
                ];

                campos.forEach(([k, v]) => {
                    const p = document.createElement("p");
                    const strong = document.createElement("strong");
                    strong.textContent = `${k}: `;
                    const span = document.createElement("span");
                    span.textContent = v;
                    p.append(strong, span);
                    lista.appendChild(p);
                });

                contenidoDetalleTurno.appendChild(lista);

                const btnImprimirArqueo = document.createElement("button");
                btnImprimirArqueo.type = "button";
                btnImprimirArqueo.className = "btn-primario";
                btnImprimirArqueo.style.marginTop = "14px";
                btnImprimirArqueo.innerHTML = '<i class="bi bi-printer"></i> Imprimir arqueo';
                btnImprimirArqueo.addEventListener("click", () => imprimirArqueoTurno(t));
                contenidoDetalleTurno.appendChild(btnImprimirArqueo);

                abrirModal(modalDetalleTurno);
            };

            tr.addEventListener("click", abrirDet);
            tr.addEventListener("keydown", e => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    abrirDet();
                }
            });

            tr.append(tdId, tdUser, tdFecha, tdEsp, tdCont, tdDif, tdEst, tdChev);
            tbodyHistorialCaja.appendChild(tr);
        });
    } catch (error) {
        console.error("Error historial caja:", error);
        mostrarEstadoTabla(tbodyHistorialCaja, {
            columnas: 8,
            tipo: "error",
            titulo: "Error al cargar historial",
            descripcion: "No se pudo consultar el historial de turnos."
        });
        SouvanicUI.notificar("No se pudo cargar el historial de caja.", "error");
    }
}

btnAbrirCaja?.addEventListener("click", () => {
    formAbrirCaja.reset();
    montoInicialCaja.value = "0.00";
    abrirModal(modalAbrirCaja);
    montoInicialCaja.focus();
});

formAbrirCaja?.addEventListener("submit", async e => {
    e.preventDefault();
    if (enviandoPeticion) return;
    enviandoPeticion = true;
    const btn = document.getElementById("guardarAbrirCaja");
    btn.disabled = true;

    try {
        const res = await fetchAutenticado("/caja/abrir", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                montoInicial: Number(montoInicialCaja.value),
                observaciones: obsAperturaCaja.value.trim()
            })
        });
        const datos = await res.json();
        if (!res.ok) throw new Error(datos.mensaje || "No se pudo abrir la caja.");

        cerrarModal(modalAbrirCaja);
        SouvanicUI.notificar("Turno de caja abierto correctamente.", "success");
        window.SouvanicNeurona?.emitir("caja:abierta", datos.turno);
        await Promise.all([cargarEstadoCaja(), cargarHistorialCaja()]);
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        enviandoPeticion = false;
        btn.disabled = false;
    }
});

btnMovimientoCaja?.addEventListener("click", () => {
    formMovimientoCaja.reset();
    abrirModal(modalMovimientoCaja);
    conceptoMovimientoCaja.focus();
});

formMovimientoCaja?.addEventListener("submit", async e => {
    e.preventDefault();
    if (enviandoPeticion) return;
    enviandoPeticion = true;
    const btn = document.getElementById("guardarMovCaja");
    btn.disabled = true;

    try {
        const res = await fetchAutenticado("/caja/movimientos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                tipo: tipoMovimientoCaja.value,
                concepto: conceptoMovimientoCaja.value.trim(),
                monto: Number(montoMovimientoCaja.value),
                observaciones: obsMovimientoCaja.value.trim()
            })
        });
        const datos = await res.json();
        if (!res.ok) throw new Error(datos.mensaje || "No se pudo registrar el movimiento.");

        cerrarModal(modalMovimientoCaja);
        SouvanicUI.notificar(datos.mensaje || "Movimiento registrado.", "success");
        await cargarEstadoCaja();
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        enviandoPeticion = false;
        btn.disabled = false;
    }
});

function actualizarPreviewArqueo() {
    const esperado = Number(turnoActivo?.montoEsperado || 0);
    const contado = Number(montoContadoCaja.value || 0);
    const dif = contado - esperado;
    arqueoEsperadoTexto.textContent = formatoMoneda(esperado);
    arqueoDiferenciaTexto.textContent = (dif > 0 ? "+" : "") + formatoMoneda(dif);
    arqueoDiferenciaTexto.style.color = Math.abs(dif) < 0.01
        ? "var(--color-exito-texto)"
        : (dif < 0 ? "var(--color-error-texto)" : "var(--color-azul-accion)");
}

montoContadoCaja?.addEventListener("input", actualizarPreviewArqueo);

btnCerrarCaja?.addEventListener("click", () => {
    if (!turnoActivo) return;
    formCerrarCaja.reset();
    montoContadoCaja.value = Number(turnoActivo.montoEsperado || 0).toFixed(2);
    actualizarPreviewArqueo();
    abrirModal(modalCerrarCaja);
    montoContadoCaja.focus();
    montoContadoCaja.select();
});

formCerrarCaja?.addEventListener("submit", async e => {
    e.preventDefault();
    if (enviandoPeticion) return;
    enviandoPeticion = true;
    const btn = document.getElementById("guardarCerrarCaja");
    btn.disabled = true;

    try {
        const res = await fetchAutenticado("/caja/cerrar", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                montoContado: Number(montoContadoCaja.value),
                observaciones: obsCierreCaja.value.trim()
            })
        });
        const datos = await res.json();
        if (!res.ok) throw new Error(datos.mensaje || "No se pudo cerrar la caja.");

        cerrarModal(modalCerrarCaja);
        SouvanicUI.notificar(
            `Caja cerrada. Diferencia de arqueo: ${formatoMoneda(datos.arqueo?.diferencia || 0)}`,
            "success"
        );
        window.SouvanicNeurona?.emitir("caja:cerrada", datos.arqueo);
        await Promise.all([cargarEstadoCaja(), cargarHistorialCaja()]);
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        enviandoPeticion = false;
        btn.disabled = false;
    }
});

document.addEventListener("DOMContentLoaded", () => {
    cargarEstadoCaja();
    cargarHistorialCaja();
});

function imprimirArqueoTurno(t) {
    const win = window.open("", "_blank", "width=360,height=520");
    if (!win) return;
    win.document.write(`
        <!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Arqueo Turno #${t.IdTurno}</title>
        <style>
            @page { size: 80mm auto; margin: 4mm; }
            body { font-family: monospace; font-size: 12px; width: 72mm; margin: 0 auto; color: #000; }
            h3, p { margin: 3px 0; text-align: center; }
            hr { border: none; border-top: 1px dashed #000; margin: 6px 0; }
            .row { display: flex; justify-content: space-between; margin: 3px 0; }
        </style></head><body>
        <h3>ARQUEO DE CAJA · SOUVANIC</h3>
        <p>Turno #${t.IdTurno} (${t.Estado})</p>
        <hr>
        <div class="row"><span>Responsable:</span><span>${t.NombreUsuario || "Usuario"}</span></div>
        <div class="row"><span>Apertura:</span><span>${formatoFecha(t.FechaApertura)}</span></div>
        <div class="row"><span>Cierre:</span><span>${t.FechaCierre ? formatoFecha(t.FechaCierre) : "En curso"}</span></div>
        <hr>
        <div class="row"><span>Monto inicial:</span><span>${formatoMoneda(t.MontoInicial)}</span></div>
        <div class="row"><span>Esperado:</span><span>${t.Estado === "Cerrado" ? formatoMoneda(t.MontoEsperado) : "—"}</span></div>
        <div class="row"><span>Contado:</span><span>${t.Estado === "Cerrado" ? formatoMoneda(t.MontoContado) : "—"}</span></div>
        <div class="row"><strong>Diferencia:</strong><strong>${t.Estado === "Cerrado" ? formatoMoneda(t.Diferencia) : "—"}</strong></div>
        <hr>
        <p>${t.ObservacionesCierre || "Sin observaciones"}</p>
        <script>window.onload = () => { window.print(); setTimeout(() => window.close(), 400); };</script>
        </body></html>
    `);
    win.document.close();
}
