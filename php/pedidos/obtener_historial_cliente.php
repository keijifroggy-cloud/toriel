<?php
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'mensaje' => 'Método no permitido.']);
    exit;
}

$pdo = getConexionDB();
$usuario = requireAuth($pdo, ['CLIEN']);
$stPedidos = $pdo->prepare(
    "SELECT p.ID_PEDIDO, p.TOTAL_A_PAGAR, p.ESTADO_PEDIDO, p.FECHA_CREACION,
            p.FECHA_ULT_CAMBIO_ESTADO, e.NOM_PYME,
            COALESCE(pago.ESTADO, 'NOT_STARTED') AS ESTADO_PAGO,
            pago.ID_FACTURA_CODIGO
       FROM TAB_PEDIDOS_TEMPORALES p
       JOIN TAB_EMPRESAS e ON e.NIT_PYME = p.NIT_PYME
       LEFT JOIN LATERAL (
            SELECT g.ESTADO, g.ID_FACTURA_CODIGO
              FROM TAB_PAGOS g
             WHERE g.ID_PEDIDO = p.ID_PEDIDO
             ORDER BY g.ID_PAGO DESC
             LIMIT 1
       ) pago ON TRUE
      WHERE p.ID_USUARIO = :usuario AND p.ESTADO_PEDIDO <> 'CARRITO'
      ORDER BY p.FECHA_CREACION DESC
      LIMIT 100"
);
$stPedidos->execute([':usuario' => $usuario['id_usuario']]);
$pedidos = array_map(function (array $fila): array {
    $pedido = array_change_key_case($fila, CASE_LOWER);
    $pedido['items'] = [];
    return $pedido;
}, $stPedidos->fetchAll(PDO::FETCH_ASSOC));

if ($pedidos) {
    $indices = [];
    $params = [];
    foreach ($pedidos as $i => $pedido) {
        $param = ':pedido' . $i;
        $indices[] = $param;
        $params[$param] = $pedido['id_pedido'];
    }

    $sqlItems = "SELECT d.ID_PEDIDO, t.NOM_TELA, d.ID_COLOR_HEXA,
                        d.CANTIDAD_SOLICITADA, d.PRECIO_UNITARIO
                   FROM TAB_DETALLE_PEDIDO_TEMPORAL d
                   JOIN TAB_TELAS t ON t.ID_TELA = d.ID_TELA AND t.NIT_PYME = d.NIT_PYME
                  WHERE d.ID_PEDIDO IN (" . implode(', ', $indices) . ")
                  ORDER BY d.ID_PEDIDO, t.NOM_TELA";
    $stItems = $pdo->prepare($sqlItems);
    $stItems->execute($params);
    $porPedido = [];
    foreach ($stItems->fetchAll(PDO::FETCH_ASSOC) as $fila) {
        $item = array_change_key_case($fila, CASE_LOWER);
        $porPedido[$item['id_pedido']][] = [
            'nom_tela' => $item['nom_tela'],
            'id_color_hexa' => $item['id_color_hexa'],
            'cantidad' => $item['cantidad_solicitada'],
            'precio_unitario' => $item['precio_unitario'],
        ];
    }
    foreach ($pedidos as &$pedido) {
        $pedido['items'] = $porPedido[$pedido['id_pedido']] ?? [];
    }
    unset($pedido);
}

echo json_encode(['ok' => true, 'pedidos' => $pedidos], JSON_UNESCAPED_UNICODE);
