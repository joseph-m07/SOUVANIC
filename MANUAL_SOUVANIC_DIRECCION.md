# Manual de Usuario y Guía Operativa — SOUVANIC
**Sistema Administrativo y Multisucursal para Nicaragua Souvenir**  
*Edición para Dirección General y Supervisión Operativa*

---

## ¿Qué necesito hacer hoy? → ¿Dónde voy?

| Necesidad diaria | Módulo / Pantalla en el menú |
|---|---|
| Ver ventas del día, desempeño por tienda y alertas | **Principal → Dashboard** (`dashboard.html`) |
| Registrar una venta nueva o imprimir ticket 80mm | **Principal → Ventas → Nueva factura** (`facturas.html`) |
| Consultar, reimprimir, devolver o anular facturas | **Principal → Ventas → Facturas** (`historial-facturas.html`) |
| Registrar o buscar clientes, proveedores o empleados | **Principal → Ventas → Clientes** (`clientes.html`) |
| Crear productos, precios, códigos de barras o variantes | **Principal → Inventario → Productos** (`productos.html`) |
| Ver existencias por tienda, hacer ajustes o exportar a Excel | **Principal → Inventario → Inventario** (`inventario.html`) |
| Registrar compras a proveedores | **Operaciones → Compras y Logística → Compras** (`compras.html`) |
| Recibir mercancía y repartirla a las sucursales | **Operaciones → Compras y Logística → Recepciones** (`recepciones.html`) |
| Enviar o recibir mercancía entre tiendas | **Operaciones → Compras y Logística → Traslados** (`traslados.html`) |
| Abrir o cerrar turno de caja y ver movimientos | **Operaciones → Finanzas → Caja** (`caja.html`) |
| Registrar gastos operativos de una sucursal | **Operaciones → Finanzas → Gastos** (`gastos.html`) |
| Registrar abonos o cobrar saldos pendientes | **Operaciones → Finanzas → Cobranza** (`cobranza.html`) |
| Dar seguimiento a entregas y envíos | **Operaciones → Finanzas → Delivery** (`delivery.html`) |
| Revisar estado de resultados y ventas por sucursal | **Análisis y Sistema → Reportes** (`reportes.html`) |
| Ver actividad comercial y logística en el mes | **Análisis y Sistema → Calendario** (`calendario.html`) |
| Gestionar usuarios, sucursales, respaldos y auditoría | **Análisis y Sistema → Configuración** (`configuracion.html`) |

---

## 1. Resumen ejecutivo para Dirección General

### ¿Qué resuelve SOUVANIC?
**SOUVANIC** centraliza la operación diaria de **Nicaragua Souvenir** en una sola plataforma web, conectando en tiempo real:
- **Facturación y punto de venta:** emisión de comprobantes en formato 80 mm, descuentos, impuestos, pagos en efectivo/tarjeta/transferencia/crédito, devoluciones parciales y anulaciones controladas.
- **Inventario multisucursal:** catálogo único de productos con existencias independientes por tienda, variantes (talla/color/SKU), alertas de stock bajo/agotado, comprobantes de movimiento e historial completo.
- **Logística sin bodega central:** compras, recepción de mercancía por parte de **Coordinación General** (con distribución posterior a cada tienda) o entrega directa del proveedor, y traslados entre sucursales con confirmación de recepción.
- **Clientes y socios comerciales:** registro unificado de clientes, proveedores y empleados, con cartera de cobros pendientes y entregas a domicilio (*Delivery*).
- **Control financiero y trazabilidad:** turnos de caja separados por tienda, registro de gastos, reportes comparativos y auditoría automática mediante el **Visor de Eventos Neurona**.

### Vista Consolidada vs. Vista por Sucursal
En la barra superior, los perfiles de administración general cuentan con un selector con íconos para cambiar el alcance sin cerrar sesión:

1. **Vista Consolidada (Todas):**
   - Muestra el panorama global de todas las tiendas activas en el Dashboard (incluyendo la comparativa **Desempeño por Sucursal**: *Bellarte*, *Anche*, *Acuarela (Estelí)* y *Shoppin place*).
   - Sirve para **supervisión, análisis y consulta**. Para emitir una factura o registrar un movimiento de caja propio de tienda, siempre debe seleccionarse una sucursal específica (el sistema no permite ventas huérfanas sin sucursal).
