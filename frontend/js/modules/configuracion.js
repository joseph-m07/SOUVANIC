"use strict";

if (!sessionStorage.getItem("token")) {
    window.location.replace("index.html");
}

const formNegocio = document.getElementById("formNegocio");
const negNombre = document.getElementById("negNombre");
const negRuc = document.getElementById("negRuc");
const negTelefono = document.getElementById("negTelefono");
const negDireccion = document.getElementById("negDireccion");
const negMensaje = document.getElementById("negMensaje");

const tbodyUsuarios = document.getElementById("tbodyUsuarios");
const tbodyNeurona = document.getElementById("tbodyNeurona");
const btnNuevoUsuario = document.getElementById("btnNuevoUsuario");
const btnRefrescarNeurona = document.getElementById("btnRefrescarNeurona");

const modalNuevoUsuario = document.getElementById("modalNuevoUsuario");
const formNuevoUsuario = document.getElementById("formNuevoUsuario");

function abrirModal(m) { if (m) { m.hidden = false; m.classList.add("active"); } }
function cerrarModal(m) { if (m) { m.classList.remove("active"); m.hidden = true; } }

document.getElementById("cerrarModalUsuario")?.addEventListener("click", () => cerrarModal(modalNuevoUsuario));
document.getElementById("cancelarUsuario")?.addEventListener("click", () => cerrarModal(modalNuevoUsuario));

async function cargarNegocio() {
    try {
        const res = await fetchAutenticado("/configuracion/negocio");
        if (!res.ok) throw new Error("No se pudieron cargar los datos del negocio.");
        const d = await res.json();
        negNombre.value = d.NombreNegocio || "";
        negRuc.value = d.RUC || "";
        negTelefono.value = d.Telefono || "";
        negDireccion.value = d.Direccion || "";
        negMensaje.value = d.MensajeVoucher || "";
    } catch (e) {
        SouvanicUI.notificar(e.message || "Error al cargar configuración.", "error");
    }
}

formNegocio?.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = document.getElementById("btnGuardarNegocio");
    btn.disabled = true;
    try {
        const res = await fetchAutenticado("/configuracion/negocio", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                nombreNegocio: negNombre.value.trim(),
                ruc: negRuc.value.trim(),
                telefono: negTelefono.value.trim(),
                direccion: negDireccion.value.trim(),
                mensajeVoucher: negMensaje.value.trim()
            })
        });
        const datos = await res.json();
        if (!res.ok) throw new Error(datos.mensaje || "No se pudo guardar.");
        SouvanicUI.notificar("Datos del negocio actualizados.", "success");
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        btn.disabled = false;
    }
});

let idUsuarioEditando = null;

