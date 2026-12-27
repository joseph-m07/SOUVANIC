"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const tbody = document.getElementById("tbodyRecepciones");
    const buscarInput = document.getElementById("buscarRecepcion");
    const modalNueva = document.getElementById("modalNuevaRecepcion");
    const modalDet = document.getElementById("modalDetalleRecepcion");
    const recModalidad = document.getElementById("recModalidad");
    const wrapSucDest = document.getElementById("wrapRecSucursalDestino");
    const selSucDest = document.getElementById("recSucursalDestino");
    const selProveedor = document.getElementById("recProveedor");
    const selProducto = document.getElementById("recItemProducto");
    const listaItemsDiv = document.getElementById("listaItemsRecepcion");

    let recepciones = [];
    let sucursales = [];
    let itemsDraft = [];

    const esGlobal = typeof esUsuarioGlobal === "function" && esUsuarioGlobal();
    if (!esGlobal && recModalidad) {
        recModalidad.value = "Directa";
        recModalidad.disabled = true;
        wrapSucDest.hidden = false;
    }

    function esc(v) {
        return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    async function cargarCatalogos() {
        const [rSuc, rCli, rProd] = await Promise.all([
            fetchAutenticado("/sucursales"),
            fetchAutenticado("/clientes"),
            fetchAutenticado("/productos")
        ]);
        if (rSuc.ok) {
            sucursales = (await rSuc.json()).filter(s => s.Activa);
            selSucDest.innerHTML = "";
            sucursales.forEach(s => {
                const o = document.createElement("option");
                o.value = s.IdSucursal;
                o.textContent = s.Nombre;
                selSucDest.appendChild(o);
            });
        }
        if (rCli.ok) {
            const socios = await rCli.json();
            const provs = socios.filter(c => c.EsProveedor);
            selProveedor.innerHTML = '<option value="">Seleccioná proveedor...</option>';
            (provs.length > 0 ? provs : socios).forEach(p => {
                const o = document.createElement("option");
                o.value = p.IdCliente;
                o.textContent = `${p.Nombre} (${p.IdCliente})`;
                selProveedor.appendChild(o);
            });
        }
        if (rProd.ok) {
            const prods = (await rProd.json()).filter(p => p.Activo);
            selProducto.innerHTML = "";
            prods.forEach(p => {
                const o = document.createElement("option");
                o.value = p.CodigoProducto;
                o.dataset.costo = p.Costo || 0;
                o.dataset.nombre = p.Nombre;
                o.textContent = `${p.Nombre} (${p.CodigoProducto})`;
                selProducto.appendChild(o);
            });
            if (selProducto.options.length > 0) {
                document.getElementById("recItemCosto").value = selProducto.options[0].dataset.costo || 0;
            }
        }
    }

    selProducto?.addEventListener("change", () => {
        const opt = selProducto.options[selProducto.selectedIndex];
        if (opt) document.getElementById("recItemCosto").value = opt.dataset.costo || 0;
    });

    recModalidad?.addEventListener("change", () => {
        wrapSucDest.hidden = recModalidad.value !== "Directa";
    });

    function renderItemsDraft() {
        if (itemsDraft.length === 0) {
            listaItemsDiv.innerHTML = '<span style="font-size:12.5px;color:#64748b;">Aún no agregaste productos.</span>';
            return;
        }
        listaItemsDiv.innerHTML = "";
        itemsDraft.forEach((it, idx) => {
            const row = document.createElement("div");
            row.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:4px 6px;border-bottom:1px solid #f1f5f9;font-size:13px;";
            row.innerHTML = `<span><strong>${esc(it.nombre)}</strong> · ${it.cantidad} unid. × C$ ${Number(it.costoUnitario).toFixed(2)}</span>`;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-icono-factura";
            btn.title = "Quitar";
            btn.innerHTML = '<i class="bi bi-trash"></i>';
            btn.addEventListener("click", () => {
                itemsDraft.splice(idx, 1);
                renderItemsDraft();
            });
            row.appendChild(btn);
            listaItemsDiv.appendChild(row);
        });
    }

    document.getElementById("btnAgregarItemRec")?.addEventListener("click", () => {
        const opt = selProducto.options[selProducto.selectedIndex];
        const codigo = selProducto.value;
        const cantidad = Number(document.getElementById("recItemCantidad").value);
        const costoUnitario = Number(document.getElementById("recItemCosto").value);
        if (!codigo || !Number.isFinite(cantidad) || cantidad <= 0) {
            SouvanicUI.notificar("Indicá producto y cantidad válida.", "warning");
            return;
        }
        itemsDraft.push({ codigo, nombre: opt?.dataset.nombre || codigo, cantidad, costoUnitario: Math.max(0, costoUnitario) });
        renderItemsDraft();
    });

    async function cargarRecepciones() {
        try {
            const r = await fetchAutenticado("/recepciones");
            if (!r.ok) throw new Error("No se pudieron cargar las recepciones");
            recepciones = await r.json();
            renderTabla();
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="7" class="celda-error">${esc(err.message)}</td></tr>`;
        }
    }

    function renderTabla() {
        const q = (buscarInput.value || "").toLowerCase().trim();
        const filtradas = recepciones.filter(r =>
            !q ||
            String(r.IdRecepcion).includes(q) ||
            String(r.ProveedorNombre || "").toLowerCase().includes(q) ||
            String(r.NumeroDocumento || "").toLowerCase().includes(q)
        );
        tbody.innerHTML = "";
        if (filtradas.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="texto-secundario">No hay recepciones registradas.</td></tr>';
            return;
        }
        filtradas.forEach(r => {
            const tr = document.createElement("tr");
            tr.className = "socio-fila";
            tr.tabIndex = 0;
            const destinoTxt = r.Modalidad === "Directa"
                ? `🏪 ${r.SucursalDestinoNombre || "Tienda"}`
                : `👤 ${r.NombreRecibe || "Encargada"}`;
            tr.innerHTML = `
                <td><strong>#${r.IdRecepcion}</strong><br><small>${String(r.FechaRecepcion || "").slice(0, 16)}</small></td>
                <td>${esc(r.Modalidad)}</td>
                <td>${esc(r.ProveedorNombre || r.IdProveedor)}</td>
                <td>${esc(destinoTxt)}</td>
                <td>C$ ${Number(r.Total || 0).toFixed(2)}</td>
                <td><span class="badge-estado">${esc(r.Estado)}</span></td>
                <td class="col-chevron"><button type="button" class="socio-chevron-btn" aria-label="Ver detalle"><i class="bi bi-chevron-right"></i></button></td>
            `;
            tr.addEventListener("click", () => abrirDetalle(r.IdRecepcion));
            tbody.appendChild(tr);
        });
    }

    async function abrirDetalle(id) {
        const res = await fetchAutenticado(`/recepciones/${id}`);
        if (!res.ok) return SouvanicUI.notificar("No se pudo cargar el detalle.", "error");
        const data = await res.json();
        const rec = data.recepcion;
        document.getElementById("detRecTitulo").textContent = `Recepción #${rec.IdRecepcion} (${rec.Modalidad})`;
        document.getElementById("detRecMeta").textContent = `Proveedor: ${rec.ProveedorNombre || rec.IdProveedor} · Recibe: ${rec.NombreRecibe || "-"} · Estado: ${rec.Estado}`;

        const cont = document.getElementById("detRecContenido");
        cont.innerHTML = "<h3 style='font-size:14px;margin:0 0 6px;'>Detalle de productos</h3>";
        const ul = document.createElement("div");
        (data.detalle || []).forEach(d => {
            const pend = Math.max(0, Number(d.CantidadRecibida) - Number(d.CantidadDistribuida));
            const row = document.createElement("div");
            row.style.cssText = "padding:8px;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:6px;font-size:13px;";
            row.innerHTML = `<strong>${esc(d.ProductoNombre || d.CodigoProducto)}</strong> — Recibidas: ${d.CantidadRecibida} · Distribuidas: ${d.CantidadDistribuida} · <strong>Pendiente: ${pend}</strong>`;
            if (esGlobal && pend > 0 && rec.Modalidad === "Encargada") {
                const formDist = document.createElement("div");
                formDist.style.cssText = "display:flex;gap:8px;margin-top:6px;align-items:center;";
                const selS = document.createElement("select");
                sucursales.forEach(s => {
                    const o = document.createElement("option");
                    o.value = s.IdSucursal;
                    o.textContent = s.Nombre;
                    selS.appendChild(o);
                });
                const inpC = document.createElement("input");
                inpC.type = "number";
                inpC.step = "0.001";
                inpC.min = "0.001";
                inpC.max = String(pend);
                inpC.value = String(pend);
                inpC.style.width = "90px";
                const btnD = document.createElement("button");
                btnD.type = "button";
                btnD.className = "btn-primario";
                btnD.textContent = "Asignar a tienda";
                btnD.addEventListener("click", async () => {
                    const rDist = await fetchAutenticado(`/recepciones/${rec.IdRecepcion}/distribuir`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            distribuciones: [{
                                idDetalleRecepcion: d.IdDetalleRecepcion,
                                idSucursal: Number(selS.value),
                                cantidad: Number(inpC.value)
                            }]
                        })
                    });
                    const dd = await rDist.json();
                    if (!rDist.ok) return SouvanicUI.notificar(dd.mensaje || "Error al distribuir", "error");
                    SouvanicUI.notificar("Mercancía distribuida a la sucursal.", "success");
                    await abrirDetalle(rec.IdRecepcion);
                    await cargarRecepciones();
                });
                formDist.append(selS, inpC, btnD);
                row.appendChild(formDist);
            }
            ul.appendChild(row);
        });
        cont.appendChild(ul);

        if ((data.distribuciones || []).length > 0) {
            const hDist = document.createElement("h3");
            hDist.style.cssText = "font-size:14px;margin:12px 0 6px;";
            hDist.textContent = "Historial de distribuciones";
            cont.appendChild(hDist);
            data.distribuciones.forEach(dr => {
                const p = document.createElement("p");
                p.style.cssText = "font-size:12.5px;margin:3px 0;color:#334155;";
                p.textContent = `• ${dr.ProductoNombre || dr.CodigoProducto}: ${dr.Cantidad} unid. → ${dr.SucursalNombre} (Entrega: ${dr.NombreEntrega || "-"})`;
                cont.appendChild(p);
            });
        }

        modalDet.classList.add("active");
    }

    document.getElementById("btnNuevaRecepcion")?.addEventListener("click", () => {
        const u = JSON.parse(sessionStorage.getItem("usuario") || "{}");
        document.getElementById("recNombreRecibe").value = u.nombre || "";
        itemsDraft = [];
        renderItemsDraft();
        modalNueva.classList.add("active");
    });

    document.getElementById("cerrarModalRecepcion")?.addEventListener("click", () => modalNueva.classList.remove("active"));
    document.getElementById("cancelarModalRecepcion")?.addEventListener("click", () => modalNueva.classList.remove("active"));
    document.getElementById("cerrarModalDetRecepcion")?.addEventListener("click", () => modalDet.classList.remove("active"));
    buscarInput?.addEventListener("input", renderTabla);

    document.getElementById("formNuevaRecepcion")?.addEventListener("submit", async e => {
        e.preventDefault();
        if (itemsDraft.length === 0) return SouvanicUI.notificar("Agregá al menos un producto.", "warning");
        const payload = {
            modalidad: recModalidad.value,
            idSucursalDestino: recModalidad.value === "Directa" ? Number(selSucDest.value) : null,
            idProveedor: selProveedor.value,
            numeroDocumento: document.getElementById("recDocumento").value.trim(),
            nombreRecibe: document.getElementById("recNombreRecibe").value.trim(),
            observaciones: document.getElementById("recObservaciones").value.trim(),
            items: itemsDraft
        };
        const res = await fetchAutenticado("/recepciones", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) return SouvanicUI.notificar(data.mensaje || "No se pudo registrar.", "error");
        SouvanicUI.notificar(data.mensaje, "success");
        modalNueva.classList.remove("active");
        await cargarRecepciones();
    });

    cargarCatalogos().then(cargarRecepciones);
});