2. **Vista por Sucursal (ej. `Bellarte`, `Anche`, `Acuarela (Estelí)`, `Shoppin place`):**
   - Filtra automáticamente las ventas, existencias, movimientos de caja, gastos y facturas a la tienda seleccionada.
   - Permite operar o facturar directamente en nombre de esa sucursal.

---

## 2. Roles y permisos (qué puede hacer cada perfil)

Los permisos se validan tanto en la pantalla como en el servidor para impedir accesos no autorizados.

| Rol visible en pantalla | Código interno | Alcance | Qué puede hacer | Qué tiene restringido |
|---|---|---|---|---|
| **Dirección General** | `Duena` | Todas las sucursales | Control total: ver Vista Consolidada, cambiar de tienda, facturar, gestionar compras, recepciones, traslados, caja, reportes, **crear/editar/configurar sucursales**, administrar usuarios, descargar respaldos de BD y consultar el Visor Neurona. | Ninguna restricción operativa. Su cuenta (`Cmairena`) está protegida contra eliminación. |
| **Coordinación General** | `Encargada` | Todas las sucursales | Operación general completa: ver Vista Consolidada, cambiar entre tiendas, facturar, registrar compras, recibir mercancía y distribuirla entre sucursales, gestionar traslados, revisar inventarios y reportes, y crear/editar sucursales. | En Configuración, la actualización de datos generales del negocio, descarga de respaldo de BD y gestión de usuarios está reservada a `Dirección General` / `Administrador` (y nunca puede modificar ni eliminar la cuenta de Dirección General). |
| **Gerente de Sucursal** | `AdministradorTienda` | Solo su sucursal asignada | Administrar su tienda: inventario local, facturación, compras, recepciones de su tienda, traslados, caja, gastos, reportes locales y gestión de usuarios de su propia sucursal. | No ve el selector de sucursales, no puede consultar datos ni cajas de otras tiendas, no accede a Vista Consolidada y no puede crear ni editar sucursales. |
| **Cajero / Vendedor** | `Vendedor` | Solo su sucursal asignada | Operación de mostrador: emitir facturas, consultar historial de su tienda, registrar/consultar clientes, ver catálogo e inventario local, trabajar con caja, gastos, cobranza, delivery y calendario. | No accede a Compras, Recepciones, Traslados, Reportes financieros ni Configuración. |
| **Administrador del Sistema (Legado)** | `Administrador` | Todas las sucursales | Perfil técnico heredado equivalente a administración general (para cuentas creadas antes del esquema multisucursal). | Se recomienda usar **Dirección General** o **Coordinación General** para nuevas cuentas. |

> **Nota de seguridad:** Un usuario local (`Gerente de Sucursal` o `Cajero / Vendedor`) no puede ver ni modificar otra tienda aunque intente cambiar la dirección web o enviar parámetros manuales; el servidor bloquea la solicitud automáticamente.

---

## 3. Flujos diarios paso a paso

### A. Facturación y ventas
1. **Seleccionar tienda** (si sos Dirección o Coordinación General): elegí la sucursal en el selector superior.
2. Ingresá a **Principal → Ventas → Nueva factura** (`facturas.html`).
3. **Paso 1 — Cliente:** seleccioná un cliente existente o usá *Consumidor Final*.
4. **Paso 2 — Productos:** buscá por nombre, código o código de barras; si el producto tiene variantes (talla/color), elegí la variante correspondiente. Ajustá cantidades o descuentos si aplica.
5. **Paso 3 — Pago y confirmación:** seleccioná el método de pago (*Efectivo*, *Tarjeta*, *Transferencia* o *Crédito*), verificá el vuelto si es efectivo y confirmá la emisión.
   - Al emitir, el sistema descuenta automáticamente el stock **solo de esa sucursal** y registra el movimiento en caja si corresponde.
