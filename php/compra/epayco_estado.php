<?php
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/auth.php';
require_once __DIR__ . '/validarypagar.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'mensaje' => 'Método no permitido.']);
    exit;
}

$pdo = getConexionDB();
$usuario = requireAuth($pdo, ['CLIEN']);
$idPedido = trim((string) ($_GET['id_pedido'] ?? ''));
if ($idPedido === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Falta el identificador del pedido.']);
    exit;
}

$stPedido = $pdo->prepare(
    "SELECT p.ID_PEDIDO, p.ESTADO_PEDIDO, p.TOTAL_A_PAGAR, p.FECHA_CREACION, e.NOM_PYME
       FROM TAB_PEDIDOS_TEMPORALES p
       JOIN TAB_EMPRESAS e ON e.NIT_PYME = p.NIT_PYME
      WHERE p.ID_PEDIDO = :id AND p.ID_USUARIO = :usuario"
);
$stPedido->execute([':id' => $idPedido, ':usuario' => $usuario['id_usuario']]);
$pedido = torielFila($stPedido->fetch(PDO::FETCH_ASSOC));
if (!$pedido) {
    http_response_code(404);
    echo json_encode(['ok' => false, 'mensaje' => 'Pedido no encontrado.']);
    exit;
}

$stItems = $pdo->prepare(
    "SELECT t.NOM_TELA, d.ID_COLOR_HEXA, d.CANTIDAD_SOLICITADA, d.PRECIO_UNITARIO, d.PORCENTAJE_IVA
       FROM TAB_DETALLE_PEDIDO_TEMPORAL d
       JOIN TAB_TELAS t ON t.ID_TELA = d.ID_TELA AND t.NIT_PYME = d.NIT_PYME
      WHERE d.ID_PEDIDO = :id
      ORDER BY t.NOM_TELA"
);
$stItems->execute([':id' => $idPedido]);

$stPago = $pdo->prepare(
    "SELECT ESTADO, ID_FACTURA_CODIGO, ID_TRANSACCION, PROVEEDOR, MENSAJE_ESTADO
       FROM TAB_PAGOS
      WHERE ID_PEDIDO = :id
      ORDER BY ID_PAGO DESC
      LIMIT 1"
);
$stPago->execute([':id' => $idPedido]);
$pago = torielFila($stPago->fetch(PDO::FETCH_ASSOC));

echo json_encode([
    'ok' => true,
    'pedido' => $pedido,
    'items' => array_map('torielFila', $stItems->fetchAll(PDO::FETCH_ASSOC)),
    'pago' => $pago ?: ['estado' => 'NOT_STARTED', 'proveedor' => null],
], JSON_UNESCAPED_UNICODE);
