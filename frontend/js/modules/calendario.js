"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const gridEl = document.getElementById("calGrid");
    const tituloEl = document.getElementById("calMesTitulo");
    const detalleFechaEl = document.getElementById("calDetalleFecha");
    const detalleSubEl = document.getElementById("calDetalleSub");
    const detalleListaEl = document.getElementById("calDetalleLista");
    const btnMes = document.getElementById("calVistaMes");
    const btnSemana = document.getElementById("calVistaSemana");

    let vista = "mes";
    let fechaRef = new Date();
    let fechaSeleccionada = claveFecha(new Date());
    const eventosPorDia = new Map();

    function claveFecha(d) {
        const dt = d instanceof Date ? d : new Date(d);
        if (Number.isNaN(dt.getTime())) return "";
        const y = dt.getFullYear();
        const m = String(dt.getMonth() + 1).padStart(2, "0");
        const day = String(dt.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }

    function esc(v) {
        return String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function agregarEvento(fechaStr, ev) {
        const key = String(fechaStr || "").slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
        if (!eventosPorDia.has(key)) eventosPorDia.set(key, []);
        eventosPorDia.get(key).push(ev);
    }

    async function cargarEventosReales() {
        eventosPorDia.clear();
        const esAdmin = typeof esAdministrador === "function" && esAdministrador();

        const promesas = [
            fetchAutenticado("/delivery/envios").then(r => (r.ok ? r.json() : [])).catch(() => []),
            fetchAutenticado("/facturas").then(r => (r.ok ? r.json() : [])).catch(() => []),
            esAdmin ? fetchAutenticado("/compras").then(r => (r.ok ? r.json() : [])).catch(() => []) : Promise.resolve([])
        ];

        const [envios, facturas, compras] = await Promise.all(promesas);

        (Array.isArray(envios) ? envios : []).forEach(e => {
            agregarEvento(e.FechaCreacion, {
                clase: "sv-pill-delivery",
                titulo: `Envío #${e.IdEnvio} (${e.Estado})`,
                detalle: `${e.ClienteNombre || "Cliente"} · ${e.ZonaNombre || "Delivery"}`,
                href: "delivery.html"
            });
        });

        (Array.isArray(compras) ? compras : []).forEach(c => {
            agregarEvento(c.Fecha, {
                clase: "sv-pill-compra",
                titulo: `Compra #${c.IdCompra}`,
                detalle: `${c.ProveedorNombre || c.IdProveedor} · C$ ${Number(c.Total || 0).toFixed(2)}`,
                href: "compras.html"
            });
        });

        // Agrupar facturas por día para mantener limpio el calendario
        const ventasDia = new Map();
        (Array.isArray(facturas) ? facturas : []).forEach(f => {
            if (f.Estado === "Anulada") return;
            const k = String(f.Fecha || "").slice(0, 10);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
            const prev = ventasDia.get(k) || { count: 0, total: 0 };
            prev.count += 1;
            prev.total += Number(f.Total || 0);
            ventasDia.set(k, prev);
        });
        for (const [k, v] of ventasDia.entries()) {
            agregarEvento(k, {
                clase: "sv-pill-venta",
                titulo: `${v.count} venta(s) · C$ ${v.total.toFixed(2)}`,
                detalle: `Resumen comercial del día (${v.count} facturas emitidas)`,
                href: "historial-facturas.html"
            });
        }

        renderCalendario();
        mostrarDetalleDia(fechaSeleccionada);
    }

    function renderCalendario() {
        gridEl.innerHTML = "";
        const diasSemana = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
        diasSemana.forEach(d => {
            const hd = document.createElement("div");
            hd.className = "sv-cal-dia-semana";
            hd.textContent = d;
            gridEl.appendChild(hd);
        });

        const hoyKey = claveFecha(new Date());
        let celdas = [];

        if (vista === "mes") {
            const anio = fechaRef.getFullYear();
            const mes = fechaRef.getMonth();
            tituloEl.textContent = fechaRef.toLocaleDateString("es-NI", { month: "long", year: "numeric" });

            const primero = new Date(anio, mes, 1);
            const inicio = new Date(anio, mes, 1 - primero.getDay());
            for (let i = 0; i < 42; i++) {
                const d = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
                celdas.push({ fecha: d, enMes: d.getMonth() === mes });
            }
        } else {
            const inicioSem = new Date(fechaRef.getFullYear(), fechaRef.getMonth(), fechaRef.getDate() - fechaRef.getDay());
            const finSem = new Date(inicioSem.getFullYear(), inicioSem.getMonth(), inicioSem.getDate() + 6);
            tituloEl.textContent = `${inicioSem.toLocaleDateString("es-NI", { day: "numeric", month: "short" })} – ${finSem.toLocaleDateString("es-NI", { day: "numeric", month: "short", year: "numeric" })}`;
            for (let i = 0; i < 7; i++) {
                const d = new Date(inicioSem.getFullYear(), inicioSem.getMonth(), inicioSem.getDate() + i);
                celdas.push({ fecha: d, enMes: true });
            }
        }

        celdas.forEach(({ fecha, enMes }) => {
            const k = claveFecha(fecha);
            const cell = document.createElement("div");
            cell.className = "sv-cal-celda" +
                (!enMes ? " otra-mes" : "") +
                (k === hoyKey ? " es-hoy" : "") +
                (k === fechaSeleccionada ? " seleccionada" : "");

            const num = document.createElement("span");
            num.className = "sv-cal-num";
            num.textContent = String(fecha.getDate());
            cell.appendChild(num);

            const evs = eventosPorDia.get(k) || [];
            evs.slice(0, vista === "mes" ? 3 : 8).forEach(ev => {
                const pill = document.createElement("span");
                pill.className = `sv-cal-pill ${ev.clase}`;
                pill.textContent = ev.titulo;
                pill.title = `${ev.titulo} — ${ev.detalle}`;
                cell.appendChild(pill);
            });
            if (vista === "mes" && evs.length > 3) {
                const mas = document.createElement("span");
                mas.style.cssText = "font-size:10.5px;color:#64748b;font-weight:600;";
                mas.textContent = `+${evs.length - 3} más`;
                cell.appendChild(mas);
            }

            cell.addEventListener("click", () => {
                fechaSeleccionada = k;
                renderCalendario();
                mostrarDetalleDia(k);
            });

            gridEl.appendChild(cell);
        });
    }

    function mostrarDetalleDia(key) {
        detalleFechaEl.textContent = key || "Seleccioná un día";
        const evs = eventosPorDia.get(key) || [];
        detalleSubEl.textContent = evs.length > 0
            ? `${evs.length} evento(s) registrado(s) en esta fecha`
            : "Sin eventos registrados en esta fecha.";
        detalleListaEl.innerHTML = "";
        evs.forEach(ev => {
            const a = document.createElement("a");
            a.href = ev.href;
            a.style.cssText = "display:block;padding:10px 12px;border:1px solid #e2e8f0;border-radius:8px;text-decoration:none;color:#0f172a;background:#f8fafc;";
            a.innerHTML = `
                <div style="margin-bottom:4px;"><span class="sv-cal-pill ${ev.clase}">${esc(ev.titulo)}</span></div>
                <div style="font-size:12.5px;color:#475569;">${esc(ev.detalle)}</div>
            `;
            detalleListaEl.appendChild(a);
        });
    }

    document.getElementById("calBtnAnterior")?.addEventListener("click", () => {
        if (vista === "mes") fechaRef = new Date(fechaRef.getFullYear(), fechaRef.getMonth() - 1, 1);
        else fechaRef = new Date(fechaRef.getFullYear(), fechaRef.getMonth(), fechaRef.getDate() - 7);
        renderCalendario();
    });

    document.getElementById("calBtnSiguiente")?.addEventListener("click", () => {
        if (vista === "mes") fechaRef = new Date(fechaRef.getFullYear(), fechaRef.getMonth() + 1, 1);
        else fechaRef = new Date(fechaRef.getFullYear(), fechaRef.getMonth(), fechaRef.getDate() + 7);
        renderCalendario();
    });

    document.getElementById("calBtnHoy")?.addEventListener("click", () => {
        fechaRef = new Date();
        fechaSeleccionada = claveFecha(fechaRef);
        renderCalendario();
        mostrarDetalleDia(fechaSeleccionada);
    });

    btnMes?.addEventListener("click", () => {
        vista = "mes";
        btnMes.className = "btn-primario";
        btnSemana.className = "btn-secundario";
        renderCalendario();
    });

    btnSemana?.addEventListener("click", () => {
        vista = "semana";
        btnSemana.className = "btn-primario";
        btnMes.className = "btn-secundario";
        renderCalendario();
    });

    cargarEventosReales();
});
