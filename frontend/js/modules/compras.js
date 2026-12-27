"use strict";

if (!sessionStorage.getItem("token")) {
    window.location.replace("index.html");
}

const btnNuevaCompra = document.getElementById("btnNuevaCompra");
const buscarCompra = document.getElementById("buscarCompra");
const contadorCompras = document.getElementById("contadorCompras");
const tbodyCompras = document.getElementById("tbodyCompras");

const modalNuevaCompra = document.getElementById("modalNuevaCompra");
const formNuevaCompra = document.getElementById("formNuevaCompra");
const compraProveedor = document.getElementById("compraProveedor");
const compraDocumento = document.getElementById("compraDocumento");
const compraProducto = document.getElementById("compraProducto");
const compraCantidad = document.getElementById("compraCantidad");
const compraCosto = document.getElementById("compraCosto");
const btnAgregarItemCompra = document.getElementById("btnAgregarItemCompra");
const tbodyItemsCompra = document.getElementById("tbodyItemsCompra");
const totalCompraTexto = document.getElementById("totalCompraTexto");
const compraObservaciones = document.getElementById("compraObservaciones");

const modalDetalleCompra = document.getElementById("modalDetalleCompra");
const contenidoDetalleCompra = document.getElementById("contenidoDetalleCompra");

let comprasLista = [];
let productosCatalogo = [];
let itemsCompra = [];
let guardando = false;

if (esAdministrador() && btnNuevaCompra) {
    btnNuevaCompra.hidden = false;
}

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

document.getElementById("cerrarModalCompra")?.addEventListener("click", () => cerrarModal(modalNuevaCompra));
document.getElementById("cancelarCompra")?.addEventListener("click", () => cerrarModal(modalNuevaCompra));
document.getElementById("cerrarDetalleCompra")?.addEventListener("click", () => cerrarModal(modalDetalleCompra));

[modalNuevaCompra, modalDetalleCompra].forEach(m => window.registrarCierreModal?.(m));

async function cargarCatalogos() {
    try {
        const [rProv, rProd] = await Promise.all([
            fetchAutenticado("/clientes?tipo=proveedor"),
            fetchAutenticado("/productos")
        ]);
        if (rProv.ok) {
            const provs = await rProv.json();
            compraProveedor.innerHTML = '<option value="">Seleccionar proveedor</option>';
            provs.forEach(p => {
                const o = document.createElement("option");
                o.value = p.IdCliente;
                o.textContent = `${p.Nombre} (${p.IdCliente})`;
                compraProveedor.appendChild(o);
            });
        }
        if (rProd.ok) {
            productosCatalogo = await rProd.json();
            compraProducto.innerHTML = '<option value="">Seleccionar producto</option>';
            productosCatalogo.forEach(pr => {
                const o = document.createElement("option");
                o.value = pr.CodigoProducto;
                o.textContent = `${pr.Nombre} (${pr.CodigoProducto})`;
                compraProducto.appendChild(o);
            });
        }
    } catch (e) {
        console.error(e);
    }
}

compraProducto?.addEventListener("change", () => {
    const prod = productosCatalogo.find(p => p.CodigoProducto === compraProducto.value);
    if (prod) {
        compraCosto.value = Number(prod.Costo || prod.Precio || 0).toFixed(2);
    }
});

function renderItemsCompra() {
    tbodyItemsCompra.innerHTML = "";
    let total = 0;

    itemsCompra.forEach((it, idx) => {
        total += it.subtotal;
        const tr = document.createElement("tr");

        const tdNom = document.createElement("td");
        tdNom.textContent = `${it.nombre} (${it.codigo})`;

        const tdCant = document.createElement("td");
        tdCant.textContent = it.cantidad;

        const tdCosto = document.createElement("td");
        tdCosto.textContent = formatoMoneda(it.costoUnitario);

        const tdSub = document.createElement("td");
        tdSub.textContent = formatoMoneda(it.subtotal);

        const tdAcc = document.createElement("td");
        const btnDel = document.createElement("button");
        btnDel.type = "button";
        btnDel.className = "btn-cancelar";
        btnDel.innerHTML = '<i class="bi bi-trash"></i>';
        btnDel.addEventListener("click", () => {
            itemsCompra.splice(idx, 1);
            renderItemsCompra();
        });
        tdAcc.appendChild(btnDel);

        tr.append(tdNom, tdCant, tdCosto, tdSub, tdAcc);
        tbodyItemsCompra.appendChild(tr);
    });

    totalCompraTexto.textContent = formatoMoneda(total);
}

btnAgregarItemCompra?.addEventListener("click", () => {
    const cod = compraProducto.value;
    const cant = Number(compraCantidad.value);
    const costo = Number(compraCosto.value);
    const prod = productosCatalogo.find(p => p.CodigoProducto === cod);

    if (!prod || !Number.isFinite(cant) || cant <= 0 || !Number.isFinite(costo) || costo < 0) {
        SouvanicUI.notificar("Seleccioná un producto, cantidad válida y costo.", "warning");
        return;
    }

    const subtotal = Math.round((cant * costo + Number.EPSILON) * 100) / 100;
    itemsCompra.push({ codigo: cod, nombre: prod.Nombre, cantidad: cant, costoUnitario: costo, subtotal });
    renderItemsCompra();
    compraProducto.value = "";
    compraCantidad.value = "1";
    compraCosto.value = "";
});

