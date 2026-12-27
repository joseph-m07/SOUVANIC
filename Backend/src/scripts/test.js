"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { redondearMoneda, validarPagoManual } = require("../services/pagos.service");
const { neurona } = require("../core/neurona");
const { verificarRol } = require("../middlewares/auth.middleware");
const { responderErrorInterno } = require("../utils/http-error");

test("pagos.service: redondearMoneda redondea a 2 decimales con precisión", () => {
    assert.equal(redondearMoneda(10.005), 10.01);
    assert.equal(redondearMoneda(123.454), 123.45);
});

test("pagos.service: validarPagoManual calcula vuelto en Efectivo y rechaza monto insuficiente", () => {
    const pagoOk = validarPagoManual({ metodo: "Efectivo", monto: 100, montoRecibido: 150 }, 0);
    assert.equal(pagoOk.vuelto, 50);

    assert.throws(
        () => validarPagoManual({ metodo: "Efectivo", monto: 100, montoRecibido: 80 }, 0),
        /no puede ser menor/
    );
});

test("neurona: emite eventos y notifica a suscriptores sin lanzar errores", async () => {
    let recibido = null;
    const off = neurona.conectar("test:evento", reg => {
        recibido = reg.payload;
    }, { nombre: "test_listener" });

    neurona.emitir("test:evento", { ok: true }, { origen: "unit-test" });
    await new Promise(resolve => setTimeout(resolve, 25));
    off();

    assert.deepEqual(recibido, { ok: true });
});

test("auth.middleware: verificarRol bloquea Vendedor en rutas de Administrador", () => {
    const mw = verificarRol("Administrador");
    let statusCode = null;
    let llamadoNext = false;

    const resMock = {
        status(code) {
            statusCode = code;
            return { json() {} };
        }
    };

    mw({ usuario: { id: 2, rol: "Vendedor" } }, resMock, () => {
        llamadoNext = true;
    });
    assert.equal(statusCode, 403);
    assert.equal(llamadoNext, false);

    mw({ usuario: { id: 1, rol: "Administrador" } }, resMock, () => {
        llamadoNext = true;
    });
    assert.equal(llamadoNext, true);
});

test("http-error: responderErrorInterno oculta error.message en NODE_ENV=production", () => {
    const prevEnv = process.env.NODE_ENV;
    let bodyProd = null;
    let bodyDev = null;
    const makeRes = (cb) => ({
        status() {
            return { json(b) { cb(b); } };
        }
    });

    process.env.NODE_ENV = "production";
    responderErrorInterno(makeRes(b => { bodyProd = b; }), "Fallo interno", new Error("SQL secret detail"));
    assert.equal(bodyProd.mensaje, "Fallo interno");
    assert.equal(bodyProd.error, undefined);

    process.env.NODE_ENV = "development";
    responderErrorInterno(makeRes(b => { bodyDev = b; }), "Fallo interno", new Error("SQL detail"));
    assert.equal(bodyDev.error, "SQL detail");

    process.env.NODE_ENV = prevEnv;
});
