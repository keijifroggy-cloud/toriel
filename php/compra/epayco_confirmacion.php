<?php
require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/validarypagar.php';
require_once __DIR__ . '/epayco_client.php';

function epaycoRespuestaWebhook(string $mensaje, int $http): void
{
    http_response_code($http);
    header('Content-Type: text/plain; charset=utf-8');
    echo $mensaje;
    exit;
}

if (!in_array($_SERVER['REQUEST_METHOD'], ['POST', 'GET'], true)) {
    epaycoRespuestaWebhook('Método no permitido', 405);
}

try {
    $config = epaycoConfiguracion();
} catch (RuntimeException $e) {
    error_log('TORIEL EPAYCO WEBHOOK: configuración no válida.');
    epaycoRespuestaWebhook('Configuración incompleta', 503);
}
if ($config['customer_id'] === '' || $config['p_key'] === '') {
    error_log('TORIEL EPAYCO WEBHOOK: falta configurar las credenciales de firma.');
    epaycoRespuestaWebhook('Configuración incompleta', 503);
}

$datos = array_merge($_GET, $_POST);
if (!$datos && str_contains(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) {
    $json = json_decode(file_get_contents('php://input'), true);
    $datos = is_array($json) ? $json : [];
}

$idPedido = trim((string) ($datos['x_id_invoice'] ?? $datos['x_id_factura'] ?? ''));
$refPayco = trim((string) ($datos['x_ref_payco'] ?? $datos['ref_payco'] ?? ''));
$idTransaccion = trim((string) ($datos['x_transaction_id'] ?? ''));
$monto = trim((string) ($datos['x_amount'] ?? ''));
$moneda = strtoupper(trim((string) ($datos['x_currency_code'] ?? '')));
$firmaRecibida = strtolower(trim((string) ($datos['x_signature'] ?? '')));
$respuesta = strtolower(trim((string) ($datos['x_response'] ?? $datos['x_respuesta'] ?? '')));
$esPrueba = filter_var($datos['x_test_request'] ?? null, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);

if ($idPedido === '' || $refPayco === '' || $idTransaccion === '' || $monto === '' || $moneda !== 'COP'
    || !preg_match('/^\d+(?:\.\d{1,2})?$/', $monto) || $esPrueba === null || $esPrueba !== $config['test_mode']) {
    epaycoRespuestaWebhook('Datos de confirmación inválidos', 400);
}

$firmaEsperada = hash('sha256', implode('^', [
    $config['customer_id'],
    $config['p_key'],
    $refPayco,
    $idTransaccion,
    $monto,
    $moneda,
]));
if ($firmaRecibida === '' || !hash_equals($firmaEsperada, $firmaRecibida)) {
    error_log('TORIEL EPAYCO WEBHOOK: firma de confirmación inválida.');
    epaycoRespuestaWebhook('Firma inválida', 400);
}

$estados = [
    'aceptada' => 'APPROVED',
    'accepted' => 'APPROVED',
    'aprobada' => 'APPROVED',
    'rechazada' => 'DECLINED',
    'rejected' => 'DECLINED',
    'pendiente' => 'PENDING',
    'pending' => 'PENDING',
    'fallida' => 'ERROR',
    'failed' => 'ERROR',
    'cancelada' => 'VOIDED',
    'anulada' => 'VOIDED',
    'reversada' => 'VOIDED',
];
$estado = $estados[$respuesta] ?? null;
if ($estado === null) {
    epaycoRespuestaWebhook('Estado de transacción no reconocido', 400);
}

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

try {
    $stPago = $pdo->prepare(
        "SELECT ID_PAGO, MONTO_CENTAVOS, ESTADO, ID_TRANSACCION
           FROM TAB_PAGOS
          WHERE ID_PEDIDO = :pedido AND PROVEEDOR = 'EPAYCO'
          ORDER BY ID_PAGO DESC
          LIMIT 1
          FOR UPDATE"
    );
    $pdo->beginTransaction();
    $stPago->execute([':pedido' => $idPedido]);
    $pago = torielFila($stPago->fetch(PDO::FETCH_ASSOC));
    if (!$pago) {
        $pdo->rollBack();
        epaycoRespuestaWebhook('Pedido no encontrado', 404);
    }

    $montoCentavos = (int) round((float) $monto * 100);
    if ((int) $pago['monto_centavos'] !== $montoCentavos) {
        $pdo->rollBack();
        error_log('TORIEL EPAYCO WEBHOOK: el monto no coincide con el pedido ' . $idPedido . '.');
        epaycoRespuestaWebhook('Monto no coincide', 400);
    }
    if ($pago['estado'] !== 'PENDING') {
        $mismoIntento = $pago['id_transaccion'] === $idTransaccion;
        $pdo->commit();
        epaycoRespuestaWebhook($mismoIntento ? 'OK' : 'Transacción ya finalizada', $mismoIntento ? 200 : 409);
    }
    $idPago = (int) $pago['id_pago'];
    $pdo->commit();

    $eventId = hash('sha256', $refPayco . '^' . $idTransaccion . '^' . $respuesta);
    $safePayload = json_encode([
        'x_ref_payco' => $refPayco,
        'x_id_invoice' => $idPedido,
        'x_transaction_id' => $idTransaccion,
        'x_response' => $respuesta,
        'x_amount' => $monto,
        'x_currency_code' => $moneda,
        'x_test_request' => $esPrueba,
    ], JSON_UNESCAPED_UNICODE);
    $pdo->prepare(
        "INSERT INTO TAB_EVENTOS_PAGO (PROVEEDOR, ID_EVENTO_EXTERNO, ID_PAGO, TIPO_EVENTO, PAYLOAD)
         VALUES ('EPAYCO', :evento, :pago, 'confirmation', CAST(:payload AS JSONB))
         ON CONFLICT (PROVEEDOR, ID_EVENTO_EXTERNO) DO NOTHING"
    )->execute([':evento' => $eventId, ':pago' => $idPago, ':payload' => $safePayload]);

    if ($estado === 'APPROVED') {
        $resultado = validarYPagar($pdo, $idPedido, [
            'id_pago' => $idPago,
            'id_transaccion' => $idTransaccion,
            'mensaje' => 'Aprobado por ePayco (' . $refPayco . ')',
        ]);
        if (!$resultado['ok']) {
            $stConfirmado = $pdo->prepare(
                "SELECT ESTADO, ID_TRANSACCION
                   FROM TAB_PAGOS
                  WHERE ID_PAGO = :id"
            );
            $stConfirmado->execute([':id' => $idPago]);
            $estadoActual = torielFila($stConfirmado->fetch(PDO::FETCH_ASSOC));
            if ($estadoActual && $estadoActual['estado'] === 'APPROVED'
                && $estadoActual['id_transaccion'] === $idTransaccion) {
                epaycoRespuestaWebhook('OK', 200);
            }
            error_log('TORIEL EPAYCO WEBHOOK: pago aprobado no pudo confirmarse para el pedido ' . $idPedido . '.');
            epaycoRespuestaWebhook('No se pudo registrar el pago; reintento requerido', 503);
        }
        epaycoRespuestaWebhook('OK', 200);
    }

    $pdo->prepare(
        "UPDATE TAB_PAGOS
            SET ESTADO = :estado,
                ID_TRANSACCION = COALESCE(ID_TRANSACCION, :transaccion),
                MENSAJE_ESTADO = :mensaje,
                FECHA_ACTUALIZACION = NOW(),
                FECHA_FINALIZACION = CASE WHEN :terminal THEN NOW() ELSE NULL END
          WHERE ID_PAGO = :id AND ESTADO = 'PENDING'"
    )->execute([
        ':estado' => $estado,
        ':transaccion' => $idTransaccion,
        ':mensaje' => substr((string) ($datos['x_response_reason_text'] ?? $respuesta), 0, 500),
        ':terminal' => $estado !== 'PENDING' ? 'true' : 'false',
        ':id' => $idPago,
    ]);
    epaycoRespuestaWebhook('OK', 200);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('TORIEL EPAYCO WEBHOOK PDO: ' . $e->getMessage());
    epaycoRespuestaWebhook('Error temporal', 503);
}
