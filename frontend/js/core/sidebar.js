"use strict";

// ==========================================
// NAVEGACIÓN GLOBAL: SIDEBAR + TOPBAR TECHMIN-SOUVANIC
// ==========================================

const CLAVE_GRUPOS_ABIERTOS = "souvanic_sidebar_grupos";

function obtenerEstructuraMenu(esAdmin, esGlobal) {
    const secciones = [
        {
            etiqueta: "Principal",
            items: [
                { tipo: "link", href: "dashboard.html", icono: "bi-speedometer2", texto: "Dashboard" },
                {
                    tipo: "grupo",
                    id: "ventas",
                    icono: "bi-receipt",
                    texto: "Ventas",
                    items: [
                        { href: "facturas.html", icono: "bi-file-earmark-plus", texto: "Nueva factura" },
                        { href: "historial-facturas.html", icono: "bi-receipt-cutoff", texto: "Facturas" },
                        { href: "clientes.html", icono: "bi-people", texto: "Clientes" }
                    ]
                },
                {
                    tipo: "grupo",
                    id: "inventario",
                    icono: "bi-boxes",
                    texto: "Inventario",
                    items: [
                        { href: "productos.html", icono: "bi-box-seam", texto: "Productos" },
                        { href: "inventario.html", icono: "bi-boxes", texto: "Inventario" }
                    ]
                }
            ]
        }
    ];

    const opsItems = [];
    if (esAdmin) {
        opsItems.push({
            tipo: "grupo",
            id: "logistica",
            icono: "bi-truck",
            texto: "Compras y Logística",
            items: [
                { href: "compras.html", icono: "bi-bag-plus", texto: "Compras" },
                { href: "recepciones.html", icono: "bi-box-arrow-in-down", texto: "Recepciones" },
                { href: "traslados.html", icono: "bi-arrow-left-right", texto: "Traslados" }
            ]
        });
    }
    opsItems.push({
        tipo: "grupo",
        id: "finanzas",
        icono: "bi-cash-coin",
        texto: "Finanzas",
        items: [
            { href: "caja.html", icono: "bi-cash-coin", texto: "Caja" },
            { href: "gastos.html", icono: "bi-wallet2", texto: "Gastos" },
            { href: "cobranza.html", icono: "bi-journal-check", texto: "Cobranza" },
            { href: "delivery.html", icono: "bi-truck", texto: "Delivery" }
        ]
    });

    secciones.push({ etiqueta: "Operaciones", items: opsItems });

    const analisisItems = [
        { tipo: "link", href: "calendario.html", icono: "bi-calendar3", texto: "Calendario" }
    ];
    if (esAdmin) {
        analisisItems.unshift({ tipo: "link", href: "reportes.html", icono: "bi-graph-up-arrow", texto: "Reportes" });
    }
    if (esGlobal) {
        analisisItems.push({ tipo: "link", href: "configuracion.html", icono: "bi-gear", texto: "Configuración" });
    }

    secciones.push({ etiqueta: "Análisis y Sistema", items: analisisItems });

    return secciones;
}

function esEnlaceActivo(href, paginaActual, hashActual) {
    const [archivo, seccion] = href.toLowerCase().split("#");
    if (archivo !== paginaActual) return false;
    if (paginaActual === "facturas.html") {
        const historialActivo = hashActual === "#historial";
        return historialActivo ? seccion === "historial" : !seccion;
    }
    if (paginaActual === "inventario.html") {
        return hashActual === "#lotes" ? seccion === "lotes" : !seccion;
    }
    return !seccion;
}

function obtenerTituloPaginaActual(secciones) {
    const paginaActual = window.location.pathname.split("/").pop().toLowerCase();
    const hashActual = window.location.hash.toLowerCase();
    for (const sec of secciones) {
        for (const it of sec.items) {
            if (it.tipo === "link" && esEnlaceActivo(it.href, paginaActual, hashActual)) {
                return it.texto;
            }
            if (it.tipo === "grupo") {
                for (const sub of it.items) {
                    if (esEnlaceActivo(sub.href, paginaActual, hashActual)) {
                        return sub.texto;
                    }
                }
            }
        }
    }
    const h1 = document.querySelector(".main-content h1");
    return h1 ? h1.textContent.trim() : "Panel de control";
}

// Aplicar tema inmediatamente antes de pintar componentes
try {
    if (localStorage.getItem("souvanic_tema") === "oscuro") {
        document.body.classList.add("sv-tema-oscuro");
    }
} catch (_) {}

