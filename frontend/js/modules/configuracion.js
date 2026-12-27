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

async function cargarUsuarios() {
    try {
        const res = await fetchAutenticado("/configuracion/usuarios");
        if (!res.ok) {
            mostrarEstadoTabla(tbodyUsuarios, { columnas: 5, tipo: "error", titulo: "Acceso restringido a Administradores" });
            return;
        }
        const users = await res.json();
        tbodyUsuarios.innerHTML = "";
        users.forEach(u => {
            const tr = document.createElement("tr");
            const t1 = document.createElement("td"); t1.textContent = u.Nombre;
            const t2 = document.createElement("td"); t2.textContent = u.Usuario;
            const t3 = document.createElement("td"); t3.textContent = u.Rol;
            const t4 = document.createElement("td");
            const b = document.createElement("span");
            b.className = `status ${u.Activo ? "disponible" : "agotado"}`;
            b.textContent = u.Activo ? "Activo" : "Inactivo";
            t4.appendChild(b);

            const t5 = document.createElement("td");
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-accion-mini";
            btn.textContent = u.Activo ? "Desactivar" : "Activar";
            btn.addEventListener("click", async () => {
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
            t5.appendChild(btn);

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

btnNuevoUsuario?.addEventListener("click", () => {
    formNuevoUsuario.reset();
    abrirModal(modalNuevoUsuario);
});

formNuevoUsuario?.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = document.getElementById("guardarUsuarioBtn");
    btn.disabled = true;
    try {
        const res = await fetchAutenticado("/configuracion/usuarios", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                nombre: document.getElementById("userNombre").value.trim(),
                usuario: document.getElementById("userUsuario").value.trim(),
                password: document.getElementById("userPassword").value,
                rol: document.getElementById("userRol").value
            })
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.mensaje || "No se pudo crear usuario.");
        cerrarModal(modalNuevoUsuario);
        SouvanicUI.notificar("Usuario creado correctamente.", "success");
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
    cargarUsuarios();
    cargarNeurona();
});