async function cargarUsuarios() {
    try {
        const res = await fetchAutenticado("/configuracion/usuarios");
        if (!res.ok) {
            mostrarEstadoTabla(tbodyUsuarios, { columnas: 5, tipo: "error", titulo: "Acceso restringido a Administradores" });
            return;
        }
        const usuarioActual = JSON.parse(sessionStorage.getItem("usuario") || "{}");
        const users = await res.json();
        tbodyUsuarios.innerHTML = "";
        users.forEach(u => {
            const tr = document.createElement("tr");
            const t1 = document.createElement("td"); t1.textContent = u.Nombre;
            const t2 = document.createElement("td"); t2.textContent = u.Usuario;
            const t3 = document.createElement("td");
            const rolLabel = typeof window.obtenerEtiquetaRol === "function" ? window.obtenerEtiquetaRol(u.Rol) : u.Rol;
            t3.textContent = u.SucursalNombre ? `${rolLabel} · ${u.SucursalNombre}` : `${rolLabel} · General`;
            const t4 = document.createElement("td");
            const b = document.createElement("span");
            b.className = `status ${u.Activo ? "disponible" : "agotado"}`;
            b.textContent = u.Activo ? "Activo" : "Inactivo";
            t4.appendChild(b);

            const esDuena = String(u.Usuario || "").trim().toLowerCase() === "cmairena" || u.Rol === "Duena";
            const esMismoUsuario = Number(u.IdUsuario) === Number(usuarioActual.id);

            const t5 = document.createElement("td");
            t5.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";

            const btnEditar = document.createElement("button");
            btnEditar.type = "button";
            btnEditar.className = "btn-accion-mini";
            btnEditar.title = "Editar usuario";
            btnEditar.innerHTML = '<i class="bi bi-pencil"></i> Editar';
            btnEditar.addEventListener("click", async () => {
                idUsuarioEditando = u.IdUsuario;
                document.getElementById("tituloModalUsuario").textContent = `Editar usuario: ${u.Usuario}`;
                document.getElementById("guardarUsuarioBtn").textContent = "Guardar cambios";
                document.getElementById("userNombre").value = u.Nombre || "";
                const inpUser = document.getElementById("userUsuario");
                inpUser.value = u.Usuario || "";
                inpUser.disabled = true;
                const inpPass = document.getElementById("userPassword");
                inpPass.value = "";
                inpPass.required = false;
                inpPass.placeholder = "Dejar vacío para mantener la actual";
                document.getElementById("userRol").value = u.Rol || "Vendedor";
                syncVisibilidadSucursalUsuario();
                if (userSucSel && userSucSel.options.length === 0) {
                    await cargarSucursales();
                }
                if (userSucSel) {
                    if (u.IdSucursal) {
                        userSucSel.value = String(u.IdSucursal);
                    } else if (userSucSel.options.length > 0) {
                        userSucSel.selectedIndex = 0;
                    }
                }
                abrirModal(modalNuevoUsuario);
            });
            t5.appendChild(btnEditar);

            if (!esDuena && !esMismoUsuario) {
                const btnEstado = document.createElement("button");
                btnEstado.type = "button";
                btnEstado.className = "btn-accion-mini";
                btnEstado.textContent = u.Activo ? "Desactivar" : "Activar";
                btnEstado.addEventListener("click", async () => {
                    const accionTexto = u.Activo ? "desactivar" : "activar";
                    const confirmar = await SouvanicUI.confirmar({
                        titulo: `${u.Activo ? "Desactivar" : "Activar"} usuario`,
                        mensaje: `¿Seguro que deseás ${accionTexto} al usuario "${u.Usuario}"?`,
                        confirmar: u.Activo ? "Desactivar" : "Activar",
                        cancelar: "Cancelar",
                        peligro: Boolean(u.Activo)
                    });
                    if (!confirmar) return;
                    try {
                        const r = await fetchAutenticado(`/configuracion/usuarios/${u.IdUsuario}/estado`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ activo: !u.Activo })
                        });
                        const d = await r.json();
                        if (!r.ok) return SouvanicUI.notificar(d.mensaje, "error");
                        SouvanicUI.notificar(d.mensaje, "success");
                        cargarUsuarios();
                    } catch (err) {
                        SouvanicUI.notificar("No se pudo actualizar el usuario.", "error");
                    }
                });
                t5.appendChild(btnEstado);

                const btnEliminar = document.createElement("button");
                btnEliminar.type = "button";
                btnEliminar.className = "btn-accion-mini";
                btnEliminar.style.cssText = "background:#fee2e2;color:#991b1b;border-color:#fecaca;";
                btnEliminar.title = "Eliminar usuario definitivamente";
                btnEliminar.innerHTML = '<i class="bi bi-trash"></i> Eliminar';
                btnEliminar.addEventListener("click", async () => {
                    const confirmar = await SouvanicUI.confirmar({
                        titulo: "Eliminar usuario definitivamente",
                        mensaje: `Vas a eliminar a "${u.Nombre}" (${u.Usuario}). Esta acción es irreversible y no se puede deshacer. Si el usuario tiene operaciones registradas, el sistema impedirá eliminarlo para proteger el historial.`,
                        confirmar: "Sí, eliminar",
                        cancelar: "Cancelar",
                        peligro: true
                    });
                    if (!confirmar) return;
                    try {
                        const r = await fetchAutenticado(`/configuracion/usuarios/${u.IdUsuario}`, {
                            method: "DELETE"
                        });
                        const d = await r.json().catch(() => ({}));
                        if (!r.ok) {
                            SouvanicUI.notificar(d.mensaje || `Error ${r.status}: no se pudo eliminar el usuario. Si el servidor estaba abierto desde antes, reiniciá iniciar-backend.bat.`, "warning", {
                                titulo: "Eliminación bloqueada",
                                persistente: true
                            });
                            return;
                        }
                        SouvanicUI.notificar(d.mensaje, "success");
                        cargarUsuarios();
                    } catch (err) {
                        SouvanicUI.notificar("No se pudo eliminar el usuario.", "error");
                    }
                });
                t5.appendChild(btnEliminar);
            }

            tr.append(t1, t2, t3, t4, t5);
            tbodyUsuarios.appendChild(tr);
        });
    } catch (e) {
        mostrarEstadoTabla(tbodyUsuarios, { columnas: 5, tipo: "error", titulo: "Error al cargar usuarios" });
        SouvanicUI.notificar("No se pudieron cargar los usuarios.", "error");
    }
}

