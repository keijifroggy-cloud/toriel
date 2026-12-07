<?php
/**
 * obtener_historial_pedidos.php — TORIEL
 * Caso de uso "Ver historial de pedidos". Consulta directa (sin función SQL),
 * igual que obtener_telas.php / obtener_stock.php.
 *
 * GET ?estado=CONFIRMADO   (opcional, filtra por ESTADO_PEDIDO)
 * GET ?id_pedido=XXX       (opcional, trae también la línea de tiempo de
 *                            TAB_HISTORIAL_ESTADOS_PEDIDO de ese pedido)
 */
header('Content-Type: application/json');
session_start();

require __DIR__ . '/../con_db/db_config.php';

$usuarioSesion = $_SESSION['toriel_usuario'] ?? null;
if (!$usuarioSesion || $usuarioSesion['rol'] !== 'pyme') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Sesión de empresa requerida.']);
    exit;
}
$nitPyme = $usuarioSesion['id'];

$estadoFiltro = strtoupper(trim((string)($_GET['estado'] ?? '')));
$idPedido     = trim((string)($_GET['id_pedido'] ?? ''));

try {
    $pdo = getConexionDB();

    if ($idPedido !== '') {
        // Detalle + línea de tiempo de un pedido puntual
        $stmtPedido = $pdo->prepare('
            SELECT p.ID_PEDIDO, p.ID_CLIENTE, p.TOTAL_A_PAGAR, p.ESTADO_PEDIDO,
                   p.FECHA_CREACION, p.FECHA_ULT_CAMBIO_ESTADO
              FROM TAB_PEDIDOS_TEMPORALES p
             WHERE p.ID_PEDIDO = :id_pedido AND p.NIT_PYME = :nit_pyme
        ');
        $stmtPedido->execute([':id_pedido' => $idPedido, ':nit_pyme' => $nitPyme]);
        $pedido = $stmtPedido->fetch(PDO::FETCH_ASSOC);

        if (!$pedido) {
            http_response_code(404);
            echo json_encode(['ok' => false, 'mensaje' => 'Pedido no encontrado.']);
            exit;
        }

        $stmtHist = $pdo->prepare('
            SELECT ESTADO_ANTERIOR, ESTADO_NUEVO, ID_USUARIO, OBSERVACION, FECHA_CAMBIO
              FROM TAB_HISTORIAL_ESTADOS_PEDIDO
             WHERE ID_PEDIDO = :id_pedido AND NIT_PYME = :nit_pyme
             ORDER BY FECHA_CAMBIO ASC
        ');
        $stmtHist->execute([':id_pedido' => $idPedido, ':nit_pyme' => $nitPyme]);
        $pedido['historial'] = $stmtHist->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode(['ok' => true, 'pedido' => $pedido]);
        exit;
    }

    // Listado general de pedidos de la PYME
    $sql = '
        SELECT ID_PEDIDO, ID_CLIENTE, TOTAL_A_PAGAR, ESTADO_PEDIDO,
               FECHA_CREACION, FECHA_ULT_CAMBIO_ESTADO
          FROM TAB_PEDIDOS_TEMPORALES
         WHERE NIT_PYME = :nit_pyme
    ';
    $params = [':nit_pyme' => $nitPyme];

    if ($estadoFiltro !== '') {
        $sql .= ' AND ESTADO_PEDIDO = :estado';
        $params[':estado'] = $estadoFiltro;
    }

    $sql .= ' ORDER BY FECHA_CREACION DESC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    echo json_encode(['ok' => true, 'pedidos' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);

} catch (PDOException $e) {
    error_log('TORIEL HISTORIAL PEDIDOS PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor.']);
}