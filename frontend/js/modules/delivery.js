"use strict";

if (!sessionStorage.getItem("token")) {
    window.location.replace("index.html");
}

const btnNuevaZonaDelivery = document.getElementById("btnNuevaZonaDelivery");
const btnGestionZonasDelivery = document.getElementById("btnGestionZonasDelivery");
const modalGestionZonas = document.getElementById("modalGestionZonas");
const tbodyZonasDelivery = document.getElementById("tbodyZonasDelivery");
const buscarEnvio = document.getElementById("buscarEnvio");
const filtroEstadoEnvio = document.getElementById("filtroEstadoEnvio");
const contadorEnvios = document.getElementById("contadorEnvios");
const tbodyEnvios = document.getElementById("tbodyEnvios");

const kpiPendientes = document.getElementById("kpiEnviosPendientes");
const kpiPreparando = document.getElementById("kpiEnviosPreparando");
const kpiCamino = document.getElementById("kpiEnviosCamino");
const kpiEntregados = document.getElementById("kpiEnviosEntregados");

const modalOpcionesEnvio = document.getElementById("modalOpcionesEnvio");
const resumenEnvioModal = document.getElementById("resumenEnvioModal");
const selectRepartidorEnvio = document.getElementById("selectRepartidorEnvio");
const accionesEstadoEnvio = document.getElementById("accionesEstadoEnvio");

const modalZonaDelivery = document.getElementById("modalZonaDelivery");
const formZonaDelivery = document.getElementById("formZonaDelivery");
const nombreZonaInput = document.getElementById("nombreZonaInput");
const tarifaZonaInput = document.getElementById("tarifaZonaInput");
const tiempoZonaInput = document.getElementById("tiempoZonaInput");

let enviosLista = [];
let repartidoresLista = [];
let envioSeleccionado = null;
let actualizando = false;

if (esAdministrador()) {
    if (btnNuevaZonaDelivery) btnNuevaZonaDelivery.hidden = false;
    if (btnGestionZonasDelivery) btnGestionZonasDelivery.hidden = false;
}

