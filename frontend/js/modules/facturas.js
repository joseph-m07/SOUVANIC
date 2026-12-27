"use strict";

// ========================================
// FACTURACIÓN: VENTAS, PAGOS E HISTORIAL
// ========================================

const esAdminFacturacion = esAdministrador();

// ── Elementos del formulario ──

const facturaClienteBusqueda = document.getElementById("facturaClienteBusqueda");
const facturaCliente = document.getElementById("facturaCliente");

const btnClienteRapido = document.getElementById("btnClienteRapido");
const formClienteRapido = document.getElementById("formClienteRapido");
const nuevoClienteId = document.getElementById("nuevoClienteId");
const nuevoClienteNombre = document.getElementById("nuevoClienteNombre");
const nuevoClienteTelefono = document.getElementById("nuevoClienteTelefono");
const nuevoClienteCorreo = document.getElementById("nuevoClienteCorreo");
const nuevoClienteDireccion = document.getElementById("nuevoClienteDireccion");
const btnGuardarClienteRapido = document.getElementById("btnGuardarClienteRapido");
const btnCancelarClienteRapido = document.getElementById("btnCancelarClienteRapido");
const clienteRapidoError = document.getElementById("clienteRapidoError");

const facturaProductoBusqueda = document.getElementById("facturaProductoBusqueda");
const menuDesplegableProductos = document.getElementById("menuDesplegableProductos");
const btnLimpiarBusquedaProducto = document.getElementById("btnLimpiarBusquedaProducto");
const listaProductosFactura = document.getElementById("listaProductosFactura");
const infoProductoFactura = document.getElementById("infoProductoFactura");
const facturaCantidad = document.getElementById("facturaCantidad");
const agregarProductoFactura = document.getElementById("agregarProductoFactura");

let indiceProductoResaltado = -1;
let cargandoCatalogoProductos = false;

const detalleFacturaBody = document.getElementById("detalleFacturaBody");
const tablaDetalleFacturaFormulario = document.querySelector(".tabla-detalle-factura");

const subtotalFactura = document.getElementById("subtotalFactura");
const descuentoProductosFactura = document.getElementById("descuentoProductosFactura");
const descuentoGeneralFactura = document.getElementById("descuentoGeneralFactura");
const bloqueDescuentoGeneral = document.getElementById("bloqueDescuentoGeneral");
const descuentoGeneralAplicado = document.getElementById("descuentoGeneralAplicado");
const baseImponibleFactura = document.getElementById("baseImponibleFactura");
const impuestoFactura = document.getElementById("impuestoFactura");
const bloqueImpuesto = document.getElementById("bloqueImpuesto");
const montoImpuestoFactura = document.getElementById("montoImpuestoFactura");
const totalFactura = document.getElementById("totalFactura");

const pagoMetodo = document.getElementById("pagoMetodo");
const pagoMonto = document.getElementById("pagoMonto");
const pagoMontoRecibido = document.getElementById("pagoMontoRecibido");
const campoMontoRecibido = document.getElementById("campoMontoRecibido");
const pagoBancoTarjeta = document.getElementById("pagoBancoTarjeta");
const campoBancoTarjeta = document.getElementById("campoBancoTarjeta");
const pagoBancoOrigen = document.getElementById("pagoBancoOrigen");
const campoBancoOrigen = document.getElementById("campoBancoOrigen");
const pagoBancoDestino = document.getElementById("pagoBancoDestino");
const campoBancoDestino = document.getElementById("campoBancoDestino");
const pagoCuentaDestino = document.getElementById("pagoCuentaDestino");
const campoCuentaDestino = document.getElementById("campoCuentaDestino");
const pagoReferencia = document.getElementById("pagoReferencia");
const campoReferencia = document.getElementById("campoReferencia");
const pagoObservaciones = document.getElementById("pagoObservaciones");
const btnAgregarPago = document.getElementById("btnAgregarPago");
const pagosFacturaLista = document.getElementById("pagosFacturaLista");

const totalPagadoFactura = document.getElementById("totalPagadoFactura");
const saldoFactura = document.getElementById("saldoFactura");
const vueltoFactura = document.getElementById("vueltoFactura");
const estadoPagoFactura = document.getElementById("estadoPagoFactura");
const pagoVistaPrevia = document.getElementById("pagoVistaPrevia");

const guardarFactura = document.getElementById("guardarFactura");
const guardarEImprimirFactura = document.getElementById("guardarEImprimirFactura");
const btnLimpiarFactura = document.getElementById("btnLimpiarFactura");

// ── Historial ──

const filtroFacturaBuscar = document.getElementById("filtroFacturaBuscar");
const filtroFacturaDesde = document.getElementById("filtroFacturaDesde");
const filtroFacturaHasta = document.getElementById("filtroFacturaHasta");
const filtroFacturaEstado = document.getElementById("filtroFacturaEstado");
const filtroFacturaMetodo = document.getElementById("filtroFacturaMetodo");
const filtroFacturaResponsable = document.getElementById("filtroFacturaResponsable");
const filtroFacturaOrden = document.getElementById("filtroFacturaOrden");
const btnLimpiarFiltrosFacturas = document.getElementById("btnLimpiarFiltrosFacturas");
const btnExportarFacturas = document.getElementById("btnExportarFacturas");
const historialFacturasBody = document.getElementById("historialFacturasBody");
const contadorFacturas = document.getElementById("contadorFacturas");
const paginacionFacturas = document.getElementById("paginacionFacturas");

// ── Modal de detalle ──

const modalDetalleFactura = document.getElementById("modalDetalleFactura");
const cerrarDetalleFactura = document.getElementById("cerrarDetalleFactura");
const imprimirFactura = document.getElementById("imprimirFactura");
const imprimirVoucher = document.getElementById("imprimirVoucher");
const abrirModalVoucher = document.getElementById("abrirModalVoucher");
const cerrarModalVoucher = document.getElementById("cerrarModalVoucher");
const modalVoucherFactura = document.getElementById("modalVoucherFactura");
const voucherFacturaContenedor = document.getElementById("voucherFacturaContenedor");

const numeroFacturaDetalle = document.getElementById("numeroFacturaDetalle");
const estadoDetalleFactura = document.getElementById("estadoDetalleFactura");
const clienteDetalleFactura = document.getElementById("clienteDetalleFactura");
const fechaDetalleFactura = document.getElementById("fechaDetalleFactura");
const responsableDetalleFactura = document.getElementById("responsableDetalleFactura");
const metodoDetalleFactura = document.getElementById("metodoDetalleFactura");
const pagadoDetalleFactura = document.getElementById("pagadoDetalleFactura");
const saldoDetalleFactura = document.getElementById("saldoDetalleFactura");
const anulacionDetalleFactura = document.getElementById("anulacionDetalleFactura");
const textoAnulacionDetalle = document.getElementById("textoAnulacionDetalle");
const tablaDetalleFactura = document.getElementById("tablaDetalleFactura");
const resumenTotalesDetalle = document.getElementById("resumenTotalesDetalle");
const pagosDetalleFactura = document.getElementById("pagosDetalleFactura");

const bloqueAnularFactura = document.getElementById("bloqueAnularFactura");
const btnAnularFactura = document.getElementById("btnAnularFactura");
const confirmacionAnulacion = document.getElementById("confirmacionAnulacion");
const motivoAnulacionFactura = document.getElementById("motivoAnulacionFactura");
const confirmarAnulacionFactura = document.getElementById("confirmarAnulacionFactura");
const cancelarAnulacionFactura = document.getElementById("cancelarAnulacionFactura");

// ========================================
// ESTADO
// ========================================

const METODOS_PAGO_UI = ["Efectivo", "Tarjeta", "Transferencia"];
const BANCOS_TARJETA_UI = ["BAC", "LAFISE", "BANPRO"];
const FACTURAS_POR_PAGINA = 10;
const CLIENTE_CONSUMIDOR_FINAL = "CONSUMIDOR-FINAL";

let productosDisponibles = [];
let clientesFacturacion = [];
let detalleFactura = [];
let pagosFactura = [];
let facturasHistorial = [];
let facturasFiltradas = [];
let paginaFacturas = 1;
let facturaDetalleActual = null;
let claveIdempotenciaFactura = generarClaveIdempotencia();
let registrandoFactura = false;
let guardandoClienteRapido = false;
let cargandoHistorial = false;
let anulandoFactura = false;
let temporizadorBusquedaCliente = null;
let temporizadorBusquedaProducto = null;
let cajaAbiertaFacturacion = false;
let zonasDeliveryFacturacion = [];
let repartidoresDeliveryFacturacion = [];

const avisoCajaCerrada = document.getElementById("avisoCajaCerrada");
const esDeliveryFactura = document.getElementById("esDeliveryFactura");
const panelDeliveryFactura = document.getElementById("panelDeliveryFactura");
const deliveryZona = document.getElementById("deliveryZona");
const deliveryRepartidor = document.getElementById("deliveryRepartidor");
const deliveryDireccion = document.getElementById("deliveryDireccion");
const deliveryReferencia = document.getElementById("deliveryReferencia");
const deliveryCOD = document.getElementById("deliveryCOD");

// ========================================
// UTILIDADES
// ========================================