const EVENTOS_NEURONA_META = {
    "auth:login_exitoso": { titulo: "Inicio de sesión exitoso", categoria: "Seguridad" },
    "auth:login_fallido": { titulo: "Intento de inicio de sesión fallido", categoria: "Seguridad" },
    "sucursal:actualizada": { titulo: "Sucursal actualizada", categoria: "Sucursales" },
    "sucursal:creada": { titulo: "Sucursal creada", categoria: "Sucursales" },
    "sucursal:historicos_asignados": { titulo: "Históricos asignados a sucursal", categoria: "Sucursales" },
    "usuario:creado": { titulo: "Usuario creado", categoria: "Seguridad" },
    "usuario:actualizado": { titulo: "Usuario actualizado", categoria: "Seguridad" },
    "usuario:estado_actualizado": { titulo: "Estado de usuario actualizado", categoria: "Seguridad" },
    "usuario:eliminado": { titulo: "Usuario eliminado", categoria: "Seguridad" },
    "factura:creada": { titulo: "Factura emitida", categoria: "Facturación" },
    "factura:anulada": { titulo: "Factura anulada", categoria: "Facturación" },
    "factura:actualizada": { titulo: "Factura actualizada", categoria: "Facturación" },
    "inventario:ajustado": { titulo: "Ajuste de inventario", categoria: "Inventario" },
    "producto:creado": { titulo: "Producto creado", categoria: "Inventario" },
    "producto:actualizado": { titulo: "Producto actualizado", categoria: "Inventario" },
    "recepcion:creada": { titulo: "Recepción registrada", categoria: "Inventario" },
    "traslado:creado": { titulo: "Traslado registrado", categoria: "Inventario" }
};

const ORIGENES_NEURONA_LABELS = {
    "auth.controller": "Autenticación",
    "sucursales.controller": "Gestión de Sucursales",
    "configuracion.controller": "Configuración y Usuarios",
    "facturas.controller": "Facturación",
    "inventario.controller": "Inventario",
    "productos.controller": "Catálogo de Productos",
    "compras.controller": "Compras",
    "recepciones.controller": "Recepciones",
    "traslados.controller": "Traslados",
    "caja.controller": "Caja",
    "gastos.controller": "Gastos",
    "clientes.controller": "Clientes",
    "devoluciones.controller": "Devoluciones",
    "sistema": "Sistema"
};

let eventosNeuronaCache = [];

