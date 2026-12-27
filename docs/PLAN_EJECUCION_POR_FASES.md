# Plan de Ejecución Estricto por Fases — SOUVANIC

Este documento es la **guía operativa obligatoria** para cualquier agente o desarrollador que implemente las mejoras de **SOUVANIC**. Cada fase debe completarse al 100% y validarse antes de pasar a la siguiente. **El endurecimiento de seguridad queda reservado para la Fase 5 (última fase).**

---

## Reglas Estrictas de Cumplimiento para Agentes

Antes de dar por cerrada cualquier fase, el agente **DEBE** cumplir sin excepción:
1. **Esquema Dual (`schema.service.js`)**: Toda tabla o columna nueva debe crearse de forma aditiva tanto en `asegurarEsquemaSqlite()` como en el bloque SQL Server.
2. **Backend Dual (`database.js`)**: Toda consulta debe funcionar en **SQLite** y **SQL Server** usando parámetros `.input(...)` y transacciones en mutaciones compuestas.
3. **Eventos en Neurona (`neurona.js` / `neurona.listeners.js`)**: Toda mutación de negocio debe emitir su evento de dominio (`dominio:accion`).
4. **Estándar UI/UX (`AGENTS.md` + `ui-ux-souvanic`)**:
   - Listados principales con filas clickeables (`tr.socio-fila`), único indicador **`>`** (`.socio-chevron-btn`) y ventana modal de opciones (`.socio-opciones-modal`).
   - Botones de acción en barras/tablas **solo con icono + `title` descriptivo** (`.btn-icono-factura`).
   - Prohibido usar `alert()` o `confirm()` nativos; usar siempre `SouvanicUI`.
5. **Verificación Obligatoria (`qa-playwright-souvanic`)**:
   - `node --check` en todos los `.js` modificados.
   - `cd Backend && npm run seed` sin errores.
   - Prueba E2E con **Playwright** cubriendo los flujos de la fase con `0` `pageErrors`, `0` `consoleErrors` y `0` `badResponses` (`>= 400`).

---

## Fase 1 — Georreferencia en Socios + Operación POS Diaria
**Objetivo**: Permitir ventas ágiles de pulpería y ubicación exacta de socios para delivery.

### Checklist Obligatorio
- [x] **BD (`Clientes` / Socios)**: Agregar `Latitud`, `Longitud`, `ZonaBarrio`, `ReferenciaUbicacion`.
- [x] **Backend (`clientes.controller.js`)**: Aceptar, validar y devolver los 4 campos de georreferencia.
- [x] **Frontend Socios (`clientes.html` / `clientes.js`)**:
  - [x] Integrar selector de pin en mapa (**Leaflet + OpenStreetMap**) en el modal de Socio.
  - [x] Agregar botón **"Usar mi ubicación"** (Geolocation API).
  - [x] Mostrar botón/enlace **"Abrir en mapa"** (Google Maps) en `#socioOpcionesModal`.
- [x] **Operación POS (`facturas.controller.js` + `productos.controller.js` + `facturas.js`)**:
  - [x] Seedear socio genérico `CONSUMIDOR-FINAL` (`EsCliente=1`) y preseleccionarlo por defecto en Paso 1 del Wizard.
  - [x] Permitir cantidades decimales (`> 0`, hasta 3 decimales) en `facturas.controller.js` y carrito POS (para ventas por libra/kilo/litro).
  - [x] Agregar `CodigoBarras` y `Costo` a `Productos` (BD, controlador, modal de producto y búsqueda en POS).
  - [x] Cálculo en vivo en Paso 3 (Pagos): al escribir en **Efectivo recibido**, mostrar en tiempo real **Pendiente** o **Vuelto**.
- [x] **QA Playwright**: Crear/editar socio con coordenadas, emitir factura decimal con `Consumidor Final` y validar cálculo en vivo.

> **Estado**: Fase 1 completada. Verificación E2E con 0 `pageerror`, 0 `console.error` y 0 respuestas HTTP `>= 400` en recursos locales y API. Los datos de prueba generados por QA se eliminan al finalizar (stock restaurado).

---

## Fase 2 — Caja (Turnos y Arqueo) + Delivery y Logística
**Objetivo**: Controlar el efectivo real en gaveta y gestionar envíos a domicilio.