function redondearMoneda(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

function cantidadPosValida(valor) {
    if (!Number.isFinite(valor) || valor <= 0) return false;
    return Math.abs(valor * 1000 - Math.round(valor * 1000)) < 1e-6;
}

function formatearCantidad(valor) {
    const numero = Number(valor);
    if (!Number.isFinite(numero)) return "0";
    return numero.toLocaleString("es-NI", { maximumFractionDigits: 3 });
}

function formatearMoneda(valor) {
    const numero = Number(valor);

    if (!Number.isFinite(numero)) {
        return "0.00";
    }

    return numero.toLocaleString("es-NI", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function normalizarTexto(valor) {
    return String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();
}

function claveDiaLocal(fecha) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
}

function formatearFechaHora(valor) {
    const fecha = new Date(valor);

    if (Number.isNaN(fecha.getTime())) {
        return "—";
    }

    return fecha.toLocaleString("es-NI", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function generarClaveIdempotencia() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
        return window.crypto.randomUUID().replace(/-/g, "");
    }

    return `fact-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function esFacturaAnulada(factura) {
    return normalizarTexto(factura?.Estado) === "anulada";
}

function etiquetaEstadoFactura(estado) {
    const clave = normalizarTexto(estado);

    if (clave === "pagada") return { texto: "Pagada", clase: "status-pagada" };
    if (clave === "anulada") return { texto: "Anulada", clase: "status-anulada" };
    if (clave === "pendiente") return { texto: "Pendiente", clase: "status-pendiente" };
    return { texto: estado || "Registrada", clase: "status-registrada" };
}

function crearBadgeEstado(estado) {
    const info = etiquetaEstadoFactura(estado);
    const badge = document.createElement("span");

    badge.className = `status ${info.clase}`;
    badge.textContent = info.texto;

    return badge;
}

function buscarProductoPorCodigo(codigo) {
    const clave = String(codigo);
    return productosDisponibles.find(producto =>
        String(producto.CodigoProducto) === clave ||
        (producto.CodigoBarras && String(producto.CodigoBarras) === clave)
    ) || null;
}

function stockMinimoProducto(producto) {
    const minimo = Number(producto?.StockMinimo);
    return Number.isFinite(minimo) && minimo >= 0 ? minimo : 0;
}

function estadoStockProducto(producto) {
    const stock = Number(producto?.Stock) || 0;

    if (!producto?.Activo) {
        return { texto: "Inactivo", clase: "agotado" };
    }

    if (stock <= 0) {
        return { texto: "Agotado", clase: "agotado" };
    }

    if (stock <= stockMinimoProducto(producto)) {
        return { texto: "Stock bajo", clase: "bajo" };
    }

    return { texto: "Disponible", clase: "disponible" };
}

function etiquetaProducto(producto) {
    return [
        producto.Nombre,
        producto.CodigoProducto,
        `C$ ${formatearMoneda(producto.Precio)}`,
        `Stock ${producto.Stock}`
    ].join(" · ");
}

function resolverProducto(texto) {
    const consulta = normalizarTexto(texto);

    if (!consulta) {
        return null;
    }

    const porEtiqueta = productosDisponibles.find(producto =>
        normalizarTexto(etiquetaProducto(producto)) === consulta
    );

    if (porEtiqueta) {
        return porEtiqueta;
    }

    const porCodigo = productosDisponibles.find(producto =>
        normalizarTexto(producto.CodigoProducto) === consulta
    );

    if (porCodigo) {
        return porCodigo;
    }

    const porBarras = productosDisponibles.find(producto =>
        producto.CodigoBarras &&
        normalizarTexto(producto.CodigoBarras) === consulta
    );

    if (porBarras) {
        return porBarras;
    }

    const porNombre = productosDisponibles.filter(producto =>
        normalizarTexto(producto.Nombre) === consulta
    );

    if (porNombre.length === 1) {
        return porNombre[0];
    }

    const coincidencias = productosDisponibles.filter(producto =>
        normalizarTexto(producto.Nombre).includes(consulta) ||
        normalizarTexto(producto.CodigoProducto).includes(consulta) ||
        normalizarTexto(producto.CodigoBarras).includes(consulta)
    );

    return coincidencias.length === 1 ? coincidencias[0] : null;
}

// ========================================
// CLIENTES
// ========================================

function opcionCliente(cliente) {
    const opcion = document.createElement("option");
    opcion.value = cliente.IdCliente;
    opcion.textContent = `${cliente.Nombre} — ${cliente.IdCliente}`;
    return opcion;
}

function aplicarFiltroClientes(idSeleccionado = null) {
    const consulta = normalizarTexto(facturaClienteBusqueda.value);
    const seleccion = idSeleccionado ?? facturaCliente.value;

    facturaCliente.innerHTML = "";
    facturaCliente.appendChild(new Option("Seleccione un cliente", ""));

    const visibles = clientesFacturacion
        .filter(cliente =>
            !consulta ||
            normalizarTexto(cliente.Nombre).includes(consulta) ||
            normalizarTexto(cliente.IdCliente).includes(consulta)
        )
        .sort((a, b) => String(a.Nombre).localeCompare(String(b.Nombre), "es"));

    visibles.forEach(cliente => {
        facturaCliente.appendChild(opcionCliente(cliente));
    });

    const existe = visibles.some(cliente =>
        String(cliente.IdCliente) === String(seleccion)
    );

    facturaCliente.value = existe ? seleccion : "";
}

function seleccionarConsumidorFinalSiDisponible() {
    if (facturaCliente.value) return;

    const existe = clientesFacturacion.some(cliente =>
        String(cliente.IdCliente) === CLIENTE_CONSUMIDOR_FINAL
    );

    if (!existe) return;

    const opcion = Array.from(facturaCliente.options).find(opt =>
        opt.value === CLIENTE_CONSUMIDOR_FINAL
    );

    if (opcion) {
        facturaCliente.value = CLIENTE_CONSUMIDOR_FINAL;
    } else {
        aplicarFiltroClientes(CLIENTE_CONSUMIDOR_FINAL);
    }
}

async function cargarClientes(idSeleccionado = null) {
    try {
        const respuesta = await fetchAutenticado("/clientes");

        if (!respuesta.ok) {
            throw new Error("No se pudieron obtener los clientes.");
        }

        const datos = await respuesta.json();

        clientesFacturacion = Array.isArray(datos) ? datos : [];
        aplicarFiltroClientes(idSeleccionado);
        seleccionarConsumidorFinalSiDisponible();

    } catch (error) {
        console.error("Error al cargar clientes:", error);
        SouvanicUI.notificar(
            "No se pudieron cargar los clientes desde SQL Server.",
            "error"
        );
    }
}

function mostrarErrorClienteRapido(mensaje) {
    clienteRapidoError.textContent = mensaje;
    clienteRapidoError.hidden = !mensaje;
}

function abrirClienteRapido() {
    if (registrandoFactura) return;

    formClienteRapido.hidden = false;
    btnClienteRapido.setAttribute("aria-expanded", "true");
    mostrarErrorClienteRapido("");
    nuevoClienteNombre.focus();
}

function cerrarClienteRapido() {
    formClienteRapido.hidden = true;
    formClienteRapido.reset();
    mostrarErrorClienteRapido("");
    btnClienteRapido.setAttribute("aria-expanded", "false");
}

btnClienteRapido?.addEventListener("click", function() {
    if (formClienteRapido.hidden) {
        abrirClienteRapido();
    } else {
        cerrarClienteRapido();
    }
});

btnCancelarClienteRapido?.addEventListener("click", cerrarClienteRapido);

formClienteRapido?.addEventListener("submit", async function(event) {

    event.preventDefault();

    if (registrandoFactura || guardandoClienteRapido) return;

    const nombre = nuevoClienteNombre.value.trim();
    const telefono = nuevoClienteTelefono.value.trim();
    const correo = nuevoClienteCorreo.value.trim();
    const direccion = nuevoClienteDireccion.value.trim();

    const camposObligatorios = [
        { valor: nombre, input: nuevoClienteNombre, nombre: "nombre" }
    ];

    const faltante = camposObligatorios.find(campo => !campo.valor);

    if (faltante) {
        mostrarErrorClienteRapido(`Completá el campo ${faltante.nombre}.`);
        faltante.input.focus();
        return;
    }

    if (
        nombre.length > 100 ||
        telefono.length > 20 ||
        (correo && correo.length > 100) ||
        (direccion && direccion.length > 200)
    ) {
        mostrarErrorClienteRapido("Uno de los campos supera la longitud permitida.");
        return;
    }

    if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
        mostrarErrorClienteRapido("Ingresá un correo electrónico válido o dejalo vacío.");
        nuevoClienteCorreo.focus();
        return;
    }

    guardandoClienteRapido = true;
    btnGuardarClienteRapido.disabled = true;
    btnClienteRapido.disabled = true;

    try {
        const respuesta = await fetchAutenticado("/clientes", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                name: nombre,
                phone: telefono,
                email: correo,
                address: direccion
            })
        });

        let datos = {};

        try {
            datos = await respuesta.json();
        } catch (error) {
            datos = {};
        }

        if (!respuesta.ok) {
            throw new Error(datos.mensaje || "No se pudo registrar el cliente.");
        }

        const idGenerado = datos.idCliente || datos.cliente?.IdCliente || null;
        facturaClienteBusqueda.value = "";
        await cargarClientes(idGenerado);
        cerrarClienteRapido();

        SouvanicUI.notificar(
            `Cliente "${nombre}" registrado y seleccionado para la factura.`,
            "success"
        );

        facturaCliente.focus();

    } catch (error) {
        console.error("Error al registrar cliente:", error);
        mostrarErrorClienteRapido(error.message);
    } finally {
        guardandoClienteRapido = false;
        btnGuardarClienteRapido.disabled = false;
        btnClienteRapido.disabled = registrandoFactura;
    }
});

facturaClienteBusqueda?.addEventListener("input", function() {
    window.clearTimeout(temporizadorBusquedaCliente);
    temporizadorBusquedaCliente = window.setTimeout(function() {
        aplicarFiltroClientes();
    }, 180);
});

// ========================================
// PRODUCTOS
// ========================================

function actualizarListaProductos() {
    if (listaProductosFactura) {
        listaProductosFactura.innerHTML = "";

        productosDisponibles
            .filter(producto => producto.Activo)
            .slice()
            .sort((a, b) => String(a.Nombre).localeCompare(String(b.Nombre), "es"))
            .forEach(producto => {
                const opcion = document.createElement("option");
                opcion.value = etiquetaProducto(producto);
                opcion.label = `${producto.CodigoProducto} · ${producto.Categoria || "Sin categoría"}`;
                listaProductosFactura.appendChild(opcion);
            });
    }
}

function abrirDesplegableProductos() {
    if (!menuDesplegableProductos) return;
    menuDesplegableProductos.hidden = false;
    facturaProductoBusqueda.setAttribute("aria-expanded", "true");
}

function escapeHtml(texto) {
    return String(texto ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function cerrarDesplegableProductos() {
    if (!menuDesplegableProductos) return;
    menuDesplegableProductos.hidden = true;
    facturaProductoBusqueda.setAttribute("aria-expanded", "false");
    indiceProductoResaltado = -1;
}

function resaltarElementoDesplegable(nuevoIndice) {
    if (!menuDesplegableProductos || menuDesplegableProductos.hidden) return;
    const items = menuDesplegableProductos.querySelectorAll(".producto-resultado-item");
    if (!items.length) return;

    items.forEach(it => it.classList.remove("item-activo"));

    if (nuevoIndice < 0) nuevoIndice = items.length - 1;
    if (nuevoIndice >= items.length) nuevoIndice = 0;

    indiceProductoResaltado = nuevoIndice;
    const itemActivo = items[indiceProductoResaltado];
    if (itemActivo) {
        itemActivo.classList.add("item-activo");
        itemActivo.scrollIntoView({ block: "nearest" });
    }
}

function renderizarMenuProductos(termino = "") {
    if (!menuDesplegableProductos) return;

    if (cargandoCatalogoProductos) {
        menuDesplegableProductos.innerHTML = `
            <div class="producto-resultado-estado">
                <i class="bi bi-arrow-repeat girando" aria-hidden="true"></i>
                <span>Cargando catálogo de productos...</span>
            </div>
        `;
        abrirDesplegableProductos();
        return;
    }

    const consulta = normalizarTexto(termino);
    const activos = productosDisponibles.filter(p => p.Activo);

    let filtrados = activos;
    if (consulta) {
        filtrados = activos.filter(producto => {
            const nom = normalizarTexto(producto.Nombre);
            const cod = normalizarTexto(producto.CodigoProducto);
            const cat = normalizarTexto(producto.Categoria || "");
            return nom.includes(consulta) || cod.includes(consulta) || cat.includes(consulta);
        });
    } else {
        filtrados = activos.slice(0, 10);
    }

    if (filtrados.length === 0) {
        menuDesplegableProductos.innerHTML = `
            <div class="producto-resultado-vacio">
                <i class="bi bi-search" aria-hidden="true"></i>
                <strong>No se encontraron productos</strong>
                <span>No hay coincidencias para "<strong>${escapeHtml(termino)}</strong>". Probá con otro código o nombre.</span>
            </div>
        `;
        abrirDesplegableProductos();
        return;
    }

    menuDesplegableProductos.innerHTML = "";

    const cabecera = document.createElement("div");
    cabecera.className = "producto-resultado-header";
    cabecera.innerHTML = consulta
        ? `<span>Resultados coincidentes (${filtrados.length})</span>`
        : `<span>Sugerencias de productos (${activos.length} disponibles)</span>`;
    menuDesplegableProductos.appendChild(cabecera);

    filtrados.forEach((producto, index) => {
        const item = document.createElement("div");
        item.className = "producto-resultado-item";
        item.setAttribute("role", "option");
        item.setAttribute("data-codigo", producto.CodigoProducto);
        item.tabIndex = -1;

        const stockNum = Number(producto.Stock) || 0;
        let badgeStockClass = "badge-stock-disponible";
        let badgeStockIcon = "bi-check-circle-fill";
        let badgeStockText = `${stockNum} disponibles`;

        if (stockNum <= 0) {
            badgeStockClass = "badge-stock-agotado";
            badgeStockIcon = "bi-x-circle-fill";
            badgeStockText = "Agotado";
        } else if (stockNum <= stockMinimoProducto(producto)) {
            badgeStockClass = "badge-stock-bajo";
            badgeStockIcon = "bi-exclamation-triangle-fill";
            badgeStockText = `Stock bajo (${stockNum})`;
        }

        item.innerHTML = `
            <div class="producto-resultado-icono">
                <i class="bi bi-box-seam" aria-hidden="true"></i>
            </div>
            <div class="producto-resultado-cuerpo">
                <div class="producto-resultado-titulo">
                    <span class="producto-nombre">${escapeHtml(producto.Nombre)}</span>
                    <span class="producto-codigo-badge">${escapeHtml(producto.CodigoProducto)}</span>
                    ${producto.Categoria ? `<span class="producto-categoria-badge">${escapeHtml(producto.Categoria)}</span>` : ""}
                </div>
                <div class="producto-resultado-meta">
                    <span class="badge-stock ${badgeStockClass}">
                        <i class="bi ${badgeStockIcon}" aria-hidden="true"></i>
                        ${badgeStockText}
                    </span>
                </div>
            </div>
            <div class="producto-resultado-precio">
                <small>Precio unitario</small>
                <strong>C$ ${formatearMoneda(producto.Precio)}</strong>
            </div>
        `;

        item.addEventListener("mousedown", (e) => {
            e.preventDefault();
            seleccionarProductoDesdeDesplegable(producto);
        });

        item.addEventListener("mouseenter", () => {
            const items = menuDesplegableProductos.querySelectorAll(".producto-resultado-item");
            items.forEach(it => it.classList.remove("item-activo"));
            item.classList.add("item-activo");
            indiceProductoResaltado = index;
        });

        menuDesplegableProductos.appendChild(item);
    });

    indiceProductoResaltado = -1;
    abrirDesplegableProductos();
}

function seleccionarProductoDesdeDesplegable(producto) {
    if (!producto) return;
    facturaProductoBusqueda.value = producto.Nombre;
    if (btnLimpiarBusquedaProducto) {
        btnLimpiarBusquedaProducto.hidden = false;
    }
    cerrarDesplegableProductos();
    mostrarInfoProducto(producto);
    if (facturaCantidad) {
        facturaCantidad.value = 1;
        facturaCantidad?.focus();
        facturaCantidad.select();
    }
}

if (btnLimpiarBusquedaProducto) {
    btnLimpiarBusquedaProducto?.addEventListener("click", () => {
        facturaProductoBusqueda.value = "";
        btnLimpiarBusquedaProducto.hidden = true;
        infoProductoFactura.hidden = true;
        infoProductoFactura.innerHTML = "";
        cerrarDesplegableProductos();
        facturaProductoBusqueda.focus();
    });
}

async function cargarProductos() {
    cargandoCatalogoProductos = true;
    try {
        const respuesta = await fetchAutenticado("/productos");

        if (!respuesta.ok) {
            throw new Error("No se pudieron obtener los productos.");
        }

        const datos = await respuesta.json();

        productosDisponibles = Array.isArray(datos) ? datos : [];
        detalleFactura = detalleFactura.filter(item =>
            Boolean(buscarProductoPorCodigo(item.codigo))
        );

        actualizarListaProductos();
        mostrarDetalleFactura();
        renderizarCatalogoPOS();

        const productoActual = resolverProducto(facturaProductoBusqueda.value);

        if (productoActual) {
            mostrarInfoProducto(productoActual);
        }

    } catch (error) {
        console.error("Error al cargar productos:", error);
        SouvanicUI.notificar(
            "No se pudieron cargar los productos desde SQL Server.",
            "error"
        );
    } finally {
        cargandoCatalogoProductos = false;
    }
}

function mostrarInfoProducto(producto) {
    if (!producto) {
        infoProductoFactura.hidden = true;
        infoProductoFactura.innerHTML = "";
        return;
    }

    const estado = estadoStockProducto(producto);
    infoProductoFactura.innerHTML = "";

    const titulo = document.createElement("strong");
    titulo.className = "info-producto-titulo";
    titulo.textContent = producto.Nombre;

    const botonEstado = document.createElement("span");
    botonEstado.className = `info-producto-estado ${estado.clase}`;
    botonEstado.textContent = estado.texto;

    const datos = [
        ["Código", producto.CodigoProducto],
        ["Código de barras", producto.CodigoBarras || "Sin código"],
        ["Categoría", producto.Categoria || "Sin categoría"],
        ["Precio", `C$ ${formatearMoneda(producto.Precio)}`],
        ["Stock disponible", `${producto.Stock} unidades`],
        ["Stock mínimo", `${stockMinimoProducto(producto)} unidades`]
    ];

    infoProductoFactura.append(titulo, botonEstado);

    datos.forEach(([etiqueta, valor]) => {
        const bloque = document.createElement("div");
        bloque.className = "info-producto-dato";

        const nombre = document.createElement("span");
        nombre.textContent = etiqueta;

        const contenido = document.createElement("strong");
        contenido.textContent = valor;

        bloque.append(nombre, contenido);
        infoProductoFactura.appendChild(bloque);
    });

    infoProductoFactura.hidden = false;
}

facturaProductoBusqueda?.addEventListener("focus", function() {
    if (btnLimpiarBusquedaProducto) {
        btnLimpiarBusquedaProducto.hidden = !facturaProductoBusqueda.value.trim();
    }
    renderizarMenuProductos(facturaProductoBusqueda.value.trim());
});

facturaProductoBusqueda?.addEventListener("input", function() {
    if (btnLimpiarBusquedaProducto) {
        btnLimpiarBusquedaProducto.hidden = !facturaProductoBusqueda.value.trim();
    }
    window.clearTimeout(temporizadorBusquedaProducto);
    temporizadorBusquedaProducto = window.setTimeout(function() {
        renderizarMenuProductos(facturaProductoBusqueda.value.trim());
        mostrarInfoProducto(resolverProducto(facturaProductoBusqueda.value));
    }, 120);
});

document.addEventListener("click", function(event) {
    if (!event.target.closest(".buscador-producto-contenedor")) {
        cerrarDesplegableProductos();
    }
});

const variantesCachePOS = new Map();

async function obtenerVariantesProductoPOS(codigoProducto) {
    if (variantesCachePOS.has(codigoProducto)) {
        return variantesCachePOS.get(codigoProducto);
    }
    try {
        const res = await fetchAutenticado(`/catalogo/variantes/${encodeURIComponent(codigoProducto)}`);
        if (!res.ok) return [];
        const data = await res.json();
        const lista = Array.isArray(data) ? data : [];
        variantesCachePOS.set(codigoProducto, lista);
        return lista;
    } catch {
        return [];
    }
}

function seleccionarVarianteModalPOS(producto, variantes) {
    return new Promise(resolve => {
        const modal = document.createElement("div");
        modal.className = "modal active";
        modal.style.zIndex = "3000";

        const card = document.createElement("div");
        card.className = "modal-content";
        card.style.maxWidth = "440px";
        card.innerHTML = `
            <button type="button" class="close-modal" aria-label="Cerrar">×</button>
            <h2>Seleccionar variante</h2>
            <p style="font-size:13px;color:var(--color-texto-secundario);margin-bottom:10px;">
                ${producto.Nombre} · Elegí talla o color antes de agregar al carrito.
            </p>
            <div id="listaVarModalPOS" style="display:flex;flex-direction:column;gap:8px;max-height:260px;overflow-y:auto;"></div>
        `;
        modal.appendChild(card);
        document.body.appendChild(modal);

        const cerrar = (val) => {
            modal.remove();
            resolve(val);
        };

        card.querySelector(".close-modal").addEventListener("click", () => cerrar(null));
        modal.addEventListener("click", e => {
            if (e.target === modal) cerrar(null);
        });

        const lista = card.querySelector("#listaVarModalPOS");
        variantes.forEach(v => {
            const stockVar = Number(v.Stock || 0);
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-secundario";
            btn.disabled = stockVar <= 0;
            btn.style.cssText = "display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;padding:10px 12px;";
            const etiqueta = [v.Talla ? `Talla ${v.Talla}` : "", v.Color || "", v.SKU ? `SKU: ${v.SKU}` : ""].filter(Boolean).join(" · ");
            btn.innerHTML = `<span>${etiqueta || "Variante"}</span><strong>Disp: ${stockVar}</strong>`;
            btn.addEventListener("click", () => cerrar(v));
            lista.appendChild(btn);
        });
    });
}

async function agregarProducto() {

    if (registrandoFactura) return;

    const producto = resolverProducto(facturaProductoBusqueda.value);
    const cantidad = facturaCantidad ? Number(facturaCantidad.value) : 1;

    if (!facturaProductoBusqueda.value.trim()) {
        SouvanicUI.notificar("Buscá y seleccioná un producto.", "warning");
        facturaProductoBusqueda.focus();
        return;
    }

    if (!producto) {
        SouvanicUI.notificar(
            "No se encontró el producto. Verificá el nombre o el código.",
            "warning"
        );
        facturaProductoBusqueda.focus();
        return;
    }

    if (!producto.Activo) {
        SouvanicUI.notificar(
            `El producto ${producto.Nombre} está inactivo y no se puede vender.`,
            "error"
        );
        return;
    }

    if (!cantidadPosValida(cantidad)) {
        SouvanicUI.notificar(
            "Ingresá una cantidad válida mayor que cero (máximo 3 decimales).",
            "warning"
        );
        facturaCantidad?.focus();
        return;
    }

    let varianteSel = null;
    const variantes = await obtenerVariantesProductoPOS(producto.CodigoProducto);
    if (variantes.length > 0) {
        varianteSel = await seleccionarVarianteModalPOS(producto, variantes);
        if (!varianteSel) return;
    }

    const idVariante = varianteSel ? Number(varianteSel.IdVariante) : null;
    const varianteTexto = varianteSel
        ? [varianteSel.Talla ? `Talla ${varianteSel.Talla}` : "", varianteSel.Color || ""].filter(Boolean).join(" / ")
        : "";

    const existente = detalleFactura.find(
        item => item.codigo === producto.CodigoProducto && (item.idVariante || null) === idVariante
    );
    const cantidadEnFactura = existente ? existente.cantidad : 0;
    const cantidadTotal = cantidad + cantidadEnFactura;
    const stockDisponible = varianteSel
        ? Number(varianteSel.Stock || 0)
        : (Number(producto.Stock) || 0);

    if (cantidadTotal > stockDisponible) {
        SouvanicUI.notificar(
            `Stock insuficiente de ${producto.Nombre}${varianteTexto ? ` (${varianteTexto})` : ""}. ` +
            `Stock disponible: ${stockDisponible}. ` +
            `Ya agregado: ${cantidadEnFactura}. ` +
            `Podés agregar como máximo: ${Math.max(0, stockDisponible - cantidadEnFactura)} unidades.`,
            "warning",
            { titulo: "Stock insuficiente", persistente: true }
        );
        return;
    }

    if (existente) {
        existente.cantidad = cantidadTotal;
    } else {
        detalleFactura.push({
            codigo: producto.CodigoProducto,
            idVariante,
            varianteTexto,
            nombre: producto.Nombre,
            categoria: producto.Categoria,
            precio: Number(producto.Precio),
            cantidad,
            descuento: 0
        });
    }

    mostrarDetalleFactura();
    renderizarCatalogoPOS();

    facturaProductoBusqueda.value = "";
    if (btnLimpiarBusquedaProducto) {
        btnLimpiarBusquedaProducto.hidden = true;
    }
    cerrarDesplegableProductos();
    if (facturaCantidad) facturaCantidad.value = 1;
    infoProductoFactura.hidden = true;
    infoProductoFactura.innerHTML = "";
    facturaProductoBusqueda.focus();
}

agregarProductoFactura?.addEventListener("click", agregarProducto);

facturaProductoBusqueda?.addEventListener("keydown", function(event) {
    if (event.key === "ArrowDown") {
        event.preventDefault();
        if (menuDesplegableProductos && menuDesplegableProductos.hidden) {
            renderizarMenuProductos(facturaProductoBusqueda.value.trim());
        } else {
            resaltarElementoDesplegable(indiceProductoResaltado + 1);
        }
        return;
    }

    if (event.key === "ArrowUp") {
        event.preventDefault();
        if (menuDesplegableProductos && !menuDesplegableProductos.hidden) {
            resaltarElementoDesplegable(indiceProductoResaltado - 1);
        }
        return;
    }

    if (event.key === "Escape") {
        cerrarDesplegableProductos();
        return;
    }

    if (event.key === "Enter") {
        event.preventDefault();
        if (menuDesplegableProductos && !menuDesplegableProductos.hidden && indiceProductoResaltado >= 0) {
            const items = menuDesplegableProductos.querySelectorAll(".producto-resultado-item");
            const itemActivo = items[indiceProductoResaltado];
            if (itemActivo) {
                const cod = itemActivo.getAttribute("data-codigo");
                const prod = productosDisponibles.find(p => p.CodigoProducto === cod);
                if (prod) {
                    seleccionarProductoDesdeDesplegable(prod);
                    return;
                }
            }
        }
        cerrarDesplegableProductos();
        agregarProducto();
    }
});

facturaCantidad?.addEventListener("keydown", function(event) {
    if (event.key === "Enter") {
        event.preventDefault();
        agregarProducto();
    }
});

// ========================================
// DETALLE Y TOTALES
// ========================================

function crearEntradaTabla(tipo, valor) {
    const entrada = document.createElement("input");
    entrada.type = "number";
    entrada.value = valor;
    entrada.className = "entrada-tabla";

    if (tipo === "cantidad") {
        entrada.min = "0.001";
        entrada.step = "0.001";
        entrada.dataset.campo = "cantidad";
        entrada.setAttribute("aria-label", "Cantidad");
    } else {
        entrada.min = "0";
        entrada.max = "100";
        entrada.step = "0.01";
        entrada.dataset.campo = "descuento";
        entrada.setAttribute("aria-label", "Descuento del producto");
    }

    return entrada;
}

function mostrarDetalleFactura() {
    if (!detalleFacturaBody) return;

    detalleFacturaBody.innerHTML = "";

    if (detalleFactura.length === 0) {
        const fila = document.createElement("tr");
        fila.className = "fila-detalle-vacia";

        const celda = document.createElement("td");
        celda.colSpan = 7;
        celda.textContent = "Todavía no agregaste productos a la factura.";

        fila.appendChild(celda);
        detalleFacturaBody.appendChild(fila);

        actualizarTotales();
        return;
    }

    detalleFactura.forEach((item, indice) => {

        const subtotalBruto = redondearMoneda(item.precio * item.cantidad);
        const descuentoLinea = redondearMoneda(
            subtotalBruto * ((Number(item.descuento) || 0) / 100)
        );

        const fila = document.createElement("tr");

        const celdaCodigo = document.createElement("td");
        celdaCodigo.textContent = item.codigo;

        const celdaNombre = document.createElement("td");
        celdaNombre.textContent = item.varianteTexto
            ? `${item.nombre} (${item.varianteTexto})`
            : item.nombre;

        const celdaCantidad = document.createElement("td");
        const entradaCantidad = crearEntradaTabla("cantidad", item.cantidad);
        entradaCantidad.dataset.indice = indice;
        celdaCantidad.appendChild(entradaCantidad);

        const celdaPrecio = document.createElement("td");
        celdaPrecio.textContent = `C$ ${formatearMoneda(item.precio)}`;

        const celdaDescuento = document.createElement("td");
        if (esAdminFacturacion) {
            const entradaDescuento = crearEntradaTabla("descuento", item.descuento || 0);
            entradaDescuento.dataset.indice = indice;
            celdaDescuento.appendChild(entradaDescuento);
        } else {
            celdaDescuento.textContent = "—";
        }

        const celdaSubtotal = document.createElement("td");
        celdaSubtotal.className = "celda-dinero";
        celdaSubtotal.textContent = `C$ ${formatearMoneda(subtotalBruto - descuentoLinea)}`;

        const celdaAcciones = document.createElement("td");
        const botonEliminar = document.createElement("button");

        botonEliminar.type = "button";
        botonEliminar.className = "quitar-producto-btn btn-icono-factura";
        botonEliminar.title = "Quitar producto del carrito";
        botonEliminar.setAttribute("aria-label", "Quitar producto del carrito");
        botonEliminar.innerHTML = '<i class="bi bi-trash3" aria-hidden="true"></i>';
        botonEliminar.dataset.indice = indice;

        celdaAcciones.appendChild(botonEliminar);

        fila.append(
            celdaCodigo,
            celdaNombre,
            celdaCantidad,
            celdaPrecio,
            celdaDescuento,
            celdaSubtotal,
            celdaAcciones
        );

        detalleFacturaBody.appendChild(fila);
    });

    actualizarTotales();
}

function obtenerTotales() {

    let subtotalBruto = 0;
    let descuentoProductos = 0;

    detalleFactura.forEach(item => {
        const subtotalLinea = redondearMoneda(item.precio * item.cantidad);
        const descuentoLinea = redondearMoneda(
            subtotalLinea * ((Number(item.descuento) || 0) / 100)
        );

        subtotalBruto = redondearMoneda(subtotalBruto + subtotalLinea);
        descuentoProductos = redondearMoneda(descuentoProductos + descuentoLinea);
    });

    const descuentoGeneralPorcentaje = esAdminFacturacion
        ? Math.min(100, Math.max(0, Number(descuentoGeneralFactura.value) || 0))
        : 0;

    const baseAntesDescuentoGeneral = redondearMoneda(
        subtotalBruto - descuentoProductos
    );

    const descuentoGeneralMonto = redondearMoneda(
        baseAntesDescuentoGeneral * (descuentoGeneralPorcentaje / 100)
    );

    const baseImponible = redondearMoneda(
        baseAntesDescuentoGeneral - descuentoGeneralMonto
    );

    const impuestoPorcentaje = esAdminFacturacion
        ? Math.min(100, Math.max(0, Number(impuestoFactura.value) || 0))
        : 0;

    const impuesto = redondearMoneda(baseImponible * (impuestoPorcentaje / 100));
    const total = redondearMoneda(baseImponible + impuesto);

    return {
        subtotalBruto,
        descuentoProductos,
        descuentoGeneralPorcentaje,
        descuentoGeneralMonto,
        baseImponible,
        impuestoPorcentaje,
        impuesto,
        total
    };
}

function actualizarTotales() {

    const totales = obtenerTotales();

    subtotalFactura.textContent = formatearMoneda(totales.subtotalBruto);
    descuentoProductosFactura.textContent = formatearMoneda(totales.descuentoProductos);
    descuentoGeneralAplicado.textContent = formatearMoneda(totales.descuentoGeneralMonto);
    baseImponibleFactura.textContent = formatearMoneda(totales.baseImponible);
    montoImpuestoFactura.textContent = formatearMoneda(totales.impuesto);
    totalFactura.textContent = formatearMoneda(totales.total);

    actualizarResumenPagos(totales);
}

detalleFacturaBody?.addEventListener("click", function(event) {

    if (registrandoFactura) return;

    const boton = event.target.closest(".quitar-producto-btn");

    if (!boton) return;

    const indice = Number(boton.dataset.indice);

    if (!Number.isInteger(indice) || !detalleFactura[indice]) return;

    detalleFactura.splice(indice, 1);
    mostrarDetalleFactura();
});

detalleFacturaBody?.addEventListener("change", function(event) {

    if (registrandoFactura) return;

    const entrada = event.target.closest(".entrada-tabla");

    if (!entrada) return;

    const indice = Number(entrada.dataset.indice);
    const item = detalleFactura[indice];

    if (!item) return;

    if (entrada.dataset.campo === "cantidad") {

        const cantidad = Number(entrada.value);
        const producto = buscarProductoPorCodigo(item.codigo);

        if (!producto || !cantidadPosValida(cantidad)) {
            SouvanicUI.notificar(
                "La cantidad debe ser mayor que cero (máximo 3 decimales).",
                "warning"
            );
            entrada.value = item.cantidad;
            return;
        }

        if (cantidad > Number(producto.Stock)) {
            SouvanicUI.notificar(
                `Stock insuficiente de ${item.nombre}. Disponible: ${producto.Stock}.`,
                "warning"
            );
            entrada.value = item.cantidad;
            return;
        }

        item.cantidad = cantidad;
    }

    if (entrada.dataset.campo === "descuento") {

        if (!esAdminFacturacion) {
            entrada.value = 0;
            return;
        }

        const descuento = Number(entrada.value);

        if (!Number.isFinite(descuento) || descuento < 0 || descuento > 100) {
            SouvanicUI.notificar(
                "El descuento debe estar entre 0 y 100 %.",
                "warning"
            );
            entrada.value = item.descuento || 0;
            return;
        }

        item.descuento = descuento;
    }

    mostrarDetalleFactura();
});

descuentoGeneralFactura?.addEventListener("input", actualizarTotales);
impuestoFactura?.addEventListener("input", actualizarTotales);

// ========================================
// PAGOS
// ========================================

function actualizarCamposPago() {
    if (!pagoMetodo) return;

    const metodo = pagoMetodo.value;

    campoMontoRecibido.hidden = metodo !== "Efectivo";
    campoBancoTarjeta.hidden = metodo !== "Tarjeta";
    campoBancoOrigen.hidden = metodo !== "Transferencia";
    campoBancoDestino.hidden = metodo !== "Transferencia";
    campoCuentaDestino.hidden = metodo !== "Transferencia";
    campoReferencia.hidden = !(metodo === "Tarjeta" || metodo === "Transferencia");
}

pagoMetodo?.addEventListener("change", function() {
    actualizarCamposPago();
    actualizarVistaPreviaPago();
});

pagoMonto?.addEventListener("input", actualizarVistaPreviaPago);
pagoMontoRecibido?.addEventListener("input", actualizarVistaPreviaPago);

function totalPagosRegistrados() {
    return redondearMoneda(
        pagosFactura.reduce((suma, pago) => suma + pago.monto, 0)
    );
}

function actualizarResumenPagos(totales = obtenerTotales()) {

    const pagado = totalPagosRegistrados();
    const saldo = redondearMoneda(totales.total - pagado);
    const excedido = saldo < -0.009;
    const vuelto = redondearMoneda(
        pagosFactura.reduce((suma, pago) => suma + (pago.vuelto || 0), 0)
    );

    totalPagadoFactura.textContent = formatearMoneda(pagado);
    saldoFactura.textContent = formatearMoneda(excedido ? 0 : saldo);
    vueltoFactura.textContent = formatearMoneda(vuelto);

    const saldoEnCero = totales.total > 0 && saldo <= 0.009;
    if (btnAgregarPago) {
        btnAgregarPago.disabled = registrandoFactura || saldoEnCero;
        btnAgregarPago.title = saldoEnCero
            ? "El saldo pendiente es C$ 0.00"
            : "Agregar pago";
    }
    if (pagoMetodo) {
        pagoMetodo.disabled = registrandoFactura || saldoEnCero;
        if (saldoEnCero) {
            pagoMetodo.value = "";
            actualizarCamposPago();
        }
    }

    if (pagosFactura.length === 0) {
        estadoPagoFactura.textContent = "Sin pagos";
        estadoPagoFactura.className = "estado-pago-sin-pagos";
        return;
    }

    if (excedido) {
        estadoPagoFactura.textContent = "Pagos exceden el total";
        estadoPagoFactura.className = "estado-pago-excedido";
        return;
    }

    if (pagado >= redondearMoneda(totales.total - 0.009)) {
        estadoPagoFactura.textContent = "Pagada";
        estadoPagoFactura.className = "estado-pago-pagada";
    } else {
        estadoPagoFactura.textContent = "Pendiente";
        estadoPagoFactura.className = "estado-pago-pendiente";
    }

    actualizarVistaPreviaPago();
}

function actualizarVistaPreviaPago() {
    if (!pagoVistaPrevia) return;

    const totales = obtenerTotales();
    const saldoActual = redondearMoneda(totales.total - totalPagosRegistrados());

    if (!(totales.total > 0) || saldoActual <= 0.009) {
        pagoVistaPrevia.hidden = true;
        pagoVistaPrevia.textContent = "";
        return;
    }

    const monto = redondearMoneda(pagoMonto?.value);
    const metodo = pagoMetodo?.value || "";
    const recibido = redondearMoneda(pagoMontoRecibido?.value);
    const partes = [`Saldo por cubrir: C$ ${formatearMoneda(saldoActual)}`];

    if (Number.isFinite(monto) && monto > 0) {
        const pendiente = redondearMoneda(saldoActual - monto);

        if (pendiente > 0.009) {
            partes.push(`Quedaría pendiente: C$ ${formatearMoneda(pendiente)}`);
        } else {
            partes.push("Este pago cubre el saldo total");
        }
    }

    if (
        metodo === "Efectivo" &&
        Number.isFinite(monto) && monto > 0 &&
        Number.isFinite(recibido) && recibido > 0
    ) {
        if (recibido >= monto) {
            partes.push(`Vuelto estimado: C$ ${formatearMoneda(recibido - monto)}`);
        } else {
            partes.push(`Falta en efectivo: C$ ${formatearMoneda(monto - recibido)}`);
        }
    }

    pagoVistaPrevia.textContent = partes.join(" · ");
    pagoVistaPrevia.hidden = false;
}

function referenciaDuplicadaEnLista(pago) {
    const referencia = normalizarTexto(pago.referencia);

    if (!referencia) return false;

    return pagosFactura.some(item =>
        item !== pago &&
        item.metodo === pago.metodo &&
        normalizarTexto(item.banco) === normalizarTexto(pago.banco) &&
        normalizarTexto(item.referencia) === referencia
    );
}

function agregarPago() {

    if (registrandoFactura) return;

    const metodo = pagoMetodo.value;
    const totales = obtenerTotales();

    if (totales.total > 0 && redondearMoneda(totales.total - totalPagosRegistrados()) <= 0.009) {
        SouvanicUI.notificar(
            "El saldo pendiente es C$ 0.00. No podés agregar más métodos de pago.",
            "warning"
        );
        return;
    }

    if (!METODOS_PAGO_UI.includes(metodo)) {
        SouvanicUI.notificar("Seleccioná un método de pago.", "warning");
        pagoMetodo.focus();
        return;
    }

    const monto = redondearMoneda(pagoMonto.value);

    if (!Number.isFinite(monto) || monto <= 0) {
        SouvanicUI.notificar("El monto del pago debe ser mayor que cero.", "warning");
        pagoMonto.focus();
        return;
    }

    if (totales.total <= 0) {
        SouvanicUI.notificar(
            "Agregá productos para que la factura tenga un total a pagar.",
            "warning"
        );
        return;
    }

    const saldoActual = redondearMoneda(totales.total - totalPagosRegistrados());

    if (monto > saldoActual + 0.009) {
        SouvanicUI.notificar(
            `El pago supera el saldo pendiente de C$ ${formatearMoneda(saldoActual)}.`,
            "warning",
            { titulo: "Monto excedido" }
        );
        pagoMonto.focus();
        return;
    }

    const pago = {
        metodo,
        monto,
        montoRecibido: null,
        vuelto: 0,
        banco: null,
        bancoDestino: null,
        cuentaDestino: null,
        referencia: null,
        observaciones: pagoObservaciones.value.trim()
    };

    if (metodo === "Efectivo") {

        const recibidoTexto = pagoMontoRecibido.value.trim();
        const recibido = recibidoTexto === "" ? monto : redondearMoneda(recibidoTexto);

        if (!Number.isFinite(recibido) || recibido < monto) {
            SouvanicUI.notificar(
                "El efectivo recibido no puede ser menor que el monto aplicado.",
                "warning"
            );
            pagoMontoRecibido.focus();
            return;
        }

        pago.montoRecibido = recibido;
        pago.vuelto = redondearMoneda(recibido - monto);

    } else if (metodo === "Tarjeta") {

        if (!BANCOS_TARJETA_UI.includes(pagoBancoTarjeta.value)) {
            SouvanicUI.notificar(
                "Seleccioná un banco emisor válido: BAC, LAFISE o BANPRO.",
                "warning"
            );
            pagoBancoTarjeta.focus();
            return;
        }

        pago.banco = pagoBancoTarjeta.value;
        pago.referencia = pagoReferencia.value.trim();

        if (!pago.referencia) {
            SouvanicUI.notificar(
                "La referencia o autorización de la tarjeta es obligatoria.",
                "warning"
            );
            pagoReferencia.focus();
            return;
        }

    } else {

        pago.banco = pagoBancoOrigen.value.trim();
        pago.referencia = pagoReferencia.value.trim();
        pago.bancoDestino = pagoBancoDestino.value.trim() || null;
        pago.cuentaDestino = pagoCuentaDestino.value.trim() || null;

        if (!pago.banco) {
            SouvanicUI.notificar(
                "El banco de origen de la transferencia es obligatorio.",
                "warning"
            );
            pagoBancoOrigen.focus();
            return;
        }

        if (!pago.referencia) {
            SouvanicUI.notificar(
                "La referencia de la transferencia es obligatoria.",
                "warning"
            );
            pagoReferencia.focus();
            return;
        }
    }

    if (pago.referencia && pago.referencia.length > 60) {
        SouvanicUI.notificar("La referencia supera los 60 caracteres.", "warning");
        pagoReferencia.focus();
        return;
    }

    if (pago.observaciones.length > 255) {
        SouvanicUI.notificar("Las observaciones superan los 255 caracteres.", "warning");
        pagoObservaciones.focus();
        return;
    }

    if (pago.metodo === "Efectivo" && !cajaAbiertaFacturacion) {
        SouvanicUI.notificar(
            "La caja está cerrada. Abrí un turno de caja antes de registrar pagos en efectivo.",
            "warning",
            { titulo: "Caja cerrada" }
        );
        return;
    }

    if (referenciaDuplicadaEnLista(pago)) {
        SouvanicUI.notificar(
            "Esa referencia ya fue agregada a un pago de la misma factura.",
            "warning",
            { titulo: "Referencia duplicada" }
        );
        pagoReferencia.focus();
        return;
    }

    pagosFactura.push(pago);
    renderPagos();
    actualizarResumenPagos(totales);

    pagoMetodo.value = "";
    pagoMonto.value = "";
    pagoMontoRecibido.value = "";
    pagoBancoTarjeta.value = "";
    pagoBancoOrigen.value = "";
    pagoBancoDestino.value = "";
    pagoCuentaDestino.value = "";
    pagoReferencia.value = "";
    pagoObservaciones.value = "";
    actualizarCamposPago();

    if (esDeliveryFactura) esDeliveryFactura.checked = false;
    if (panelDeliveryFactura) panelDeliveryFactura.hidden = true;
    if (deliveryZona) deliveryZona.value = "";
    if (deliveryRepartidor) deliveryRepartidor.value = "";
    if (deliveryDireccion) deliveryDireccion.value = "";
    if (deliveryReferencia) deliveryReferencia.value = "";
    if (deliveryCOD) deliveryCOD.checked = false;

    SouvanicUI.notificar("Pago agregado a la factura.", "success");
}

btnAgregarPago?.addEventListener("click", agregarPago);

pagoMonto?.addEventListener("keydown", function(event) {
    if (event.key === "Enter") {
        event.preventDefault();
        agregarPago();
    }
});

function textoBancoReferencia(pago) {
    const partes = [];

    if (pago.banco) partes.push(pago.banco);
    if (pago.bancoDestino) partes.push(`→ ${pago.bancoDestino}`);
    if (pago.referencia) partes.push(`Ref. ${pago.referencia}`);

    return partes.length ? partes.join(" · ") : "Sin banco ni referencia";
}

function renderPagos() {
    if (!pagosFacturaLista) return;

    pagosFacturaLista.innerHTML = "";

    if (pagosFactura.length === 0) {
        const vacio = document.createElement("p");
        vacio.className = "pagos-vacio";
        vacio.textContent =
            "No agregaste pagos. La factura se guardará como Registrada con saldo pendiente.";
        pagosFacturaLista.appendChild(vacio);
        return;
    }

    pagosFactura.forEach((pago, indice) => {

        const item = document.createElement("div");
        item.className = "pago-item";

        const icono = document.createElement("span");
        icono.className = "pago-item-icono";

        const iconoInterno = document.createElement("i");
        iconoInterno.className = pago.metodo === "Efectivo"
            ? "bi bi-cash-coin"
            : pago.metodo === "Tarjeta"
                ? "bi bi-credit-card"
                : "bi bi-bank";
        iconoInterno.setAttribute("aria-hidden", "true");
        icono.appendChild(iconoInterno);

        const datos = document.createElement("div");
        datos.className = "pago-item-datos";

        const titulo = document.createElement("strong");
        titulo.textContent = `${pago.metodo} · C$ ${formatearMoneda(pago.monto)}`;

        const detalle = document.createElement("small");
        detalle.textContent = textoBancoReferencia(pago);

        datos.append(titulo, detalle);

        if (pago.metodo === "Efectivo" && pago.montoRecibido !== null) {
            const efectivo = document.createElement("small");
            efectivo.textContent =
                `Recibido C$ ${formatearMoneda(pago.montoRecibido)} · ` +
                `Vuelto C$ ${formatearMoneda(pago.vuelto)}`;
            datos.appendChild(efectivo);
        }

        if (pago.observaciones) {
            const observaciones = document.createElement("small");
            observaciones.textContent = `Obs.: ${pago.observaciones}`;
            datos.appendChild(observaciones);
        }

        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "quitar-pago-btn btn-icono-factura";
        boton.dataset.indice = indice;
        boton.title = "Quitar pago";
        boton.setAttribute("aria-label", "Quitar pago");
        boton.innerHTML = '<i class="bi bi-trash3" aria-hidden="true"></i>';

        item.append(icono, datos, boton);
        pagosFacturaLista.appendChild(item);
    });
}

pagosFacturaLista?.addEventListener("click", function(event) {

    if (registrandoFactura) return;

    const boton = event.target.closest(".quitar-pago-btn");

    if (!boton) return;

    const indice = Number(boton.dataset.indice);

    if (!Number.isInteger(indice) || !pagosFactura[indice]) return;

    pagosFactura.splice(indice, 1);
    renderPagos();
    actualizarResumenPagos();
});

// ========================================
// ROLES
// ========================================

function configurarRolFacturacion() {
    if (!bloqueDescuentoGeneral || !bloqueImpuesto) return;

    bloqueDescuentoGeneral.hidden = !esAdminFacturacion;
    bloqueImpuesto.hidden = !esAdminFacturacion;

    if (!esAdminFacturacion) {
        descuentoGeneralFactura.value = 0;
        impuestoFactura.value = 0;
        detalleFactura.forEach(item => {
            item.descuento = 0;
        });
        tablaDetalleFacturaFormulario.classList.add("sin-descuentos");
    }
}

// ========================================
// GUARDAR FACTURA
// ========================================

function controlesDelFormulario() {
    return [
        facturaClienteBusqueda,
        facturaCliente,
        btnClienteRapido,
        facturaProductoBusqueda,
        facturaCantidad,
        agregarProductoFactura,
        descuentoGeneralFactura,
        impuestoFactura,
        pagoMetodo,
        pagoMonto,
        pagoMontoRecibido,
        pagoBancoTarjeta,
        pagoBancoOrigen,
        pagoBancoDestino,
        pagoCuentaDestino,
        pagoReferencia,
        pagoObservaciones,
        btnAgregarPago,
        btnLimpiarFactura
    ];
}

function cambiarEstadoRegistro(ocupado) {

    registrandoFactura = ocupado;

    controlesDelFormulario().forEach(control => {
        if (control) control.disabled = ocupado;
    });

    guardarFactura.disabled = ocupado;
    guardarEImprimirFactura.disabled = ocupado;

    detalleFacturaBody.querySelectorAll("input, button").forEach(control => {
        control.disabled = ocupado;
    });

    pagosFacturaLista.querySelectorAll("button").forEach(control => {
        control.disabled = ocupado;
    });

    guardarFactura.innerHTML = ocupado
        ? '<i class="bi bi-arrow-repeat spin" aria-hidden="true"></i> Guardando...'
        : '<i class="bi bi-check2-circle" aria-hidden="true"></i> Guardar factura';
}

function validarDetalleAntesDeGuardar() {

    if (detalleFactura.length === 0) {
        SouvanicUI.notificar(
            "Agregá al menos un producto a la factura.",
            "warning"
        );
        return false;
    }

    for (const item of detalleFactura) {

        const producto = buscarProductoPorCodigo(item.codigo);

        if (!producto) {
            SouvanicUI.notificar(
                `El producto ${item.codigo} ya no existe. Quitalo de la factura.`,
                "error"
            );
            return false;
        }

        if (!producto.Activo) {
            SouvanicUI.notificar(
                `El producto ${producto.Nombre} está inactivo y no se puede vender.`,
                "error"
            );
            return false;
        }

        if (item.cantidad > Number(producto.Stock)) {
            SouvanicUI.notificar(
                `Stock insuficiente de ${producto.Nombre}. ` +
                `Disponible: ${producto.Stock}. Solicitado: ${item.cantidad}.`,
                "warning",
                { titulo: "Stock insuficiente", persistente: true }
            );
            return false;
        }

        if (!cantidadPosValida(item.cantidad)) {
            SouvanicUI.notificar(
                "Todas las cantidades deben ser mayores que cero (máximo 3 decimales).",
                "warning"
            );
            return false;
        }
    }

    return true;
}

function validarPagosAntesDeGuardar(totales) {

    const pagado = totalPagosRegistrados();

    if (pagado > totales.total + 0.009) {
        SouvanicUI.notificar(
            `Los pagos registrados (C$ ${formatearMoneda(pagado)}) superan ` +
            `el total de la factura (C$ ${formatearMoneda(totales.total)}).`,
            "warning",
            { titulo: "Pagos excedidos", persistente: true }
        );
        return false;
    }

    for (const pago of pagosFactura) {
        if (referenciaDuplicadaEnLista(pago)) {
            SouvanicUI.notificar(
                "Hay referencias repetidas entre los pagos de esta factura.",
                "warning"
            );
            return false;
        }
    }

    return true;
}

function cuerpoFactura(totales) {
    return {
        idCliente: facturaCliente.value,
        productos: detalleFactura.map(item => ({
            codigo: item.codigo,
            idVariante: item.idVariante || null,
            cantidad: item.cantidad,
            descuentoPorcentaje: esAdminFacturacion
                ? Number(item.descuento) || 0
                : 0
        })),
        pagos: pagosFactura.map(pago => ({
            metodo: pago.metodo,
            monto: pago.monto,
            montoRecibido: pago.montoRecibido,
            banco: pago.banco,
            bancoDestino: pago.bancoDestino,
            cuentaDestino: pago.cuentaDestino,
            referencia: pago.referencia,
            observaciones: pago.observaciones
        })),
        descuentoGeneral: esAdminFacturacion
            ? totales.descuentoGeneralMonto
            : 0,
        impuestoPorcentaje: esAdminFacturacion
            ? totales.impuestoPorcentaje
            : 0,
        claveIdempotencia: claveIdempotenciaFactura
    };
}

async function registrarFactura(imprimirDespues = false) {

    if (registrandoFactura) return;

    if (typeof obtenerSucursalActiva === "function") {
        const suc = obtenerSucursalActiva();
        if (!suc.id || suc.id === "todas") {
            SouvanicUI.notificar("Seleccioná una sucursal específica en la barra superior antes de emitir una factura.", "warning", { titulo: "Sucursal requerida" });
            return;
        }
    }

    if (!facturaCliente.value) {
        SouvanicUI.notificar(
            "Seleccioná un cliente para generar la factura.",
            "warning"
        );
        facturaCliente.focus();
        return;
    }

    if (!validarDetalleAntesDeGuardar()) return;

    const totales = obtenerTotales();

    if (totales.total <= 0) {
        SouvanicUI.notificar(
            "El total de la factura debe ser mayor que cero.",
            "warning"
        );
        return;
    }

    if (totales.descuentoGeneralMonto > totales.subtotalBruto - totales.descuentoProductos) {
        SouvanicUI.notificar(
            "El descuento general supera el subtotal disponible.",
            "warning"
        );
        return;
    }

    if (!validarPagosAntesDeGuardar(totales)) return;

    const tieneEfectivo = pagosFactura.some(p => p.metodo === "Efectivo");
    if (tieneEfectivo && !cajaAbiertaFacturacion) {
        SouvanicUI.notificar(
            "No podés emitir una factura con pago en efectivo mientras la caja esté cerrada.",
            "warning",
            { titulo: "Caja cerrada" }
        );
        return;
    }

    if (esDeliveryFactura?.checked && !deliveryZona?.value) {
        SouvanicUI.notificar(
            "Seleccioná una zona de delivery o desmarcá la opción de envío.",
            "warning"
        );
        deliveryZona?.focus();
        return;
    }

    if (pagosFactura.length === 0) {

        const continuar = await SouvanicUI.confirmar({
            titulo: "Factura sin pagos",
            mensaje: "No registraste ningún pago para esta factura.",
            detalle:
                `Se guardará como Registrada con un saldo pendiente de C$ ${formatearMoneda(totales.total)}. ` +
                "Más adelante podés verificar o completar el pago.",
            confirmar: "Guardar sin pagos",
            cancelar: "Volver",
            icono: "bi-exclamation-triangle-fill"
        });

        if (!continuar) return;
    }

    cambiarEstadoRegistro(true);

    const editando = Number.isInteger(idFacturaEditando) && idFacturaEditando > 0;
    const rutaEnvio = editando
        ? `/facturas/${encodeURIComponent(idFacturaEditando)}`
        : "/facturas";
    const metodoEnvio = editando ? "PUT" : "POST";

    try {
        const respuesta = await fetchAutenticado(rutaEnvio, {
            method: metodoEnvio,
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(cuerpoFactura(totales))
        });

        let datos = {};

        try {
            datos = await respuesta.json();
        } catch (error) {
            datos = {};
        }

        if (!respuesta.ok) {
            throw new Error(datos.mensaje || "No se pudo guardar la factura.");
        }

        const fueDuplicado = Boolean(datos.duplicado);
        const idFactura = datos.idFactura;

        if (!fueDuplicado && idFactura && esDeliveryFactura?.checked) {
            const zonaSel = zonasDeliveryFacturacion.find(z => String(z.IdZona) === String(deliveryZona.value));
            const cliSel = clientesFacturacion.find(c => c.IdCliente === facturaCliente.value);
            try {
                await fetchAutenticado("/delivery/envios", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        idFactura,
                        idCliente: facturaCliente.value,
                        idZona: zonaSel ? zonaSel.IdZona : null,
                        costoEnvio: zonaSel ? Number(zonaSel.Tarifa || 0) : 0,
                        direccionEntrega: deliveryDireccion?.value.trim() || cliSel?.Direccion || "",
                        referenciaEntrega: deliveryReferencia?.value.trim() || cliSel?.ReferenciaUbicacion || "",
                        latitud: cliSel?.Latitud ?? null,
                        longitud: cliSel?.Longitud ?? null,
                        idRepartidor: deliveryRepartidor?.value || null,
                        pagoContraEntrega: Boolean(deliveryCOD?.checked),
                        montoCobrar: deliveryCOD?.checked
                            ? redondearMoneda(Number(datos.saldo || 0) + Number(zonaSel?.Tarifa || 0))
                            : 0
                    })
                });
            } catch (errEnvio) {
                console.error("Error al registrar envío delivery:", errEnvio);
            }
        }

        if (fueDuplicado) {
            SouvanicUI.notificar(
                `La factura N.° ${idFactura} ya estaba registrada. No se generaron movimientos duplicados.`,
                "info",
                { titulo: "Registro ya existente", persistente: true }
            );
        } else {
            const mensajeVuelto = Number(datos.vuelto) > 0
                ? ` Vuelto: C$ ${formatearMoneda(datos.vuelto)}.`
                : "";

            SouvanicUI.notificar(
                `Factura N.° ${idFactura} guardada. Total: C$ ${formatearMoneda(datos.total)}. ` +
                `Estado: ${datos.estado}. Saldo: C$ ${formatearMoneda(datos.saldo)}.${mensajeVuelto}`,
                "success",
                { titulo: "Venta registrada" }
            );
        }

        claveIdempotenciaFactura = generarClaveIdempotencia();

        limpiarFormularioFactura();
        irAPasoWizard(1, false);
        if (editando && !imprimirDespues) {
            window.location.href = "historial-facturas.html";
            return;
        }
        await Promise.all([cargarProductos(), cargarHistorialFacturas()]);

        if (imprimirDespues && idFactura) {
            const abierto = await abrirDetalleFactura(idFactura);

            if (abierto) {
                window.setTimeout(() => window.print(), 300);
            }
        }

    } catch (error) {

        console.error("Error al guardar factura:", error);

        SouvanicUI.notificar(
            error.message || "No se pudo guardar la factura.",
            "error",
            {
                titulo: "No se guardó la factura",
                persistente: true
            }
        );

    } finally {
        cambiarEstadoRegistro(false);
    }
}

guardarFactura?.addEventListener("click", function() {
    registrarFactura(false);
});

guardarEImprimirFactura?.addEventListener("click", function() {
    registrarFactura(true);
});

// ========================================
// LIMPIAR FORMULARIO
// ========================================

function limpiarFormularioFactura() {

    facturaClienteBusqueda.value = "";
    aplicarFiltroClientes(CLIENTE_CONSUMIDOR_FINAL);
    cerrarClienteRapido();

    facturaProductoBusqueda.value = "";
    if (facturaCantidad) facturaCantidad.value = 1;
    infoProductoFactura.hidden = true;
    infoProductoFactura.innerHTML = "";

    detalleFactura = [];
    pagosFactura = [];

    descuentoGeneralFactura.value = 0;
    impuestoFactura.value = 0;

    pagoMetodo.value = "";
    pagoMonto.value = "";
    pagoMontoRecibido.value = "";
    pagoBancoTarjeta.value = "";
    pagoBancoOrigen.value = "";
    pagoBancoDestino.value = "";
    pagoCuentaDestino.value = "";
    pagoReferencia.value = "";
    pagoObservaciones.value = "";
    actualizarCamposPago();

    if (esDeliveryFactura) esDeliveryFactura.checked = false;
    if (panelDeliveryFactura) panelDeliveryFactura.hidden = true;
    if (deliveryZona) deliveryZona.value = "";
    if (deliveryRepartidor) deliveryRepartidor.value = "";
    if (deliveryDireccion) deliveryDireccion.value = "";
    if (deliveryReferencia) deliveryReferencia.value = "";
    if (deliveryCOD) deliveryCOD.checked = false;

    mostrarDetalleFactura();
    renderPagos();
    actualizarResumenPagos();
    salirModoEdicionWizard();
    renderizarCatalogoPOS();
}

async function confirmarLimpiarFormulario() {

    if (registrandoFactura) return;

    const tieneDatos = detalleFactura.length > 0 || pagosFactura.length > 0;

    if (tieneDatos) {
        const continuar = await SouvanicUI.confirmar({
            titulo: "Limpiar formulario",
            mensaje: "Se quitarán los productos y pagos agregados a esta factura.",
            detalle: "La factura todavía no fue guardada.",
            confirmar: "Limpiar",
            cancelar: "Cancelar",
            peligro: true
        });

        if (!continuar) return;
    }

    limpiarFormularioFactura();
    claveIdempotenciaFactura = generarClaveIdempotencia();

    SouvanicUI.notificar("Formulario listo para una nueva factura.", "info");
}

btnLimpiarFactura?.addEventListener("click", confirmarLimpiarFormulario);

// ========================================
// HISTORIAL
// ========================================

async function cargarHistorialFacturas() {

    if (!historialFacturasBody) return;

    if (cargandoHistorial) return;

    cargandoHistorial = true;

    mostrarEstadoTabla(historialFacturasBody, {
        tipo: "cargando",
        colspan: 8,
        mensaje: "Cargando facturas..."
    });

    if (paginacionFacturas) {
        paginacionFacturas.innerHTML = "";
    }

    if (contadorFacturas) {
        contadorFacturas.textContent = "Cargando facturas...";
    }

    try {
        const respuesta = await fetchAutenticado("/facturas");

        if (!respuesta.ok) {
            throw new Error("No se pudieron obtener las facturas.");
        }

        const datos = await respuesta.json();

        facturasHistorial = Array.isArray(datos) ? datos : [];
        actualizarFiltroResponsables();
        aplicarFiltrosFacturas();

    } catch (error) {

        console.error("Error al cargar historial:", error);

        mostrarEstadoTabla(historialFacturasBody, {
            tipo: "error",
            colspan: 8,
            titulo: "No se pudo cargar el historial",
            mensaje: "Verificá la conexión con el servidor e intentá nuevamente."
        });

        if (contadorFacturas) {
            contadorFacturas.textContent = "No se pudo cargar el historial";
        }

    } finally {
        cargandoHistorial = false;
    }
}

function actualizarFiltroResponsables() {

    if (!filtroFacturaResponsable) return;

    const seleccionado = filtroFacturaResponsable.value;

    const responsables = Array.from(new Set(
        facturasHistorial
            .map(factura => String(factura.Responsable || "").trim())
            .filter(Boolean)
    )).sort((a, b) => a.localeCompare(b, "es"));

    filtroFacturaResponsable.innerHTML = "";
    filtroFacturaResponsable.appendChild(new Option("Todos", ""));

    responsables.forEach(nombre => {
        filtroFacturaResponsable.appendChild(new Option(nombre, nombre));
    });

    if (responsables.includes(seleccionado)) {
        filtroFacturaResponsable.value = seleccionado;
    }
}

function aplicarFiltrosFacturas() {
    if (!historialFacturasBody) return;

    const consulta = normalizarTexto(filtroFacturaBuscar.value);
    const desde = filtroFacturaDesde.value;
    const hasta = filtroFacturaHasta.value;
    const estado = filtroFacturaEstado.value;
    const metodo = filtroFacturaMetodo.value;
    const responsable = filtroFacturaResponsable.value;
    const orden = filtroFacturaOrden.value;

    facturasFiltradas = facturasHistorial.filter(factura => {

        const numero = String(factura.IdFactura);
        const cliente = normalizarTexto(factura.Cliente);

        if (
            consulta &&
            !normalizarTexto(numero).includes(consulta) &&
            !cliente.includes(consulta)
        ) {
            return false;
        }

        const fecha = new Date(factura.Fecha);

        if (!Number.isNaN(fecha.getTime())) {

            const dia = claveDiaLocal(fecha);

            if (desde && dia < desde) return false;
            if (hasta && dia > hasta) return false;
        }

        if (estado && normalizarTexto(factura.Estado) !== normalizarTexto(estado)) {
            return false;
        }

        if (metodo) {
            const metodos = String(factura.MetodosPago || "")
                .split(",")
                .map(item => item.trim());

            if (!metodos.includes(metodo)) return false;
        }

        if (responsable && String(factura.Responsable || "").trim() !== responsable) {
            return false;
        }

        return true;
    });

    facturasFiltradas.sort((a, b) => {

        if (orden === "total-desc") {
            return Number(b.Total) - Number(a.Total);
        }

        if (orden === "total-asc") {
            return Number(a.Total) - Number(b.Total);
        }

        const fechaA = new Date(a.Fecha).getTime() || 0;
        const fechaB = new Date(b.Fecha).getTime() || 0;

        if (orden === "antiguas") {
            return fechaA - fechaB || Number(a.IdFactura) - Number(b.IdFactura);
        }

        return fechaB - fechaA || Number(b.IdFactura) - Number(a.IdFactura);
    });

    const totalPaginas = Math.max(
        1,
        Math.ceil(facturasFiltradas.length / FACTURAS_POR_PAGINA)
    );

    if (paginaFacturas > totalPaginas) {
        paginaFacturas = totalPaginas;
    }

    if (paginaFacturas < 1) {
        paginaFacturas = 1;
    }

    renderHistorialFacturas();
}

function renderHistorialFacturas() {

    if (facturasHistorial.length === 0) {

        mostrarEstadoTabla(historialFacturasBody, {
            tipo: "vacio",
            colspan: 8,
            icono: "bi-receipt",
            titulo: "No hay facturas registradas",
            mensaje: "Las ventas que generes aparecerán en este historial."
        });

        if (contadorFacturas) {
            contadorFacturas.textContent = "Sin facturas registradas";
        }

        if (paginacionFacturas) {
            paginacionFacturas.innerHTML = "";
        }

        return;
    }

    const total = facturasHistorial.length;

    if (facturasFiltradas.length === 0) {

        mostrarEstadoTabla(historialFacturasBody, {
            tipo: "vacio",
            colspan: 8,
            icono: "bi-search",
            titulo: "Sin resultados",
            mensaje: "No hay facturas que coincidan con los filtros aplicados."
        });

        if (contadorFacturas) {
            contadorFacturas.textContent = `0 de ${total.toLocaleString("es-NI")} facturas`;
        }

        if (paginacionFacturas) {
            paginacionFacturas.innerHTML = "";
        }

        return;
    }

    const inicio = (paginaFacturas - 1) * FACTURAS_POR_PAGINA;
    const pagina = facturasFiltradas.slice(inicio, inicio + FACTURAS_POR_PAGINA);

    historialFacturasBody.innerHTML = "";

    pagina.forEach(factura => {

        const fila = document.createElement("tr");

        const celdaNumero = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = "badge-factura-num";
        badge.textContent = factura.IdFactura;
        celdaNumero.appendChild(badge);

        const celdaFecha = document.createElement("td");
        celdaFecha.textContent = formatearFechaHora(factura.Fecha);

        const celdaCliente = document.createElement("td");
        celdaCliente.textContent = factura.Cliente || "—";

        const celdaResponsable = document.createElement("td");
        celdaResponsable.textContent = factura.Responsable || "—";

        const celdaTotal = document.createElement("td");
        celdaTotal.className = "celda-dinero";
        celdaTotal.textContent = `C$ ${formatearMoneda(factura.Total)}`;

        const celdaEstado = document.createElement("td");
        celdaEstado.appendChild(crearBadgeEstado(factura.Estado));

        const celdaSaldo = document.createElement("td");
        celdaSaldo.className = "celda-dinero";

        if (esFacturaAnulada(factura)) {
            celdaSaldo.textContent = "—";
        } else {
            const saldo = redondearMoneda(
                Number(factura.Total) - Number(factura.Pagado || 0)
            );

            celdaSaldo.textContent = saldo > 0.009
                ? `C$ ${formatearMoneda(saldo)}`
                : "Pagado";

            if (saldo > 0.009) {
                celdaSaldo.classList.add("saldo-pendiente");
            }
        }

        const celdaAcciones = document.createElement("td");
        celdaAcciones.className = "col-chevron";
        const botonDetalle = document.createElement("button");

        botonDetalle.type = "button";
        botonDetalle.className = "socio-chevron-btn ver-detalle-factura";
        botonDetalle.dataset.id = factura.IdFactura;
        botonDetalle.setAttribute("aria-label", `Ver opciones de factura ${factura.IdFactura}`);
        botonDetalle.innerHTML = '<i class="bi bi-chevron-right" aria-hidden="true"></i>';

        celdaAcciones.appendChild(botonDetalle);

        fila.className = "socio-fila";
        fila.tabIndex = 0;
        fila.setAttribute("role", "button");
        fila.dataset.id = factura.IdFactura;

        fila.append(
            celdaNumero,
            celdaFecha,
            celdaCliente,
            celdaResponsable,
            celdaTotal,
            celdaEstado,
            celdaSaldo,
            celdaAcciones
        );

        historialFacturasBody.appendChild(fila);
    });

    if (contadorFacturas) {
        const visibles = facturasFiltradas.length;

        contadorFacturas.textContent = visibles === total
            ? `${total.toLocaleString("es-NI")} facturas registradas`
            : `${visibles.toLocaleString("es-NI")} de ${total.toLocaleString("es-NI")} facturas`;
    }

    renderPaginacionFacturas();
}

function renderPaginacionFacturas() {

    if (!paginacionFacturas) return;

    paginacionFacturas.innerHTML = "";

    const totalPaginas = Math.ceil(
        facturasFiltradas.length / FACTURAS_POR_PAGINA
    );

    if (totalPaginas <= 1) return;

    const info = document.createElement("span");
    info.className = "paginacion-info";
    info.textContent = `Página ${paginaFacturas} de ${totalPaginas}`;
    paginacionFacturas.appendChild(info);

    function boton(texto, pagina, etiqueta, deshabilitado, activo) {
        const elemento = document.createElement("button");
        elemento.type = "button";
        elemento.textContent = texto;

        if (etiqueta) elemento.setAttribute("aria-label", etiqueta);
        if (deshabilitado) elemento.disabled = true;
        if (activo) {
            elemento.classList.add("activa");
            elemento.setAttribute("aria-current", "page");
        }

        if (!deshabilitado && !activo) {
            elemento.addEventListener("click", function() {
                paginaFacturas = pagina;
                renderHistorialFacturas();
                document.getElementById("historial")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
        }

        return elemento;
    }

    paginacionFacturas.appendChild(
        boton("« Anterior", paginaFacturas - 1, "Página anterior", paginaFacturas <= 1, false)
    );

    const inicio = Math.max(1, paginaFacturas - 2);
    const fin = Math.min(totalPaginas, inicio + 4);

    for (let numero = inicio; numero <= fin; numero++) {
        paginacionFacturas.appendChild(
            boton(String(numero), numero, `Ir a la página ${numero}`, false, numero === paginaFacturas)
        );
    }

    paginacionFacturas.appendChild(
        boton("Siguiente »", paginaFacturas + 1, "Página siguiente", paginaFacturas >= totalPaginas, false)
    );
}

historialFacturasBody?.addEventListener("click", function(event) {
    const fila = event.target.closest("tr.socio-fila");
    if (!fila) return;

    const idFactura = Number(fila.dataset.id);
    if (!Number.isInteger(idFactura) || idFactura <= 0) return;

    abrirDetalleFactura(idFactura);
});

historialFacturasBody?.addEventListener("keydown", function(event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    const fila = event.target.closest("tr.socio-fila");
    if (!fila) return;
    event.preventDefault();

    const idFactura = Number(fila.dataset.id);
    if (!Number.isInteger(idFactura) || idFactura <= 0) return;

    abrirDetalleFactura(idFactura);
});

filtroFacturaBuscar?.addEventListener("input", function() {
    paginaFacturas = 1;
    aplicarFiltrosFacturas();
});

[
    filtroFacturaDesde,
    filtroFacturaHasta,
    filtroFacturaEstado,
    filtroFacturaMetodo,
    filtroFacturaResponsable,
    filtroFacturaOrden
].forEach(control => {
    control?.addEventListener("change", function() {
        paginaFacturas = 1;
        aplicarFiltrosFacturas();
    });
});

btnLimpiarFiltrosFacturas?.addEventListener("click", function() {
    filtroFacturaBuscar.value = "";
    filtroFacturaDesde.value = "";
    filtroFacturaHasta.value = "";
    filtroFacturaEstado.value = "";
    filtroFacturaMetodo.value = "";
    filtroFacturaResponsable.value = "";
    filtroFacturaOrden.value = "recientes";
    paginaFacturas = 1;
    aplicarFiltrosFacturas();
});

btnExportarFacturas?.addEventListener("click", function() {

    if (!window.ExportadorXLSX || typeof window.ExportadorXLSX.exportarFacturasXLSX !== "function") {
        SouvanicUI.notificar(
            "El exportador XLSX no está disponible en esta página.",
            "error"
        );
        return;
    }

    if (facturasFiltradas.length === 0) {
        SouvanicUI.notificar(
            "No hay facturas para exportar con los filtros actuales.",
            "warning"
        );
        return;
    }

    try {
        window.ExportadorXLSX.exportarFacturasXLSX(facturasFiltradas);
        SouvanicUI.notificar(
            `Se exportaron ${facturasFiltradas.length.toLocaleString("es-NI")} facturas a XLSX.`,
            "success"
        );
    } catch (error) {
        console.error("Error al exportar facturas:", error);
        SouvanicUI.notificar("No se pudo generar el archivo XLSX.", "error");
    }
});

// ========================================
// DETALLE DE FACTURA
// ========================================

function agregarFilaResumen(etiqueta, valor, esTotal = false) {

    const fila = document.createElement("div");
    fila.className = esTotal
        ? "detalle-resumen-fila fila-total"
        : "detalle-resumen-fila";

    const nombre = document.createElement("span");
    nombre.textContent = etiqueta;

    const monto = document.createElement("strong");
    monto.textContent = `C$ ${formatearMoneda(valor)}`;

    fila.append(nombre, monto);

    return fila;
}

function metodoPagoDetalle(pagos) {

    const metodos = Array.from(new Set(
        (Array.isArray(pagos) ? pagos : [])
            .filter(pago => normalizarTexto(pago.Estado) !== "anulado")
            .map(pago => String(pago.Metodo || "").trim())
            .filter(Boolean)
    ));

    return metodos.length ? metodos.join(", ") : "Sin pagos";
}

function pagadoDetalle(pagos) {
    return redondearMoneda(
        (Array.isArray(pagos) ? pagos : [])
            .filter(pago => normalizarTexto(pago.Estado) !== "anulado")
            .reduce((suma, pago) => suma + Number(pago.Monto || 0), 0)
    );
}

function estadoPagoClase(estado) {
    const clave = normalizarTexto(estado);

    if (clave === "verificado") return "verificado";
    if (clave === "anulado") return "anulado";
    if (clave === "reversion pendiente") return "reversion";

    return "registrado";
}

function renderPagosDetalle(pagos) {

    pagosDetalleFactura.innerHTML = "";

    if (!Array.isArray(pagos) || pagos.length === 0) {

        const fila = document.createElement("tr");
        const celda = document.createElement("td");
        celda.colSpan = 5;
        celda.className = "celda-pagos-vacia";
        celda.textContent = "No se registraron pagos para esta factura.";
        fila.appendChild(celda);
        pagosDetalleFactura.appendChild(fila);
        return;
    }

    pagos.forEach(pago => {

        const fila = document.createElement("tr");

        const celdaMetodo = document.createElement("td");
        celdaMetodo.textContent = pago.Metodo;

        const celdaMonto = document.createElement("td");
        celdaMonto.className = "celda-dinero";
        celdaMonto.textContent = `C$ ${formatearMoneda(pago.Monto)}`;

        const celdaBanco = document.createElement("td");
        const partes = [];

        if (pago.Banco) partes.push(pago.Banco);
        if (pago.BancoDestino) partes.push(`→ ${pago.BancoDestino}`);
        if (pago.CuentaDestino) partes.push(`Cta. ${pago.CuentaDestino}`);
        if (pago.Referencia) partes.push(`Ref. ${pago.Referencia}`);
        if (pago.Metodo === "Efectivo" && pago.MontoRecibido !== null && pago.MontoRecibido !== undefined) {
            partes.push(`Recibido: C$ ${formatearMoneda(pago.MontoRecibido)}`);
            partes.push(`Vuelto: C$ ${formatearMoneda(pago.Vuelto || 0)}`);
        }

        celdaBanco.textContent = partes.length ? partes.join(" · ") : "—";

        const celdaEstado = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = `pago-estado ${estadoPagoClase(pago.Estado)}`;
        badge.textContent = pago.Estado || "Registrado";
        celdaEstado.appendChild(badge);

        const celdaFecha = document.createElement("td");
        celdaFecha.textContent = formatearFechaHora(pago.Fecha);

        fila.append(celdaMetodo, celdaMonto, celdaBanco, celdaEstado, celdaFecha);
        pagosDetalleFactura.appendChild(fila);
    });
}

function renderDetalleProductos(detalle) {

    tablaDetalleFactura.innerHTML = "";

    (Array.isArray(detalle) ? detalle : []).forEach(item => {

        const fila = document.createElement("tr");

        const celdaCodigo = document.createElement("td");
        celdaCodigo.className = "celda-codigo";
        celdaCodigo.textContent = item.CodigoProducto || "—";

        const celdaProducto = document.createElement("td");
        celdaProducto.className = "celda-producto";
        celdaProducto.textContent = item.Producto || "—";

        const celdaCantidad = document.createElement("td");
        celdaCantidad.className = "celda-numero text-derecha";
        celdaCantidad.textContent = item.Cantidad;

        const celdaPrecio = document.createElement("td");
        celdaPrecio.className = "celda-dinero text-derecha";
        celdaPrecio.textContent = `C$ ${formatearMoneda(item.PrecioUnitario)}`;

        const celdaDesc = document.createElement("td");
        celdaDesc.className = "celda-dinero text-derecha";
        celdaDesc.textContent = Number(item.DescuentoAplicado) > 0
            ? `- C$ ${formatearMoneda(item.DescuentoAplicado)}`
            : "—";

        const celdaSubtotal = document.createElement("td");
        celdaSubtotal.className = "celda-dinero celda-subtotal text-derecha";
        celdaSubtotal.textContent = `C$ ${formatearMoneda(item.Subtotal)}`;

        fila.append(celdaCodigo, celdaProducto, celdaCantidad, celdaPrecio, celdaDesc, celdaSubtotal);
        tablaDetalleFactura.appendChild(fila);
    });
}

async function abrirDetalleFactura(idFactura) {

    try {
        const respuesta = await fetchAutenticado(
            `/facturas/${encodeURIComponent(idFactura)}/completo`
        );

        if (!respuesta.ok) {
            throw new Error("No se pudo consultar la factura.");
        }

        const datos = await respuesta.json();

        if (!datos || !datos.factura) {
            throw new Error("La factura no existe.");
        }

        facturaDetalleActual = datos;

        const factura = datos.factura;
        const pagos = Array.isArray(datos.pagos) ? datos.pagos : [];
        const pagado = pagadoDetalle(pagos);
        const saldo = redondearMoneda(Number(factura.Total) - pagado);

        numeroFacturaDetalle.textContent = `Factura N.º ${factura.IdFactura}`;

        estadoDetalleFactura.className = "status " + etiquetaEstadoFactura(factura.Estado).clase;
        estadoDetalleFactura.textContent = etiquetaEstadoFactura(factura.Estado).texto;

        clienteDetalleFactura.textContent = factura.Cliente || "—";
        fechaDetalleFactura.textContent = formatearFechaHora(factura.Fecha);
        responsableDetalleFactura.textContent = factura.Responsable || "—";
        metodoDetalleFactura.textContent = metodoPagoDetalle(pagos);
        pagadoDetalleFactura.textContent = formatearMoneda(pagado);
        saldoDetalleFactura.textContent = formatearMoneda(saldo > 0 ? saldo : 0);
        renderizarVoucherFactura(
            factura,
            Array.isArray(datos.detalle) ? datos.detalle : [],
            pagos,
            pagado,
            saldo
        );

        if (esFacturaAnulada(factura)) {

            const partes = [];

            if (factura.FechaAnulacion) {
                partes.push(`Anulada el ${formatearFechaHora(factura.FechaAnulacion)}`);
            } else {
                partes.push("Factura anulada");
            }

            if (factura.UsuarioAnulacion) {
                partes.push(`por ${factura.UsuarioAnulacion}`);
            }

            if (factura.MotivoAnulacion) {
                partes.push(`Motivo: ${factura.MotivoAnulacion}`);
            }

            textoAnulacionDetalle.textContent = partes.join(". ") + ".";
            anulacionDetalleFactura.hidden = false;

        } else {
            anulacionDetalleFactura.hidden = true;
            textoAnulacionDetalle.textContent = "";
        }

        renderDetalleProductos(datos.detalle);

        const btnEditarDetalle = document.getElementById("btnEditarFacturaDetalle");
        if (btnEditarDetalle) {
            btnEditarDetalle.hidden = !(esAdminFacturacion && !esFacturaAnulada(factura));
        }

        const btnDevolucionDetalle = document.getElementById("btnDevolucionFacturaDetalle");
        if (btnDevolucionDetalle) {
            btnDevolucionDetalle.hidden = !(esAdminFacturacion && !esFacturaAnulada(factura));
        }

        await cargarConfiguracionNegocioVoucher();
        renderPagosDetalle(pagos);

        resumenTotalesDetalle.innerHTML = "";
        resumenTotalesDetalle.append(
            agregarFilaResumen("Subtotal de productos", factura.Subtotal),
            agregarFilaResumen("Descuento aplicado", factura.Descuento),
            agregarFilaResumen("Impuesto", factura.Impuesto),
            agregarFilaResumen("Total", factura.Total, true)
        );

        const pagosActivosDetalle = pagos.filter(p => p.Estado !== "Anulado");
        const efectivoRecibidoTotal = redondearMoneda(
            pagosActivosDetalle
                .filter(p => p.Metodo === "Efectivo" && p.MontoRecibido !== null && p.MontoRecibido !== undefined)
                .reduce((acc, p) => acc + Number(p.MontoRecibido || 0), 0)
        );
        const vueltoTotalDetalle = redondearMoneda(
            pagosActivosDetalle.reduce((acc, p) => acc + Number(p.Vuelto || 0), 0)
        );

        const filaPagado = document.createElement("div");
        filaPagado.className = "detalle-resumen-fila fila-pagado";
        filaPagado.innerHTML = `<span>Monto pagado</span><strong class="celda-dinero">C$ ${formatearMoneda(pagado)}</strong>`;

        const filaSaldo = document.createElement("div");
        filaSaldo.className = "detalle-resumen-fila fila-saldo" + (saldo <= 0 ? " saldo-cero" : " saldo-pendiente");
        filaSaldo.innerHTML = `<span>Saldo pendiente</span><strong class="celda-dinero">C$ ${formatearMoneda(saldo > 0 ? saldo : 0)}</strong>`;

        resumenTotalesDetalle.append(filaPagado);

        if (efectivoRecibidoTotal > 0) {
            const filaRecibido = document.createElement("div");
            filaRecibido.className = "detalle-resumen-fila fila-pagado";
            filaRecibido.innerHTML = `<span>Efectivo recibido</span><strong class="celda-dinero">C$ ${formatearMoneda(efectivoRecibidoTotal)}</strong>`;

            const filaVuelto = document.createElement("div");
            filaVuelto.className = "detalle-resumen-fila fila-pagado";
            filaVuelto.innerHTML = `<span>Vuelto</span><strong class="celda-dinero">C$ ${formatearMoneda(vueltoTotalDetalle)}</strong>`;

            resumenTotalesDetalle.append(filaRecibido, filaVuelto);
        }

        resumenTotalesDetalle.append(filaSaldo);

        if (modalDetalleFactura && modalDetalleFactura.parentElement !== document.body) {
            document.body.appendChild(modalDetalleFactura);
        }
        if (modalVoucherFactura && modalVoucherFactura.parentElement !== document.body) {
            document.body.appendChild(modalVoucherFactura);
        }

        const puedeAnular = esAdminFacturacion && !esFacturaAnulada(factura);

        bloqueAnularFactura.hidden = !puedeAnular;
        confirmacionAnulacion.hidden = true;
        btnAnularFactura.hidden = false;
        btnAnularFactura.disabled = false;
        motivoAnulacionFactura.value = "";

        modalDetalleFactura.hidden = false;
        cerrarDetalleFactura.focus();

        return true;

    } catch (error) {

        console.error("Error al abrir detalle:", error);

        SouvanicUI.notificar(
            error.message || "No se pudo abrir el detalle de la factura.",
            "error"
        );

        return false;
    }
}

function cerrarModalDetalle() {
    modalDetalleFactura.hidden = true;
    facturaDetalleActual = null;
    confirmacionAnulacion.hidden = true;
    motivoAnulacionFactura.value = "";
}

cerrarDetalleFactura.addEventListener("click", cerrarModalDetalle);

modalDetalleFactura.addEventListener("click", function(event) {
    if (event.target === modalDetalleFactura) {
        cerrarModalDetalle();
    }
});

document.addEventListener("keydown", function(event) {
    if (event.key === "Escape" && !modalDetalleFactura.hidden) {
        cerrarModalDetalle();
    }
});

let configNegocioVoucher = null;

async function cargarConfiguracionNegocioVoucher() {
    if (configNegocioVoucher) return configNegocioVoucher;
    try {
        const res = await fetchAutenticado("/configuracion/negocio");
        if (res.ok) {
            configNegocioVoucher = await res.json();
        }
    } catch (_) {}
    return configNegocioVoucher;
}

function renderizarVoucherFactura(factura, detalle, pagos, totalPagado, saldo) {
    if (!voucherFacturaContenedor) return;

    const encH3 = voucherFacturaContenedor.querySelector(".voucher-encabezado h3");
    const encP = voucherFacturaContenedor.querySelector(".voucher-encabezado p:not(.voucher-estado-anulada)");
    const pieP = voucherFacturaContenedor.querySelector(".voucher-pie p");
    if (configNegocioVoucher) {
        if (encH3 && configNegocioVoucher.NombreNegocio) {
            encH3.textContent = configNegocioVoucher.NombreNegocio.toUpperCase();
        }
        if (encP) {
            const partes = [
                configNegocioVoucher.RUC ? `RUC: ${configNegocioVoucher.RUC}` : "",
                configNegocioVoucher.Telefono ? `Tel: ${configNegocioVoucher.Telefono}` : "",
                configNegocioVoucher.Direccion || ""
            ].filter(Boolean);
            if (partes.length) encP.textContent = partes.join(" · ");
        }
        if (pieP && configNegocioVoucher.MensajeVoucher) {
            pieP.textContent = configNegocioVoucher.MensajeVoucher;
        }
    }

    document.getElementById("voucherNumero").textContent = `#${factura.IdFactura}`;
    document.getElementById("voucherFecha").textContent = formatearFechaHora(factura.Fecha);
    document.getElementById("voucherCliente").textContent = factura.Cliente || "Consumidor Final";
    document.getElementById("voucherResponsable").textContent = factura.Responsable || "Sistema";

    const anuladaEl = document.getElementById("voucherEstadoAnulada");
    if (anuladaEl) {
        anuladaEl.hidden = !esFacturaAnulada(factura);
    }

    const voucherItems = document.getElementById("voucherItems");
    voucherItems.innerHTML = "";
    detalle.forEach(item => {
        const fila = document.createElement("div");
        fila.className = "voucher-item-fila";

        const linea1 = document.createElement("div");
        linea1.className = "voucher-item-principal";

        const nombre = document.createElement("span");
        nombre.textContent = item.Producto || item.CodigoProducto;

        const subtotal = document.createElement("strong");
        subtotal.textContent = `C$ ${formatearMoneda(item.Subtotal)}`;

        linea1.append(nombre, subtotal);

        const linea2 = document.createElement("div");
        linea2.className = "voucher-item-detalle";
        const desc = Number(item.DescuentoAplicado || 0);
        linea2.textContent = `${item.Cantidad} x C$ ${formatearMoneda(item.PrecioUnitario)}` +
            (desc > 0 ? ` (-C$ ${formatearMoneda(desc)})` : "");

        fila.append(linea1, linea2);
        voucherItems.appendChild(fila);
    });

    const voucherTotales = document.getElementById("voucherTotales");
    voucherTotales.innerHTML = "";

    const agregarLineaTotal = (etiqueta, valor, esFinal = false) => {
        const div = document.createElement("div");
        if (esFinal) div.className = "voucher-total-final";
        const s1 = document.createElement("span");
        s1.textContent = etiqueta;
        const s2 = document.createElement("span");
        s2.textContent = valor;
        div.append(s1, s2);
        voucherTotales.appendChild(div);
    };

    agregarLineaTotal("Subtotal:", `C$ ${formatearMoneda(factura.Subtotal ?? factura.Total)}`);
    if (Number(factura.Descuento || 0) > 0) {
        agregarLineaTotal("Descuento:", `-C$ ${formatearMoneda(factura.Descuento)}`);
    }
    if (Number(factura.Impuesto || 0) > 0) {
        agregarLineaTotal("Impuesto:", `C$ ${formatearMoneda(factura.Impuesto)}`);
    }
    agregarLineaTotal("TOTAL:", `C$ ${formatearMoneda(factura.Total)}`, true);

    const voucherPagos = document.getElementById("voucherPagos");
    voucherPagos.innerHTML = "";

    const pagosActivos = pagos.filter(p => p.Estado !== "Anulado");
    let vueltoTotal = 0;
    let efectivoRecibidoTotal = 0;
    pagosActivos.forEach(p => {
        vueltoTotal += Number(p.Vuelto || 0);
        if (p.Metodo === "Efectivo" && p.MontoRecibido !== null && p.MontoRecibido !== undefined) {
            efectivoRecibidoTotal += Number(p.MontoRecibido || 0);
        }
        const div = document.createElement("div");
        const s1 = document.createElement("span");
        s1.textContent = `${p.Metodo}${p.Banco ? ` (${p.Banco})` : ""}:`;
        const s2 = document.createElement("span");
        s2.textContent = `C$ ${formatearMoneda(p.Monto)}`;
        div.append(s1, s2);
        voucherPagos.appendChild(div);
    });

    const divPagado = document.createElement("div");
    divPagado.innerHTML = `<span>Pagado:</span><strong>C$ ${formatearMoneda(totalPagado)}</strong>`;
    voucherPagos.appendChild(divPagado);

    if (efectivoRecibidoTotal > 0.009) {
        const divRecibido = document.createElement("div");
        divRecibido.innerHTML = `<span>Efectivo recibido:</span><span>C$ ${formatearMoneda(efectivoRecibidoTotal)}</span>`;
        voucherPagos.appendChild(divRecibido);
    }

    if (vueltoTotal > 0.009) {
        const divVuelto = document.createElement("div");
        divVuelto.innerHTML = `<span>Vuelto:</span><span>C$ ${formatearMoneda(vueltoTotal)}</span>`;
        voucherPagos.appendChild(divVuelto);
    }

    if (saldo > 0.009) {
        const divSaldo = document.createElement("div");
        divSaldo.innerHTML = `<span>Saldo pendiente:</span><strong>C$ ${formatearMoneda(saldo)}</strong>`;
        voucherPagos.appendChild(divSaldo);
    }
}

abrirModalVoucher?.addEventListener("click", function() {
    if (!modalVoucherFactura) return;
    modalVoucherFactura.hidden = false;
});

function cerrarVoucherModal() {
    if (modalVoucherFactura) {
        modalVoucherFactura.hidden = true;
    }
}

cerrarModalVoucher?.addEventListener("click", cerrarVoucherModal);

modalVoucherFactura?.addEventListener("click", function(event) {
    if (event.target === modalVoucherFactura) {
        cerrarVoucherModal();
    }
});

document.addEventListener("keydown", function(event) {
    if (event.key === "Escape" && modalVoucherFactura && !modalVoucherFactura.hidden) {
        cerrarVoucherModal();
    }
});

imprimirVoucher?.addEventListener("click", function() {
    if (!modalVoucherFactura || modalVoucherFactura.hidden || !voucherFacturaContenedor) return;
    document.body.classList.add("imprimiendo-voucher");

    const restaurar = () => {
        document.body.classList.remove("imprimiendo-voucher");
        window.removeEventListener("afterprint", restaurar);
    };

    window.addEventListener("afterprint", restaurar);
    window.print();
    window.setTimeout(restaurar, 1000);
});

imprimirFactura.addEventListener("click", function() {
    if (modalDetalleFactura.hidden) return;
    window.print();
});

// ========================================
// ANULACIÓN
// ========================================

btnAnularFactura.addEventListener("click", function() {
    if (btnAnularFactura.disabled) return;

    btnAnularFactura.hidden = true;
    confirmacionAnulacion.hidden = false;
    motivoAnulacionFactura.focus();
});

cancelarAnulacionFactura.addEventListener("click", function() {
    confirmacionAnulacion.hidden = true;
    btnAnularFactura.hidden = false;
    motivoAnulacionFactura.value = "";
});

confirmarAnulacionFactura.addEventListener("click", async function() {

    if (anulandoFactura || !facturaDetalleActual) return;

    const motivo = motivoAnulacionFactura.value.trim();

    if (!motivo) {
        SouvanicUI.notificar(
            "Ingresá el motivo de la anulación.",
            "warning"
        );
        motivoAnulacionFactura.focus();
        return;
    }

    if (motivo.length > 255) {
        SouvanicUI.notificar(
            "El motivo no puede superar los 255 caracteres.",
            "warning"
        );
        motivoAnulacionFactura.focus();
        return;
    }

    const factura = facturaDetalleActual.factura;

    const continuar = await SouvanicUI.confirmar({
        titulo: `Anular factura N.° ${factura.IdFactura}`,
        mensaje: "Esta acción no elimina la factura ni su historial.",
        detalle:
            "Se restaurará el stock con movimientos compensatorios y los pagos quedarán " +
            "marcados para revisión. No se asume ninguna devolución bancaria automática.",
        confirmar: "Anular factura",
        cancelar: "Cancelar",
        peligro: true
    });

    if (!continuar) return;

    anulandoFactura = true;
    confirmarAnulacionFactura.disabled = true;
    cancelarAnulacionFactura.disabled = true;

    try {
        const respuesta = await fetchAutenticado(
            `/facturas/${encodeURIComponent(factura.IdFactura)}/anular`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ motivo })
            }
        );

        let datos = {};

        try {
            datos = await respuesta.json();
        } catch (error) {
            datos = {};
        }

        if (!respuesta.ok) {
            throw new Error(datos.mensaje || "No se pudo anular la factura.");
        }

        SouvanicUI.notificar(
            datos.mensaje || `Factura N.° ${factura.IdFactura} anulada.`,
            "success",
            { titulo: "Factura anulada" }
        );

        await Promise.all([cargarHistorialFacturas(), cargarProductos()]);
        await abrirDetalleFactura(factura.IdFactura);

    } catch (error) {

        console.error("Error al anular factura:", error);

        SouvanicUI.notificar(
            error.message || "No se pudo anular la factura.",
            "error",
            { persistente: true }
        );

    } finally {
        anulandoFactura = false;
        confirmarAnulacionFactura.disabled = false;
        cancelarAnulacionFactura.disabled = false;
    }
});

