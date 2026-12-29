"use strict";

const bcrypt = require("bcrypt");
const { sql, config, isSqlite, isPostgres } = require("../config/database");

async function asegurarEsquemaSqlite() {
    const pool = await sql.connect(config);
    const db = pool._db;

    db.exec(`
        CREATE TABLE IF NOT EXISTS Usuarios (
            IdUsuario INTEGER PRIMARY KEY AUTOINCREMENT,
            Nombre TEXT NOT NULL,
            Usuario TEXT NOT NULL UNIQUE,
            PasswordHash TEXT NOT NULL,
            Rol TEXT NOT NULL DEFAULT 'Vendedor',
            Activo INTEGER NOT NULL DEFAULT 1,
            FechaCreacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS Productos (
            CodigoProducto TEXT PRIMARY KEY,
            Nombre TEXT NOT NULL,
            Categoria TEXT NOT NULL,
            Precio REAL NOT NULL,
            Stock REAL NOT NULL DEFAULT 0,
            Costo REAL NOT NULL DEFAULT 0,
            CodigoBarras TEXT NULL,
            Descripcion TEXT NULL,
            Activo INTEGER NOT NULL DEFAULT 1,
            StockMinimo INTEGER NOT NULL DEFAULT 5
        );

        CREATE TABLE IF NOT EXISTS Clientes (
            IdCliente TEXT PRIMARY KEY,
            Nombre TEXT NOT NULL,
            Telefono TEXT NULL,
            Correo TEXT NULL,
            Direccion TEXT NULL,
            EsCliente INTEGER NOT NULL DEFAULT 1,
            EsProveedor INTEGER NOT NULL DEFAULT 0,
            EsEmpleado INTEGER NOT NULL DEFAULT 0,
            Latitud REAL NULL,
            Longitud REAL NULL,
            ZonaBarrio TEXT NULL,
            ReferenciaUbicacion TEXT NULL
        );

        CREATE TABLE IF NOT EXISTS Facturas (
            IdFactura INTEGER PRIMARY KEY AUTOINCREMENT,
            IdCliente TEXT NOT NULL,
            Fecha TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            Subtotal REAL NOT NULL DEFAULT 0,
            Descuento REAL NOT NULL DEFAULT 0,
            Impuesto REAL NOT NULL DEFAULT 0,
            Total REAL NOT NULL,
            Estado TEXT NOT NULL DEFAULT 'Registrada',
            IdUsuario INTEGER NULL,
            ClaveIdempotencia TEXT NULL,
            IdUsuarioAnulacion INTEGER NULL,
            FechaAnulacion TEXT NULL,
            MotivoAnulacion TEXT NULL
        );

        CREATE TABLE IF NOT EXISTS DetalleFactura (
            IdDetalle INTEGER PRIMARY KEY AUTOINCREMENT,
            IdFactura INTEGER NOT NULL,
            CodigoProducto TEXT NOT NULL,
            Cantidad REAL NOT NULL,
            PrecioUnitario REAL NOT NULL,
            DescuentoAplicado REAL NULL DEFAULT 0,
            Subtotal REAL GENERATED ALWAYS AS (ROUND(Cantidad * PrecioUnitario - COALESCE(DescuentoAplicado, 0), 2)) VIRTUAL
        );

        CREATE TABLE IF NOT EXISTS MovimientosInventario (
            IdMovimiento INTEGER PRIMARY KEY AUTOINCREMENT,
            CodigoProducto TEXT NOT NULL,
            TipoMovimiento TEXT NOT NULL,
            Cantidad REAL NOT NULL,
            StockAnterior REAL NOT NULL,
            StockNuevo REAL NOT NULL,
            Motivo TEXT NULL,
            Observaciones TEXT NULL,
            Fecha TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            IdUsuario INTEGER NULL,
            IdFactura INTEGER NULL
        );

        CREATE TABLE IF NOT EXISTS Pagos (
            IdPago INTEGER PRIMARY KEY AUTOINCREMENT,
            IdFactura INTEGER NOT NULL,
            Metodo TEXT NOT NULL,
            Monto REAL NOT NULL,
            MontoRecibido REAL NULL,
            Vuelto REAL NULL,
            Banco TEXT NULL,
            BancoDestino TEXT NULL,
            CuentaDestino TEXT NULL,
            Referencia TEXT NULL,
            Observaciones TEXT NULL,
            Estado TEXT NOT NULL DEFAULT 'Registrado',
            Fecha TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            IdUsuario INTEGER NULL
        );

        CREATE INDEX IF NOT EXISTS IX_Pagos_Factura ON Pagos (IdFactura);
        CREATE UNIQUE INDEX IF NOT EXISTS UX_Pagos_Referencia
            ON Pagos (Metodo, Banco, Referencia)
            WHERE Referencia IS NOT NULL AND Estado <> 'Anulado';
        CREATE UNIQUE INDEX IF NOT EXISTS UX_Facturas_Idempotencia
            ON Facturas (ClaveIdempotencia)
            WHERE ClaveIdempotencia IS NOT NULL;
        CREATE INDEX IF NOT EXISTS IX_Movimientos_Factura
            ON MovimientosInventario (IdFactura);

        CREATE TABLE IF NOT EXISTS TurnosCaja (
            IdTurno INTEGER PRIMARY KEY AUTOINCREMENT,
            IdUsuario INTEGER NOT NULL,
            NombreUsuario TEXT NULL,
            FechaApertura TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            MontoInicial REAL NOT NULL DEFAULT 0,
            FechaCierre TEXT NULL,
            MontoEsperado REAL NULL,
            MontoContado REAL NULL,
            Diferencia REAL NULL,
            Estado TEXT NOT NULL DEFAULT 'Abierto',
            ObservacionesApertura TEXT NULL,
            ObservacionesCierre TEXT NULL
        );

        CREATE TABLE IF NOT EXISTS MovimientosCaja (
            IdMovimientoCaja INTEGER PRIMARY KEY AUTOINCREMENT,
            IdTurno INTEGER NOT NULL,
            Tipo TEXT NOT NULL,
            Concepto TEXT NOT NULL,
            Monto REAL NOT NULL,
            Metodo TEXT NOT NULL DEFAULT 'Efectivo',
            IdFactura INTEGER NULL,
            IdUsuario INTEGER NULL,
            Fecha TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            Observaciones TEXT NULL
        );

        CREATE TABLE IF NOT EXISTS ZonasDelivery (
            IdZona INTEGER PRIMARY KEY AUTOINCREMENT,
            Nombre TEXT NOT NULL UNIQUE,
            Tarifa REAL NOT NULL DEFAULT 0,
            TiempoEstimado TEXT NULL,
            Activa INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS Envios (
            IdEnvio INTEGER PRIMARY KEY AUTOINCREMENT,
            IdFactura INTEGER NOT NULL,
            IdCliente TEXT NOT NULL,
            IdZona INTEGER NULL,
            ZonaNombre TEXT NULL,
            CostoEnvio REAL NOT NULL DEFAULT 0,
            DireccionEntrega TEXT NULL,
            ReferenciaEntrega TEXT NULL,
            Latitud REAL NULL,
            Longitud REAL NULL,
            IdRepartidor TEXT NULL,
            Estado TEXT NOT NULL DEFAULT 'Pendiente',
            PagoContraEntrega INTEGER NOT NULL DEFAULT 0,
            MontoCobrar REAL NOT NULL DEFAULT 0,
            Cobrado INTEGER NOT NULL DEFAULT 0,
            Observaciones TEXT NULL,
            FechaCreacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            FechaActualizacion TEXT NULL
        );

        CREATE INDEX IF NOT EXISTS IX_MovimientosCaja_Turno
            ON MovimientosCaja (IdTurno);
        CREATE INDEX IF NOT EXISTS IX_Envios_Factura
            ON Envios (IdFactura);

        CREATE TABLE IF NOT EXISTS Compras (
            IdCompra INTEGER PRIMARY KEY AUTOINCREMENT,
            IdProveedor TEXT NOT NULL,
            NumeroDocumento TEXT NULL,
            Fecha TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            Total REAL NOT NULL DEFAULT 0,
            Estado TEXT NOT NULL DEFAULT 'Registrada',
            Observaciones TEXT NULL,
            IdUsuario INTEGER NULL
        );

        CREATE TABLE IF NOT EXISTS DetalleCompra (
            IdDetalleCompra INTEGER PRIMARY KEY AUTOINCREMENT,
            IdCompra INTEGER NOT NULL,
            CodigoProducto TEXT NOT NULL,
            Cantidad REAL NOT NULL,
            CostoUnitario REAL NOT NULL,
            Subtotal REAL NOT NULL
        );

        CREATE TABLE IF NOT EXISTS CategoriasGasto (
            IdCategoriaGasto INTEGER PRIMARY KEY AUTOINCREMENT,
            Nombre TEXT NOT NULL UNIQUE,
            Activa INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS Gastos (
            IdGasto INTEGER PRIMARY KEY AUTOINCREMENT,
            IdCategoriaGasto INTEGER NULL,
            CategoriaNombre TEXT NOT NULL,
            Concepto TEXT NOT NULL,
            Monto REAL NOT NULL,
            Metodo TEXT NOT NULL DEFAULT 'Efectivo',
            DesdeCaja INTEGER NOT NULL DEFAULT 0,
            IdEmpleado TEXT NULL,
            Fecha TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            Observaciones TEXT NULL,
            IdUsuario INTEGER NULL
        );

        CREATE TABLE IF NOT EXISTS Abonos (
            IdAbono INTEGER PRIMARY KEY AUTOINCREMENT,
            IdFactura INTEGER NOT NULL,
            IdCliente TEXT NOT NULL,
            Monto REAL NOT NULL,
            Metodo TEXT NOT NULL DEFAULT 'Efectivo',
            Referencia TEXT NULL,
            Observaciones TEXT NULL,
            Fecha TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            IdUsuario INTEGER NULL
        );

        CREATE INDEX IF NOT EXISTS IX_Abonos_Factura ON Abonos (IdFactura);

        CREATE TABLE IF NOT EXISTS ProductoVariantes (
            IdVariante INTEGER PRIMARY KEY AUTOINCREMENT,
            CodigoProducto TEXT NOT NULL,
            Talla TEXT NULL,
            Color TEXT NULL,
            SKU TEXT NULL,
            Stock REAL NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS LotesVencimiento (
            IdLote INTEGER PRIMARY KEY AUTOINCREMENT,
            CodigoProducto TEXT NOT NULL,
            NumeroLote TEXT NOT NULL,
            FechaVencimiento TEXT NOT NULL,
            Cantidad REAL NOT NULL DEFAULT 0,
            Activo INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS Devoluciones (
            IdDevolucion INTEGER PRIMARY KEY AUTOINCREMENT,
            IdFactura INTEGER NOT NULL,
            Motivo TEXT NOT NULL,
            MontoDevuelto REAL NOT NULL DEFAULT 0,
            Fecha TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            IdUsuario INTEGER NULL
        );

        CREATE TABLE IF NOT EXISTS DetalleDevolucion (
            IdDetalleDevolucion INTEGER PRIMARY KEY AUTOINCREMENT,
            IdDevolucion INTEGER NOT NULL,
            CodigoProducto TEXT NOT NULL,
            Cantidad REAL NOT NULL,
            PrecioUnitario REAL NOT NULL,
            Subtotal REAL NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ConfiguracionNegocio (
            IdConfig INTEGER PRIMARY KEY CHECK (IdConfig = 1),
            NombreNegocio TEXT NOT NULL DEFAULT 'Nicaragua Souvenir (SOUVANIC)',
            RUC TEXT NULL,
            Telefono TEXT NULL,
            Direccion TEXT NULL,
            MensajeVoucher TEXT NULL DEFAULT '¡Gracias por su compra!'
        );

        INSERT OR IGNORE INTO ConfiguracionNegocio (IdConfig, NombreNegocio, Telefono, Direccion, MensajeVoucher)
        VALUES (1, 'Nicaragua Souvenir (SOUVANIC)', '2222-0000', 'Managua, Nicaragua', '¡Gracias por su compra!');

        CREATE TABLE IF NOT EXISTS Sucursales (
            IdSucursal INTEGER PRIMARY KEY AUTOINCREMENT,
            Nombre TEXT NOT NULL UNIQUE,
            Ubicacion TEXT NULL,
            Activa INTEGER NOT NULL DEFAULT 1,
            FechaCreacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        INSERT OR IGNORE INTO Sucursales (Nombre, Ubicacion, Activa) VALUES ('Bellarte', NULL, 1);
        INSERT OR IGNORE INTO Sucursales (Nombre, Ubicacion, Activa) VALUES ('Anche', NULL, 1);
        INSERT OR IGNORE INTO Sucursales (Nombre, Ubicacion, Activa) VALUES ('Acuarela', 'Estelí', 1);
        INSERT OR IGNORE INTO Sucursales (Nombre, Ubicacion, Activa) VALUES ('Shoppin place', NULL, 1);

        CREATE TABLE IF NOT EXISTS InventarioSucursal (
            IdInventarioSucursal INTEGER PRIMARY KEY AUTOINCREMENT,
            CodigoProducto TEXT NOT NULL,
            IdSucursal INTEGER NOT NULL,
            Stock REAL NOT NULL DEFAULT 0,
            StockMinimo INTEGER NULL,
            FechaActualizacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            UNIQUE(CodigoProducto, IdSucursal)
        );

        CREATE TABLE IF NOT EXISTS InventarioVarianteSucursal (
            IdInventarioVariante INTEGER PRIMARY KEY AUTOINCREMENT,
            CodigoProducto TEXT NOT NULL,
            IdVariante INTEGER NOT NULL,
            IdSucursal INTEGER NOT NULL,
            Stock REAL NOT NULL DEFAULT 0,
            UNIQUE(IdVariante, IdSucursal)
        );

        CREATE TABLE IF NOT EXISTS RecepcionesMercancia (
            IdRecepcion INTEGER PRIMARY KEY AUTOINCREMENT,
            Modalidad TEXT NOT NULL DEFAULT 'Encargada',
            IdProveedor TEXT NOT NULL,
            IdCompra INTEGER NULL,
            NumeroDocumento TEXT NULL,
            IdSucursalDestino INTEGER NULL,
            IdUsuarioRecibe INTEGER NULL,
            NombreRecibe TEXT NULL,
            Estado TEXT NOT NULL DEFAULT 'PendienteDistribucion',
            Total REAL NOT NULL DEFAULT 0,
            Observaciones TEXT NULL,
            FechaRecepcion TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );

        CREATE TABLE IF NOT EXISTS DetalleRecepcion (
            IdDetalleRecepcion INTEGER PRIMARY KEY AUTOINCREMENT,
            IdRecepcion INTEGER NOT NULL,
            CodigoProducto TEXT NOT NULL,
            CantidadRecibida REAL NOT NULL,
            CantidadDistribuida REAL NOT NULL DEFAULT 0,
            CostoUnitario REAL NOT NULL DEFAULT 0,
            Subtotal REAL NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS DistribucionRecepcion (
            IdDistribucion INTEGER PRIMARY KEY AUTOINCREMENT,
            IdRecepcion INTEGER NOT NULL,
            IdDetalleRecepcion INTEGER NOT NULL,
            CodigoProducto TEXT NOT NULL,
            IdSucursal INTEGER NOT NULL,
            Cantidad REAL NOT NULL,
            IdUsuarioEntrega INTEGER NULL,
            IdUsuarioConfirma INTEGER NULL,
            Estado TEXT NOT NULL DEFAULT 'Confirmada',
            FechaEntrega TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            FechaConfirmacion TEXT NULL
        );

        CREATE TABLE IF NOT EXISTS Traslados (
            IdTraslado INTEGER PRIMARY KEY AUTOINCREMENT,
            IdSucursalOrigen INTEGER NOT NULL,
            IdSucursalDestino INTEGER NOT NULL,
            Estado TEXT NOT NULL DEFAULT 'Borrador',
            IdUsuarioCrea INTEGER NULL,
            IdUsuarioAutoriza INTEGER NULL,
            IdUsuarioDespacha INTEGER NULL,
            IdUsuarioRecibe INTEGER NULL,
            Observaciones TEXT NULL,
            ObservacionesRecepcion TEXT NULL,
            FechaCreacion TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            FechaDespacho TEXT NULL,
            FechaRecepcion TEXT NULL
        );

        CREATE TABLE IF NOT EXISTS DetalleTraslado (
            IdDetalleTraslado INTEGER PRIMARY KEY AUTOINCREMENT,
            IdTraslado INTEGER NOT NULL,
            CodigoProducto TEXT NOT NULL,
            CantidadSolicitada REAL NOT NULL,
            CantidadDespachada REAL NOT NULL DEFAULT 0,
            CantidadRecibida REAL NOT NULL DEFAULT 0,
            Diferencia REAL NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS CargasInicialesInventario (
            IdCargaInicial INTEGER PRIMARY KEY AUTOINCREMENT,
            IdSucursal INTEGER NOT NULL,
            CodigoProducto TEXT NOT NULL,
            IdVariante INTEGER NULL,
            VarianteClave INTEGER NOT NULL DEFAULT 0,
            Cantidad REAL NOT NULL,
            IdUsuario INTEGER NULL,
            Observaciones TEXT NULL,
            Fecha TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
            UNIQUE(IdSucursal, CodigoProducto, VarianteClave)
        );
    `);

    // Columnas IdSucursal aditivas (históricos permanecen en NULL = pendiente de asignación)
    const tablasConSucursal = [
        "Usuarios", "Facturas", "MovimientosInventario", "TurnosCaja",
        "MovimientosCaja", "Compras", "Gastos", "Abonos",
        "Devoluciones", "Envios", "LotesVencimiento"
    ];
    for (const tabla of tablasConSucursal) {
        const cols = db.prepare(`PRAGMA table_info(${tabla})`).all().map(c => c.name);
        if (!cols.includes("IdSucursal")) {
            db.exec(`ALTER TABLE ${tabla} ADD COLUMN IdSucursal INTEGER NULL;`);
        }
    }

    db.exec(`
        UPDATE Usuarios
        SET Rol = 'Duena', IdSucursal = NULL
        WHERE LOWER(Usuario) = 'cmairena' AND (Rol <> 'Duena' OR IdSucursal IS NOT NULL);
    `);

    const colsClientes = db.prepare("PRAGMA table_info(Clientes)").all().map(c => c.name);
    if (!colsClientes.includes("EsCliente")) {
        db.exec("ALTER TABLE Clientes ADD COLUMN EsCliente INTEGER NOT NULL DEFAULT 1;");
    }
    if (!colsClientes.includes("EsProveedor")) {
        db.exec("ALTER TABLE Clientes ADD COLUMN EsProveedor INTEGER NOT NULL DEFAULT 0;");
    }
    if (!colsClientes.includes("EsEmpleado")) {
        db.exec("ALTER TABLE Clientes ADD COLUMN EsEmpleado INTEGER NOT NULL DEFAULT 0;");
    }
    if (!colsClientes.includes("Latitud")) {
        db.exec("ALTER TABLE Clientes ADD COLUMN Latitud REAL NULL;");
    }
    if (!colsClientes.includes("Longitud")) {
        db.exec("ALTER TABLE Clientes ADD COLUMN Longitud REAL NULL;");
    }
    if (!colsClientes.includes("ZonaBarrio")) {
        db.exec("ALTER TABLE Clientes ADD COLUMN ZonaBarrio TEXT NULL;");
    }
    if (!colsClientes.includes("ReferenciaUbicacion")) {
        db.exec("ALTER TABLE Clientes ADD COLUMN ReferenciaUbicacion TEXT NULL;");
    }

    const colsProductos = db.prepare("PRAGMA table_info(Productos)").all().map(c => c.name);
    if (!colsProductos.includes("CodigoBarras")) {
        db.exec("ALTER TABLE Productos ADD COLUMN CodigoBarras TEXT NULL;");
    }
    if (!colsProductos.includes("Costo")) {
        db.exec("ALTER TABLE Productos ADD COLUMN Costo REAL NOT NULL DEFAULT 0;");
    }

    const colsDetalleFac = db.prepare("PRAGMA table_info(DetalleFactura)").all().map(c => c.name);
    if (!colsDetalleFac.includes("IdVariante")) {
        db.exec("ALTER TABLE DetalleFactura ADD COLUMN IdVariante INTEGER NULL;");
    }
    if (!colsDetalleFac.includes("CostoUnitario")) {
        db.exec("ALTER TABLE DetalleFactura ADD COLUMN CostoUnitario REAL NULL;");
    }

    const colsDetalleDev = db.prepare("PRAGMA table_info(DetalleDevolucion)").all().map(c => c.name);
    if (!colsDetalleDev.includes("IdVariante")) {
        db.exec("ALTER TABLE DetalleDevolucion ADD COLUMN IdVariante INTEGER NULL;");
    }

    const colsMovInv = db.prepare("PRAGMA table_info(MovimientosInventario)").all().map(c => c.name);
    if (!colsMovInv.includes("IdVariante")) {
        db.exec("ALTER TABLE MovimientosInventario ADD COLUMN IdVariante INTEGER NULL;");
    }

    const colsSucursales = db.prepare("PRAGMA table_info(Sucursales)").all().map(c => c.name);
    if (!colsSucursales.includes("Telefono")) {
        db.exec("ALTER TABLE Sucursales ADD COLUMN Telefono TEXT NULL;");
    }
    if (!colsSucursales.includes("Horario")) {
        db.exec("ALTER TABLE Sucursales ADD COLUMN Horario TEXT NULL;");
    }
    if (!colsSucursales.includes("Notas")) {
        db.exec("ALTER TABLE Sucursales ADD COLUMN Notas TEXT NULL;");
    }

    db.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS UX_Productos_CodigoBarras
            ON Productos (CodigoBarras)
            WHERE CodigoBarras IS NOT NULL AND TRIM(CodigoBarras) <> '';
    `);

    const conteo = await pool.request().query("SELECT COUNT(*) AS Total FROM Usuarios");
    if (Number(conteo.recordset[0]?.Total || 0) === 0) {
        const passwordInicial = process.env.ADMIN_PASSWORD || "admin123456";
        const hash = await bcrypt.hash(passwordInicial, 10);
        await pool.request()
            .input("nombre", sql.NVarChar(100), "Administrador SOUVANIC")
            .input("usuario", sql.NVarChar(50), "admin")
            .input("passwordHash", sql.NVarChar(255), hash)
            .query(`
                INSERT INTO Usuarios (Nombre, Usuario, PasswordHash, Rol, Activo)
                VALUES (@nombre, @usuario, @passwordHash, 'Administrador', 1)
            `);

        console.log("[SQLite] Usuario inicial creado -> usuario: admin");
    }

    console.log(`Esquema SQLite verificado correctamente (${config.dbPath}).`);
}

/**
 * Verifica y aplica migraciones aditivas (no destructivas) sobre SQLite o SQL Server.
 */
async function asegurarEsquemaIntegral() {
    try {
        if (isSqlite) {
            await asegurarEsquemaSqlite();
            return;
        }
        if (isPostgres) {
            const pool = await sql.connect(config);
            await pool.request().query("SELECT 1 AS Ok");
            return;
        }

        const pool = await sql.connect(config);

        await pool.request().query(`
            IF COL_LENGTH('dbo.Productos', 'Descripcion') IS NULL
                ALTER TABLE dbo.Productos ADD Descripcion NVARCHAR(255) NULL;

            IF COL_LENGTH('dbo.Productos', 'Activo') IS NULL
                ALTER TABLE dbo.Productos ADD Activo BIT NOT NULL
                    CONSTRAINT DF_Productos_Activo DEFAULT (1);

            IF COL_LENGTH('dbo.Productos', 'StockMinimo') IS NULL
                ALTER TABLE dbo.Productos ADD StockMinimo INT NOT NULL
                    CONSTRAINT DF_Productos_StockMinimo DEFAULT (5);

            IF COL_LENGTH('dbo.DetalleFactura', 'DescuentoAplicado') IS NULL
                ALTER TABLE dbo.DetalleFactura
                    ADD DescuentoAplicado DECIMAL(12, 2) NULL;

            IF COL_LENGTH('dbo.Facturas', 'Subtotal') IS NULL
                ALTER TABLE dbo.Facturas ADD Subtotal DECIMAL(12, 2) NULL;

            IF COL_LENGTH('dbo.Facturas', 'Descuento') IS NULL
                ALTER TABLE dbo.Facturas ADD Descuento DECIMAL(12, 2) NOT NULL
                    CONSTRAINT DF_Facturas_Descuento DEFAULT (0);

            IF COL_LENGTH('dbo.Facturas', 'Impuesto') IS NULL
                ALTER TABLE dbo.Facturas ADD Impuesto DECIMAL(12, 2) NOT NULL
                    CONSTRAINT DF_Facturas_Impuesto DEFAULT (0);

            IF COL_LENGTH('dbo.Facturas', 'Estado') IS NULL
                ALTER TABLE dbo.Facturas ADD Estado VARCHAR(16) NOT NULL
                    CONSTRAINT DF_Facturas_Estado DEFAULT ('Registrada');

            IF COL_LENGTH('dbo.Facturas', 'ClaveIdempotencia') IS NULL
                ALTER TABLE dbo.Facturas ADD ClaveIdempotencia VARCHAR(64) NULL;

            IF COL_LENGTH('dbo.Facturas', 'IdUsuarioAnulacion') IS NULL
                ALTER TABLE dbo.Facturas ADD IdUsuarioAnulacion INT NULL;

            IF COL_LENGTH('dbo.Facturas', 'FechaAnulacion') IS NULL
                ALTER TABLE dbo.Facturas ADD FechaAnulacion DATETIME2 NULL;

            IF COL_LENGTH('dbo.Facturas', 'MotivoAnulacion') IS NULL
                ALTER TABLE dbo.Facturas ADD MotivoAnulacion NVARCHAR(255) NULL;

            IF COL_LENGTH('dbo.MovimientosInventario', 'Observaciones') IS NULL
                ALTER TABLE dbo.MovimientosInventario
                    ADD Observaciones NVARCHAR(255) NULL;

            IF COL_LENGTH('dbo.MovimientosInventario', 'IdUsuario') IS NULL
                ALTER TABLE dbo.MovimientosInventario ADD IdUsuario INT NULL;

            IF COL_LENGTH('dbo.MovimientosInventario', 'IdFactura') IS NULL
                ALTER TABLE dbo.MovimientosInventario ADD IdFactura INT NULL;

            IF COL_LENGTH('dbo.MovimientosInventario', 'TipoMovimiento') = 10
                ALTER TABLE dbo.MovimientosInventario
                    ALTER COLUMN TipoMovimiento VARCHAR(20) NOT NULL;

            IF COL_LENGTH('dbo.Clientes', 'EsCliente') IS NULL
                ALTER TABLE dbo.Clientes ADD EsCliente BIT NOT NULL
                    CONSTRAINT DF_Clientes_EsCliente DEFAULT (1);

            IF COL_LENGTH('dbo.Clientes', 'EsProveedor') IS NULL
                ALTER TABLE dbo.Clientes ADD EsProveedor BIT NOT NULL
                    CONSTRAINT DF_Clientes_EsProveedor DEFAULT (0);

            IF COL_LENGTH('dbo.Clientes', 'EsEmpleado') IS NULL
                ALTER TABLE dbo.Clientes ADD EsEmpleado BIT NOT NULL
                    CONSTRAINT DF_Clientes_EsEmpleado DEFAULT (0);

            IF COL_LENGTH('dbo.Clientes', 'Latitud') IS NULL
                ALTER TABLE dbo.Clientes ADD Latitud DECIMAL(9, 6) NULL;

            IF COL_LENGTH('dbo.Clientes', 'Longitud') IS NULL
                ALTER TABLE dbo.Clientes ADD Longitud DECIMAL(9, 6) NULL;

            IF COL_LENGTH('dbo.Clientes', 'ZonaBarrio') IS NULL
                ALTER TABLE dbo.Clientes ADD ZonaBarrio NVARCHAR(100) NULL;

            IF COL_LENGTH('dbo.Clientes', 'ReferenciaUbicacion') IS NULL
                ALTER TABLE dbo.Clientes ADD ReferenciaUbicacion NVARCHAR(255) NULL;

            IF COL_LENGTH('dbo.Productos', 'CodigoBarras') IS NULL
                ALTER TABLE dbo.Productos ADD CodigoBarras VARCHAR(60) NULL;

            IF COL_LENGTH('dbo.Productos', 'Costo') IS NULL
                ALTER TABLE dbo.Productos ADD Costo DECIMAL(12, 2) NOT NULL
                    CONSTRAINT DF_Productos_Costo DEFAULT (0);

            IF COL_LENGTH('dbo.Productos', 'Stock') = 10
                ALTER TABLE dbo.Productos
                    ALTER COLUMN Stock DECIMAL(12, 3) NOT NULL;

            IF COL_LENGTH('dbo.DetalleFactura', 'Cantidad') = 10
                ALTER TABLE dbo.DetalleFactura
                    ALTER COLUMN Cantidad DECIMAL(12, 3) NOT NULL;

            IF COL_LENGTH('dbo.MovimientosInventario', 'Cantidad') = 10
                ALTER TABLE dbo.MovimientosInventario
                    ALTER COLUMN Cantidad DECIMAL(12, 3) NOT NULL;

            IF COL_LENGTH('dbo.MovimientosInventario', 'StockAnterior') = 10
                ALTER TABLE dbo.MovimientosInventario
                    ALTER COLUMN StockAnterior DECIMAL(12, 3) NOT NULL;

            IF COL_LENGTH('dbo.MovimientosInventario', 'StockNuevo') = 10
                ALTER TABLE dbo.MovimientosInventario
                    ALTER COLUMN StockNuevo DECIMAL(12, 3) NOT NULL;
        `);

        await pool.request().query(`
            IF OBJECT_ID('dbo.Pagos', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.Pagos (
                    IdPago INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_Pagos PRIMARY KEY,
                    IdFactura INT NOT NULL,
                    Metodo VARCHAR(20) NOT NULL,
                    Monto DECIMAL(12, 2) NOT NULL,
                    MontoRecibido DECIMAL(12, 2) NULL,
                    Vuelto DECIMAL(12, 2) NULL,
                    Banco VARCHAR(40) NULL,
                    BancoDestino VARCHAR(60) NULL,
                    CuentaDestino VARCHAR(60) NULL,
                    Referencia VARCHAR(60) NULL,
                    Observaciones NVARCHAR(255) NULL,
                    Estado VARCHAR(20) NOT NULL
                        CONSTRAINT DF_Pagos_Estado DEFAULT ('Registrado'),
                    Fecha DATETIME2 NOT NULL
                        CONSTRAINT DF_Pagos_Fecha DEFAULT (SYSDATETIME()),
                    IdUsuario INT NULL
                );
            END
        `);

        await pool.request().query(`
            IF NOT EXISTS (
                SELECT 1 FROM sys.indexes
                WHERE name = 'IX_Pagos_Factura'
                  AND object_id = OBJECT_ID('dbo.Pagos')
            )
                CREATE INDEX IX_Pagos_Factura ON dbo.Pagos (IdFactura);

            IF NOT EXISTS (
                SELECT 1 FROM sys.indexes
                WHERE name = 'UX_Pagos_Referencia'
                  AND object_id = OBJECT_ID('dbo.Pagos')
            )
                CREATE UNIQUE INDEX UX_Pagos_Referencia
                    ON dbo.Pagos (Metodo, Banco, Referencia)
                    WHERE Referencia IS NOT NULL AND Estado <> 'Anulado';

            IF NOT EXISTS (
                SELECT 1 FROM sys.indexes
                WHERE name = 'UX_Facturas_Idempotencia'
                  AND object_id = OBJECT_ID('dbo.Facturas')
            )
                CREATE UNIQUE INDEX UX_Facturas_Idempotencia
                    ON dbo.Facturas (ClaveIdempotencia)
                    WHERE ClaveIdempotencia IS NOT NULL;

            IF NOT EXISTS (
                SELECT 1 FROM sys.indexes
                WHERE name = 'IX_Movimientos_Factura'
                  AND object_id = OBJECT_ID('dbo.MovimientosInventario')
            )
                CREATE INDEX IX_Movimientos_Factura
                    ON dbo.MovimientosInventario (IdFactura);

            IF NOT EXISTS (
                SELECT 1 FROM sys.indexes
                WHERE name = 'UX_Productos_CodigoBarras'
                  AND object_id = OBJECT_ID('dbo.Productos')
            )
                CREATE UNIQUE INDEX UX_Productos_CodigoBarras
                    ON dbo.Productos (CodigoBarras)
                    WHERE CodigoBarras IS NOT NULL AND LTRIM(RTRIM(CodigoBarras)) <> '';

            IF OBJECT_ID('dbo.TurnosCaja', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.TurnosCaja (
                    IdTurno INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_TurnosCaja PRIMARY KEY,
                    IdUsuario INT NOT NULL,
                    NombreUsuario NVARCHAR(100) NULL,
                    FechaApertura DATETIME2 NOT NULL
                        CONSTRAINT DF_TurnosCaja_FechaApertura DEFAULT (SYSDATETIME()),
                    MontoInicial DECIMAL(12, 2) NOT NULL
                        CONSTRAINT DF_TurnosCaja_MontoInicial DEFAULT (0),
                    FechaCierre DATETIME2 NULL,
                    MontoEsperado DECIMAL(12, 2) NULL,
                    MontoContado DECIMAL(12, 2) NULL,
                    Diferencia DECIMAL(12, 2) NULL,
                    Estado VARCHAR(20) NOT NULL
                        CONSTRAINT DF_TurnosCaja_Estado DEFAULT ('Abierto'),
                    ObservacionesApertura NVARCHAR(255) NULL,
                    ObservacionesCierre NVARCHAR(255) NULL
                );
            END

            IF OBJECT_ID('dbo.MovimientosCaja', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.MovimientosCaja (
                    IdMovimientoCaja INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_MovimientosCaja PRIMARY KEY,
                    IdTurno INT NOT NULL,
                    Tipo VARCHAR(20) NOT NULL,
                    Concepto NVARCHAR(150) NOT NULL,
                    Monto DECIMAL(12, 2) NOT NULL,
                    Metodo VARCHAR(20) NOT NULL
                        CONSTRAINT DF_MovimientosCaja_Metodo DEFAULT ('Efectivo'),
                    IdFactura INT NULL,
                    IdUsuario INT NULL,
                    Fecha DATETIME2 NOT NULL
                        CONSTRAINT DF_MovimientosCaja_Fecha DEFAULT (SYSDATETIME()),
                    Observaciones NVARCHAR(255) NULL
                );
            END

            IF OBJECT_ID('dbo.ZonasDelivery', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.ZonasDelivery (
                    IdZona INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_ZonasDelivery PRIMARY KEY,
                    Nombre NVARCHAR(100) NOT NULL UNIQUE,
                    Tarifa DECIMAL(12, 2) NOT NULL
                        CONSTRAINT DF_ZonasDelivery_Tarifa DEFAULT (0),
                    TiempoEstimado NVARCHAR(50) NULL,
                    Activa BIT NOT NULL
                        CONSTRAINT DF_ZonasDelivery_Activa DEFAULT (1)
                );
            END

            IF OBJECT_ID('dbo.Envios', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.Envios (
                    IdEnvio INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_Envios PRIMARY KEY,
                    IdFactura INT NOT NULL,
                    IdCliente VARCHAR(29) NOT NULL,
                    IdZona INT NULL,
                    ZonaNombre NVARCHAR(100) NULL,
                    CostoEnvio DECIMAL(12, 2) NOT NULL
                        CONSTRAINT DF_Envios_CostoEnvio DEFAULT (0),
                    DireccionEntrega NVARCHAR(255) NULL,
                    ReferenciaEntrega NVARCHAR(255) NULL,
                    Latitud DECIMAL(9, 6) NULL,
                    Longitud DECIMAL(9, 6) NULL,
                    IdRepartidor VARCHAR(29) NULL,
                    Estado VARCHAR(20) NOT NULL
                        CONSTRAINT DF_Envios_Estado DEFAULT ('Pendiente'),
                    PagoContraEntrega BIT NOT NULL
                        CONSTRAINT DF_Envios_COD DEFAULT (0),
                    MontoCobrar DECIMAL(12, 2) NOT NULL
                        CONSTRAINT DF_Envios_MontoCobrar DEFAULT (0),
                    Cobrado BIT NOT NULL
                        CONSTRAINT DF_Envios_Cobrado DEFAULT (0),
                    Observaciones NVARCHAR(255) NULL,
                    FechaCreacion DATETIME2 NOT NULL
                        CONSTRAINT DF_Envios_FechaCreacion DEFAULT (SYSDATETIME()),
                    FechaActualizacion DATETIME2 NULL
                );
            END

            IF OBJECT_ID('dbo.Compras', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.Compras (
                    IdCompra INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_Compras PRIMARY KEY,
                    IdProveedor VARCHAR(29) NOT NULL,
                    NumeroDocumento NVARCHAR(60) NULL,
                    Fecha DATETIME2 NOT NULL
                        CONSTRAINT DF_Compras_Fecha DEFAULT (SYSDATETIME()),
                    Total DECIMAL(12, 2) NOT NULL
                        CONSTRAINT DF_Compras_Total DEFAULT (0),
                    Estado VARCHAR(20) NOT NULL
                        CONSTRAINT DF_Compras_Estado DEFAULT ('Registrada'),
                    Observaciones NVARCHAR(255) NULL,
                    IdUsuario INT NULL
                );
            END

            IF OBJECT_ID('dbo.DetalleCompra', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.DetalleCompra (
                    IdDetalleCompra INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_DetalleCompra PRIMARY KEY,
                    IdCompra INT NOT NULL,
                    CodigoProducto VARCHAR(20) NOT NULL,
                    Cantidad DECIMAL(12, 3) NOT NULL,
                    CostoUnitario DECIMAL(12, 2) NOT NULL,
                    Subtotal DECIMAL(12, 2) NOT NULL
                );
            END

            IF OBJECT_ID('dbo.CategoriasGasto', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.CategoriasGasto (
                    IdCategoriaGasto INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_CategoriasGasto PRIMARY KEY,
                    Nombre NVARCHAR(100) NOT NULL UNIQUE,
                    Activa BIT NOT NULL
                        CONSTRAINT DF_CategoriasGasto_Activa DEFAULT (1)
                );
            END

            IF OBJECT_ID('dbo.Gastos', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.Gastos (
                    IdGasto INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_Gastos PRIMARY KEY,
                    IdCategoriaGasto INT NULL,
                    CategoriaNombre NVARCHAR(100) NOT NULL,
                    Concepto NVARCHAR(150) NOT NULL,
                    Monto DECIMAL(12, 2) NOT NULL,
                    Metodo VARCHAR(20) NOT NULL
                        CONSTRAINT DF_Gastos_Metodo DEFAULT ('Efectivo'),
                    DesdeCaja BIT NOT NULL
                        CONSTRAINT DF_Gastos_DesdeCaja DEFAULT (0),
                    IdEmpleado VARCHAR(29) NULL,
                    Fecha DATETIME2 NOT NULL
                        CONSTRAINT DF_Gastos_Fecha DEFAULT (SYSDATETIME()),
                    Observaciones NVARCHAR(255) NULL,
                    IdUsuario INT NULL
                );
            END

            IF OBJECT_ID('dbo.Abonos', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.Abonos (
                    IdAbono INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_Abonos PRIMARY KEY,
                    IdFactura INT NOT NULL,
                    IdCliente VARCHAR(29) NOT NULL,
                    Monto DECIMAL(12, 2) NOT NULL,
                    Metodo VARCHAR(20) NOT NULL
                        CONSTRAINT DF_Abonos_Metodo DEFAULT ('Efectivo'),
                    Referencia VARCHAR(60) NULL,
                    Observaciones NVARCHAR(255) NULL,
                    Fecha DATETIME2 NOT NULL
                        CONSTRAINT DF_Abonos_Fecha DEFAULT (SYSDATETIME()),
                    IdUsuario INT NULL
                );
            END

            IF OBJECT_ID('dbo.ProductoVariantes', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.ProductoVariantes (
                    IdVariante INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_ProductoVariantes PRIMARY KEY,
                    CodigoProducto VARCHAR(20) NOT NULL,
                    Talla NVARCHAR(30) NULL,
                    Color NVARCHAR(40) NULL,
                    SKU VARCHAR(60) NULL,
                    Stock DECIMAL(12, 3) NOT NULL
                        CONSTRAINT DF_ProductoVariantes_Stock DEFAULT (0)
                );
            END

            IF OBJECT_ID('dbo.LotesVencimiento', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.LotesVencimiento (
                    IdLote INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_LotesVencimiento PRIMARY KEY,
                    CodigoProducto VARCHAR(20) NOT NULL,
                    NumeroLote NVARCHAR(60) NOT NULL,
                    FechaVencimiento DATE NOT NULL,
                    Cantidad DECIMAL(12, 3) NOT NULL
                        CONSTRAINT DF_LotesVencimiento_Cantidad DEFAULT (0),
                    Activo BIT NOT NULL
                        CONSTRAINT DF_LotesVencimiento_Activo DEFAULT (1)
                );
            END

            IF OBJECT_ID('dbo.Devoluciones', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.Devoluciones (
                    IdDevolucion INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_Devoluciones PRIMARY KEY,
                    IdFactura INT NOT NULL,
                    Motivo NVARCHAR(255) NOT NULL,
                    MontoDevuelto DECIMAL(12, 2) NOT NULL
                        CONSTRAINT DF_Devoluciones_Monto DEFAULT (0),
                    Fecha DATETIME2 NOT NULL
                        CONSTRAINT DF_Devoluciones_Fecha DEFAULT (SYSDATETIME()),
                    IdUsuario INT NULL
                );
            END

            IF OBJECT_ID('dbo.DetalleDevolucion', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.DetalleDevolucion (
                    IdDetalleDevolucion INT IDENTITY(1, 1) NOT NULL
                        CONSTRAINT PK_DetalleDevolucion PRIMARY KEY,
                    IdDevolucion INT NOT NULL,
                    CodigoProducto VARCHAR(20) NOT NULL,
                    Cantidad DECIMAL(12, 3) NOT NULL,
                    PrecioUnitario DECIMAL(12, 2) NOT NULL,
                    Subtotal DECIMAL(12, 2) NOT NULL
                );
            END

            IF OBJECT_ID('dbo.ConfiguracionNegocio', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.ConfiguracionNegocio (
                    IdConfig INT NOT NULL
                        CONSTRAINT PK_ConfiguracionNegocio PRIMARY KEY,
                    NombreNegocio NVARCHAR(120) NOT NULL,
                    RUC VARCHAR(40) NULL,
                    Telefono VARCHAR(30) NULL,
                    Direccion NVARCHAR(255) NULL,
                    MensajeVoucher NVARCHAR(255) NULL
                );
                INSERT INTO dbo.ConfiguracionNegocio (IdConfig, NombreNegocio, Telefono, Direccion, MensajeVoucher)
                VALUES (1, 'Nicaragua Souvenir (SOUVANIC)', '2222-0000', 'Managua, Nicaragua', '¡Gracias por su compra!');
            END

            IF COL_LENGTH('dbo.DetalleFactura', 'IdVariante') IS NULL
                ALTER TABLE dbo.DetalleFactura ADD IdVariante INT NULL;

            IF COL_LENGTH('dbo.DetalleFactura', 'CostoUnitario') IS NULL
                ALTER TABLE dbo.DetalleFactura ADD CostoUnitario DECIMAL(12, 2) NULL;

            IF COL_LENGTH('dbo.DetalleDevolucion', 'IdVariante') IS NULL
                ALTER TABLE dbo.DetalleDevolucion ADD IdVariante INT NULL;

            IF COL_LENGTH('dbo.MovimientosInventario', 'IdVariante') IS NULL
                ALTER TABLE dbo.MovimientosInventario ADD IdVariante INT NULL;

            IF OBJECT_ID('dbo.Sucursales', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.Sucursales (
                    IdSucursal INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_Sucursales PRIMARY KEY,
                    Nombre NVARCHAR(80) NOT NULL CONSTRAINT UQ_Sucursales_Nombre UNIQUE,
                    Ubicacion NVARCHAR(150) NULL,
                    Telefono NVARCHAR(30) NULL,
                    Horario NVARCHAR(120) NULL,
                    Notas NVARCHAR(300) NULL,
                    Activa BIT NOT NULL CONSTRAINT DF_Sucursales_Activa DEFAULT (1),
                    FechaCreacion DATETIME2 NOT NULL CONSTRAINT DF_Sucursales_Fecha DEFAULT (SYSDATETIME())
                );
            END

            IF COL_LENGTH('dbo.Sucursales', 'Telefono') IS NULL
                ALTER TABLE dbo.Sucursales ADD Telefono NVARCHAR(30) NULL;
            IF COL_LENGTH('dbo.Sucursales', 'Horario') IS NULL
                ALTER TABLE dbo.Sucursales ADD Horario NVARCHAR(120) NULL;
            IF COL_LENGTH('dbo.Sucursales', 'Notas') IS NULL
                ALTER TABLE dbo.Sucursales ADD Notas NVARCHAR(300) NULL;

            IF NOT EXISTS (SELECT 1 FROM dbo.Sucursales WHERE Nombre = 'Bellarte')
                INSERT INTO dbo.Sucursales (Nombre, Ubicacion, Activa) VALUES ('Bellarte', NULL, 1);
            IF NOT EXISTS (SELECT 1 FROM dbo.Sucursales WHERE Nombre = 'Anche')
                INSERT INTO dbo.Sucursales (Nombre, Ubicacion, Activa) VALUES ('Anche', NULL, 1);
            IF NOT EXISTS (SELECT 1 FROM dbo.Sucursales WHERE Nombre = 'Acuarela')
                INSERT INTO dbo.Sucursales (Nombre, Ubicacion, Activa) VALUES ('Acuarela', N'Estelí', 1);
            IF NOT EXISTS (SELECT 1 FROM dbo.Sucursales WHERE Nombre = 'Shoppin place')
                INSERT INTO dbo.Sucursales (Nombre, Ubicacion, Activa) VALUES ('Shoppin place', NULL, 1);

            IF OBJECT_ID('dbo.InventarioSucursal', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.InventarioSucursal (
                    IdInventarioSucursal INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_InventarioSucursal PRIMARY KEY,
                    CodigoProducto VARCHAR(20) NOT NULL,
                    IdSucursal INT NOT NULL,
                    Stock DECIMAL(12, 3) NOT NULL CONSTRAINT DF_InvSuc_Stock DEFAULT (0),
                    StockMinimo INT NULL,
                    FechaActualizacion DATETIME2 NOT NULL CONSTRAINT DF_InvSuc_Fecha DEFAULT (SYSDATETIME()),
                    CONSTRAINT UQ_InvSuc_Prod_Suc UNIQUE (CodigoProducto, IdSucursal)
                );
            END

            IF OBJECT_ID('dbo.InventarioVarianteSucursal', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.InventarioVarianteSucursal (
                    IdInventarioVariante INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_InvVarSuc PRIMARY KEY,
                    CodigoProducto VARCHAR(20) NOT NULL,
                    IdVariante INT NOT NULL,
                    IdSucursal INT NOT NULL,
                    Stock DECIMAL(12, 3) NOT NULL CONSTRAINT DF_InvVarSuc_Stock DEFAULT (0),
                    CONSTRAINT UQ_InvVarSuc UNIQUE (IdVariante, IdSucursal)
                );
            END

            IF OBJECT_ID('dbo.RecepcionesMercancia', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.RecepcionesMercancia (
                    IdRecepcion INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_RecepcionesMercancia PRIMARY KEY,
                    Modalidad VARCHAR(20) NOT NULL CONSTRAINT DF_Rec_Mod DEFAULT ('Encargada'),
                    IdProveedor VARCHAR(20) NOT NULL,
                    IdCompra INT NULL,
                    NumeroDocumento VARCHAR(60) NULL,
                    IdSucursalDestino INT NULL,
                    IdUsuarioRecibe INT NULL,
                    NombreRecibe NVARCHAR(100) NULL,
                    Estado VARCHAR(30) NOT NULL CONSTRAINT DF_Rec_Est DEFAULT ('PendienteDistribucion'),
                    Total DECIMAL(12, 2) NOT NULL CONSTRAINT DF_Rec_Tot DEFAULT (0),
                    Observaciones NVARCHAR(255) NULL,
                    FechaRecepcion DATETIME2 NOT NULL CONSTRAINT DF_Rec_Fecha DEFAULT (SYSDATETIME())
                );
            END

            IF OBJECT_ID('dbo.DetalleRecepcion', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.DetalleRecepcion (
                    IdDetalleRecepcion INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_DetalleRecepcion PRIMARY KEY,
                    IdRecepcion INT NOT NULL,
                    CodigoProducto VARCHAR(20) NOT NULL,
                    CantidadRecibida DECIMAL(12, 3) NOT NULL,
                    CantidadDistribuida DECIMAL(12, 3) NOT NULL CONSTRAINT DF_DetRec_Dist DEFAULT (0),
                    CostoUnitario DECIMAL(12, 2) NOT NULL CONSTRAINT DF_DetRec_Costo DEFAULT (0),
                    Subtotal DECIMAL(12, 2) NOT NULL CONSTRAINT DF_DetRec_Sub DEFAULT (0)
                );
            END

            IF OBJECT_ID('dbo.DistribucionRecepcion', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.DistribucionRecepcion (
                    IdDistribucion INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_DistribucionRecepcion PRIMARY KEY,
                    IdRecepcion INT NOT NULL,
                    IdDetalleRecepcion INT NOT NULL,
                    CodigoProducto VARCHAR(20) NOT NULL,
                    IdSucursal INT NOT NULL,
                    Cantidad DECIMAL(12, 3) NOT NULL,
                    IdUsuarioEntrega INT NULL,
                    IdUsuarioConfirma INT NULL,
                    Estado VARCHAR(30) NOT NULL CONSTRAINT DF_DistRec_Est DEFAULT ('Confirmada'),
                    FechaEntrega DATETIME2 NOT NULL CONSTRAINT DF_DistRec_FechaE DEFAULT (SYSDATETIME()),
                    FechaConfirmacion DATETIME2 NULL
                );
            END

            IF OBJECT_ID('dbo.Traslados', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.Traslados (
                    IdTraslado INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_Traslados PRIMARY KEY,
                    IdSucursalOrigen INT NOT NULL,
                    IdSucursalDestino INT NOT NULL,
                    Estado VARCHAR(30) NOT NULL CONSTRAINT DF_Tras_Est DEFAULT ('Borrador'),
                    IdUsuarioCrea INT NULL,
                    IdUsuarioAutoriza INT NULL,
                    IdUsuarioDespacha INT NULL,
                    IdUsuarioRecibe INT NULL,
                    Observaciones NVARCHAR(255) NULL,
                    ObservacionesRecepcion NVARCHAR(255) NULL,
                    FechaCreacion DATETIME2 NOT NULL CONSTRAINT DF_Tras_FechaC DEFAULT (SYSDATETIME()),
                    FechaDespacho DATETIME2 NULL,
                    FechaRecepcion DATETIME2 NULL
                );
            END

            IF OBJECT_ID('dbo.DetalleTraslado', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.DetalleTraslado (
                    IdDetalleTraslado INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_DetalleTraslado PRIMARY KEY,
                    IdTraslado INT NOT NULL,
                    CodigoProducto VARCHAR(20) NOT NULL,
                    CantidadSolicitada DECIMAL(12, 3) NOT NULL,
                    CantidadDespachada DECIMAL(12, 3) NOT NULL CONSTRAINT DF_DetTras_Desp DEFAULT (0),
                    CantidadRecibida DECIMAL(12, 3) NOT NULL CONSTRAINT DF_DetTras_Rec DEFAULT (0),
                    Diferencia DECIMAL(12, 3) NOT NULL CONSTRAINT DF_DetTras_Dif DEFAULT (0)
                );
            END

            IF OBJECT_ID('dbo.CargasInicialesInventario', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.CargasInicialesInventario (
                    IdCargaInicial INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_CargasInicialesInv PRIMARY KEY,
                    IdSucursal INT NOT NULL,
                    CodigoProducto VARCHAR(20) NOT NULL,
                    IdVariante INT NULL,
                    VarianteClave INT NOT NULL CONSTRAINT DF_CargaIni_Var DEFAULT (0),
                    Cantidad DECIMAL(12, 3) NOT NULL,
                    IdUsuario INT NULL,
                    Observaciones NVARCHAR(255) NULL,
                    Fecha DATETIME2 NOT NULL CONSTRAINT DF_CargaIni_Fecha DEFAULT (SYSDATETIME()),
                    CONSTRAINT UQ_CargaInicial_Suc_Prod_Var UNIQUE (IdSucursal, CodigoProducto, VarianteClave)
                );
            END

            IF COL_LENGTH('dbo.Usuarios', 'IdSucursal') IS NULL ALTER TABLE dbo.Usuarios ADD IdSucursal INT NULL;
            IF COL_LENGTH('dbo.Facturas', 'IdSucursal') IS NULL ALTER TABLE dbo.Facturas ADD IdSucursal INT NULL;
            IF COL_LENGTH('dbo.MovimientosInventario', 'IdSucursal') IS NULL ALTER TABLE dbo.MovimientosInventario ADD IdSucursal INT NULL;
            IF COL_LENGTH('dbo.TurnosCaja', 'IdSucursal') IS NULL ALTER TABLE dbo.TurnosCaja ADD IdSucursal INT NULL;
            IF COL_LENGTH('dbo.MovimientosCaja', 'IdSucursal') IS NULL ALTER TABLE dbo.MovimientosCaja ADD IdSucursal INT NULL;
            IF COL_LENGTH('dbo.Compras', 'IdSucursal') IS NULL ALTER TABLE dbo.Compras ADD IdSucursal INT NULL;
            IF COL_LENGTH('dbo.Gastos', 'IdSucursal') IS NULL ALTER TABLE dbo.Gastos ADD IdSucursal INT NULL;
            IF COL_LENGTH('dbo.Abonos', 'IdSucursal') IS NULL ALTER TABLE dbo.Abonos ADD IdSucursal INT NULL;
            IF COL_LENGTH('dbo.Devoluciones', 'IdSucursal') IS NULL ALTER TABLE dbo.Devoluciones ADD IdSucursal INT NULL;
            IF COL_LENGTH('dbo.Envios', 'IdSucursal') IS NULL ALTER TABLE dbo.Envios ADD IdSucursal INT NULL;
            IF COL_LENGTH('dbo.LotesVencimiento', 'IdSucursal') IS NULL ALTER TABLE dbo.LotesVencimiento ADD IdSucursal INT NULL;
        `);

        await pool.request().query(`
            UPDATE dbo.Usuarios
            SET Rol = 'Duena', IdSucursal = NULL
            WHERE LOWER(Usuario) = 'cmairena' AND (Rol <> 'Duena' OR IdSucursal IS NOT NULL);
        `);

        await pool.request().query(`
            UPDATE dbo.Facturas
            SET Subtotal = Total
            WHERE Subtotal IS NULL;
        `);

        console.log("Esquema integral verificado correctamente.");
    } catch (error) {
        console.error("No se pudo verificar el esquema integral:", error.message);
    }
}

module.exports = {
    asegurarEsquemaIntegral
};
