
"use strict";

// ==========================================
// URL DEL BACKEND
// ==========================================

const API_URL = (() => {
    const custom = window.SOUVANIC_API_URL || localStorage.getItem("souvanic_api_url");
    if (custom) return String(custom).replace(/\/+$/, "");
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
        if (window.location.port === "5500" || window.location.port === "5501") {
            return `${window.location.protocol}//${window.location.hostname}:3000`;
        }
        return window.location.origin;
    }
    return "http://localhost:3000";
})();


let promesaReautenticacion = null;

function solicitarReautenticacionModal() {
    if (promesaReautenticacion) return promesaReautenticacion;

    promesaReautenticacion = new Promise((resolve, reject) => {
        const modal = document.createElement("div");
        modal.className = "modal active";
        modal.style.zIndex = "9999";

        const card = document.createElement("div");
        card.className = "modal-content";
        card.style.maxWidth = "400px";
        card.innerHTML = `
            <h2>Sesión expirada</h2>
            <p style="font-size:13px;color:var(--color-texto-secundario,#64748b);margin-bottom:12px;">
                Tu sesión venció por seguridad. Iniciá sesión nuevamente sin perder tu trabajo actual.
            </p>
            <div id="reauthError" style="display:none;color:#b91c1c;background:#fee2e2;padding:8px 10px;border-radius:6px;font-size:12.5px;margin-bottom:10px;"></div>
            <form id="formReauthModal">
                <label for="reauthUsuario">Usuario</label>
                <input type="text" id="reauthUsuario" autocomplete="username" required>
                <label for="reauthPassword">Contraseña</label>
                <input type="password" id="reauthPassword" autocomplete="current-password" required>
                <div class="modal-buttons">
                    <button type="button" class="cancel-btn" id="btnReauthSalir">Ir al inicio</button>
                    <button type="submit" class="save-btn" id="btnReauthConfirmar">Continuar</button>
                </div>
            </form>
        `;
        modal.appendChild(card);
        document.body.appendChild(modal);

        const errBox = card.querySelector("#reauthError");
        const btnSalir = card.querySelector("#btnReauthSalir");
        const btnOk = card.querySelector("#btnReauthConfirmar");

        btnSalir.addEventListener("click", () => {
            modal.remove();
            promesaReautenticacion = null;
            sessionStorage.removeItem("token");
            sessionStorage.removeItem("usuario");
            window.location.replace("index.html");
            reject(new Error("La sesión expiró"));
        });

        card.querySelector("#formReauthModal").addEventListener("submit", async e => {
            e.preventDefault();
            errBox.style.display = "none";
            btnOk.disabled = true;
            const usuario = card.querySelector("#reauthUsuario").value.trim();
            const contraseña = card.querySelector("#reauthPassword").value;
            try {
                const res = await fetch(`${API_URL}/login`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ usuario, contraseña })
                });
                const datos = await res.json();
                if (!res.ok) {
                    throw new Error(datos.mensaje || "Credenciales inválidas");
                }
                sessionStorage.setItem("token", datos.token);
                sessionStorage.setItem("usuario", JSON.stringify(datos.usuario));
                modal.remove();
                promesaReautenticacion = null;
                resolve(datos.token);
            } catch (err) {
                errBox.textContent = err.message;
                errBox.style.display = "block";
                btnOk.disabled = false;
            }
        });
    });

    return promesaReautenticacion;
}

// ==========================================
// REALIZAR PETICIONES AUTENTICADAS
// ==========================================

async function fetchAutenticado(ruta, opciones = {}) {

    const token = sessionStorage.getItem("token");

    if (!token) {
        window.location.replace("index.html");
        throw new Error("No hay una sesión activa");
    }

    const headers = new Headers(opciones.headers || {});

    headers.set("Authorization", `Bearer ${token}`);

    const sucActiva = obtenerSucursalActiva();
    if (sucActiva && sucActiva.id) {
        headers.set("X-Sucursal-Id", String(sucActiva.id));
    }

    const respuesta = await fetch(`${API_URL}${ruta}`, {
        ...opciones,
        headers
    });

    // SESIÓN EXPIRADA O TOKEN INVÁLIDO: reautenticar sin perder el formulario
    if (respuesta.status === 401) {
        if (window.SouvanicNeurona) {
            window.SouvanicNeurona.emitir("sesion:expirada", { ruta });
        }

        const nuevoToken = await solicitarReautenticacionModal();
        const reintentoHeaders = new Headers(opciones.headers || {});
        reintentoHeaders.set("Authorization", `Bearer ${nuevoToken}`);
        return fetch(`${API_URL}${ruta}`, {
            ...opciones,
            headers: reintentoHeaders
        });
    }

    return respuesta;
}


// ==========================================
// ROLES Y SUCURSAL ACTIVA
// ==========================================

function esUsuarioGlobal() {
    try {
        const usuario = JSON.parse(sessionStorage.getItem("usuario"));
        return ["Duena", "Encargada", "Administrador"].includes(usuario?.rol);
    } catch {
        return false;
    }
}

function esAdministrador() {
    try {
        const usuario = JSON.parse(sessionStorage.getItem("usuario"));
        return ["Duena", "Encargada", "AdministradorTienda", "Administrador"].includes(usuario?.rol);
    } catch (error) {
        console.error("Error al verificar el rol:", error);
        return false;
    }
}

function obtenerSucursalActiva() {
    try {
        const usuario = JSON.parse(sessionStorage.getItem("usuario"));
        if (!usuario) return { id: null, nombre: "", esGlobal: false };
        if (["Duena", "Encargada", "Administrador"].includes(usuario.rol)) {
            const idGuardado = sessionStorage.getItem("souvanic_sucursal_activa");
            const nomGuardado = sessionStorage.getItem("souvanic_sucursal_nombre");
            if (idGuardado && idGuardado !== "todas") {
                return { id: Number(idGuardado), nombre: nomGuardado || `Sucursal #${idGuardado}`, esGlobal: true };
            }
            return { id: "todas", nombre: "Vista Consolidada", esGlobal: true };
        }
        return {
            id: usuario.idSucursal ? Number(usuario.idSucursal) : null,
            nombre: usuario.sucursalNombre || "Sin sucursal asignada",
            esGlobal: false
        };
    } catch {
        return { id: null, nombre: "", esGlobal: false };
    }
}


 // ==========================================
 // CERRAR SESIÓN
 // ==========================================

function cerrarSesion() {
    if (window.SouvanicNeurona) {
        window.SouvanicNeurona.emitir("sesion:cerrada", {});
    }

    // Eliminar las credenciales de la sesión
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("usuario");

    // Regresar al inicio de sesión
    window.location.replace("index.html");
}

