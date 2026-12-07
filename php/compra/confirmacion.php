<?php
/**
 * confirmacion.php — TORIEL
 *
 * Wompi redirige aquí cuando el cliente termina (o cierra) el Payment Link,
 * agregando "?id=<transaction_id>" a la URL que le mandamos en
 * crear_sesion_wompi.php (redirect_url).
 *
 * [CORRECCIÓN] Antes duplicaba aquí la llamada cURL a la API de Wompi en
 * vez de usar wompiConsultarTransaccion() de wompi_client.php (ese archivo
 * ya lo dice explícitamente en su comentario: "Úsalo en confirmacion.php").
 * Ahora usa el cliente centralizado — un solo lugar donde vive la config
 * de cURL (headers, SSL, CAINFO_PATH condicional, etc.).
 *
 * Este script:
 *   1. Toma el "id" de la URL — NUNCA confía en un estado que viniera
 *      solo por la URL, porque cualquiera podría escribirla a mano.
 *   2. Le pregunta a la API de Wompi cuál es el estado REAL de esa
 *      transacción.
 *   3. Renderiza confirmarpago.html con el resultado.
 *   4. Deja un "comprobante" en localStorage con el MISMO formato que
 *      espera procesarComprobantePendiente() en carrito.js.
 */

require __DIR__ . '/wompi_config.php';
require __DIR__ . '/wompi_client.php';
require __DIR__ . '/../con_db/db_config.php';
require __DIR__ . '/validarypagar.php';

$pdo = getConexionDB();

// Mapea el payment_method_type que devuelve Wompi (CARD, NEQUI, PSE,
// BANCOLOMBIA_TRANSFER, BANCOLOMBIA_COLLECT, BANCOLOMBIA_BNPL, DAVIPLATA)
// al valor que acepta el CHECK de TAB_TRANSACCIONES_PAGO.WOMPI_FORMA_PAGO
// ('PSE','CARD','NEQUI','BANCOLOMBIA','DAVIPLATA').
function mapearFormaPago(string $tipoWompi): string {
    if (str_starts_with($tipoWompi, 'BANCOLOMBIA')) {
        return 'BANCOLOMBIA';
    }
    return in_array($tipoWompi, ['PSE', 'CARD', 'NEQUI', 'DAVIPLATA'], true) ? $tipoWompi : 'CARD';
}

// Este archivo vive en php/compra/, dos niveles bajo la raíz del proyecto.
$base = '../../';

$rutaPlantilla = __DIR__ . '/../../html/confirmarpago.html';
$plantilla = @file_get_contents($rutaPlantilla);
if ($plantilla === false) {
    http_response_code(500);
    echo 'No se encontró la plantilla de confirmación en: ' . htmlspecialchars($rutaPlantilla);
    exit;
}

function render(string $plantilla, array $valores): string {
    return strtr($plantilla, $valores);
}

function botonVolver(string $base): string {
    return '<a href="' . $base . 'html/compra/carrito.html" class="btn-modal-primary" '
        . 'style="display:inline-block;text-decoration:none;">Volver a la tienda</a>';
}

function comprobanteScript(array $comprobante): string {
    $json = json_encode($comprobante, JSON_UNESCAPED_UNICODE);
    return "localStorage.setItem('toriel_comprobante', " . json_encode($json) . ");";
}

$transactionId = $_GET['id'] ?? null;

// ── Caso 1: llegamos sin id ──────────────────────────────────────────────
if (!$transactionId) {
    echo render($plantilla, [
        '{{base}}'            => $base,
        '{{bg}}'               => '#fdf3e7',
        '{{color}}'            => '#b36a00',
        '{{icono}}'            => '⚠️',
        '{{titulo}}'           => 'Pago no confirmado',
        '{{mensaje}}'          => 'No recibimos información de ninguna transacción. Si cerraste la ventana de pago, tus productos siguen en el carrito.',
        '{{error_bloque}}'     => '',
        '{{detalles_bloque}}'  => '',
        '{{botones_bloque}}'   => botonVolver($base),
        '{{script_extra}}'     => comprobanteScript(['ok' => false, 'error' => 'Sin id de transacción']),
    ]);
    exit;
}

// ── Caso 2: consultar el estado real en la API de Wompi ──────────────────
$resp = wompiConsultarTransaccion($transactionId);

error_log('WOMPI CONFIRMACION HTTP ' . $resp['http_code'] . ' — ' . json_encode($resp['data']));

if (!$resp['ok']) {
    echo render($plantilla, [
        '{{base}}'            => $base,
        '{{bg}}'               => '#fbeceb',
        '{{color}}'            => '#9b2335',
        '{{icono}}'            => '✖',
        '{{titulo}}'           => 'No pudimos verificar tu pago',
        '{{mensaje}}'          => 'Hubo un problema consultando el estado de la transacción con Wompi. Si el dinero salió de tu cuenta, contáctanos con tu número de referencia y lo revisamos.',
        '{{error_bloque}}'     => '',
        '{{detalles_bloque}}'  => '',
        '{{botones_bloque}}'   => botonVolver($base),
        '{{script_extra}}'     => comprobanteScript(['ok' => false, 'error' => $resp['error']]),
    ]);
    exit;
}