function obtenerMetaEventoNeurona(clave) {
    const k = String(clave || "").trim();
    if (EVENTOS_NEURONA_META[k]) return EVENTOS_NEURONA_META[k];
    const [dom, acc] = k.split(":");
    let categoria = "Sistema";
    if (dom === "sucursal") categoria = "Sucursales";
    else if (dom === "auth" || dom === "usuario" || dom === "negocio") categoria = "Seguridad";
    else if (dom === "factura" || dom === "abono" || dom === "devolucion") categoria = "Facturación";
    else if (["inventario", "producto", "recepcion", "traslado"].includes(dom)) categoria = "Inventario";
    const titulo = k ? `${dom ? dom.charAt(0).toUpperCase() + dom.slice(1) : "Evento"}${acc ? `: ${acc.replace(/_/g, " ")}` : ""}` : "Evento del sistema";
    return { titulo, categoria };
}

function obtenerEtiquetaOrigenNeurona(origen) {
    const raw = String(origen || "sistema").trim();
    return ORIGENES_NEURONA_LABELS[raw] || raw;
}

function formatearFechaNeurona(ev) {
    const raw = ev.timestamp || ev.marcaTiempo || ev.fecha || ev.createdAt;
    if (!raw) return { principal: "—", relativa: "", iso: "" };
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return { principal: "—", relativa: "", iso: String(raw) };

    const fechaStr = d.toLocaleString("es-NI", {
        timeZone: "America/Managua",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    }).replace(",", "");

    const diffSeg = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
    let relativa = "ahora";
    if (diffSeg >= 86400) relativa = `hace ${Math.floor(diffSeg / 86400)} d`;
    else if (diffSeg >= 3600) relativa = `hace ${Math.floor(diffSeg / 3600)} h`;
    else if (diffSeg >= 60) relativa = `hace ${Math.floor(diffSeg / 60)} min`;
    else if (diffSeg >= 5) relativa = `hace ${diffSeg} s`;

    return { principal: fechaStr, relativa, iso: d.toISOString() };
}

function resumirDetalleNeurona(ev) {
    const p = ev.payload && typeof ev.payload === "object" ? ev.payload : {};
    const rolLegible = (r) => (typeof window.obtenerEtiquetaRol === "function" ? window.obtenerEtiquetaRol(r) : r);

    if (ev.evento === "sucursal:actualizada") {
        const estado = p.activa === false ? "Inactiva" : "Activa";
        return `Sucursal "${p.nombre || "—"}" (#${p.idSucursal ?? "?"}) marcada como ${estado}.`;
    }
    if (ev.evento === "sucursal:creada") {
        return `Sucursal "${p.nombre || "—"}" registrada en el sistema.`;
    }
    if (ev.evento === "sucursal:historicos_asignados") {
        return `Registros históricos (${p.tabla || "todas"}) asignados a sucursal #${p.idSucursal ?? "?"}.`;
    }
    if (ev.evento === "auth:login_exitoso") {
        const uid = p.idUsuario ?? ev.idUsuario ?? "?";
        const rol = rolLegible(p.rol || "Usuario");
        const alcance = p.alcance === "global"
            ? "Todas las sucursales"
            : (p.idSucursal ? `Sucursal #${p.idSucursal}` : "Sucursal asignada");
        return `Usuario #${uid} (${rol}) inició sesión · Alcance: ${alcance}.`;
    }
    if (ev.evento === "auth:login_fallido") {
        return `Intento fallido para usuario "${p.usuario || "—"}".`;
    }

    const pares = Object.entries(p).slice(0, 4).map(([k, v]) => {
        const val = k.toLowerCase() === "rol" ? rolLegible(v) : (typeof v === "object" ? JSON.stringify(v) : String(v));
        return `${k}: ${val}`;
    });
    return pares.length > 0 ? pares.join(" · ") : "Sin detalles adicionales.";
}