6. **Consultar historial, reimprimir, devolver o anular:**
   - Ingresá a **Principal → Ventas → Facturas** (`historial-facturas.html`).
   - Hacé clic en la fila o en la flecha `>` para abrir el detalle: podés reimprimir el ticket 80 mm, registrar una **devolución parcial** o **anular** la factura (restaurando las existencias en la sucursal original).

### B. Clientes y Socios comerciales
1. Ingresá a **Principal → Ventas → Clientes** (`clientes.html`).
2. Hacé clic en **Nuevo socio / cliente**.
3. Completá nombre, teléfono, correo, dirección (y ubicación en mapa/barrio si es para *Delivery*) y marcá su clasificación (**Cliente**, **Proveedor** o **Empleado**).
4. **Código automático (`CLI-000001`):** el campo **ID / Código** es de solo lectura y muestra `"Automático al guardar"`. El servidor asigna el siguiente consecutivo seguro al guardar, evitando duplicados incluso si dos tiendas registran clientes al mismo tiempo.
5. Para editar o ver opciones de un socio existente, hacé clic en su fila (`>`).

### C. Productos, inventario y exportaciones
1. **Alta de productos (`productos.html`):**
   - Hacé clic en **Nuevo producto**.
   - **Código:** podés dejarlo vacío para que el sistema genere automáticamente un código secuencial (`PRD-000001`), o escribir un código/SKU manual si ya manejás uno propio.
   - Completá nombre, categoría, precio de venta, costo, stock inicial, stock mínimo, código de barras (opcional) y descripción.
   - Para agregar tallas o colores, abrí las opciones del producto (`>`) y gestioná sus **Variantes**.
2. **Movimientos de inventario (`inventario.html`):**
   - Filtrá por sucursal (si sos rol general) o revisá las existencias de tu tienda.
   - Registrá **entradas**, **salidas** o **ajustes** indicando motivo y observaciones.
   - Hacé clic en cualquier movimiento (`>`) para abrir e imprimir su **Comprobante de movimiento**.
   - Usá el menú de exportación para descargar reportes en **Excel (.xlsx)** (inventario actual, catálogo, unidades en stock o historial de movimientos).
3. **Compras, Recepciones y Traslados:**
   - **Compras (`compras.html`):** registra compras a proveedores.
   - **Recepciones (`recepciones.html`):** permite recibir mercancía en **Coordinación General** (quedando pendiente de distribución hasta repartirla entre *Bellarte*, *Anche*, *Acuarela* y *Shoppin place*) o registrar una **entrega directa** del proveedor a una tienda específica.
   - **Traslados (`traslados.html`):** permite despachar mercancía desde una sucursal origen hacia una sucursal destino y confirmar su recepción en destino (registrando diferencias si hubiera faltantes).

### D. Caja, gastos, cobranza y reportes
1. **Caja (`caja.html`):** cada sucursal maneja su propio turno de caja. Al iniciar el día se realiza la **Apertura de caja** con el monto inicial; durante el turno se registran ingresos/egresos; al finalizar se ejecuta el **Cierre de caja**.
2. **Gastos (`gastos.html`):** registra egresos operativos asociados a la sucursal activa.
3. **Cobranza (`cobranza.html`):** muestra cuentas por cobrar de facturas al crédito y permite registrar **abonos**.
4. **Dashboard (`dashboard.html`):**
   - Muestra ventas del día, ventas del mes, ticket promedio, facturas emitidas, catálogo, clientes, stock bajo y agotados.
   - En **Vista Consolidada**, incluye el panel **Desempeño por Sucursal** con el comparativo mensual, ticket promedio por tienda y accesos directos a recepciones y traslados pendientes. Al hacer clic en una tarjeta de tienda, cambiás directamente a operar en esa sucursal.
   - Incluye gráfico de ventas de los últimos 7 días, **Productos Más Vendidos**, **Alertas de Inventario**, **Ventas Recientes** y **Distribución de Inventario**.
5. **Reportes (`reportes.html`):** permite consultar estado de resultados, ventas, compras, gastos, utilidad y comparativas por rango de fechas y sucursal, con opción de exportar a **Excel (.xlsx)**.