$data = $resp['data'];

if (!$data) {
    echo render($plantilla, [
        '{{base}}'            => $base,
        '{{bg}}'               => '#fbeceb',
        '{{color}}'            => '#9b2335',
        '{{icono}}'            => '✖',
        '{{titulo}}'           => 'No pudimos verificar tu pago',
        '{{mensaje}}'          => 'Wompi no devolvió información de esta transacción.',
        '{{error_bloque}}'     => '',
        '{{detalles_bloque}}'  => '',
        '{{botones_bloque}}'   => botonVolver($base),
        '{{script_extra}}'     => comprobanteScript(['ok' => false, 'error' => 'Transacción no encontrada']),
    ]);
    exit;
}

// ── Caso 3: tenemos un estado real de Wompi — mostrarlo ──────────────────
$estado     = $data['status'] ?? 'ERROR';
// Con Payment Links la "reference" la genera Wompi. El ID del pedido
// está en el "sku" del link que originó la transacción.
$referencia = '';
if (!empty($data['payment_link_id'])) {
    $link = wompiRequest('GET', 'payment_links/' . urlencode($data['payment_link_id']));
    $referencia = $link['ok'] ? ($link['data']['sku'] ?? '') : '';
}
$metodoPago = $data['payment_method_type'] ?? '';
$montoCop   = isset($data['amount_in_cents']) ? $data['amount_in_cents'] / 100 : 0;

$estadosConfig = [
    'APPROVED' => ['icono' => '✔',  'color' => '#27704a', 'bg' => '#eaf6ef', 'titulo' => '¡Pago aprobado!',
                   'mensaje' => 'Tu pedido fue confirmado. Te enviaremos el comprobante a tu correo.'],
    'PENDING'  => ['icono' => '⏳', 'color' => '#b36a00', 'bg' => '#fdf3e7', 'titulo' => 'Pago pendiente',
                   'mensaje' => 'Tu pago está siendo procesado (esto es normal en PSE o transferencias). Te avisaremos apenas se confirme.'],
    'DECLINED' => ['icono' => '✖',  'color' => '#9b2335', 'bg' => '#fbeceb', 'titulo' => 'Pago rechazado',
                   'mensaje' => 'La transacción fue rechazada. Tus productos siguen en el carrito, puedes intentar con otro medio de pago.'],
    'VOIDED'   => ['icono' => '✖',  'color' => '#9b2335', 'bg' => '#fbeceb', 'titulo' => 'Pago anulado',
                   'mensaje' => 'La transacción fue anulada.'],
    'ERROR'    => ['icono' => '⚠️', 'color' => '#9b2335', 'bg' => '#fbeceb', 'titulo' => 'Ocurrió un error',
                   'mensaje' => 'No pudimos procesar tu pago.'],
];
$c = $estadosConfig[$estado] ?? $estadosConfig['ERROR'];

// $referencia es el ID_PEDIDO enviado como "sku" en crear_sesion_wompi.php.
if ($estado === 'APPROVED' && $referencia) {
    $resultadoPago = validarYPagar($pdo, $referencia, [
        'wompi_transaction_id' => $data['id'] ?? $transactionId,
        'forma_pago'           => mapearFormaPago($metodoPago),
        'monto_centavos'       => $data['amount_in_cents'] ?? 0,
        'moneda'               => $data['currency'] ?? 'COP',
    ]);

    if (!$resultadoPago['ok']) {
        error_log('TORIEL: pago APPROVED en Wompi pero validarYPagar falló — pedido ' . $referencia . ': ' . $resultadoPago['mensaje']);
    }
}

$detallesBloque = '<div class="confirmacion-detalles">'
    . '<p><strong>Referencia:</strong> ' . htmlspecialchars($referencia) . '</p>'
    . '<p><strong>Monto:</strong> $ ' . number_format($montoCop, 0, ',', '.') . ' COP</p>'
    . '</div>';

echo render($plantilla, [
    '{{base}}'            => $base,
    '{{bg}}'               => $c['bg'],
    '{{color}}'            => $c['color'],
    '{{icono}}'            => $c['icono'],
    '{{titulo}}'           => $c['titulo'],
    '{{mensaje}}'          => $c['mensaje'],
    '{{error_bloque}}'     => '',
    '{{detalles_bloque}}'  => $detallesBloque,
    '{{botones_bloque}}'   => botonVolver($base),
    '{{script_extra}}'     => comprobanteScript([
        'ok'         => true,
        'estado'     => $estado,
        'referencia' => $referencia,
        'id'         => $data['id'] ?? $transactionId,
        'metodoPago' => $metodoPago,
    ]),
]);