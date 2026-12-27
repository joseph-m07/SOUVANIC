# SOUVANIC — Sistema de Facturación, Inventario y Socios (v1.0)

Sistema web integral para la gestión comercial de pulpería, tienda de ropa y delivery (**Nicaragua Souvenir**), con arquitectura modular, base de datos dual (**SQLite** / **SQL Server**) y bus central de eventos (**Neurona**).

---

## 1. Requisitos de Instalación

- **Sistema Operativo**: Windows 10 / 11 (o Linux/macOS para modo SQLite).
- **Node.js**: Versión **24.x** o superior (requerido por `node:sqlite` integrado).
- **Base de datos**:
  - **SQLite** (por defecto, cero instalación adicional).
  - **SQL Server** + ODBC Driver 18 (opcional, si `DB_CLIENT=sqlserver`).

---

## 2. Instalación de Dependencias

```bash
cd Backend
npm install
```

---

## 3. Configuración del Entorno

1. Copiá `Backend/.env.example` a `Backend/.env`.
2. Configurá las variables principales:
   - `NODE_ENV=production`
   - `PORT=3000`
   - `HOST=0.0.0.0` (permite acceso desde otras computadoras en la red local)
   - `CORS_ORIGIN=http://localhost:3000,http://IP_DEL_SERVIDOR:3000`
   - `DB_CLIENT=sqlite` (o `sqlserver`)
3. Rotá el secreto JWT antes de entregar a producción:

```bash
cd Backend
node src/scripts/rotar-secretos.js
```

---

## 4. Inicialización de la Base de Datos

Al iniciar el servidor por primera vez, `schema.service.js` crea y migra todas las tablas automáticamente. Para cargar datos iniciales (usuario administrador, consumidor final, categorías):

```bash
cd Backend
npm run seed
```

> **Importante**: Cambiá las contraseñas por defecto (`ADMIN_PASSWORD` / `VENDEDOR_PASSWORD`) desde el módulo **Configuración** antes de operar en tienda.

---

## 5. Inicio y Cierre del Sistema

- **Inicio rápido (Windows)**: Ejecutá doble clic en `iniciar-backend.bat` en la raíz del proyecto, o por consola:
  ```bash
  cd Backend
  npm start
  ```
- **Acceso**: Abrí `http://localhost:3000` en el navegador. Express sirve automáticamente el frontend y el API desde el mismo puerto.
- **Cierre**: Presioná `Ctrl + C` en la consola del servidor (o cerrá la ventana de `iniciar-backend.bat`). SQLite realiza el cierre ordenado de transacciones.

---

## 6. Configuración para Otras Computadoras de la Red Local (LAN)

1. En la computadora servidor, verificá la IP local que imprime la consola al arrancar (ej. `Acceso en red local (LAN): http://192.168.1.50:3000`).
2. Asegurate de permitir el puerto `3000` (TCP entrante) en el Firewall de Windows.
3. Agregá esa URL a `CORS_ORIGIN` en `Backend/.env` si accedés desde un origen distinto.
4. En las demás computadoras, tablets o teléfonos conectados al mismo Wi-Fi/LAN, abrí en el navegador:
   `http://192.168.1.50:3000`
   Tanto `login.js` como `auth.js` detectan automáticamente el host desde el que se cargó la página.

---

## 7. Gestión de Sucursales, Usuarios y Roles (Multisucursal)

### Sucursales Oficiales (Administrables en BD)
1. **Bellarte**
2. **Anche**
3. **Acuarela** (*Estelí*)
4. **Shoppin place**

Pueden agregarse nuevas sucursales desde **Configuración → Sucursales** sin modificar el código fuente.

### Roles y Permisos
- **Dueña (`Duena`)**: Acceso total a las 4 sucursales, selector de tienda, vista consolidada, ventas, compras, recepciones, distribución, traslados, reportes generales/por sucursal, usuarios, sucursales y respaldos.
- **Encargada (`Encargada`)**: Administración general equivalente sobre las 4 sucursales (ventas, compras, recepción y distribución de mercancía, traslados, inventarios, cajas, gastos y reportes).
- **Administrador de Tienda (`AdministradorTienda`)**: Bloqueado a su sucursal asignada (`IdSucursal`). Administra inventario, ventas, caja, gastos, recepciones directas, traslados y reportes **únicamente** de su tienda.
- **Cajero / Vendedor (`Vendedor`)**: Bloqueado a su sucursal asignada. Emite facturas POS, opera caja, cobranza, gastos y delivery de su tienda.

### Crear Usuarios y Asignar Sucursal
1. Ingresá como **Dueña** (o **Administrador** legado) → **Configuración → Usuarios → Nuevo usuario**.
2. Seleccioná el **Rol** (`Duena`, `Encargada`, `AdministradorTienda` o `Vendedor`).
3. Para `AdministradorTienda` y `Vendedor`, elegí obligatoriamente la **Sucursal asignada**.

### Migración Segura de Datos Históricos
- El sistema crea de forma idempotente las tablas `Sucursales`, `InventarioSucursal`, `InventarioVarianteSucursal`, `RecepcionesMercancia`, `DetalleRecepcion`, `DistribucionRecepcion`, `Traslados` y `DetalleTraslado`.
- Los registros históricos anteriores a multisucursal conservan `IdSucursal = NULL` (*Pendiente de asignación*) y nunca se mezclan en los reportes individuales de las tiendas.
- Para asignarlos cuando la Dueña lo decida, usar `POST /sucursales/historicos/asignar` (previo respaldo).

---

## 8. Procedimiento de Respaldo y Restauración

### Respaldo (SQLite)
1. Ingresá como **Administrador** → **Configuración** → **Descargar respaldo (.db)**.
2. El backend ejecuta automáticamente `PRAGMA wal_checkpoint(TRUNCATE)` para consolidar todas las transacciones pendientes del archivo `-wal` dentro de `souvanic.db` antes de descargarlo.
3. Guardá el archivo `souvanic-respaldo-YYYY-MM-DD.db` en una memoria USB o nube externa al finalizar cada día.

### Restauración (SQLite)
1. Detené el servidor (`Ctrl + C`).
2. Hacé una copia de seguridad de la carpeta `Backend/data/`.
3. Reemplazá `Backend/data/souvanic.db` por el archivo de respaldo y eliminá los archivos temporales `souvanic.db-wal` y `souvanic.db-shm` si existen.
4. Iniciá nuevamente el servidor con `iniciar-backend.bat`.