const posCatalogoGrid = document.getElementById("posCatalogoGrid");
const posCategoriaFiltros = document.getElementById("posCategoriaFiltros");
let posCategoriaActiva = "todas";

function renderizarCatalogoPOS() {
    if (!posCatalogoGrid) return;

    const activos = productosDisponibles.filter(p => p.Activo !== false);

    if (posCategoriaFiltros) {
        const categorias = ["todas", ...new Set(activos.map(p => p.Categoria || "Sin categoría"))];
        posCategoriaFiltros.innerHTML = "";
        categorias.forEach(cat => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "socio-filtro-btn" + (posCategoriaActiva === cat ? " active" : "");
            btn.textContent = cat === "todas" ? "Todas" : cat;
            btn.addEventListener("click", () => {
                posCategoriaActiva = cat;
                renderizarCatalogoPOS();
            });
            posCategoriaFiltros.appendChild(btn);
        });
    }

    const termino = (facturaProductoBusqueda?.value || "").trim().toLowerCase();
    const filtrados = activos.filter(p => {
        const cat = p.Categoria || "Sin categoría";
        const coincideCat = posCategoriaActiva === "todas" || cat === posCategoriaActiva;
        const coincideTexto = !termino ||
            String(p.Nombre || "").toLowerCase().includes(termino) ||
            String(p.CodigoProducto || "").toLowerCase().includes(termino) ||
            String(p.CodigoBarras || "").toLowerCase().includes(termino);
        return coincideCat && coincideTexto;
    });

    posCatalogoGrid.innerHTML = "";

    if (filtrados.length === 0) {
        const filaVacia = document.createElement("tr");
        const celdaVacia = document.createElement("td");
        celdaVacia.colSpan = 3;
        celdaVacia.className = "texto-secundario";
        celdaVacia.textContent = "No hay productos que coincidan con el filtro.";
        filaVacia.appendChild(celdaVacia);
        posCatalogoGrid.appendChild(filaVacia);
        return;
    }

    filtrados.forEach(prod => {
        const stock = Number(prod.Stock) || 0;
        const enCarritoItem = detalleFactura.find(d => d.codigo === prod.CodigoProducto);
        const cantCarrito = enCarritoItem ? Number(enCarritoItem.cantidad) : 0;
        const deshabilitado = stock <= 0 || cantCarrito >= stock;

        const fila = document.createElement("tr");
        fila.className = "socio-fila pos-lista-fila" +
            (cantCarrito > 0 ? " en-carrito" : "") +
            (deshabilitado ? " agotado" : "");
        fila.tabIndex = deshabilitado ? -1 : 0;
        fila.setAttribute("role", "button");
        fila.setAttribute("aria-label", `Agregar ${prod.Nombre} al carrito`);
        fila.dataset.codigo = prod.CodigoProducto;

        const celdaInfo = document.createElement("td");
        const nomEl = document.createElement("span");
        nomEl.className = "pos-lista-nombre";
        nomEl.textContent = prod.Nombre;

        if (cantCarrito > 0) {
            const badge = document.createElement("span");
            badge.className = "pos-lista-badge-carrito";
            badge.textContent = `${cantCarrito}`;
            nomEl.appendChild(badge);
        }

        const metaEl = document.createElement("span");
        metaEl.className = "pos-lista-meta";
        metaEl.textContent = `${prod.CodigoProducto} · ${prod.Categoria || "General"}`;

        celdaInfo.append(nomEl, metaEl);

        const celdaPrecio = document.createElement("td");
        celdaPrecio.style.textAlign = "right";

        const precioEl = document.createElement("span");
        precioEl.className = "pos-lista-precio";
        precioEl.textContent = `C$ ${formatearMoneda(prod.Precio)}`;

        const stockEl = document.createElement("span");
        stockEl.className = "pos-lista-stock" + (stock <= 0 ? " agotado" : "");
        stockEl.textContent = stock <= 0 ? "Agotado" : `Disp: ${stock}`;

        celdaPrecio.append(precioEl, stockEl);

        const celdaChevron = document.createElement("td");
        celdaChevron.className = "col-chevron";

        const btnChevron = document.createElement("button");
        btnChevron.type = "button";
        btnChevron.className = "socio-chevron-btn";
        btnChevron.disabled = deshabilitado;
        btnChevron.setAttribute("aria-label", `Agregar ${prod.Nombre}`);
        btnChevron.innerHTML = '<i class="bi bi-chevron-right" aria-hidden="true"></i>';

        celdaChevron.appendChild(btnChevron);
        fila.append(celdaInfo, celdaPrecio, celdaChevron);

        const agregarAlClic = () => {
            if (registrandoFactura || deshabilitado) return;
            facturaProductoBusqueda.value = prod.CodigoProducto;
            agregarProducto();
            renderizarCatalogoPOS();
        };

        fila.addEventListener("click", agregarAlClic);
        fila.addEventListener("keydown", e => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                agregarAlClic();
            }
        });

        posCatalogoGrid.appendChild(fila);
    });
}

