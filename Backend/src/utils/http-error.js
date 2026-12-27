"use strict";

/**
 * Envía una respuesta de error HTTP estandarizada.
 * En producción (NODE_ENV === "production") oculta `error.message` interno.
 */
function responderErrorInterno(res, mensajePublico, error, status = 500) {
    if (error) {
        console.error(`[HTTP ${status}] ${mensajePublico}:`, error);
    }
    const esProduccion = String(process.env.NODE_ENV || "").toLowerCase() === "production";
    const payload = { mensaje: mensajePublico };
    if (!esProduccion && error && error.message) {
        payload.error = error.message;
    }
    return res.status(status).json(payload);
}

module.exports = {
    responderErrorInterno
};