function renderizarEventosNeurona() {
    const texto = String(document.getElementById("filtroNeuronaTexto")?.value || "").trim().toLowerCase();
    const cat = document.getElementById("filtroNeuronaCategoria")?.value || "todos";
    const conteoEl = document.getElementById("neuronaConteo");

    const filtrados = eventosNeuronaCache.filter(ev => {
        const meta = obtenerMetaEventoNeurona(ev.evento);
        if (cat !== "todos" && meta.categoria !== cat) return false;
        if (!texto) return true;
        const origenTxt = obtenerEtiquetaOrigenNeurona(ev.origen);
        const detalleTxt = resumirDetalleNeurona(ev);
        const haystack = `${ev.evento || ""} ${meta.titulo} ${meta.categoria} ${ev.origen || ""} ${origenTxt} ${detalleTxt} ${JSON.stringify(ev.payload || {})}`.toLowerCase();
        return haystack.includes(texto);
    });

    if (conteoEl) {
        conteoEl.textContent = `${filtrados.length} de ${eventosNeuronaCache.length} evento(s)`;
    }

    if (filtrados.length === 0) {
        mostrarEstadoTabla(tbodyNeurona, { columnas: 4, tipo: "vacio", titulo: "No hay eventos que coincidan con el filtro" });
        return;
    }

    tbodyNeurona.innerHTML = "";
    filtrados.slice(0, 50).forEach(ev => {
        const tr = document.createElement("tr");
        const meta = obtenerMetaEventoNeurona(ev.evento);
        const fecha = formatearFechaNeurona(ev);
        const origenLabel = obtenerEtiquetaOrigenNeurona(ev.origen);
        const resumen = resumirDetalleNeurona(ev);

        const tdFecha = document.createElement("td");
        tdFecha.title = fecha.iso || "";
        tdFecha.innerHTML = `<div class="sv-neurona-fecha"><strong>${fecha.principal}</strong>${fecha.relativa ? `<small>${fecha.relativa}</small>` : ""}</div>`;

        const tdEvento = document.createElement("td");
        const badgeSlug = meta.categoria.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        tdEvento.title = ev.evento || "";
        tdEvento.innerHTML = `
            <div class="sv-neurona-evento">
                <strong>${String(meta.titulo).replace(/</g, "&lt;")}</strong>
                <div class="sv-neurona-evento-meta">
                    <span class="sv-neurona-badge sv-neurona-badge--${badgeSlug}">${meta.categoria}</span>
                    <small>${String(ev.evento || "").replace(/</g, "&lt;")}</small>
                </div>
            </div>
        `;

        const tdOrigen = document.createElement("td");
        tdOrigen.title = ev.origen || "sistema";
        tdOrigen.innerHTML = `<span class="sv-neurona-origen">${String(origenLabel).replace(/</g, "&lt;")}</span>`;

        const tdDetalle = document.createElement("td");
        const pResumen = document.createElement("div");
        pResumen.className = "sv-neurona-detalle-resumen";
        pResumen.textContent = resumen;

        const btnJson = document.createElement("button");
        btnJson.type = "button";
        btnJson.className = "sv-btn-json";
        btnJson.textContent = "Ver JSON";

        const preJson = document.createElement("pre");
        preJson.className = "sv-json-pre";
        preJson.hidden = true;
        preJson.textContent = JSON.stringify(ev.payload || {}, null, 2);

        btnJson.addEventListener("click", () => {
            const abrir = preJson.hidden;
            preJson.hidden = !abrir;
            btnJson.textContent = abrir ? "Ocultar JSON" : "Ver JSON";
        });

        tdDetalle.append(pResumen, btnJson, preJson);
        tr.append(tdFecha, tdEvento, tdOrigen, tdDetalle);
        tbodyNeurona.appendChild(tr);
    });
}

document.getElementById("filtroNeuronaTexto")?.addEventListener("input", renderizarEventosNeurona);
document.getElementById("filtroNeuronaCategoria")?.addEventListener("change", renderizarEventosNeurona);

async function cargarNeurona() {
    try {
        const res = await fetchAutenticado("/neurona/eventos");
        if (!res.ok) throw new Error("No se pudieron cargar los eventos de Neurona.");
        const data = await res.json();
        eventosNeuronaCache = Array.isArray(data) ? data : (data.eventos || []);
        const syncEl = document.getElementById("neuronaSyncTexto");
        if (syncEl) {
            syncEl.textContent = `Última sincronización: ${new Date().toLocaleTimeString("es-NI", { timeZone: "America/Managua", hour12: false })}`;
        }
        renderizarEventosNeurona();
    } catch (e) {
        mostrarEstadoTabla(tbodyNeurona, { columnas: 4, tipo: "error", titulo: "Error al cargar eventos" });
    }
}