function formatoMoneda(valor) {
    return `C$ ${Number(valor || 0).toLocaleString("es-NI", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function claseEstadoEnvio(estado) {
    switch (estado) {
        case "Entregado": return "disponible";
        case "En camino":
        case "Preparando": return "bajo";
        case "Cancelado": return "agotado";
        default: return "bajo";
    }
}

function abrirModal(m) {
    if (!m) return;
    m.hidden = false;
    m.classList.add("active");
}

function cerrarModal(m) {
    if (!m) return;
    m.classList.remove("active");
    m.hidden = true;
}

document.getElementById("cerrarOpcionesEnvio")?.addEventListener("click", () => cerrarModal(modalOpcionesEnvio));
document.getElementById("cerrarModalZona")?.addEventListener("click", () => cerrarModal(modalZonaDelivery));
document.getElementById("cancelarModalZona")?.addEventListener("click", () => cerrarModal(modalZonaDelivery));
document.getElementById("cerrarGestionZonas")?.addEventListener("click", () => cerrarModal(modalGestionZonas));

[modalOpcionesEnvio, modalZonaDelivery, modalGestionZonas].forEach(m => {
    window.registrarCierreModal?.(m);
});

async function cargarZonasGestion() {
    if (!tbodyZonasDelivery) return;
    mostrarEstadoTabla(tbodyZonasDelivery, { columnas: 4, tipo: "cargando", titulo: "Cargando zonas..." });
    try {
        const res = await fetchAutenticado("/delivery/zonas");
        if (!res.ok) throw new Error("No se pudieron cargar las zonas.");
        const zonas = await res.json();
        if (!Array.isArray(zonas) || zonas.length === 0) {
            mostrarEstadoTabla(tbodyZonasDelivery, { columnas: 4, tipo: "vacio", titulo: "Sin zonas registradas" });
            return;
        }
        tbodyZonasDelivery.innerHTML = "";
        zonas.forEach(z => {
            const tr = document.createElement("tr");
            const tNom = document.createElement("td");
            tNom.textContent = z.Nombre;

            const tTar = document.createElement("td");
            const inpTar = document.createElement("input");
            inpTar.type = "number";
            inpTar.min = "0";
            inpTar.step = "0.01";
            inpTar.value = Number(z.Tarifa || 0).toFixed(2);
            inpTar.style.cssText = "width:100px;margin:0;padding:6px 8px;";
            tTar.appendChild(inpTar);

            const tEst = document.createElement("td");
            const badge = document.createElement("span");
            badge.className = `status ${z.Activa ? "disponible" : "agotado"}`;
            badge.textContent = z.Activa ? "Activa" : "Inactiva";
            tEst.appendChild(badge);

            const tAcc = document.createElement("td");
            tAcc.style.cssText = "display:flex;gap:6px;";
            const btnGuardar = document.createElement("button");
            btnGuardar.type = "button";
            btnGuardar.className = "btn-accion-mini";
            btnGuardar.textContent = "Guardar";
            btnGuardar.addEventListener("click", async () => {
                const r = await fetchAutenticado(`/delivery/zonas/${z.IdZona}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ tarifa: Number(inpTar.value) })
                });
                const d = await r.json();
                if (!r.ok) return SouvanicUI.notificar(d.mensaje, "error");
                SouvanicUI.notificar("Tarifa actualizada.", "success");
            });

            const btnToggle = document.createElement("button");
            btnToggle.type = "button";
            btnToggle.className = "btn-accion-mini";
            btnToggle.textContent = z.Activa ? "Desactivar" : "Activar";
            btnToggle.addEventListener("click", async () => {
                const r = await fetchAutenticado(`/delivery/zonas/${z.IdZona}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ activa: !z.Activa })
                });
                const d = await r.json();
                if (!r.ok) return SouvanicUI.notificar(d.mensaje, "error");
                SouvanicUI.notificar(d.mensaje, "success");
                cargarZonasGestion();
            });

            tAcc.append(btnGuardar, btnToggle);
            tr.append(tNom, tTar, tEst, tAcc);
            tbodyZonasDelivery.appendChild(tr);
        });
    } catch (err) {
        mostrarEstadoTabla(tbodyZonasDelivery, { columnas: 4, tipo: "error", titulo: "Error", descripcion: err.message });
    }
}

btnGestionZonasDelivery?.addEventListener("click", () => {
    abrirModal(modalGestionZonas);
    cargarZonasGestion();
});

async function cargarRepartidores() {
    try {
        const res = await fetchAutenticado("/clientes?tipo=empleado");
        if (!res.ok) return;
        repartidoresLista = await res.json();
        selectRepartidorEnvio.innerHTML = '<option value="">Sin repartidor asignado</option>';
        repartidoresLista.forEach(rep => {
            const opt = document.createElement("option");
            opt.value = rep.IdCliente;
            opt.textContent = rep.Nombre;
            selectRepartidorEnvio.appendChild(opt);
        });
    } catch (e) {
        console.error("Error repartidores:", e);
    }
}

async function cargarEnvios() {
    mostrarEstadoTabla(tbodyEnvios, {
        columnas: 7,
        tipo: "cargando",
        titulo: "Cargando envíos..."
    });

    try {
        const res = await fetchAutenticado("/delivery/envios");
        if (!res.ok) throw new Error("No se pudieron obtener los envíos.");
        enviosLista = await res.json();
        actualizarKpis();
        renderEnvios();
    } catch (err) {
        console.error(err);
        mostrarEstadoTabla(tbodyEnvios, {
            columnas: 7,
            tipo: "error",
            titulo: "Error al cargar envíos",
            descripcion: err.message
        });
    }
}

function actualizarKpis() {
    kpiPendientes.textContent = enviosLista.filter(e => e.Estado === "Pendiente").length;
    kpiPreparando.textContent = enviosLista.filter(e => e.Estado === "Preparando").length;
    kpiCamino.textContent = enviosLista.filter(e => e.Estado === "En camino").length;
    kpiEntregados.textContent = enviosLista.filter(e => e.Estado === "Entregado").length;
}

function renderEnvios() {
    const q = (buscarEnvio.value || "").trim().toLowerCase();
    const est = filtroEstadoEnvio.value;

    const filtrados = enviosLista.filter(e => {
        if (est && e.Estado !== est) return false;
        if (!q) return true;
        const texto = [
            `#${e.IdEnvio}`,
            `#${e.IdFactura}`,
            e.ClienteNombre,
            e.ZonaNombre,
            e.RepartidorNombre,
            e.DireccionEntrega
        ].join(" ").toLowerCase();
        return texto.includes(q);
    });

    contadorEnvios.textContent = `${filtrados.length} de ${enviosLista.length} envíos`;

    if (filtrados.length === 0) {
        mostrarEstadoTabla(tbodyEnvios, {
            columnas: 7,
            tipo: "vacio",
            titulo: "Sin envíos",
            descripcion: q || est ? "No hay envíos con esos filtros." : "Aún no se han registrado envíos."
        });
        return;
    }

    tbodyEnvios.innerHTML = "";
    filtrados.forEach(envio => {
        const tr = document.createElement("tr");
        tr.className = "socio-fila";
        tr.tabIndex = 0;
        tr.setAttribute("role", "button");

        const tdId = document.createElement("td");
        tdId.textContent = `#${envio.IdEnvio}`;

        const tdFac = document.createElement("td");
        tdFac.textContent = `Factura #${envio.IdFactura}`;

        const tdCli = document.createElement("td");
        tdCli.textContent = envio.ClienteNombre || envio.IdCliente;

        const tdZona = document.createElement("td");
        tdZona.textContent = `${envio.ZonaNombre || "Estándar"} (${formatoMoneda(envio.CostoEnvio)})`;

        const tdRep = document.createElement("td");
        tdRep.textContent = envio.RepartidorNombre || "Sin asignar";

        const tdEst = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = `status ${claseEstadoEnvio(envio.Estado)}`;
        badge.textContent = envio.Estado;
        tdEst.appendChild(badge);

        const tdChev = document.createElement("td");
        tdChev.className = "col-chevron";
        const btnChev = document.createElement("button");
        btnChev.type = "button";
        btnChev.className = "socio-chevron-btn";
        btnChev.setAttribute("aria-label", `Opciones del envío #${envio.IdEnvio}`);
        btnChev.innerHTML = '<i class="bi bi-chevron-right" aria-hidden="true"></i>';
        tdChev.appendChild(btnChev);

        const abrirOpciones = () => abrirModalOpcionesEnvio(envio);
        tr.addEventListener("click", abrirOpciones);
        tr.addEventListener("keydown", e => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                abrirOpciones();
            }
        });

        tr.append(tdId, tdFac, tdCli, tdZona, tdRep, tdEst, tdChev);
        tbodyEnvios.appendChild(tr);
    });
}

