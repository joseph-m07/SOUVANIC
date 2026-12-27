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
            t3.textContent = u.SucursalNombre ? `${u.Rol} · ${u.SucursalNombre}` : `${u.Rol} · General`;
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

async function cargarNeurona() {
    try {
        const res = await fetchAutenticado("/neurona/eventos");
        if (!res.ok) throw new Error("No se pudieron cargar los eventos de Neurona.");
        const data = await res.json();
        const eventos = Array.isArray(data) ? data : (data.eventos || []);
        if (eventos.length === 0) {
            mostrarEstadoTabla(tbodyNeurona, { columnas: 4, tipo: "vacio", titulo: "Sin eventos registrados" });
            return;
        }
        tbodyNeurona.innerHTML = "";
        eventos.slice(0, 25).forEach(ev => {
            const tr = document.createElement("tr");
            const t1 = document.createElement("td"); t1.textContent = ev.marcaTiempo ? new Date(ev.marcaTiempo).toLocaleString("es-NI") : "—";
            const t2 = document.createElement("td"); t2.textContent = ev.evento || "—";
            const t3 = document.createElement("td"); t3.textContent = ev.origen || "—";
            const t4 = document.createElement("td"); t4.textContent = JSON.stringify(ev.payload || {});
            tr.append(t1, t2, t3, t4);
            tbodyNeurona.appendChild(tr);
        });
    } catch (e) {
        mostrarEstadoTabla(tbodyNeurona, { columnas: 4, tipo: "error", titulo: "Error al cargar eventos" });
    }
}

const userRolSel = document.getElementById("userRol");
const wrapUserSuc = document.getElementById("wrapUserSucursal");
const userSucSel = document.getElementById("userSucursal");
const tbodySucursales = document.getElementById("tbodySucursales");

function syncVisibilidadSucursalUsuario() {
    if (!userRolSel || !wrapUserSuc) return;
    const esLocal = ["Vendedor", "AdministradorTienda"].includes(userRolSel.value);
    wrapUserSuc.hidden = !esLocal;
}
userRolSel?.addEventListener("change", syncVisibilidadSucursalUsuario);

async function cargarSucursales() {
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
            tbodySucursales.innerHTML = "";
            lista.forEach(s => {
                const tr = document.createElement("tr");
                tr.innerHTML = `
                    <td><strong>${String(s.Nombre).replace(/</g, "&lt;")}</strong></td>
                    <td>${String(s.Ubicacion || "—").replace(/</g, "&lt;")}</td>
                    <td><span class="status ${s.Activa ? "disponible" : "agotado"}">${s.Activa ? "Activa" : "Inactiva"}</span></td>
                `;
                tbodySucursales.appendChild(tr);
            });
        }
    } catch (_) {}
}

document.getElementById("btnNuevaSucursal")?.addEventListener("click", async () => {
    const modal = document.createElement("div");
    modal.className = "modal active";
    modal.innerHTML = `
        <div class="modal-content" style="max-width:420px;">
            <button type="button" class="close-modal" aria-label="Cerrar">×</button>
            <h2>Nueva sucursal</h2>
            <form id="formNuevaSucursalModal">
                <label for="sucNombre">Nombre de la sucursal</label>
                <input type="text" id="sucNombre" maxlength="80" required>
                <label for="sucUbicacion">Ubicación</label>
                <input type="text" id="sucUbicacion" maxlength="150" placeholder="Opcional">
                <div class="modal-buttons">
                    <button type="button" class="cancel-btn">Cancelar</button>
                    <button type="submit" class="save-btn">Crear sucursal</button>
                </div>
            </form>
        </div>
    `;
    document.body.appendChild(modal);
    const cerrar = () => modal.remove();
    modal.querySelector(".close-modal").addEventListener("click", cerrar);
    modal.querySelector(".cancel-btn").addEventListener("click", cerrar);
    modal.querySelector("#formNuevaSucursalModal").addEventListener("submit", async e => {
        e.preventDefault();
        const res = await fetchAutenticado("/sucursales", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                nombre: modal.querySelector("#sucNombre").value.trim(),
                ubicacion: modal.querySelector("#sucUbicacion").value.trim()
            })
        });
        const d = await res.json();
        if (!res.ok) return SouvanicUI.notificar(d.mensaje || "Error al crear sucursal", "error");
        cerrar();
        SouvanicUI.notificar("Sucursal creada correctamente.", "success");
        cargarSucursales();
    });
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