facturaProductoBusqueda?.addEventListener("input", renderizarCatalogoPOS);

document.addEventListener("click", function(event) {
    if (event.target.closest("#detalleFacturaBody .quitar-linea-factura") ||
        event.target.closest("#detalleFacturaBody input")) {
        window.setTimeout(renderizarCatalogoPOS, 0);
    }
});

// ========================================
// WIZARD DE CREACIÓN / EDICIÓN Y VISTAS
// ========================================

let idFacturaEditando = null;
let pasoWizardActual = 1;

const vistaWizardFactura = document.getElementById("vistaWizardFactura");
const seccionHistorialFacturas = document.getElementById("historial");
const btnVerListadoFacturas = document.getElementById("btnVerListadoFacturas");
const btnNuevaFacturaWizard = document.getElementById("btnNuevaFacturaWizard");
const wizardModoEdicionBanner = document.getElementById("wizardModoEdicionBanner");
const wizardModoEdicionTexto = document.getElementById("wizardModoEdicionTexto");
const btnCancelarEdicionWizard = document.getElementById("btnCancelarEdicionWizard");
const btnEditarFacturaDetalle = document.getElementById("btnEditarFacturaDetalle");

function salirModoEdicionWizard() {
    idFacturaEditando = null;
    if (wizardModoEdicionBanner) wizardModoEdicionBanner.hidden = true;
    if (guardarFactura) {
        guardarFactura.innerHTML = '<i class="bi bi-check2-circle" aria-hidden="true"></i>';
        guardarFactura.title = "Guardar factura";
        guardarFactura.setAttribute("aria-label", "Guardar factura");
    }
}

