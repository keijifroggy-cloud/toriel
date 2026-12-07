<?php
/**
 * actualizar_estado_pedido.php — TORIEL
 * Caso de uso "Actualizar estado del pedido". Conecta
 * FN_ACTUALIZAR_ESTADO_PEDIDO, que valida la transición contra la máquina
 * de estados (FN_VALIDAR_TRANSICION_ESTADO_PEDIDO) antes de moverlo.
 *
 * Estados a los que la PYME puede mover un pedido desde este endpoint:
 * EN_PREPARACION, ENVIADO, ENTREGADO, CANCELADO. (CONFIRMADO solo se llega
 * a través de confirmar_orden.php, no desde aquí.)
 */
header('Content-Type: application/json');
session_start();

require __DIR__ . '/db_config.php';

$usuarioSesion = $_SESSION['toriel_usuario'] ?? null;
if (!$usuarioSesion || $usuarioSesion['rol'] !== 'pyme') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Sesión de empresa requerida.']);
    exit;
}
$nitPyme   = $usuarioSesion['id'];
$idUsuario = $usuarioSesion['id'];

$data = json_decode(file_get_contents('php://input'), true) ?? [];
$idPedido     = trim((string)($data['id_pedido'] ?? ''));
$estadoNuevo  = strtoupper(trim((string)($data['estado_nuevo'] ?? '')));
$observacion  = trim((string)($data['observacion'] ?? '')) ?: null;

$estadosPermitidosDesdeEsteEndpoint = ['EN_PREPARACION', 'ENVIADO', 'ENTREGADO', 'CANCELADO'];

if ($idPedido === '' || $estadoNuevo === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Faltan el ID del pedido o el estado nuevo.']);
    exit;
}

if (!in_array($estadoNuevo, $estadosPermitidosDesdeEsteEndpoint, true)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Estado no permitido desde este endpoint.']);
    exit;
}

try {
    $pdo = getConexionDB();

    $stmt = $pdo->prepare('SELECT FN_ACTUALIZAR_ESTADO_PEDIDO(:id_pedido, :nit_pyme, :id_usuario, :estado_nuevo, :observacion)');
    $stmt->execute([
        ':id_pedido'    => $idPedido,
        ':nit_pyme'     => $nitPyme,
        ':id_usuario'   => $idUsuario,
        ':estado_nuevo' => $estadoNuevo,
        ':observacion'  => $observacion,
    ]);

    $stmt->fetchColumn();

    echo json_encode(['ok' => true]);

} catch (PDOException $e) {
    error_log('TORIEL ACTUALIZAR ESTADO PEDIDO PDO ERROR: ' . $e->getMessage());
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => $e->getMessage()]);
}