### Checklist Obligatorio
- [x] **BD**: Crear tablas `TurnosCaja`, `MovimientosCaja`, `ZonasDelivery` y `Envios`.
- [x] **Backend Caja**: Endpoints `POST /caja/abrir`, `GET /caja/activa`, `POST /caja/movimientos` (ingresos/egresos), `POST /caja/cerrar` (arqueo).
- [x] **Backend Delivery**: Endpoints `GET/POST /delivery/zonas`, `POST /delivery/envios`, `PATCH /delivery/envios/:id/estado`, `GET /delivery/envios`.
- [x] **Frontend Caja (`caja.html` / `caja.js`)**:
  - [x] Bloquear emisión de facturas en efectivo si no hay turno de caja abierto (o avisar).
  - [x] Vista de arqueo con comparación `Esperado vs Contado` y diferencia.
- [x] **Frontend Delivery (`delivery.html` / `delivery.js` + `facturas.html`)**:
  - [x] Paso opcional en Wizard de Facturación para marcar **"Es Delivery"**, elegir zona/tarifa, dirección/coordenadas del Socio y repartidor (`EsEmpleado=1`).
  - [x] Listado de envíos estilo lista con `>` y ventana de opciones (cambiar estado: `Pendiente` → `Preparando` → `En camino` → `Entregado`, abrir mapa, liquidar pago contra entrega COD).
- [x] **Neurona**: Emitir y escuchar `caja:*` y `delivery:*`.
- [x] **QA**: Abrir caja → facturar con delivery → cambiar estado de envío → cerrar caja con arqueo.

---

## Fase 3 — Compras, Gastos Operativos y Cuentas por Cobrar (Fiado)
**Objetivo**: Controlar salidas de dinero, reabastecimiento con proveedores y cobros pendientes.

### Checklist Obligatorio
- [x] **BD**: Crear tablas `Compras`, `DetalleCompra`, `CategoriasGasto`, `Gastos` y `Abonos`.
- [x] **Backend & Frontend Compras (`compras.html` / `compras.js`)**:
  - [x] Registrar compras a socios `EsProveedor=1`, sumando stock en `Productos`, actualizando `Costo` y registrando `Entrada` en `MovimientosInventario`.
- [x] **Backend & Frontend Gastos (`gastos.html` / `gastos.js`)**:
  - [x] Registrar gastos por categoría (luz, agua, alquiler, combustible delivery, planilla a `EsEmpleado=1`, empaques, mermas).
  - [x] Descontar automáticamente del turno de caja activo si el gasto se paga en efectivo desde gaveta.
- [x] **Backend & Frontend Cobranza (`cobranza.html` / `cobranza.js`)**:
  - [x] Listar facturas con saldo pendiente y estado de cuenta por socio.
  - [x] Registrar abonos parciales (`POST /cobranza/abonos`), actualizar estado (`Pendiente` → `Pagada`) e imprimir recibo 80mm.
- [x] **Neurona**: Emitir `compra:registrada`, `gasto:registrado`, `cobranza:abono_registrado`.
- [x] **QA**: Registrar compra → registrar gasto en efectivo → registrar abono parcial hasta saldar factura.

---

## Fase 4 — Catálogo Avanzado (Ropa/Pulpería), Devoluciones, Reportes y Admin UI
**Objetivo**: Completar la gestión de variantes de ropa, caducidad en pulpería, devoluciones y analítica de utilidad.

### Checklist Obligatorio
- [x] **Variantes de Ropa**: Tabla `ProductoVariantes` (`Talla`, `Color`, `SKU`, `Stock`) integrada en Productos y en la lista POS izquierda.
- [x] **Lotes y Vencimientos (Pulpería)**: Tabla `LotesVencimiento` + alertas en Dashboard e Inventario para productos próximos a vencer.
- [x] **Cambios y Devoluciones Parciales**: Endpoint `POST /facturas/:id/devoluciones` y acción desde `#modalDetalleFactura` para devolver ítems o cambiar talla sin anular toda la factura.
- [x] **Reportes Financieros (`reportes.html` / `reportes.js`)**:
  - [x] Estado de resultados: `Ventas Netas - Costo de Ventas = Utilidad Bruta - Gastos Operativos = Utilidad Neta Real`.
  - [x] Ventas por vendedor, entregas por repartidor y exportación XLSX.
- [x] **Administración UI (`configuracion.html`)**: CRUD de usuarios/roles, datos del negocio para el Voucher 80mm y visor de eventos de `Neurona` (`/neurona/eventos`).
- [x] **QA**: Venta de variante de ropa → devolución parcial → verificación de reporte de utilidad neta.

---

