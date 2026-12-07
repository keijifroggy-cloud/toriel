/**
 * wompi.js — Integración Wompi para TORIEL
 *
 * Usa el Widget de Checkout de Wompi (checkout hosted).
 * Documentación oficial: https://docs.wompi.co/docs/colombia/widget-checkout-web
 *
 * ══════════════════════════════════════════════════════════
 *  CONFIGURACIÓN — REEMPLAZA ESTOS VALORES ANTES DE PRODUCCIÓN
 * ══════════════════════════════════════════════════════════
 *
 * 1. Crea tu cuenta en https://comercios.wompi.co
 * 2. En el panel de Wompi ve a "Desarrolladores" → "Llaves de API"
 * 3. Copia tu llave pública (pub_test_... para pruebas, pub_prod_... para producción)
 * 4. Para la firma de integridad, genera el hash desde tu backend (ver abajo)
 */

// ── CONFIGURACIÓN WOMPI ──────────────────────────────────────────────────────

const WOMPI_CONFIG = {
    // 🔑 Llave pública de Wompi (visible en el frontend — NO es la llave privada)
    // Reemplaza con tu llave real del panel de Wompi
    publicKey: 'pub_test_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',

    // 🌐 Página a la que Wompi redirigirá después del pago
    // Debe ser una URL absoluta accesible desde internet
    redirectUrl: window.location.origin + '/html/confirmacion-pago.html',

    // 💱 Moneda (COP para pesos colombianos)
    currency: 'COP',

    // 🧪 Modo sandbox: true = pruebas, false = producción
    // Wompi detecta automáticamente el entorno según la llave pública
    sandbox: true,
};

// ── CARGA DEL SCRIPT DE WOMPI ────────────────────────────────────────────────

/**
 * Carga el script del widget de Wompi desde su CDN.
 * Se llama una sola vez al inicializar el módulo.
 */
function cargarScriptWompi() {
    if (document.getElementById('wompi-script')) return; // Ya cargado

    const script = document.createElement('script');
    script.id = 'wompi-script';
    // Usar sandbox o producción según la configuración
    script.src = WOMPI_CONFIG.sandbox
        ? 'https://checkout.wompi.co/widget.js'
        : 'https://checkout.wompi.co/widget.js';
    script.setAttribute('data-render', 'false'); // No renderizar automáticamente
    document.head.appendChild(script);
}

// Cargar el script al importar el módulo
cargarScriptWompi();

// ── GENERACIÓN DE REFERENCIA ÚNICA ──────────────────────────────────────────

/**
 * Genera una referencia de pago única para cada transacción.
 * Formato: TORIEL-{timestamp}-{random4chars}
 * Ejemplo: TORIEL-1719000000000-a3f9
 *
 * @returns {string} Referencia única
 */
function generarReferencia() {
    const ts = Date.now();
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `TORIEL-${ts}-${rand}`;
}

// ── FIRMA DE INTEGRIDAD (INTEGRITY SIGNATURE) ────────────────────────────────
//
// ⚠️  IMPORTANTE SOBRE SEGURIDAD:
//
// La firma de integridad debe generarse en un BACKEND seguro, nunca en el frontend,
// porque requiere tu "llave de eventos" (privada) que no debes exponer.
//
// Flujo recomendado:
//   1. Frontend llama a tu API: POST /api/wompi/firma { referencia, monto, moneda }
//   2. Tu backend calcula: SHA256(referencia + monto + moneda + llaveEventos)
//   3. Retorna { integrity: "hash..." }
//   4. Frontend usa ese hash en el widget
//
// Para pruebas iniciales sin backend, Wompi acepta el widget SIN firma
// (solo en modo sandbox). En producción la firma es obligatoria.
//
// Ejemplo de cálculo en Node.js (para tu backend):
//
//   const crypto = require('crypto');
//   function calcularFirma(referencia, monto, moneda, llaveEventos) {
//       const cadena = `${referencia}${monto}${moneda}${llaveEventos}`;
//       return crypto.createHash('sha256').update(cadena).digest('hex');
//   }

/**
 * Solicita la firma de integridad a tu backend.
 * Si no tienes backend aún, retorna null y el widget funcionará sin firma (solo sandbox).
 *
 * @param {string} referencia — Referencia de la transacción
 * @param {number} monto      — Monto en centavos de COP
 * @returns {Promise<string|null>} Hash SHA256 o null si no hay backend
 */
async function obtenerFirmaIntegridad(referencia, monto) {
    // 🔧 CUANDO TENGAS BACKEND: descomenta y ajusta esta URL
    /*
    try {
        const res = await fetch('/api/wompi/firma', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                referencia,
                monto,                  // En centavos
                moneda: WOMPI_CONFIG.currency
            })
        });
        const data = await res.json();
        return data.integrity || null;
    } catch (err) {
        console.error('[TORIEL Wompi] No se pudo obtener la firma:', err);
        return null;
    }
    */

    // Sin backend: retornar null (solo funciona en sandbox)
    console.warn('[TORIEL Wompi] ⚠️ Usando widget sin firma de integridad (solo sandbox).');
    return null;
}