const userRolSel = document.getElementById("userRol");
const wrapUserSuc = document.getElementById("wrapUserSucursal");
const userSucSel = document.getElementById("userSucursal");
const tbodySucursales = document.getElementById("tbodySucursales");
const thSucursalesAcciones = document.getElementById("thSucursalesAcciones");
const btnNuevaSucursal = document.getElementById("btnNuevaSucursal");
const modalSucursal = document.getElementById("modalSucursal");
const formSucursal = document.getElementById("formSucursal");

const ROLES_ADMIN_GENERAL = ["Duena", "Encargada", "Administrador"];
function esAdminGeneralActual() {
    try {
        const u = JSON.parse(sessionStorage.getItem("usuario") || "{}");
        return ROLES_ADMIN_GENERAL.includes(u.rol);
    } catch (_) {
        return false;
    }
}

function aplicarPermisosSucursalesUI() {
    const permitido = esAdminGeneralActual();
    if (btnNuevaSucursal) btnNuevaSucursal.hidden = !permitido;
    if (thSucursalesAcciones) thSucursalesAcciones.hidden = !permitido;
}

document.getElementById("cerrarModalSucursal")?.addEventListener("click", () => cerrarModal(modalSucursal));
document.getElementById("cancelarSucursal")?.addEventListener("click", () => cerrarModal(modalSucursal));

let idSucursalEditando = null;

function abrirModalSucursal(sucursal = null, modo = "editar") {
    if (!esAdminGeneralActual()) {
        SouvanicUI.notificar("Solo el Administrador General puede gestionar sucursales.", "warning");
        return;
    }
    idSucursalEditando = sucursal ? Number(sucursal.IdSucursal) : null;
    const tituloEl = document.getElementById("tituloModalSucursal");
    const btnGuardar = document.getElementById("guardarSucursalBtn");
    const inpNombre = document.getElementById("sucNombre");
    const inpUbicacion = document.getElementById("sucUbicacion");
    const selEstado = document.getElementById("sucEstado");
    const inpTelefono = document.getElementById("sucTelefono");
    const inpHorario = document.getElementById("sucHorario");
    const inpNotas = document.getElementById("sucNotas");

    if (sucursal) {
        tituloEl.textContent = modo === "configurar"
            ? `Configurar y mejorar: ${sucursal.Nombre}`
            : `Editar sucursal: ${sucursal.Nombre}`;
        btnGuardar.textContent = "Guardar cambios";
        inpNombre.value = sucursal.Nombre || "";
        inpUbicacion.value = sucursal.Ubicacion || "";
        selEstado.value = sucursal.Activa ? "1" : "0";
        selEstado.disabled = false;
        inpTelefono.value = sucursal.Telefono || "";
        inpHorario.value = sucursal.Horario || "";
        inpNotas.value = sucursal.Notas || "";
    } else {
        tituloEl.textContent = "Nueva sucursal";
        btnGuardar.textContent = "Crear sucursal";
        formSucursal?.reset();
        selEstado.value = "1";
        selEstado.disabled = true;
    }

    abrirModal(modalSucursal);
    if (modo === "configurar") {
        inpTelefono?.focus();
    } else {
        inpNombre?.focus();
    }
}

function syncVisibilidadSucursalUsuario() {
    if (!userRolSel || !wrapUserSuc) return;
    const esLocal = ["Vendedor", "AdministradorTienda"].includes(userRolSel.value);
    wrapUserSuc.hidden = !esLocal;
}
userRolSel?.addEventListener("change", syncVisibilidadSucursalUsuario);

