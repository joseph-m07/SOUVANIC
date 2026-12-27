"use strict";

if (!sessionStorage.getItem("token")) {
    window.location.replace("index.html");
}

const btnNuevoGasto = document.getElementById("btnNuevoGasto");
const btnNuevaCategoriaGasto = document.getElementById("btnNuevaCategoriaGasto");
const buscarGasto = document.getElementById("buscarGasto");
const filtroCategoriaGasto = document.getElementById("filtroCategoriaGasto");
const kpiTotalGastos = document.getElementById("kpiTotalGastos");
const kpiGastosCaja = document.getElementById("kpiGastosCaja");
const contadorGastos = document.getElementById("contadorGastos");
const tbodyGastos = document.getElementById("tbodyGastos");

const modalCategoriaGasto = document.getElementById("modalCategoriaGasto");
const formCategoriaGasto = document.getElementById("formCategoriaGasto");
const nombreCatGastoInput = document.getElementById("nombreCatGastoInput");

if (esAdministrador() && btnNuevaCategoriaGasto) {
    btnNuevaCategoriaGasto.hidden = false;
}

const modalNuevoGasto = document.getElementById("modalNuevoGasto");
const formNuevoGasto = document.getElementById("formNuevoGasto");
const gastoCategoria = document.getElementById("gastoCategoria");
const gastoConcepto = document.getElementById("gastoConcepto");
const gastoMonto = document.getElementById("gastoMonto");
const gastoMetodo = document.getElementById("gastoMetodo");
const gastoDesdeCaja = document.getElementById("gastoDesdeCaja");
const labelDesdeCaja = document.getElementById("labelDesdeCaja");
const gastoEmpleado = document.getElementById("gastoEmpleado");
const gastoObservaciones = document.getElementById("gastoObservaciones");

const modalDetalleGasto = document.getElementById("modalDetalleGasto");
const contenidoDetalleGasto = document.getElementById("contenidoDetalleGasto");

let gastosLista = [];
let guardando = false;