// ── FUNCIÓN PRINCIPAL: LANZAR PAGO CON WOMPI ────────────────────────────────

/**
 * Inicia el proceso de pago con Wompi usando el Widget de Checkout.
 *
 * Wompi mostrará su propio modal seguro donde el cliente ingresa
 * los datos de pago. Soporta: tarjeta crédito/débito, Nequi, PSE,
 * Bancolombia a la mano, Efecty, entre otros.
 *
 * @param {Object} opciones
 * @param {number}   opciones.totalCOP     — Total a cobrar en pesos colombianos (ej: 85000)
 * @param {string}   opciones.emailCliente — Email del comprador para prellenar el widget
 * @param {string}   opciones.nombreCliente — Nombre del comprador
 * @param {Function} [opciones.onExito]    — Callback al redirigir (informativo)
 * @param {Function} [opciones.onError]    — Callback si hay error al abrir el widget
 */
async function iniciarPagoWompi({ totalCOP, emailCliente = '', nombreCliente = '', onExito, onError }) {

    // Validar que el script de Wompi esté cargado
    if (typeof window.WidgetCheckout === 'undefined') {
        mostrarToast('Cargando pasarela de pago, intenta en un momento…', 'warning');
        // Reintentar en 1.5s si el script aún no cargó
        setTimeout(() => iniciarPagoWompi({ totalCOP, emailCliente, nombreCliente, onExito, onError }), 1500);
        return;
    }

    // Wompi trabaja en centavos de COP
    const montoCentavos = Math.round(totalCOP * 100);
    const referencia = generarReferencia();

    // Guardar la referencia en localStorage para usarla en la página de confirmación
    localStorage.setItem('toriel_wompi_ref', JSON.stringify({
        referencia,
        monto: totalCOP,
        timestamp: Date.now(),
        items: JSON.parse(localStorage.getItem('toriel_carrito') || '[]')
    }));

    // Obtener firma de integridad (puede ser null en sandbox sin backend)
    const firma = await obtenerFirmaIntegridad(referencia, montoCentavos);

    // Configuración del widget de Wompi
    const configWidget = {
        currency: WOMPI_CONFIG.currency,
        amountInCents: montoCentavos,
        reference: referencia,
        publicKey: WOMPI_CONFIG.publicKey,
        redirectUrl: WOMPI_CONFIG.redirectUrl,

        // Datos del cliente (opcionales pero mejoran la experiencia)
        ...(emailCliente && {
            customerData: {
                email: emailCliente,
                fullName: nombreCliente,
                // phoneNumber: '3001234567', // Puedes agregar desde sesionActual
                // phoneNumberPrefix: '+57',
            }
        }),

        // Firma de integridad (obligatoria en producción)
        ...(firma && { signature: { integrity: firma } }),
    };

    try {
        // Abrir el Widget de Wompi
        // El widget se muestra en un iframe modal sobre tu página
        const checkout = new window.WidgetCheckout(configWidget);

        checkout.open(function (result) {
            // Este callback se ejecuta cuando el widget se cierra
            // (ya sea por pago exitoso, fallido o cancelación)
            const { transaction } = result;

            if (!transaction) {
                // El usuario cerró el widget sin pagar
                mostrarToast('Pago cancelado.', 'warning');
                return;
            }

            // Wompi redirige automáticamente a redirectUrl.
            // Si el usuario no fue redirigido, lo manejamos aquí:
            const estado = transaction.status;

            if (estado === 'APPROVED') {
                mostrarToast('¡Pago aprobado! Procesando tu pedido…', 'success');
                if (typeof onExito === 'function') onExito(transaction);
                // Redirigir manualmente si Wompi no lo hizo
                window.location.href = WOMPI_CONFIG.redirectUrl
                    + '?id=' + transaction.id
                    + '&ref=' + referencia;

            } else if (estado === 'PENDING') {
                mostrarToast('Pago pendiente de confirmación.', 'warning');

            } else {
                // DECLINED, ERROR, VOIDED
                mostrarToast('El pago no fue aprobado. Intenta con otro método.', 'error');
                if (typeof onError === 'function') onError(transaction);
            }
        });

    } catch (err) {
        console.error('[TORIEL Wompi] Error al abrir el widget:', err);
        mostrarToast('No se pudo abrir la pasarela de pago. Intenta de nuevo.', 'error');
        if (typeof onError === 'function') onError(err);
    }
}

// ── EXPORTAR PARA USO GLOBAL ─────────────────────────────────────────────────
// Al ser un script vanilla (sin módulos ES), exponemos en window
window.wompiPagar = iniciarPagoWompi;
window.wompiConfig = WOMPI_CONFIG;