async function cargarSucursales() {
    aplicarPermisosSucursalesUI();
    try {
        const res = await fetchAutenticado("/sucursales");
        if (!res.ok) return;
        const lista = await res.json();
        if (userSucSel) {
            userSucSel.innerHTML = "";
            lista.filter(s => s.Activa).forEach(s => {
                const o = document.createElement("option");
                o.value = s.IdSucursal;
                o.textContent = s.Ubicacion ? `${s.Nombre} (${s.Ubicacion})` : s.Nombre;
                userSucSel.appendChild(o);
            });
        }
        if (tbodySucursales) {
            const esAdminGen = esAdminGeneralActual();
            tbodySucursales.innerHTML = "";
            if (!Array.isArray(lista) || lista.length === 0) {
                mostrarEstadoTabla(tbodySucursales, { columnas: esAdminGen ? 5 : 4, tipo: "vacio", titulo: "No hay sucursales registradas" });
                return;
            }
            lista.forEach(s => {
                const tr = document.createElement("tr");

                const tdNombre = document.createElement("td");
                const strong = document.createElement("strong");
                strong.textContent = s.Nombre || "—";
                tdNombre.appendChild(strong);

                const tdUbicacion = document.createElement("td");
                tdUbicacion.textContent = s.Ubicacion ? s.Ubicacion : "—";

                const tdOperacion = document.createElement("td");
                const wrapOp = document.createElement("div");
                wrapOp.className = "sv-sucursal-sub";
                const infoTelHor = [s.Telefono, s.Horario].filter(Boolean).join(" · ");
                const spanTop = document.createElement("span");
                spanTop.textContent = infoTelHor || "Sin configurar";
                wrapOp.appendChild(spanTop);
                if (s.Notas) {
                    const spanNotas = document.createElement("span");
                    spanNotas.className = "sv-sucursal-notas";
                    spanNotas.title = s.Notas;
                    spanNotas.textContent = s.Notas;
                    wrapOp.appendChild(spanNotas);
                }
                tdOperacion.appendChild(wrapOp);

                const tdEstado = document.createElement("td");
                const badge = document.createElement("span");
                badge.className = `status ${s.Activa ? "disponible" : "agotado"}`;
                badge.textContent = s.Activa ? "Activa" : "Inactiva";
                tdEstado.appendChild(badge);

                tr.append(tdNombre, tdUbicacion, tdOperacion, tdEstado);

                if (esAdminGen) {
                    const tdAcciones = document.createElement("td");
                    tdAcciones.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;align-items:center;";

                    const btnEditar = document.createElement("button");
                    btnEditar.type = "button";
                    btnEditar.className = "btn-accion-mini";
                    btnEditar.title = `Editar ${s.Nombre}`;
                    btnEditar.innerHTML = '<i class="bi bi-pencil"></i> Editar';
                    btnEditar.addEventListener("click", () => abrirModalSucursal(s, "editar"));

                    const btnConfig = document.createElement("button");
                    btnConfig.type = "button";
                    btnConfig.className = "btn-accion-mini";
                    btnConfig.title = `Configurar y mejorar ${s.Nombre}`;
                    btnConfig.innerHTML = '<i class="bi bi-sliders"></i> Configurar';
                    btnConfig.addEventListener("click", () => abrirModalSucursal(s, "configurar"));

                    tdAcciones.append(btnEditar, btnConfig);
                    tr.appendChild(tdAcciones);
                }

                tbodySucursales.appendChild(tr);
            });
        }
    } catch (_) {}
}

btnNuevaSucursal?.addEventListener("click", () => abrirModalSucursal(null, "editar"));