### E. Sucursales y configuración (`configuracion.html`)
*(Disponible solo para roles de administración general)*
1. **Datos del negocio:** nombre comercial, RUC, teléfono, dirección y mensaje al pie del ticket 80 mm.
2. **Usuarios y Roles:** crear cuentas, asignar rol y sucursal (para roles locales), editar, activar/desactivar o eliminar usuarios que no tengan operaciones históricas asociadas.
3. **Sucursales:**
   - Muestra todas las tiendas (*Bellarte*, *Anche*, *Acuarela*, *Shoppin place*, etc.) con su ubicación, datos operativos (teléfono, horario, notas) y estado (**Activa** / **Inactiva**).
   - **Solo Dirección General / Coordinación General / Administrador** pueden crear nuevas sucursales o usar los botones **Editar** y **Configurar** en cada fila.
   - Editar el nombre, ubicación o estado de una sucursal **conserva intacto** todo su historial de facturas, inventario y caja.

---

## 4. Auditoría y control (Visor de Eventos Neurona)

En **Configuración → Visor de Eventos Neurona** (`configuracion.html`), Dirección General puede supervisar la actividad interna del sistema en tiempo real:
- **Fecha:** muestra fecha y hora exacta en zona horaria de Nicaragua (`America/Managua`) más el tiempo relativo (*"hace 2 min"*).
- **Evento y Categoría:** traduce las claves técnicas a lenguaje operativo (*Inicio de sesión exitoso*, *Sucursal actualizada*, *Factura emitida*, etc.) con etiquetas de color por categoría (*Seguridad*, *Sucursales*, *Facturación*, *Inventario*).
- **Origen:** indica el módulo que ejecutó la acción (*Autenticación*, *Gestión de Sucursales*, *Facturación*, etc.).
- **Detalle y Ver JSON:** muestra un resumen claro en español de lo ocurrido. Si el área técnica o soporte necesita revisar datos exactos de depuración, puede hacer clic en **Ver JSON** en la fila correspondiente.
- **Filtros rápidos:** podés buscar por texto, filtrar por categoría y presionar **Actualizar** para sincronizar los eventos más recientes.

> *Nota: El historial de Neurona en memoria registra los últimos 200 eventos desde el último arranque del servidor.*

---

## 5. Buenas prácticas, errores comunes y soporte

### Errores frecuentes y cómo resolverlos
- **Error de código duplicado (`409`):** ocurre si se escribe manualmente un código de producto o código de barras que ya existe. *Solución:* dejá el campo **Código** vacío al crear un producto para que SOUVANIC asigne el consecutivo automático (`PRD-000001`), o verificá el código de barras en el catálogo.
- **La pantalla no muestra cambios recientes o se ve desactualizada:** presioná **`Ctrl + F5`** en el navegador para recargar los archivos visuales más recientes sin usar caché antigua.
- **No aparece una tienda o no deja facturar en Vista Consolidada:** verificá el selector superior de sucursal; para emitir facturas o abrir caja debés elegir una tienda específica y no *Vista Consolidada (Todas)*.
- **Sesión expirada o error de conexión:** cerrá sesión desde el menú de perfil arriba a la derecha, volvé a iniciar sesión y confirmá que el servidor backend esté encendido.

### Operación del servidor y respaldos
- **Inicio local:** ejecutar `iniciar-backend.bat` en la carpeta raíz del proyecto (abre el sistema en `http://localhost:3000`). Para detenerlo de forma segura, presioná `Ctrl + C` en la ventana de consola.
- **Respaldos de base de datos (SQLite):** en **Configuración**, usá el botón de descarga de respaldo (`.db`) de forma periódica (recomendado al cierre del día o semana) y guardá la copia en una unidad externa o nube segura. El sistema ejecuta automáticamente un consolidado seguro (*checkpoint WAL*) antes de entregar el archivo para garantizar que el respaldo esté completo.
- **Al reportar una incidencia al área técnica:** indicá la **sucursal activa**, el **usuario**, la **hora aproximada**, qué estabas intentando hacer y, si es relevante, adjuntá el contenido del botón **Ver JSON** del evento en Neurona o una captura de pantalla del aviso.