function mostrarVistaFacturacion(vista) {
    const esListado = vista === "listado";
    if (vistaWizardFactura) vistaWizardFactura.hidden = esListado;
    if (seccionHistorialFacturas) seccionHistorialFacturas.hidden = !esListado;

    if (btnVerListadoFacturas) {
        btnVerListadoFacturas.classList.toggle("btn-primario", esListado);
        btnVerListadoFacturas.classList.toggle("btn-secundario", !esListado);
    }
    if (btnNuevaFacturaWizard) {
        btnNuevaFacturaWizard.classList.toggle("btn-primario", !esListado);
        btnNuevaFacturaWizard.classList.toggle("btn-secundario", esListado);
    }
}

function validarPasoWizard(pasoActual) {
    if (pasoActual === 1) {
        if (!facturaCliente.value) {
            SouvanicUI.notificar("Seleccioná un cliente para continuar al paso de productos.", "warning");
            facturaCliente.focus();
            return false;
        }
    }
    if (pasoActual === 2) {
        if (detalleFactura.length === 0) {
            SouvanicUI.notificar("Agregá al menos un producto antes de pasar a pagos.", "warning");
            facturaProductoBusqueda?.focus();
            return false;
        }
    }
    return true;
}

function irAPasoWizard(nuevoPaso, validar = true) {
    const destino = Math.max(1, Math.min(3, Number(nuevoPaso) || 1));

    if (validar && destino > pasoWizardActual) {
        for (let p = pasoWizardActual; p < destino; p++) {
            if (!validarPasoWizard(p)) return;
        }
    }

    pasoWizardActual = destino;

    [1, 2, 3].forEach(num => {
        const seccion = document.getElementById(`wizardPaso${num}`);
        if (seccion) seccion.hidden = num !== destino;
    });

    document.querySelectorAll(".wizard-paso-btn").forEach(btn => {
        const target = Number(btn.dataset.wizardTarget);
        btn.classList.toggle("active", target === destino);
        btn.classList.toggle("completado", target < destino);
    });
}