document.addEventListener("DOMContentLoaded", () => {
    const contenedor = document.querySelector(".dashboard-container");
    const sidebar = document.querySelector(".sidebar");
    if (!contenedor || !sidebar) return;

    const esAdmin = typeof esAdministrador === "function" ? esAdministrador() : false;
    const esGlobal = typeof esUsuarioGlobal === "function" ? esUsuarioGlobal() : false;
    const secciones = obtenerEstructuraMenu(esAdmin, esGlobal);
    const paginaActual = window.location.pathname.split("/").pop().toLowerCase();
    const hashActual = window.location.hash.toLowerCase();

    const nav = sidebar.querySelector("nav");
    if (nav) {
        let gruposGuardados = null;
        try {
            const raw = localStorage.getItem(CLAVE_GRUPOS_ABIERTOS);
            if (raw) gruposGuardados = JSON.parse(raw);
        } catch (_) {}
        const abiertosSet = new Set(Array.isArray(gruposGuardados) ? gruposGuardados : ["ventas"]);

        const sidebarBottomExistente = nav.querySelector(".sidebar-bottom");
        nav.innerHTML = "";
        nav.classList.add("sv-nav-agrupado");

        secciones.forEach(sec => {
            const label = document.createElement("div");
            label.className = "sv-sec-label";
            label.textContent = sec.etiqueta;
            nav.appendChild(label);

            sec.items.forEach(it => {
                if (it.tipo === "link") {
                    const a = document.createElement("a");
                    a.className = "sv-nav-directo";
                    a.href = it.href;
                    a.title = it.texto;
                    if (esEnlaceActivo(it.href, paginaActual, hashActual)) a.classList.add("active");
                    a.innerHTML = `<i class="bi ${it.icono}" aria-hidden="true"></i><span>${it.texto}</span>`;
                    nav.appendChild(a);
                    return;
                }

                const contieneActivo = it.items.some(sub => esEnlaceActivo(sub.href, paginaActual, hashActual));
                if (contieneActivo) abiertosSet.add(it.id);
                const estaAbierto = abiertosSet.has(it.id);

                const grupoDiv = document.createElement("div");
                grupoDiv.className = "sv-nav-grupo" + (estaAbierto ? " abierto" : "");
                grupoDiv.dataset.grupoId = it.id;

                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "sv-grupo-btn";
                btn.title = it.texto;
                btn.setAttribute("aria-expanded", String(estaAbierto));
                btn.innerHTML = `
                    <span class="sv-grupo-btn-izq">
                        <i class="bi ${it.icono}" aria-hidden="true"></i>
                        <span class="sv-grupo-titulo">${it.texto}</span>
                    </span>
                    <i class="bi bi-chevron-right sv-grupo-flecha" aria-hidden="true"></i>
                `;

                const lista = document.createElement("div");
                lista.className = "sv-grupo-items";
                it.items.forEach(sub => {
                    const a = document.createElement("a");
                    a.href = sub.href;
                    a.title = sub.texto;
                    if (esEnlaceActivo(sub.href, paginaActual, hashActual)) a.classList.add("active");
                    a.innerHTML = `<i class="bi ${sub.icono}" aria-hidden="true"></i><span>${sub.texto}</span>`;
                    lista.appendChild(a);
                });

                btn.addEventListener("click", () => {
                    const abrir = !grupoDiv.classList.contains("abierto");
                    grupoDiv.classList.toggle("abierto", abrir);
                    btn.setAttribute("aria-expanded", String(abrir));
                    if (abrir) abiertosSet.add(it.id);
                    else abiertosSet.delete(it.id);
                    try {
                        localStorage.setItem(CLAVE_GRUPOS_ABIERTOS, JSON.stringify([...abiertosSet]));
                    } catch (_) {}
                });

                grupoDiv.append(btn, lista);
                nav.appendChild(grupoDiv);
            });
        });

        if (sidebarBottomExistente) nav.appendChild(sidebarBottomExistente);
    }

    const CLAVE_COLAPSADO = "souvanic_sidebar_colapsado";
    const MEDIA_MOVIL = window.matchMedia("(max-width: 900px)");
    const usuario = leerUsuario();
    const tituloPagina = obtenerTituloPaginaActual(secciones);

    sidebar.id = sidebar.id || "sidebarPrincipal";

    document.body.prepend(construirTopNavbar(usuario, tituloPagina, esGlobal));
    document.body.classList.add("con-top-navbar");

    try {
        if (localStorage.getItem("souvanic_tema") === "oscuro") {
            document.body.classList.add("sv-tema-oscuro");
        }
    } catch (_) {}

    const mainContent = document.querySelector(".main-content");
    if (mainContent && !mainContent.querySelector(".sv-footer")) {
        const footer = document.createElement("footer");
        footer.className = "sv-footer";
        footer.innerHTML = `
            <span>© 2026 <strong>SOUVANIC</strong> · Nicaragua Souvenir</span>
            <span>Sistema de Gestión Multisucursal</span>
        `;
        mainContent.appendChild(footer);
    }

    sidebar.querySelector(".sidebar-usuario")?.remove();

    const sidebarBottom = sidebar.querySelector(".sidebar-bottom");
    if (sidebarBottom) sidebarBottom.innerHTML = "";

    function aplicarEstado(colapsado) {
        contenedor.classList.toggle("sidebar-colapsado", colapsado);
        document.body.classList.toggle("sidebar-colapsado-global", colapsado && !MEDIA_MOVIL.matches);
        const btnTop = document.getElementById("btnSidebarTopToggle");
        if (btnTop) btnTop.setAttribute("aria-expanded", String(!colapsado));
    }

    let colapsado = false;
    try { colapsado = localStorage.getItem(CLAVE_COLAPSADO) === "1"; } catch (_) {}

    function sincronizarEstado() { aplicarEstado(MEDIA_MOVIL.matches ? false : colapsado); }
    sincronizarEstado();

    const backdrop = document.createElement("div");
    backdrop.className = "sidebar-backdrop";
    document.body.appendChild(backdrop);

    function abrirSidebarMovil() { document.body.classList.add("sidebar-movil-abierto"); }
    function cerrarSidebarMovil() { document.body.classList.remove("sidebar-movil-abierto"); }

    document.getElementById("btnSidebarTopToggle")?.addEventListener("click", () => {
        if (MEDIA_MOVIL.matches) {
            if (document.body.classList.contains("sidebar-movil-abierto")) cerrarSidebarMovil();
            else abrirSidebarMovil();
        } else {
            colapsado = !contenedor.classList.contains("sidebar-colapsado");
            aplicarEstado(colapsado);
            try { localStorage.setItem(CLAVE_COLAPSADO, colapsado ? "1" : "0"); } catch (_) {}
        }
    });

    backdrop.addEventListener("click", cerrarSidebarMovil);
    sidebar.querySelectorAll("nav a").forEach(enlace => {
        enlace.addEventListener("click", () => { if (MEDIA_MOVIL.matches) cerrarSidebarMovil(); });
    });
    MEDIA_MOVIL.addEventListener("change", evento => {
        if (!evento.matches) cerrarSidebarMovil();
        sincronizarEstado();
    });
    document.addEventListener("keydown", evento => {
        if (evento.key === "Escape" && document.body.classList.contains("sidebar-movil-abierto")) cerrarSidebarMovil();
    });

    const botonPerfil = document.getElementById("btnPerfilUsuario");
    const menuPerfil = document.getElementById("menuUsuario");
    const btnNotif = document.getElementById("btnNotificacionesTop");
    const panelNotif = document.getElementById("panelNotificacionesTop");

    if (botonPerfil && menuPerfil) {
        botonPerfil.addEventListener("click", evento => {
            evento.stopPropagation();
            if (panelNotif) panelNotif.hidden = true;
            const abrir = menuPerfil.hidden;
            menuPerfil.hidden = !abrir;
            botonPerfil.setAttribute("aria-expanded", String(abrir));
        });
        menuPerfil.addEventListener("click", e => e.stopPropagation());
    }

    if (btnNotif && panelNotif) {
        btnNotif.addEventListener("click", evento => {
            evento.stopPropagation();
            if (menuPerfil) menuPerfil.hidden = true;
            const abrir = panelNotif.hidden;
            panelNotif.hidden = !abrir;
            btnNotif.setAttribute("aria-expanded", String(abrir));
        });
        panelNotif.addEventListener("click", e => e.stopPropagation());
    }

    document.addEventListener("click", () => {
        if (menuPerfil && !menuPerfil.hidden) { menuPerfil.hidden = true; botonPerfil?.setAttribute("aria-expanded", "false"); }
        if (panelNotif && !panelNotif.hidden) { panelNotif.hidden = true; btnNotif?.setAttribute("aria-expanded", "false"); }
    });

    document.getElementById("btnCerrarSesionPerfil")?.addEventListener("click", () => {
        if (menuPerfil) menuPerfil.hidden = true;
        const modal = document.createElement("div");
        modal.className = "modal-cerrar-sesion visible";
        modal.innerHTML = `
            <div class="contenido-cerrar-sesion" role="dialog" aria-modal="true">
                <h2>¿Cerrar sesión?</h2>
                <p>¿Estás seguro de que deseás cerrar sesión en SOUVANIC?</p>
                <div class="botones-cerrar-sesion">
                    <button type="button" class="btn-cancelar-sesion">Cancelar</button>
                    <button type="button" class="btn-confirmar-sesion">Sí, cerrar sesión</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        modal.querySelector(".btn-cancelar-sesion").addEventListener("click", () => modal.remove());
        modal.querySelector(".btn-confirmar-sesion").addEventListener("click", () => { if (typeof cerrarSesion === "function") cerrarSesion(); });
        modal.addEventListener("click", e => { if (e.target === modal) modal.remove(); });
    });
});

function leerUsuario() {
    try { return JSON.parse(sessionStorage.getItem("usuario")) || {}; } catch (_) { return {}; }
}

const ROLE_LABELS = {
    Vendedor: "Cajero / Vendedor",
    AdministradorTienda: "Gerente de Sucursal",
    Encargada: "Coordinación General",
    Duena: "Dirección General",
    Administrador: "Administrador del Sistema (Legado)"
};

function obtenerEtiquetaRol(rol) {
    return ROLE_LABELS[rol] || rol || "";
}
window.ROLE_LABELS = ROLE_LABELS;
window.obtenerEtiquetaRol = obtenerEtiquetaRol;

function construirTopNavbar(usuario, tituloPagina = "Panel de control", esGlobal = false) {
    const nombre = String(usuario.nombre || "Usuario").trim();
    const rol = String(usuario.rol || "").trim();

    const navbar = document.createElement("header");
    navbar.className = "top-navbar";

    navbar.innerHTML = `
        <div class="top-navbar-izquierda">
            <button type="button" class="btn-topbar-toggle" id="btnSidebarTopToggle" aria-label="Mostrar u ocultar menú" title="Mostrar u ocultar menú">
                <i class="bi bi-list" aria-hidden="true"></i>
            </button>
            <h2 class="topbar-pagina-titulo">${String(tituloPagina).replace(/</g, "&lt;")}</h2>
            <div id="contenedorSucursalTop" style="display:flex;align-items:center;gap:8px;margin-left:8px;"></div>
        </div>

        <div class="top-navbar-derecha">
            <div class="topbar-notif-wrap">
                <button type="button" class="btn-topbar-notif" id="btnNotificacionesTop" aria-haspopup="true" aria-expanded="false" title="Alertas operativas">
                    <i class="bi bi-bell" aria-hidden="true"></i>
                    <span class="topbar-notif-badge" id="badgeNotificacionesTop" hidden>0</span>
                </button>
                <div class="topbar-notif-panel" id="panelNotificacionesTop" hidden>
                    <div class="topbar-notif-header">Alertas operativas</div>
                    <div class="topbar-notif-lista" id="listaNotificacionesTop">
                        <div class="topbar-notif-item"><small>Consultando alertas...</small></div>
                    </div>
                </div>
            </div>

            ${esGlobal ? `<a href="configuracion.html" class="btn-topbar-accion" title="Configuración"><i class="bi bi-gear" aria-hidden="true"></i></a>` : ""}

            <button type="button" class="btn-topbar-accion" id="btnTemaTop" title="Modo claro / oscuro" aria-label="Alternar modo claro / oscuro">
                <i class="bi bi-moon" aria-hidden="true"></i>
            </button>

            <button type="button" class="top-navbar-perfil" id="btnPerfilUsuario"
                    aria-haspopup="menu" aria-expanded="false" aria-controls="menuUsuario">
                <span class="perfil-avatar"><i class="bi bi-person-fill" aria-hidden="true"></i></span>
                <span class="perfil-datos">
                    <strong class="perfil-nombre"></strong>
                    <small class="perfil-rol"></small>
                </span>
                <i class="bi bi-chevron-down perfil-flecha" aria-hidden="true"></i>
            </button>

            <div class="menu-usuario" id="menuUsuario" role="menu" hidden>
                <div class="menu-usuario-cabecera">
                    <span class="perfil-avatar"><i class="bi bi-person-fill" aria-hidden="true"></i></span>
                    <div><strong class="perfil-nombre"></strong><span class="perfil-rol"></span></div>
                </div>
                <button type="button" class="menu-usuario-opcion menu-usuario-salir" id="btnCerrarSesionPerfil" role="menuitem">
                    <i class="bi bi-box-arrow-right" aria-hidden="true"></i> Cerrar sesión
                </button>
            </div>
        </div>
    `;

    navbar.querySelectorAll(".perfil-nombre").forEach(el => { el.textContent = nombre; });
    const etiquetaRol = obtenerEtiquetaRol(rol);
    navbar.querySelectorAll(".perfil-rol").forEach(el => { el.textContent = etiquetaRol; el.hidden = !etiquetaRol; });

    const btnTema = navbar.querySelector("#btnTemaTop");
    const syncIconoTema = () => {
        if (!btnTema) return;
        const oscuro = document.body.classList.contains("sv-tema-oscuro");
        btnTema.querySelector("i").className = oscuro ? "bi bi-sun" : "bi bi-moon";
    };
    syncIconoTema();
    btnTema?.addEventListener("click", () => {
        const oscuro = document.body.classList.toggle("sv-tema-oscuro");
        try { localStorage.setItem("souvanic_tema", oscuro ? "oscuro" : "claro"); } catch (_) {}
        syncIconoTema();
    });

    const contSuc = navbar.querySelector("#contenedorSucursalTop");
    if (contSuc && typeof fetchAutenticado === "function") {
        if (esGlobal) {
            const activaActual = sessionStorage.getItem("souvanic_sucursal_activa") || "todas";
            const dropdown = document.createElement("div");
            dropdown.className = "sv-sucursal-dropdown";
            dropdown.id = "dropdownSucursalTop";

            const trigger = document.createElement("button");
            trigger.type = "button";
            trigger.id = "btnSelectorSucursalTop";
            trigger.className = "sv-sucursal-trigger";
            trigger.setAttribute("aria-haspopup", "listbox");
            trigger.setAttribute("aria-expanded", "false");
            trigger.innerHTML = `
                <span class="sv-sucursal-trigger-ico"><i class="bi bi-layers" aria-hidden="true"></i></span>
                <span class="sv-sucursal-trigger-texto">Vista Consolidada (Todas)</span>
                <span class="sv-sucursal-trigger-badge">Consolidado</span>
                <i class="bi bi-chevron-down" aria-hidden="true" style="font-size:11px;opacity:0.7;"></i>
            `;

            const menu = document.createElement("div");
            menu.className = "sv-sucursal-menu";
            menu.id = "listaSelectorSucursalTop";
            menu.setAttribute("role", "listbox");
            menu.hidden = true;

            dropdown.append(trigger, menu);
            contSuc.appendChild(dropdown);

            const seleccionarSucursal = (val, txt) => {
                sessionStorage.setItem("souvanic_sucursal_activa", val);
                sessionStorage.setItem("souvanic_sucursal_nombre", txt);
                if (window.SouvanicNeurona) {
                    window.SouvanicNeurona.emitir("sucursal:cambiada", { idSucursal: val, nombre: txt });
                }
                window.location.reload();
            };

            const renderOpciones = (sucursales) => {
                const opciones = [
                    { val: "todas", nombre: "Vista Consolidada (Todas)", sub: "Todas las sucursales", icono: "bi-layers", badge: "Consolidado" }
                ];
                (Array.isArray(sucursales) ? sucursales : []).forEach(s => {
                    if (!s.Activa) return;
                    const etiqueta = `${s.Nombre}${s.Ubicacion ? ` (${s.Ubicacion})` : ""}`;
                    opciones.push({
                        val: String(s.IdSucursal),
                        nombre: s.Nombre,
                        etiqueta,
                        sub: s.Ubicacion || "Sucursal activa",
                        icono: "bi-shop",
                        badge: "Activa"
                    });
                });

                const actualObj = opciones.find(o => o.val === activaActual) || opciones[0];
                trigger.querySelector(".sv-sucursal-trigger-ico i").className = `bi ${actualObj.icono}`;
                trigger.querySelector(".sv-sucursal-trigger-texto").textContent = actualObj.etiqueta || actualObj.nombre;
                trigger.querySelector(".sv-sucursal-trigger-badge").textContent = actualObj.badge;

                menu.innerHTML = "";
                opciones.forEach(op => {
                    const btnOp = document.createElement("button");
                    btnOp.type = "button";
                    btnOp.className = `sv-sucursal-opcion${op.val === actualObj.val ? " activa" : ""}`;
                    btnOp.setAttribute("role", "option");
                    btnOp.setAttribute("aria-selected", op.val === actualObj.val ? "true" : "false");
                    btnOp.innerHTML = `
                        <span class="sv-sucursal-opcion-izq">
                            <i class="bi ${op.icono}" aria-hidden="true"></i>
                            <span class="sv-sucursal-opcion-txt">
                                <span>${String(op.nombre).replace(/</g, "&lt;")}</span>
                                <small>${String(op.sub).replace(/</g, "&lt;")}</small>
                            </span>
                        </span>
                        ${op.val === actualObj.val ? '<i class="bi bi-check2" aria-hidden="true"></i>' : ""}
                    `;
                    btnOp.addEventListener("click", () => {
                        menu.hidden = true;
                        trigger.setAttribute("aria-expanded", "false");
                        if (op.val !== activaActual) {
                            seleccionarSucursal(op.val, op.etiqueta || op.nombre);
                        }
                    });
                    menu.appendChild(btnOp);
                });
            };

            renderOpciones([]);
            fetchAutenticado("/sucursales")
                .then(r => (r.ok ? r.json() : []))
                .then(renderOpciones)
                .catch(() => {});

            trigger.addEventListener("click", (e) => {
                e.stopPropagation();
                const abrir = menu.hidden;
                menu.hidden = !abrir;
                trigger.setAttribute("aria-expanded", abrir ? "true" : "false");
            });

            document.addEventListener("click", (e) => {
                if (!dropdown.contains(e.target)) {
                    menu.hidden = true;
                    trigger.setAttribute("aria-expanded", "false");
                }
            });

            document.addEventListener("keydown", (e) => {
                if (e.key === "Escape" && !menu.hidden) {
                    menu.hidden = true;
                    trigger.setAttribute("aria-expanded", "false");
                }
            });
        } else {
            const badge = document.createElement("span");
            badge.id = "badgeSucursalFija";
            badge.style.cssText = "display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:8px;background:var(--sv-azul-suave);color:var(--sv-azul);font-size:12.5px;font-weight:600;";
            badge.innerHTML = `<i class="bi bi-shop" aria-hidden="true"></i> <span>${String(usuario.sucursalNombre || "Sin sucursal asignada").replace(/</g, "&lt;")}</span>`;
            contSuc.appendChild(badge);
        }

        const badgeNotif = navbar.querySelector("#badgeNotificacionesTop");
        const listaNotif = navbar.querySelector("#listaNotificacionesTop");
        fetchAutenticado("/inventario/alertas")
            .then(r => (r.ok ? r.json() : []))
            .catch(() => [])
            .then(alertasStock => {
                const items = [];
                const stockArr = Array.isArray(alertasStock) ? alertasStock : [];

                stockArr.slice(0, 8).forEach(p => {
                    items.push({
                        href: "inventario.html",
                        titulo: `${p.Nombre} (${Number(p.Stock) <= 0 ? "Agotado" : "Stock bajo"})`,
                        sub: `${p.SucursalNombre ? `${p.SucursalNombre} · ` : ""}Existencia: ${p.Stock}`
                    });
                });

                const totalReal = stockArr.length;
            if (totalReal > 0 && badgeNotif) {
                badgeNotif.textContent = String(totalReal > 99 ? "99+" : totalReal);
                badgeNotif.hidden = false;
            }
            if (listaNotif) {
                if (items.length === 0) {
                    listaNotif.innerHTML = '<div class="topbar-notif-item"><small>Sin alertas operativas pendientes.</small></div>';
                } else {
                    listaNotif.innerHTML = "";
                    items.forEach(it => {
                        const a = document.createElement("a");
                        a.className = "topbar-notif-item";
                        a.href = it.href;
                        a.innerHTML = `<strong>${String(it.titulo).replace(/</g, "&lt;")}</strong><small>${String(it.sub).replace(/</g, "&lt;")}</small>`;
                        listaNotif.appendChild(a);
                    });
                }
            }
        });
    }

    return navbar;
}
