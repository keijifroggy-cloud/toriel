<?php
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/auth.php';
require_once __DIR__ . '/validarypagar.php';
require_once __DIR__ . '/epayco_client.php';

function epaycoResponder(array $datos, int $http = 200): void
{
    http_response_code($http);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    epaycoResponder(['ok' => false, 'mensaje' => 'Método no permitido.'], 405);
}

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$usuario = requireAuth($pdo, ['CLIEN']);
$entrada = json_decode(file_get_contents('php://input'), true);
$idPedido = trim((string) (is_array($entrada) ? ($entrada['id_pedido'] ?? '') : ''));
if ($idPedido === '') {
    epaycoResponder(['ok' => false, 'mensaje' => 'Falta el identificador del pedido.'], 422);
}

try {
    $config = epaycoConfiguracion();
    if (!$config['test_mode'] && !$config['split_enabled']) {
        epaycoResponder([
            'ok' => false,
            'mensaje' => 'No se habilita el cobro real hasta activar y configurar Split Payments para las PYMES.',
        ], 503);
    }

    $pdo->beginTransaction();
    $stPedido = $pdo->prepare(
        "SELECT ID_PEDIDO, NIT_PYME, TOTAL_A_PAGAR, ESTADO_PEDIDO
           FROM TAB_PEDIDOS_TEMPORALES
          WHERE ID_PEDIDO = :id AND ID_USUARIO = :usuario
          FOR UPDATE"
    );
    $stPedido->execute([':id' => $idPedido, ':usuario' => $usuario['id_usuario']]);
    $pedido = torielFila($stPedido->fetch(PDO::FETCH_ASSOC));
    if (!$pedido || $pedido['estado_pedido'] !== 'PENDIENTE_PAGO') {
        $pdo->rollBack();
        epaycoResponder(['ok' => false, 'mensaje' => 'El pedido no existe o ya no admite pagos.'], 409);
    }

    $stPago = $pdo->prepare(
        "SELECT ID_EXTERNO, ESTADO, PROVEEDOR, MENSAJE_ESTADO
           FROM TAB_PAGOS
          WHERE ID_PEDIDO = :id
          ORDER BY ID_PAGO DESC
          LIMIT 1
          FOR UPDATE"
    );
    $stPago->execute([':id' => $idPedido]);
    $pagoExistente = torielFila($stPago->fetch(PDO::FETCH_ASSOC));
    if ($pagoExistente && $pagoExistente['estado'] === 'PENDING') {
        if ($pagoExistente['proveedor'] !== 'EPAYCO' || !$pagoExistente['id_externo']) {
            $pdo->rollBack();
            epaycoResponder(['ok' => false, 'mensaje' => 'Este pedido ya tiene otro intento de pago pendiente.'], 409);
        }
        $pdo->commit();
        epaycoResponder([
            'ok' => true,
            'session_id' => $pagoExistente['id_externo'],
            'test_mode' => $config['test_mode'],
            'split_applied' => strpos((string) $pagoExistente['mensaje_estado'], 'Split Payments aplicado') !== false,
        ]);
    }
    if ($pagoExistente && $pagoExistente['estado'] === 'APPROVED') {
        $pdo->rollBack();
        epaycoResponder(['ok' => false, 'mensaje' => 'El pedido ya tiene un pago aprobado.'], 409);
    }

    $stDetalle = $pdo->prepare(
        "SELECT d.ID_TELA, d.ID_COLOR_HEXA, d.CANTIDAD_SOLICITADA, d.PRECIO_UNITARIO, d.PORCENTAJE_IVA, t.NOM_TELA
           FROM TAB_DETALLE_PEDIDO_TEMPORAL d
           JOIN TAB_TELAS t ON t.ID_TELA = d.ID_TELA AND t.NIT_PYME = d.NIT_PYME
          WHERE d.ID_PEDIDO = :id
          ORDER BY d.ID_TELA, d.ID_COLOR_HEXA"
    );
    $stDetalle->execute([':id' => $idPedido]);
    $lineas = array_map('torielFila', $stDetalle->fetchAll(PDO::FETCH_ASSOC));
    if (!$lineas) {
        $pdo->rollBack();
        epaycoResponder(['ok' => false, 'mensaje' => 'El pedido no tiene productos para cobrar.'], 422);
    }

    $baseGravable = 0.0;
    $impuestos = 0.0;
    $totalCalculado = 0.0;
    $nombres = [];
    foreach ($lineas as $linea) {
        $subtotal = round((float) $linea['precio_unitario'] * (float) $linea['cantidad_solicitada'], 2);
        $impuestoLinea = 0.0;
        if ((float) $linea['porcentaje_iva'] > 0) {
            $baseGravable += $subtotal;
            $impuestoLinea = round($subtotal * ((float) $linea['porcentaje_iva'] / 100), 2);
            $impuestos += $impuestoLinea;
        }
        $totalCalculado += $subtotal + $impuestoLinea;
        $nombres[] = $linea['nom_tela'];
    }
    $baseGravable = round($baseGravable, 2);
    $impuestos = round($impuestos, 2);
    $total = (float) $pedido['total_a_pagar'];
    if ($total <= 0 || abs(round($totalCalculado, 2) - $total) > 0.01) {
        $pdo->rollBack();
        epaycoResponder(['ok' => false, 'mensaje' => 'El total del pedido no coincide con su detalle. Vuelve a crear el pedido.'], 409);
    }

    $datosSesion = [
        'checkout_version' => '2',
        'name' => $config['account_name'],
        'description' => 'Pedido TORIEL ' . $idPedido . ': ' . implode(', ', array_slice(array_unique($nombres), 0, 3)),
        'currency' => 'COP',
        'amount' => $total,
        'invoice' => $idPedido,
        'country' => 'CO',
        'lang' => 'ES',
        'taxBase' => $baseGravable,
        'tax' => $impuestos,
        'method' => 'GET',
        'response' => rtrim(APP_BASE_URL, '/') . '/html/compra/pasarela.html?ref=' . rawurlencode($idPedido),
        'confirmation' => rtrim(APP_BASE_URL, '/') . '/php/compra/epayco_confirmacion.php',
        'extras' => ['extra1' => $idPedido],
    ];

    $splitApplied = false;
    if ($config['split_enabled']) {
        $idReceptor = epaycoIdReceptor($pedido['nit_pyme']);
        if ($idReceptor === '' || !ctype_digit($idReceptor)) {
            $pdo->rollBack();
            epaycoResponder([
                'ok' => false,
                'mensaje' => 'Falta configurar el receptor ePayco aprobado para esta PYME. No se inició el cobro.',
            ], 503);
        }
        $datosSesion['splitPayment'] = [
            'type' => 'percentage',
            'receivers' => [[
                'merchantId' => (int) $idReceptor,
                'amount' => $total,
                'taxBase' => $baseGravable,
                'tax' => $impuestos,
                'fee' => $config['commission_percent'],
            ]],
        ];
        $splitApplied = true;
    }

    $sessionId = epaycoCrearSesion($config, $datosSesion);
    $stInsert = $pdo->prepare(
        "INSERT INTO TAB_PAGOS
            (ID_PEDIDO, PROVEEDOR, ID_EXTERNO, ESTADO, MONTO_CENTAVOS, MONEDA, MENSAJE_ESTADO)
         VALUES (:pedido, 'EPAYCO', :externo, 'PENDING', :monto, 'COP', :mensaje)"
    );
    $stInsert->execute([
        ':pedido' => $idPedido,
        ':externo' => $sessionId,
        ':monto' => (int) round($total * 100),
        ':mensaje' => ($config['test_mode'] ? 'Sesión ePayco de pruebas creada.' : 'Sesión ePayco creada.')
            . ($splitApplied ? ' Split Payments aplicado.' : ''),
    ]);
    $pdo->commit();

    epaycoResponder([
        'ok' => true,
        'session_id' => $sessionId,
        'test_mode' => $config['test_mode'],
        'split_applied' => $splitApplied,
    ]);
} catch (RuntimeException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('TORIEL EPAYCO SESION: ' . $e->getMessage());
    epaycoResponder(['ok' => false, 'mensaje' => $e->getMessage()], 503);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('TORIEL EPAYCO SESION PDO: ' . $e->getMessage());
    epaycoResponder(['ok' => false, 'mensaje' => 'No se pudo preparar el pago. Intenta de nuevo.'], 500);
}