function iniciarEdicionFactura(datosCompletos) {
    if (!datosCompletos || !datosCompletos.factura) return;

    const fac = datosCompletos.factura;
    const items = Array.isArray(datosCompletos.detalle) ? datosCompletos.detalle : [];
    const pagos = Array.isArray(datosCompletos.pagos) ? datosCompletos.pagos : [];

    limpiarFormularioFactura();
    idFacturaEditando = fac.IdFactura;

    if (wizardModoEdicionBanner) wizardModoEdicionBanner.hidden = false;
    if (wizardModoEdicionTexto) {
        wizardModoEdicionTexto.textContent = `Editando factura N.° ${fac.IdFactura}`;
    }
    if (guardarFactura) {
        guardarFactura.innerHTML = '<i class="bi bi-check2-circle" aria-hidden="true"></i>';
        guardarFactura.title = "Guardar cambios";
        guardarFactura.setAttribute("aria-label", "Guardar cambios");
    }

    // Precargar cliente
    aplicarFiltroClientes("");
    if (facturaCliente) {
        facturaCliente.value = fac.IdCliente || "";
    }

    // Precargar productos
    detalleFactura = items.map(it => {
        const prodCatalogo = productosDisponibles.find(p => p.CodigoProducto === it.CodigoProducto);
        const cantidad = Number(it.Cantidad) || 1;
        const precio = Number(it.PrecioUnitario) || 0;
        const lineaBruto = redondearMoneda(cantidad * precio);
        const descMonto = Number(it.DescuentoAplicado || 0);
        const descPorc = lineaBruto > 0 ? redondearMoneda((descMonto / lineaBruto) * 100) : 0;

        return {
            codigo: it.CodigoProducto,
            nombre: it.Producto || prodCatalogo?.Nombre || it.CodigoProducto,
            precio,
            cantidad,
            stockDisponible: (Number(prodCatalogo?.Stock) || 0) + cantidad,
            descuentoPorcentaje: descPorc
        };
    });

    // Precargar descuento general e impuesto
    const subtotalBruto = detalleFactura.reduce((s, d) => s + d.precio * d.cantidad, 0);
    const descProd = detalleFactura.reduce((s, d) => s + (d.precio * d.cantidad) * (d.descuentoPorcentaje / 100), 0);
    const descGen = Math.max(0, redondearMoneda(Number(fac.Descuento || 0) - descProd));
    descuentoGeneralFactura.value = descGen;

    const baseImp = Math.max(0, redondearMoneda(subtotalBruto - descProd - descGen));
    const impPorc = baseImp > 0 ? redondearMoneda((Number(fac.Impuesto || 0) / baseImp) * 100) : 0;
    impuestoFactura.value = impPorc;

    // Precargar pagos activos
    pagosFactura = pagos
        .filter(p => p.Estado !== "Anulado")
        .map(p => ({
            metodo: p.Metodo,
            monto: Number(p.Monto),
            montoRecibido: p.MontoRecibido !== null && p.MontoRecibido !== undefined ? Number(p.MontoRecibido) : null,
            vuelto: p.Vuelto !== null && p.Vuelto !== undefined ? Number(p.Vuelto) : null,
            banco: p.Banco || "",
            bancoDestino: p.BancoDestino || "",
            cuentaDestino: p.CuentaDestino || "",
            referencia: p.Referencia || "",
            observaciones: p.Observaciones || ""
        }));

    mostrarDetalleFactura();
    renderPagos();
    actualizarResumenPagos();

    cerrarModalDetalle();
    mostrarVistaFacturacion("wizard");
    irAPasoWizard(1, false);
}

