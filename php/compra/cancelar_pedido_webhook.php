<?php
/**
 * cancelar_pedido_webhook.php — TORIEL
 * Webhook de Wompi: cuando una transacción queda DECLINED, VOIDED o
 * ERROR, libera la reserva del carrito temporal para que el stock
 * "bloqueado" (nunca descontado, porque solo se descuenta en
 * validarypagar.php cuando el pago es APPROVED) vuelva a estar
 * disponible de inmediato para otros compradores.
 *
 * Conecta FN_CANCELAR_RESERVA_INMEDIATA(id_pedido), que retorna VOID
 * — no hay nada que leer con fetchColumn(), solo confirmar que no
 * lanzó excepción.
 */
header('Content-Type: application/json');

require __DIR__ . '/../con_db/db_config.php';
require __DIR__ . '/wompi_config.php';
require __DIR__ . '/wompi_client.php';

$rawBody  = file_get_contents('php://input');
$firma    = $_SERVER['HTTP_X_EVENT_CHECKSUM'] ?? ($_SERVER['HTTP_X_WOMPI_SIGNATURE'] ?? '');
$evento   = json_decode($rawBody, true);

if (!is_array($evento) || !isset($evento['data']['transaction'])) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'mensaje' => 'Payload inválido.']);
    exit;
}

// ── Verificación de firma del webhook (checksum de Wompi) ──
// Wompi firma con sha256(valores_de_properties + timestamp + WOMPI_EVENTS_KEY).
// Si aún no configuraste WOMPI_EVENTS_KEY real en wompi_config.php, este
// bloque va a rechazar todo — reemplaza 'REEMPLAZAME_EVENTOS' primero.
if (WOMPI_EVENTS_KEY === 'REEMPLAZAME_EVENTOS') {
    error_log('TORIEL WEBHOOK: WOMPI_EVENTS_KEY no configurada, no se puede verificar la firma.');
} else {
    $propiedades = $evento['signature']['properties'] ?? [];
    $timestamp   = $evento['timestamp'] ?? '';
    $cadena      = '';
    foreach ($propiedades as $ruta) {
        $valor = $evento['data'] ?? []; // las rutas son relativas a "data"
        foreach (explode('.', $ruta) as $parte) {
            $valor = $valor[$parte] ?? null;
        }
        $cadena .= (string)$valor;
    }
    $cadena .= $timestamp . WOMPI_EVENTS_KEY;
    $checksumEsperado = hash('sha256', $cadena);

    if (!hash_equals($checksumEsperado, (string)$firma)) {
        http_response_code(401);
        echo json_encode(['ok' => false, 'mensaje' => 'Firma inválida.']);
        exit;
    }
}

$transaccion = $evento['data']['transaction'];
$estado      = $transaccion['status'] ?? '';
// El ID del pedido viaja en el "sku" del Payment Link.
$idPedido    = '';
if (!empty($transaccion['payment_link_id'])) {
    $link = wompiRequest('GET', 'payment_links/' . urlencode($transaccion['payment_link_id']));
    $idPedido = $link['ok'] ? trim((string)($link['data']['sku'] ?? '')) : '';
}

if ($idPedido === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'La transacción no trae referencia de pedido.']);
    exit;
}

// Solo liberamos la reserva si el pago NO se aprobó. Si es APPROVED, el
// flujo correcto es validarypagar.php (confirmacion.php), no este webhook.
if (in_array($estado, ['DECLINED', 'VOIDED', 'ERROR'], true)) {
    try {
        $pdo = getConexionDB();

        $stmt = $pdo->prepare('SELECT FN_CANCELAR_RESERVA_INMEDIATA(:id_pedido)');
        $stmt->execute([':id_pedido' => $idPedido]);

        echo json_encode(['ok' => true, 'mensaje' => 'Reserva liberada.']);
    } catch (PDOException $e) {
        error_log('TORIEL WEBHOOK CANCELAR RESERVA PDO ERROR: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor.']);
    }
} else {
    // PENDING, APPROVED, etc. — no hacemos nada aquí.
    echo json_encode(['ok' => true, 'mensaje' => 'Evento recibido, sin acción.']);
}