async function cargarCompras() {
    mostrarEstadoTabla(tbodyCompras, { columnas: 6, tipo: "cargando", titulo: "Cargando compras..." });
    try {
        const res = await fetchAutenticado("/compras");
        if (!res.ok) throw new Error("No se pudieron cargar las compras.");
        comprasLista = await res.json();
        renderCompras();
    } catch (e) {
        mostrarEstadoTabla(tbodyCompras, { columnas: 6, tipo: "error", titulo: "Error", descripcion: e.message });
    }
}

function renderCompras() {
    const q = (buscarCompra.value || "").trim().toLowerCase();
    const filtradas = comprasLista.filter(c => {
        if (!q) return true;
        return [c.IdCompra, c.ProveedorNombre, c.NumeroDocumento].join(" ").toLowerCase().includes(q);
    });

    contadorCompras.textContent = `${filtradas.length} de ${comprasLista.length} compras`;

    if (filtradas.length === 0) {
        mostrarEstadoTabla(tbodyCompras, { columnas: 6, tipo: "vacio", titulo: "Sin compras registradas" });
        return;
    }

    tbodyCompras.innerHTML = "";
    filtradas.forEach(c => {
        const tr = document.createElement("tr");
        tr.className = "socio-fila";
        tr.tabIndex = 0;
        tr.setAttribute("role", "button");

        const tdId = document.createElement("td");
        tdId.textContent = `#${c.IdCompra}`;

        const tdProv = document.createElement("td");
        tdProv.textContent = c.ProveedorNombre || c.IdProveedor;

        const tdDoc = document.createElement("td");
        tdDoc.textContent = c.NumeroDocumento || "—";

        const tdFecha = document.createElement("td");
        tdFecha.textContent = formatoFecha(c.Fecha);

        const tdTot = document.createElement("td");
        tdTot.style.textAlign = "right";
        tdTot.className = "celda-dinero";
        tdTot.textContent = formatoMoneda(c.Total);

        const tdChev = document.createElement("td");
        tdChev.className = "col-chevron";
        tdChev.innerHTML = '<button type="button" class="socio-chevron-btn" aria-label="Ver detalle"><i class="bi bi-chevron-right"></i></button>';

        const abrir = async () => {
            try {
                const res = await fetchAutenticado(`/compras/${encodeURIComponent(c.IdCompra)}`);
                if (!res.ok) return;
                const { compra, detalle } = await res.json();
                contenidoDetalleCompra.innerHTML = "";
                const resDiv = document.createElement("div");
                resDiv.className = "socio-opciones-resumen";
                resDiv.innerHTML = `
                    <p><strong>Compra:</strong> <span>#${compra.IdCompra}</span></p>
                    <p><strong>Proveedor:</strong> <span>${compra.ProveedorNombre || compra.IdProveedor}</span></p>
                    <p><strong>Documento:</strong> <span>${compra.NumeroDocumento || "—"}</span></p>
                    <p><strong>Total:</strong> <span>${formatoMoneda(compra.Total)}</span></p>
                `;
                contenidoDetalleCompra.appendChild(resDiv);

                const tbl = document.createElement("table");
                tbl.className = "tabla-moderna";
                tbl.style.marginTop = "12px";
                tbl.innerHTML = "<thead><tr><th>Producto</th><th>Cant.</th><th>Costo</th><th>Subtotal</th></tr></thead><tbody></tbody>";
                const tb = tbl.querySelector("tbody");
                detalle.forEach(d => {
                    const row = document.createElement("tr");
                    const t1 = document.createElement("td"); t1.textContent = d.ProductoNombre || d.CodigoProducto;
                    const t2 = document.createElement("td"); t2.textContent = d.Cantidad;
                    const t3 = document.createElement("td"); t3.textContent = formatoMoneda(d.CostoUnitario);
                    const t4 = document.createElement("td"); t4.textContent = formatoMoneda(d.Subtotal);
                    row.append(t1, t2, t3, t4);
                    tb.appendChild(row);
                });
                contenidoDetalleCompra.appendChild(tbl);
                abrirModal(modalDetalleCompra);
            } catch (err) {
                console.error(err);
            }
        };

        tr.addEventListener("click", abrir);
        tr.append(tdId, tdProv, tdDoc, tdFecha, tdTot, tdChev);
        tbodyCompras.appendChild(tr);
    });
}

btnNuevaCompra?.addEventListener("click", () => {
    formNuevaCompra.reset();
    itemsCompra = [];
    renderItemsCompra();
    abrirModal(modalNuevaCompra);
});

formNuevaCompra?.addEventListener("submit", async e => {
    e.preventDefault();
    if (guardando) return;
    if (!compraProveedor.value || itemsCompra.length === 0) {
        SouvanicUI.notificar("Seleccioná un proveedor y agregá al menos un producto.", "warning");
        return;
    }

    guardando = true;
    const btn = document.getElementById("guardarCompraBtn");
    btn.disabled = true;

    try {
        const res = await fetchAutenticado("/compras", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                idProveedor: compraProveedor.value,
                numeroDocumento: compraDocumento.value.trim(),
                observaciones: compraObservaciones.value.trim(),
                items: itemsCompra
            })
        });
        const datos = await res.json();
        if (!res.ok) throw new Error(datos.mensaje || "No se pudo registrar la compra.");

        cerrarModal(modalNuevaCompra);
        SouvanicUI.notificar("Compra registrada y stock actualizado.", "success");
        await cargarCompras();
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        guardando = false;
        btn.disabled = false;
    }
});

buscarCompra?.addEventListener("input", renderCompras);

document.addEventListener("DOMContentLoaded", () => {
    cargarCatalogos();
    cargarCompras();
});