btnCancelarEdicionWizard?.addEventListener("click", () => {
    limpiarFormularioFactura();
    if (new URLSearchParams(window.location.search).has("editar")) {
        window.location.href = "historial-facturas.html";
        return;
    }
    irAPasoWizard(1, false);
});

btnEditarFacturaDetalle?.addEventListener("click", () => {
    if (!facturaDetalleActual || !esAdminFacturacion) return;
    if (!vistaWizardFactura) {
        window.location.href = `facturas.html?editar=${encodeURIComponent(facturaDetalleActual.factura.IdFactura)}`;
        return;
    }
    iniciarEdicionFactura(facturaDetalleActual);
});

document.getElementById("btnDevolucionFacturaDetalle")?.addEventListener("click", async () => {
    if (!facturaDetalleActual || !esAdminFacturacion) return;
    const fac = facturaDetalleActual.factura;
    const detalle = Array.isArray(facturaDetalleActual.detalle) ? facturaDetalleActual.detalle : [];
    if (detalle.length === 0) return;

    const modal = document.createElement("div");
    modal.className = "modal active";
    modal.style.zIndex = "3000";

    const card = document.createElement("div");
    card.className = "modal-content";
    card.style.maxWidth = "520px";
    card.innerHTML = `
        <button type="button" class="close-modal" aria-label="Cerrar">×</button>
        <h2>Devolución parcial · Factura #${fac.IdFactura}</h2>
        <p style="font-size:13px;color:var(--color-texto-secundario);margin-bottom:12px;">
            Indicá la cantidad a devolver por producto (restaura stock sin anular la factura).
        </p>
        <form id="formDevolucionParcial">
            <div id="listaItemsDevolucion" style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;max-height:220px;overflow-y:auto;"></div>
            <label for="motivoDevolucionInput">Motivo de devolución</label>
            <input type="text" id="motivoDevolucionInput" maxlength="255" placeholder="Ej. Cambio de talla / Producto dañado" required>
            <div class="modal-buttons">
                <button type="button" class="cancel-btn" id="cancelarDevModal">Cancelar</button>
                <button type="submit" class="save-btn" id="confirmarDevModal">Registrar devolución</button>
            </div>
        </form>
    `;
    modal.appendChild(card);
    document.body.appendChild(modal);

    const lista = card.querySelector("#listaItemsDevolucion");
    detalle.forEach(it => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 10px;background:var(--color-fondo-sutil);border-radius:6px;";
        const lbl = document.createElement("span");
        lbl.style.fontSize = "13px";
        const varLabel = [it.Talla ? `Talla ${it.Talla}` : "", it.Color || ""].filter(Boolean).join(" / ");
        lbl.textContent = `${it.Producto || it.CodigoProducto}${varLabel ? ` (${varLabel})` : ""} (Vendidos: ${it.Cantidad})`;
        const inp = document.createElement("input");
        inp.type = "number";
        inp.min = "0";
        inp.max = String(it.Cantidad);
        inp.step = "0.001";
        inp.value = "0";
        inp.dataset.codigo = it.CodigoProducto;
        if (it.IdVariante) inp.dataset.idVariante = String(it.IdVariante);
        inp.style.cssText = "width:90px;margin:0;";
        row.append(lbl, inp);
        lista.appendChild(row);
    });

    const cerrar = () => modal.remove();
    card.querySelector(".close-modal").addEventListener("click", cerrar);
    card.querySelector("#cancelarDevModal").addEventListener("click", cerrar);

    card.querySelector("#formDevolucionParcial").addEventListener("submit", async e => {
        e.preventDefault();
        const motivo = card.querySelector("#motivoDevolucionInput").value.trim();
        const items = [];
        lista.querySelectorAll("input[data-codigo]").forEach(inp => {
            const cant = Number(inp.value);
            if (Number.isFinite(cant) && cant > 0) {
                items.push({
                    codigo: inp.dataset.codigo,
                    idVariante: inp.dataset.idVariante ? Number(inp.dataset.idVariante) : null,
                    cantidad: cant
                });
            }
        });
        if (!motivo || items.length === 0) {
            SouvanicUI.notificar("Indicá el motivo y al menos una cantidad mayor a cero.", "warning");
            return;
        }
        const btn = card.querySelector("#confirmarDevModal");
        btn.disabled = true;
        try {
            const res = await fetchAutenticado(`/facturas/${encodeURIComponent(fac.IdFactura)}/devoluciones`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ motivo, items })
            });
            const d = await res.json();
            if (!res.ok) throw new Error(d.mensaje || "No se pudo registrar la devolución.");
            cerrar();
            SouvanicUI.notificar(`Devolución #${d.idDevolucion} registrada (C$ ${formatearMoneda(d.montoDevuelto)}).`, "success");
            await abrirDetalleFactura(fac.IdFactura);
            await cargarHistorialFacturas?.();
        } catch (err) {
            SouvanicUI.notificar(err.message, "error");
            btn.disabled = false;
        }
    });
});