function abrirModalOpcionesEnvio(envio) {
    envioSeleccionado = envio;
    resumenEnvioModal.innerHTML = "";

    const info = [
        ["Envío", `#${envio.IdEnvio} (Factura #${envio.IdFactura})`],
        ["Cliente", `${envio.ClienteNombre || envio.IdCliente}${envio.ClienteTelefono ? ` · ${envio.ClienteTelefono}` : ""}`],
        ["Zona / Costo", `${envio.ZonaNombre || "Estándar"} · ${formatoMoneda(envio.CostoEnvio)}`],
        ["Dirección", envio.DireccionEntrega || "—"],
        ["Referencia", envio.ReferenciaEntrega || "—"],
        ["Estado actual", envio.Estado],
        ["Contra entrega (COD)", envio.PagoContraEntrega
            ? (envio.Cobrado ? `Cobrado (${formatoMoneda(envio.MontoCobrar)})` : `Pendiente cobro: ${formatoMoneda(envio.MontoCobrar)}`)
            : "No aplica"]
    ];

    info.forEach(([k, v]) => {
        const p = document.createElement("p");
        const strong = document.createElement("strong");
        strong.textContent = `${k}: `;
        const span = document.createElement("span");
        span.textContent = v;
        p.append(strong, span);
        resumenEnvioModal.appendChild(p);
    });

    selectRepartidorEnvio.value = envio.IdRepartidor || "";

    accionesEstadoEnvio.innerHTML = "";

    if (envio.Latitud !== null && envio.Longitud !== null) {
        const aMapa = document.createElement("a");
        aMapa.className = "btn-socio-opcion";
        aMapa.href = `https://www.google.com/maps?q=${encodeURIComponent(envio.Latitud)},${encodeURIComponent(envio.Longitud)}`;
        aMapa.target = "_blank";
        aMapa.rel = "noopener noreferrer";
        aMapa.innerHTML = '<i class="bi bi-geo-alt"></i> Abrir ubicación en mapa';
        accionesEstadoEnvio.appendChild(aMapa);
    }

    const siguientesEstados = ["Pendiente", "Preparando", "En camino", "Entregado", "Cancelado"];
    siguientesEstados.forEach(st => {
        if (st === envio.Estado) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `btn-socio-opcion ${st === "Cancelado" ? "btn-confirmar-peligro" : ""}`;
        btn.textContent = `Marcar como: ${st}`;
        btn.addEventListener("click", () => actualizarEnvio(envio.IdEnvio, st, false));
        accionesEstadoEnvio.appendChild(btn);
    });

    if (envio.PagoContraEntrega && !envio.Cobrado && envio.Estado !== "Cancelado") {
        const btnCod = document.createElement("button");
        btnCod.type = "button";
        btnCod.className = "btn-socio-opcion";
        btnCod.innerHTML = `<i class="bi bi-cash-stack"></i> Liquidar pago COD (${formatoMoneda(envio.MontoCobrar)}) y marcar Entregado`;
        btnCod.addEventListener("click", () => actualizarEnvio(envio.IdEnvio, "Entregado", true));
        accionesEstadoEnvio.appendChild(btnCod);
    }

    abrirModal(modalOpcionesEnvio);
}

