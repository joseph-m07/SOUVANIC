"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const tbody = document.getElementById("tbodyTraslados");
    const modalNuevo = document.getElementById("modalNuevoTraslado");
    const modalDet = document.getElementById("modalDetalleTraslado");
    const selOrigen = document.getElementById("trasOrigen");
    const selDestino = document.getElementById("trasDestino");
    const selProd = document.getElementById("trasProducto");
    const listaDiv = document.getElementById("listaItemsTraslado");

    let sucursales = [];
    let itemsDraft = [];

    function esc(v) {
        return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    async function cargarCatalogos() {
        const [rSuc, rProd] = await Promise.all([
            fetchAutenticado("/sucursales"),
            fetchAutenticado("/productos")
        ]);
        if (rSuc.ok) {
            sucursales = (await rSuc.json()).filter(s => s.Activa);
            selOrigen.innerHTML = "";
            selDestino.innerHTML = "";
            sucursales.forEach(s => {
                const o1 = document.createElement("option");
                o1.value = s.IdSucursal;
                o1.textContent = s.Nombre;
                selOrigen.appendChild(o1);
                const o2 = document.createElement("option");
                o2.value = s.IdSucursal;
                o2.textContent = s.Nombre;
                selDestino.appendChild(o2);
            });
            if (selDestino.options.length > 1) selDestino.selectedIndex = 1;
        }
        if (rProd.ok) {
            const prods = (await rProd.json()).filter(p => p.Activo);
            selProd.innerHTML = "";
            prods.forEach(p => {
                const o = document.createElement("option");
                o.value = p.CodigoProducto;
                o.dataset.nombre = p.Nombre;
                o.textContent = `${p.Nombre} (${p.CodigoProducto})`;
                selProd.appendChild(o);
            });
        }
    }

    function renderDraft() {
        if (itemsDraft.length === 0) {
            listaDiv.innerHTML = '<span style="font-size:12.5px;color:#64748b;">Aún no agregaste productos.</span>';
            return;
        }
        listaDiv.innerHTML = "";
        itemsDraft.forEach((it, idx) => {
            const row = document.createElement("div");
            row.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:4px 6px;border-bottom:1px solid #f1f5f9;font-size:13px;";
            row.innerHTML = `<span><strong>${esc(it.nombre)}</strong> · ${it.cantidad} unid.</span>`;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-icono-factura";
            btn.innerHTML = '<i class="bi bi-trash"></i>';
            btn.addEventListener("click", () => {
                itemsDraft.splice(idx, 1);
                renderDraft();
            });
            row.appendChild(btn);
            listaDiv.appendChild(row);
        });
    }

    document.getElementById("btnAgregarItemTras")?.addEventListener("click", () => {
        const codigo = selProd.value;
        const opt = selProd.options[selProd.selectedIndex];
        const cantidad = Number(document.getElementById("trasCantidad").value);
        if (!codigo || !Number.isFinite(cantidad) || cantidad <= 0) {
            return SouvanicUI.notificar("Indicá producto y cantidad válida.", "warning");
        }
        itemsDraft.push({ codigo, nombre: opt?.dataset.nombre || codigo, cantidad });
        renderDraft();
    });

    async function cargarTraslados() {
        try {
            const res = await fetchAutenticado("/traslados");
            if (!res.ok) throw new Error("No se pudieron cargar los traslados");
            const data = await res.json();
            tbody.innerHTML = "";
            if (!Array.isArray(data) || data.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" class="texto-secundario">No hay traslados registrados.</td></tr>';
                return;
            }
            data.forEach(t => {
                const tr = document.createElement("tr");
                tr.className = "socio-fila";
                tr.innerHTML = `
                    <td><strong>#${t.IdTraslado}</strong></td>
                    <td>${esc(t.SucursalOrigenNombre || t.IdSucursalOrigen)}</td>
                    <td>${esc(t.SucursalDestinoNombre || t.IdSucursalDestino)}</td>
                    <td>${String(t.FechaCreacion || "").slice(0, 16)}</td>
                    <td><span class="badge-estado">${esc(t.Estado)}</span></td>
                    <td class="col-chevron"><button type="button" class="socio-chevron-btn" aria-label="Ver detalle"><i class="bi bi-chevron-right"></i></button></td>
                `;
                tr.addEventListener("click", () => abrirDetalle(t.IdTraslado));
                tbody.appendChild(tr);
            });
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="6" class="celda-error">${esc(err.message)}</td></tr>`;
        }
    }

    async function abrirDetalle(id) {
        const res = await fetchAutenticado(`/traslados/${id}`);
        if (!res.ok) return SouvanicUI.notificar("No se pudo cargar el detalle.", "error");
        const data = await res.json();
        const t = data.traslado;

        document.getElementById("detTrasTitulo").textContent = `Traslado #${t.IdTraslado}`;
        document.getElementById("detTrasMeta").textContent = `${t.SucursalOrigenNombre} → ${t.SucursalDestinoNombre} · Estado: ${t.Estado}`;

        const cont = document.getElementById("detTrasContenido");
        cont.innerHTML = "";
        const inputsRec = [];
        (data.detalle || []).forEach(d => {
            const row = document.createElement("div");
            row.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:8px;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:6px;font-size:13px;";
            row.innerHTML = `<span><strong>${esc(d.ProductoNombre || d.CodigoProducto)}</strong> · Desp: ${d.CantidadDespachada}${t.Estado.startsWith("Recibido") ? ` · Rec: ${d.CantidadRecibida} · Dif: ${d.Diferencia}` : ""}</span>`;
            if (t.Estado === "Despachado") {
                const inp = document.createElement("input");
                inp.type = "number";
                inp.step = "0.001";
                inp.min = "0";
                inp.max = String(d.CantidadDespachada);
                inp.value = String(d.CantidadDespachada);
                inp.style.width = "90px";
                inputsRec.push({ codigo: d.CodigoProducto, inp });
                row.appendChild(inp);
            }
            cont.appendChild(row);
        });

        const acc = document.getElementById("detTrasAcciones");
        acc.innerHTML = "";

        if (["Borrador", "PendienteAutorizacion"].includes(t.Estado)) {
            const btnDesp = document.createElement("button");
            btnDesp.type = "button";
            btnDesp.className = "btn-primario";
            btnDesp.textContent = "Confirmar despacho";
            btnDesp.addEventListener("click", async () => {
                const r = await fetchAutenticado(`/traslados/${t.IdTraslado}/despachar`, { method: "POST" });
                const dd = await r.json();
                if (!r.ok) return SouvanicUI.notificar(dd.mensaje || "Error", "error");
                SouvanicUI.notificar(dd.mensaje, "success");
                modalDet.classList.remove("active");
                cargarTraslados();
            });
            const btnCanc = document.createElement("button");
            btnCanc.type = "button";
            btnCanc.className = "cancel-btn";
            btnCanc.textContent = "Cancelar traslado";
            btnCanc.addEventListener("click", async () => {
                const r = await fetchAutenticado(`/traslados/${t.IdTraslado}/cancelar`, { method: "POST" });
                const dd = await r.json();
                if (!r.ok) return SouvanicUI.notificar(dd.mensaje || "Error", "error");
                SouvanicUI.notificar(dd.mensaje, "success");
                modalDet.classList.remove("active");
                cargarTraslados();
            });
            acc.append(btnDesp, btnCanc);
        }

        if (t.Estado === "Despachado") {
            const btnRec = document.createElement("button");
            btnRec.type = "button";
            btnRec.className = "btn-primario";
            btnRec.textContent = "Confirmar recepción";
            btnRec.addEventListener("click", async () => {
                const items = inputsRec.map(x => ({ codigo: x.codigo, cantidadRecibida: Number(x.inp.value) }));
                const r = await fetchAutenticado(`/traslados/${t.IdTraslado}/recibir`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ items })
                });
                const dd = await r.json();
                if (!r.ok) return SouvanicUI.notificar(dd.mensaje || "Error", "error");
                SouvanicUI.notificar(dd.mensaje, "success");
                modalDet.classList.remove("active");
                cargarTraslados();
            });
            acc.appendChild(btnRec);
        }

        modalDet.classList.add("active");
    }

    document.getElementById("btnNuevoTraslado")?.addEventListener("click", () => {
        itemsDraft = [];
        renderDraft();
        modalNuevo.classList.add("active");
    });
    document.getElementById("cerrarModalTraslado")?.addEventListener("click", () => modalNuevo.classList.remove("active"));
    document.getElementById("cancelarModalTraslado")?.addEventListener("click", () => modalNuevo.classList.remove("active"));
    document.getElementById("cerrarDetTraslado")?.addEventListener("click", () => modalDet.classList.remove("active"));

    document.getElementById("formNuevoTraslado")?.addEventListener("submit", async e => {
        e.preventDefault();
        if (itemsDraft.length === 0) return SouvanicUI.notificar("Agregá al menos un producto.", "warning");
        const res = await fetchAutenticado("/traslados", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                idSucursalOrigen: Number(selOrigen.value),
                idSucursalDestino: Number(selDestino.value),
                observaciones: document.getElementById("trasObs").value.trim(),
                items: itemsDraft
            })
        });
        const data = await res.json();
        if (!res.ok) return SouvanicUI.notificar(data.mensaje || "No se pudo crear el traslado.", "error");
        SouvanicUI.notificar(data.mensaje, "success");
        modalNuevo.classList.remove("active");
        cargarTraslados();
    });

    cargarCatalogos().then(cargarTraslados);
});