document.querySelectorAll(".wizard-paso-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        irAPasoWizard(Number(btn.dataset.wizardTarget), true);
    });
});

document.querySelectorAll("[data-wizard-next]").forEach(btn => {
    btn.addEventListener("click", () => {
        irAPasoWizard(Number(btn.dataset.wizardNext), true);
    });
});

document.querySelectorAll("[data-wizard-prev]").forEach(btn => {
    btn.addEventListener("click", () => {
        irAPasoWizard(Number(btn.dataset.wizardPrev), false);
    });
});

// ========================================
// INICIALIZACIÓN
// ========================================

configurarRolFacturacion();
actualizarCamposPago();
renderPagos();
mostrarDetalleFactura();
if (vistaWizardFactura) {
    irAPasoWizard(1, false);
}

async function cargarDatosCajaYDelivery() {
    try {
        const [resCaja, resZonas, resRep] = await Promise.all([
            fetchAutenticado("/caja/activa"),
            fetchAutenticado("/delivery/zonas?activas=1"),
            fetchAutenticado("/clientes?tipo=empleado")
        ]);

        if (resCaja.ok) {
            const dataCaja = await resCaja.json();
            cajaAbiertaFacturacion = Boolean(dataCaja.abierta);
            if (avisoCajaCerrada) {
                avisoCajaCerrada.hidden = cajaAbiertaFacturacion;
            }
        }

        if (resZonas.ok && deliveryZona) {
            zonasDeliveryFacturacion = await resZonas.json();
            deliveryZona.innerHTML = '<option value="">Seleccione una zona</option>';
            zonasDeliveryFacturacion.forEach(z => {
                const opt = document.createElement("option");
                opt.value = z.IdZona;
                opt.textContent = `${z.Nombre} — C$ ${formatearMoneda(z.Tarifa)}`;
                deliveryZona.appendChild(opt);
            });
        }

        if (resRep.ok && deliveryRepartidor) {
            repartidoresDeliveryFacturacion = await resRep.json();
            deliveryRepartidor.innerHTML = '<option value="">Sin asignar</option>';
            repartidoresDeliveryFacturacion.forEach(r => {
                const opt = document.createElement("option");
                opt.value = r.IdCliente;
                opt.textContent = r.Nombre;
                deliveryRepartidor.appendChild(opt);
            });
        }
    } catch (e) {
        console.error("Error al cargar caja/delivery:", e);
    }
}

esDeliveryFactura?.addEventListener("change", () => {
    const activo = Boolean(esDeliveryFactura.checked);
    if (panelDeliveryFactura) panelDeliveryFactura.hidden = !activo;
    if (activo) {
        const cliSel = clientesFacturacion.find(c => c.IdCliente === facturaCliente.value);
        if (cliSel) {
            if (deliveryDireccion && !deliveryDireccion.value) {
                deliveryDireccion.value = cliSel.Direccion || "";
            }
            if (deliveryReferencia && !deliveryReferencia.value) {
                deliveryReferencia.value = cliSel.ReferenciaUbicacion || "";
            }
        }
    }
});

(async function iniciarFacturacion() {
    if (vistaWizardFactura) {
        window.SouvanicNeurona?.suscribir("sesion:expirada", () => {
            if (detalleFactura.length === 0 && pagosFactura.length === 0 && !esDeliveryFactura?.checked) return;
            try {
                sessionStorage.setItem("souvanic_borrador_pos", JSON.stringify({
                    idCliente: facturaCliente?.value || "",
                    detalleFactura,
                    pagosFactura,
                    descuentoGeneral: descuentoGeneralFactura?.value || "0",
                    impuesto: impuestoFactura?.value || "0",
                    esDelivery: Boolean(esDeliveryFactura?.checked),
                    deliveryZona: deliveryZona?.value || "",
                    deliveryRepartidor: deliveryRepartidor?.value || "",
                    deliveryDireccion: deliveryDireccion?.value || "",
                    deliveryReferencia: deliveryReferencia?.value || "",
                    deliveryCOD: Boolean(deliveryCOD?.checked)
                }));
            } catch (_) {}
        });

        await Promise.all([
            cargarClientes(),
            cargarProductos(),
            cargarDatosCajaYDelivery()
        ]);

        const idEditarParam = Number(new URLSearchParams(window.location.search).get("editar"));
        if (!idEditarParam) {
            try {
                const rawBorrador = sessionStorage.getItem("souvanic_borrador_pos");
                if (rawBorrador) {
                    sessionStorage.removeItem("souvanic_borrador_pos");
                    const b = JSON.parse(rawBorrador);
                    if (b && Array.isArray(b.detalleFactura)) {
                        if (b.idCliente && facturaCliente) facturaCliente.value = b.idCliente;
                        detalleFactura = b.detalleFactura;
                        pagosFactura = Array.isArray(b.pagosFactura) ? b.pagosFactura : [];
                        if (descuentoGeneralFactura) descuentoGeneralFactura.value = b.descuentoGeneral || "0";
                        if (impuestoFactura) impuestoFactura.value = b.impuesto || "0";
                        if (esDeliveryFactura && b.esDelivery) {
                            esDeliveryFactura.checked = true;
                            if (panelDeliveryFactura) panelDeliveryFactura.hidden = false;
                            if (deliveryZona) deliveryZona.value = b.deliveryZona || "";
                            if (deliveryRepartidor) deliveryRepartidor.value = b.deliveryRepartidor || "";
                            if (deliveryDireccion) deliveryDireccion.value = b.deliveryDireccion || "";
                            if (deliveryReferencia) deliveryReferencia.value = b.deliveryReferencia || "";
                            if (deliveryCOD) deliveryCOD.checked = Boolean(b.deliveryCOD);
                        }
                        mostrarDetalleFactura();
                        renderPagos();
                        actualizarResumenPagos();
                        SouvanicUI.notificar("Se restauró el borrador de tu factura pendiente.", "info");
                    }
                }
            } catch (_) {}
        }
        if (Number.isInteger(idEditarParam) && idEditarParam > 0 && esAdminFacturacion) {
            try {
                const resp = await fetchAutenticado(`/facturas/${encodeURIComponent(idEditarParam)}/completo`);
                if (resp.ok) {
                    const datosCompletos = await resp.json();
                    iniciarEdicionFactura(datosCompletos);
                }
            } catch (e) {
                console.error("Error al cargar factura para edición:", e);
            }
        }
    }

    if (historialFacturasBody) {
        await cargarHistorialFacturas();
    }
})();
