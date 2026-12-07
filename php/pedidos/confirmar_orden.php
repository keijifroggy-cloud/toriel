<?php
/**
 * confirmar_orden.php — TORIEL
 * Caso de uso "Confirmar orden". Conecta FN_CONFIRMAR_ORDEN, que:
 *   - exige que el pedido esté en PENDIENTE_PAGO y tenga un pago Wompi
 *     APPROVED asociado,
 *   - revalida stock, lo descuenta y genera la factura,
 *   - notifica al cliente (<<include>> Notificar compra al usuario).
 *
 * Los mensajes de negocio (PEDIDO_NO_ENCONTRADO, PAGO_NO_APROBADO,
 * STOCK_INSUFICIENTE_AL_CONFIRMAR, etc.) llegan como texto plano del
 * RAISE EXCEPTION de la función, igual que en ingreso_stock.php.
 */
header('Content-Type: application/json');
session_start();

// 1. Validar Método HTTP
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'mensaje' => 'Método no permitido.']);
    exit;
}

require_once __DIR__ . '/db_config.php';

// 2. Control de Sesión y Perfil
$usuarioSesion = $_SESSION['toriel_usuario'] ?? null;
if (!$usuarioSesion || ($usuarioSesion['rol'] ?? '') !== 'pyme') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Sesión de empresa requerida o expirada.']);
    exit;
}

$nitPyme   = $usuarioSesion['id'];
$idUsuario = $usuarioSesion['id_usuario'] ?? $usuarioSesion['id'];

// 3. Captura y Sanitización de Parámetros
$data = json_decode(file_get_contents('php://input'), true) ?? [];
$idPedido = trim((string)($data['id_pedido'] ?? ''));

if ($idPedido === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Falta el ID del pedido.']);
    exit;
}

// 4. Invocación Atómica de la Función PL/pgSQL
try {
    $pdo = getConexionDB();

    // No requerimos beginTransaction() en PHP; la función PL/pgSQL ejecuta su propia transacción atómica
    $stmt = $pdo->prepare('SELECT FN_CONFIRMAR_ORDEN(:id_pedido, :nit_pyme, :id_usuario)');
    $stmt->execute([
        ':id_pedido'  => $idPedido,
        ':nit_pyme'   => $nitPyme,
        ':id_usuario' => $idUsuario,
    ]);

    $idFactura = $stmt->fetchColumn();

    echo json_encode([
        'ok'         => true, 
        'id_factura' => $idFactura,
        'mensaje'    => 'Orden confirmada y facturada exitosamente.'
    ]);

} catch (PDOException $e) {
    error_log('TORIEL CONFIRMAR ORDEN PDO ERROR: ' . $e->getMessage());
    
    // Captura las excepciones elevadas por RAISE EXCEPTION en PostgreSQL
    http_response_code(422);
    echo json_encode([
        'ok'      => false, 
        'mensaje' => $e->getMessage()
    ]);
}