function formatoMoneda(v) {
    return `C$ ${Number(v || 0).toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function formatoFecha(v) {
    if (!v) return "—";
    const d = new Date(String(v).replace(" ", "T"));
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString("es-NI", { dateStyle: "short", timeStyle: "short" });
}
function abrirModal(m) { if (m) { m.hidden = false; m.classList.add("active"); } }
function cerrarModal(m) { if (m) { m.classList.remove("active"); m.hidden = true; } }

document.getElementById("cerrarModalGasto")?.addEventListener("click", () => cerrarModal(modalNuevoGasto));
document.getElementById("cancelarGasto")?.addEventListener("click", () => cerrarModal(modalNuevoGasto));
document.getElementById("cerrarDetalleGasto")?.addEventListener("click", () => cerrarModal(modalDetalleGasto));
document.getElementById("cerrarModalCatGasto")?.addEventListener("click", () => cerrarModal(modalCategoriaGasto));
document.getElementById("cancelarCatGasto")?.addEventListener("click", () => cerrarModal(modalCategoriaGasto));

[modalNuevoGasto, modalDetalleGasto, modalCategoriaGasto].forEach(m => window.registrarCierreModal?.(m));

btnNuevaCategoriaGasto?.addEventListener("click", () => {
    formCategoriaGasto?.reset();
    abrirModal(modalCategoriaGasto);
    nombreCatGastoInput?.focus();
});

formCategoriaGasto?.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = document.getElementById("guardarCatGastoBtn");
    btn.disabled = true;
    try {
        const res = await fetchAutenticado("/gastos/categorias", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nombre: nombreCatGastoInput.value.trim() })
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.mensaje || "No se pudo crear la categoría.");
        cerrarModal(modalCategoriaGasto);
        SouvanicUI.notificar("Categoría creada correctamente.", "success");
        await cargarCatalogosGasto();
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        btn.disabled = false;
    }
});

gastoMetodo?.addEventListener("change", () => {
    const esEfectivo = gastoMetodo.value === "Efectivo";
    if (labelDesdeCaja) labelDesdeCaja.style.display = esEfectivo ? "flex" : "none";
    if (!esEfectivo && gastoDesdeCaja) gastoDesdeCaja.checked = false;
});

async function cargarCatalogosGasto() {
    try {
        const [rCat, rEmp] = await Promise.all([
            fetchAutenticado("/gastos/categorias"),
            fetchAutenticado("/clientes?tipo=empleado")
        ]);
        if (rCat.ok) {
            const cats = await rCat.json();
            gastoCategoria.innerHTML = '<option value="">Seleccionar categoría</option>';
            if (filtroCategoriaGasto) {
                filtroCategoriaGasto.innerHTML = '<option value="">Todas las categorías</option>';
            }
            cats.forEach(c => {
                const o = document.createElement("option");
                o.value = c.IdCategoriaGasto;
                o.textContent = c.Nombre;
                gastoCategoria.appendChild(o);

                if (filtroCategoriaGasto) {
                    const oF = document.createElement("option");
                    oF.value = c.Nombre;
                    oF.textContent = c.Nombre;
                    filtroCategoriaGasto.appendChild(oF);
                }
            });
        }
        if (rEmp.ok) {
            const emps = await rEmp.json();
            gastoEmpleado.innerHTML = '<option value="">Ninguno</option>';
            emps.forEach(e => {
                const o = document.createElement("option");
                o.value = e.IdCliente;
                o.textContent = e.Nombre;
                gastoEmpleado.appendChild(o);
            });
        }
    } catch (e) {
        console.error(e);
    }
}

async function cargarGastos() {
    mostrarEstadoTabla(tbodyGastos, { columnas: 7, tipo: "cargando", titulo: "Cargando gastos..." });
    try {
        const res = await fetchAutenticado("/gastos");
        if (!res.ok) throw new Error("No se pudieron cargar los gastos.");
        gastosLista = await res.json();
        renderGastos();
    } catch (e) {
        mostrarEstadoTabla(tbodyGastos, { columnas: 7, tipo: "error", titulo: "Error", descripcion: e.message });
    }
}

function renderGastos() {
    const q = (buscarGasto.value || "").trim().toLowerCase();
    const catFiltro = filtroCategoriaGasto ? filtroCategoriaGasto.value : "";

    const filtrados = gastosLista.filter(g => {
        if (catFiltro && g.CategoriaNombre !== catFiltro) return false;
        if (!q) return true;
        return [g.CategoriaNombre, g.Concepto, g.EmpleadoNombre, g.Metodo].join(" ").toLowerCase().includes(q);
    });
    contadorGastos.textContent = `${filtrados.length} de ${gastosLista.length} gastos`;

    const total = filtrados.reduce((acc, g) => acc + Number(g.Monto || 0), 0);
    const totalCaja = filtrados.filter(g => g.DesdeCaja).reduce((acc, g) => acc + Number(g.Monto || 0), 0);
    if (kpiTotalGastos) kpiTotalGastos.textContent = formatoMoneda(total);
    if (kpiGastosCaja) kpiGastosCaja.textContent = formatoMoneda(totalCaja);

    if (filtrados.length === 0) {
        mostrarEstadoTabla(tbodyGastos, { columnas: 7, tipo: "vacio", titulo: "Sin gastos registrados" });
        return;
    }

    tbodyGastos.innerHTML = "";
    filtrados.forEach(g => {
        const tr = document.createElement("tr");
        tr.className = "socio-fila";
        tr.tabIndex = 0;
        tr.setAttribute("role", "button");

        const tdId = document.createElement("td"); tdId.textContent = `#${g.IdGasto}`;
        const tdCat = document.createElement("td"); tdCat.textContent = g.CategoriaNombre;
        const tdCon = document.createElement("td"); tdCon.textContent = g.Concepto;
        const tdMet = document.createElement("td"); tdMet.textContent = g.DesdeCaja ? `${g.Metodo} (Caja)` : g.Metodo;
        const tdFec = document.createElement("td"); tdFec.textContent = formatoFecha(g.Fecha);
        const tdMon = document.createElement("td"); tdMon.style.textAlign = "right"; tdMon.className = "celda-dinero"; tdMon.textContent = formatoMoneda(g.Monto);
        const tdChev = document.createElement("td"); tdChev.className = "col-chevron";
        tdChev.innerHTML = '<button type="button" class="socio-chevron-btn" aria-label="Ver detalle"><i class="bi bi-chevron-right"></i></button>';

        tr.addEventListener("click", () => {
            contenidoDetalleGasto.innerHTML = "";
            [
                ["Gasto", `#${g.IdGasto}`],
                ["Categoría", g.CategoriaNombre],
                ["Concepto", g.Concepto],
                ["Monto", formatoMoneda(g.Monto)],
                ["Método", g.Metodo],
                ["Descontado de caja", g.DesdeCaja ? "Sí" : "No"],
                ["Empleado", g.EmpleadoNombre || "—"],
                ["Fecha", formatoFecha(g.Fecha)],
                ["Observaciones", g.Observaciones || "—"]
            ].forEach(([k, v]) => {
                const p = document.createElement("p");
                const s = document.createElement("strong"); s.textContent = `${k}: `;
                const sp = document.createElement("span"); sp.textContent = v;
                p.append(s, sp);
                contenidoDetalleGasto.appendChild(p);
            });
            abrirModal(modalDetalleGasto);
        });

        tr.append(tdId, tdCat, tdCon, tdMet, tdFec, tdMon, tdChev);
        tbodyGastos.appendChild(tr);
    });
}

btnNuevoGasto?.addEventListener("click", () => {
    formNuevoGasto.reset();
    if (labelDesdeCaja) labelDesdeCaja.style.display = "flex";
    if (gastoDesdeCaja) gastoDesdeCaja.checked = true;
    abrirModal(modalNuevoGasto);
});

formNuevoGasto?.addEventListener("submit", async e => {
    e.preventDefault();
    if (guardando) return;
    guardando = true;
    const btn = document.getElementById("guardarGastoBtn");
    btn.disabled = true;

    try {
        const res = await fetchAutenticado("/gastos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                idCategoriaGasto: gastoCategoria.value ? Number(gastoCategoria.value) : null,
                concepto: gastoConcepto.value.trim(),
                monto: Number(gastoMonto.value),
                metodo: gastoMetodo.value,
                desdeCaja: gastoMetodo.value === "Efectivo" && Boolean(gastoDesdeCaja.checked),
                idEmpleado: gastoEmpleado.value || null,
                observaciones: gastoObservaciones.value.trim()
            })
        });
        const datos = await res.json();
        if (!res.ok) throw new Error(datos.mensaje || "No se pudo registrar el gasto.");

        cerrarModal(modalNuevoGasto);
        SouvanicUI.notificar(datos.mensaje || "Gasto registrado.", "success");
        await cargarGastos();
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        guardando = false;
        btn.disabled = false;
    }
});

buscarGasto?.addEventListener("input", renderGastos);
filtroCategoriaGasto?.addEventListener("change", renderGastos);

document.addEventListener("DOMContentLoaded", () => {
    cargarCatalogosGasto();
    cargarGastos();
});