selectRepartidorEnvio?.addEventListener("change", async () => {
    if (!envioSeleccionado || actualizando) return;
    await actualizarEnvio(envioSeleccionado.IdEnvio, envioSeleccionado.Estado, false, false);
});

async function actualizarEnvio(idEnvio, estado, liquidarPago = false, cerrarAlTerminar = true) {
    if (actualizando) return;
    actualizando = true;
    try {
        const res = await fetchAutenticado(`/delivery/envios/${encodeURIComponent(idEnvio)}/estado`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                estado,
                idRepartidor: selectRepartidorEnvio.value || null,
                liquidarPago
            })
        });
        const datos = await res.json();
        if (!res.ok) throw new Error(datos.mensaje || "No se pudo actualizar el envío.");

        SouvanicUI.notificar("Envío actualizado correctamente.", "success");
        window.SouvanicNeurona?.emitir("delivery:estado_actualizado", { idEnvio, estado });
        if (cerrarAlTerminar) cerrarModal(modalOpcionesEnvio);
        await cargarEnvios();
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        actualizando = false;
    }
}

btnNuevaZonaDelivery?.addEventListener("click", () => {
    formZonaDelivery.reset();
    abrirModal(modalZonaDelivery);
    nombreZonaInput.focus();
});

formZonaDelivery?.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = document.getElementById("guardarZonaBtn");
    btn.disabled = true;

    try {
        const res = await fetchAutenticado("/delivery/zonas", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                nombre: nombreZonaInput.value.trim(),
                tarifa: Number(tarifaZonaInput.value),
                tiempoEstimado: tiempoZonaInput.value.trim()
            })
        });
        const datos = await res.json();
        if (!res.ok) throw new Error(datos.mensaje || "No se pudo guardar la zona.");

        cerrarModal(modalZonaDelivery);
        SouvanicUI.notificar(`Zona "${datos.zona?.Nombre}" creada correctamente.`, "success");
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        btn.disabled = false;
    }
});

buscarEnvio?.addEventListener("input", renderEnvios);
filtroEstadoEnvio?.addEventListener("change", renderEnvios);

document.addEventListener("DOMContentLoaded", () => {
    cargarRepartidores();
    cargarEnvios();
});