## Fase 5 (Última) — Endurecimiento y Seguridad Integral
**Objetivo**: Cerrar todas las brechas de seguridad, resiliencia e infraestructura antes de producción (ver detalles en [ANALISIS_FALLAS.md](ANALISIS_FALLAS.md)).

### Checklist Obligatorio
- [x] **Protección de Endpoints**: Proteger `GET /test-db` con `verificarToken` + `verificarRol("Administrador")` y ocultar `error.message` internos en producción.
- [x] **CORS y Rate Limiting**: Restringir `cors({ origin: process.env.CORS_ORIGIN })` y aplicar `express-rate-limit` en `POST /login`.
- [x] **Pool Singleton de BD (`database.js`)**: Reemplazar `sql.connect(config)` por petición por un pool único reutilizable con manejo de reconexión.
- [x] **Configuración Frontend**: Centralizar `API_URL` (dinámico o configurable) en un único punto; eliminar enlaces muertos (`¿Olvidaste tu contraseña?`) y resolver expiración de JWT sin pérdida de formularios.
- [x] **Assets Locales**: Empaquetar `bootstrap-icons` localmente para operación sin internet en tienda.
- [x] **Suite de Tests Automatizados**: Implementar pruebas unitarias/integración (`npm test`) para `pagos.service`, `facturas.controller`, `neurona` y validación de permisos por rol (`Vendedor` vs `Administrador`).
- [x] **Auditoría Final**: Verificación completa con Playwright en roles `Administrador` y `Vendedor` + revisión de cabeceras HTTP (`helmet`).

---

## Correcciones de Auditoría v1.0 (Pre-Entrega)
- [x] **Servicio integrado Frontend + LAN**: Express sirve `frontend/` en `/`, escucha en `0.0.0.0` y `login.js` / `auth.js` resuelven `API_URL` dinámicamente.
- [x] **Respaldo SQLite WAL seguro**: `PRAGMA wal_checkpoint(TRUNCATE)` ejecutado antes de descargar el archivo `.db`.
- [x] **Variantes en POS y Devoluciones**: `IdVariante` conectado a `DetalleFactura`, `MovimientosInventario`, `anularFactura` y `registrarDevolucionParcial`.
- [x] **Lotes y Vencimientos en UI**: Alertas de lotes vencidos/por vencer en Dashboard y sección dedicada en `inventario.html`.
- [x] **Sesión JWT sin pérdida de datos**: Modal de reautenticación en `auth.js` ante respuestas `401`.
- [x] **Reportes y Errores**: Filtro de fechas en `entregasPorRepartidor`, `CostoUnitario` histórico + ajuste por devoluciones, y `responderErrorInterno` en `facturas` y `compras`.
- [x] **Entorno y Documentación**: `Backend/.env.example`, `README.md` operativo completo y rotación de `JWT_SECRET`.

---

## Fase Multisucursal — Arquitectura Corporativa (4 Sucursales)
- [x] **Sucursales administrables**: Tabla `Sucursales` con `Bellarte`, `Anche`, `Acuarela` (Estelí) y `Shoppin place`.
- [x] **Roles y seguridad estricta**: `Duena`, `Encargada`, `AdministradorTienda`, `Vendedor` (y compatibilidad `Administrador` legado) validados en backend (`auth.middleware.js` + `sucursal.util.js`).
- [x] **Selector de sucursal**: Selector dinámico en `sidebar.js` para roles globales (incluye Vista Consolidada) y badge fijo para roles locales.
- [x] **Inventario independiente**: `InventarioSucursal` e `InventarioVarianteSucursal` con catálogo compartido en `Productos`.
- [x] **Recepciones y Distribución**: Modalidad `Encargada` (pendiente de distribución a varias tiendas) y Modalidad `Directa` (entrega directa del proveedor a una tienda).
- [x] **Traslados entre sucursales**: Flujo completo (`Borrador` / `PendienteAutorizacion` → `Despachado` → `Recibido` / `RecibidoConDiferencias` / `Cancelado`).
- [x] **Módulos adaptados**: POS, Caja, Gastos, Cobranza, Delivery, Compras, Dashboard y Reportes segmentados por sucursal.
- [x] **Migración no destructiva e idempotente**: Respaldo previo verificable (`souvanic-pre-multisucursal.db`) e históricos preservados con `IdSucursal = NULL`.
- [x] **Pruebas obligatorias**: 17/17 pruebas multisucursal aprobadas sobre BD temporal aislada.