formSucursal?.addEventListener("submit", async e => {
    e.preventDefault();
    if (!esAdminGeneralActual()) {
        SouvanicUI.notificar("Solo el Administrador General puede modificar sucursales.", "warning");
        return;
    }
    const btn = document.getElementById("guardarSucursalBtn");
    const nombre = document.getElementById("sucNombre").value.trim();
    const ubicacion = document.getElementById("sucUbicacion").value.trim();
    const activa = document.getElementById("sucEstado").value === "1";
    const telefono = document.getElementById("sucTelefono").value.trim();
    const horario = document.getElementById("sucHorario").value.trim();
    const notas = document.getElementById("sucNotas").value.trim();

    if (!nombre) {
        SouvanicUI.notificar("El nombre de la sucursal es obligatorio.", "warning");
        return;
    }

    btn.disabled = true;
    try {
        const esEdicion = Boolean(idSucursalEditando);
        const url = esEdicion ? `/sucursales/${idSucursalEditando}` : "/sucursales";
        const method = esEdicion ? "PUT" : "POST";

        const res = await fetchAutenticado(url, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nombre, ubicacion, activa, telefono, horario, notas })
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.mensaje || "No se pudo guardar la sucursal.");

        cerrarModal(modalSucursal);
        SouvanicUI.notificar(d.mensaje || "Sucursal guardada correctamente.", "success");
        await cargarSucursales();
    } catch (err) {
        SouvanicUI.notificar(err.message || "Error al guardar sucursal.", "error");
    } finally {
        btn.disabled = false;
    }
});

btnNuevoUsuario?.addEventListener("click", () => {
    idUsuarioEditando = null;
    formNuevoUsuario.reset();
    document.getElementById("tituloModalUsuario").textContent = "Crear usuario";
    document.getElementById("guardarUsuarioBtn").textContent = "Crear usuario";
    const inpUser = document.getElementById("userUsuario");
    inpUser.disabled = false;
    const inpPass = document.getElementById("userPassword");
    inpPass.required = true;
    inpPass.placeholder = "";
    syncVisibilidadSucursalUsuario();
    abrirModal(modalNuevoUsuario);
});

formNuevoUsuario?.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = document.getElementById("guardarUsuarioBtn");
    btn.disabled = true;
    try {
        const rol = document.getElementById("userRol").value;
        const esLocal = ["Vendedor", "AdministradorTienda"].includes(rol);
        const idSucursal = esLocal && userSucSel?.value ? Number(userSucSel.value) : null;
        const password = document.getElementById("userPassword").value;

        const url = idUsuarioEditando
            ? `/configuracion/usuarios/${idUsuarioEditando}`
            : "/configuracion/usuarios";
        const method = idUsuarioEditando ? "PATCH" : "POST";

        const body = idUsuarioEditando
            ? {
                nombre: document.getElementById("userNombre").value.trim(),
                rol,
                idSucursal,
                ...(password ? { password } : {})
            }
            : {
                nombre: document.getElementById("userNombre").value.trim(),
                usuario: document.getElementById("userUsuario").value.trim(),
                password,
                rol,
                idSucursal
            };

        const res = await fetchAutenticado(url, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.mensaje || `Error ${res.status} al guardar usuario. Si el servidor estaba abierto desde antes, reiniciá iniciar-backend.bat.`);
        cerrarModal(modalNuevoUsuario);
        SouvanicUI.notificar(d.mensaje || "Usuario guardado correctamente.", "success");
        cargarUsuarios();
    } catch (err) {
        SouvanicUI.notificar(err.message, "error");
    } finally {
        btn.disabled = false;
    }
});

btnRefrescarNeurona?.addEventListener("click", cargarNeurona);

document.getElementById("btnRespaldoBd")?.addEventListener("click", async () => {
    try {
        const res = await fetchAutenticado("/configuracion/respaldo");
        if (!res.ok) {
            const d = await res.json().catch(() => ({}));
            throw new Error(d.mensaje || "No se pudo descargar el respaldo.");
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `souvanic-respaldo-${new Date().toISOString().slice(0, 10)}.db`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        SouvanicUI.notificar("Respaldo de base de datos descargado.", "success");
    } catch (err) {
        SouvanicUI.notificar(err.message, "warning");
    }
});

document.addEventListener("DOMContentLoaded", () => {
    cargarNegocio();
    cargarSucursales();
    cargarUsuarios();
    cargarNeurona();
});
