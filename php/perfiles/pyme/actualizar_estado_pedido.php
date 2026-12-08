<?php
/**
 * actualizar_estado_pedido.php — TORIEL   (php/compra/)
 * Caso de uso "Actualizar estado del pedido". Conecta FN_ACTUALIZAR_ESTADO_PEDIDO,
 * que valida la transición contra la máquina de estados antes de moverlo.
 *
 * [MIGRADO] Autenticación por token (requirePyme) en vez de $_SESSION; el NIT y el
 * ID de usuario ya no se confunden; los errores internos de la BD no se muestran.
 *
 * POST { id_pedido, estado_nuevo, observacion? }
 * Estados permitidos desde aquí: EN_PREPARACION, ENVIADO, ENTREGADO, CANCELADO.
 * (CONFIRMADO lo pone solo el pago aprobado, en validarYPagar.)
 */
header('Content-Type: application/json');

require_once __DIR__ . '/../../con_db/db_config.php';
require_once __DIR__ . '/../../con_db/pyme_auth.php';

torielExigirMetodo('POST');

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$ctx = requirePyme($pdo);

$data        = json_decode(file_get_contents('php://input'), true) ?? [];
$idPedido    = trim((string) ($data['id_pedido'] ?? ''));
$estadoNuevo = strtoupper(trim((string) ($data['estado_nuevo'] ?? '')));
$observacion = trim((string) ($data['observacion'] ?? '')) ?: null;

if ($idPedido === '' || $estadoNuevo === '') {
    torielResponder(['ok' => false, 'mensaje' => 'Faltan el ID del pedido o el estado nuevo.'], 422);
}
if (!in_array($estadoNuevo, ['EN_PREPARACION', 'ENVIADO', 'ENTREGADO', 'CANCELADO'], true)) {
    torielResponder(['ok' => false, 'mensaje' => 'Estado no permitido desde este endpoint.'], 422);
}

try {
    $st = $pdo->prepare('SELECT FN_ACTUALIZAR_ESTADO_PEDIDO(:id_pedido, :nit_pyme, :id_usuario, :estado_nuevo, :observacion)');
    $st->execute([
        ':id_pedido'    => $idPedido,
        ':nit_pyme'     => $ctx['nit_pyme'],
        ':id_usuario'   => $ctx['id_usuario'],
        ':estado_nuevo' => $estadoNuevo,
        ':observacion'  => $observacion,
    ]);
    $st->fetchColumn();
    torielResponder(['ok' => true]);

} catch (PDOException $e) {
    error_log('TORIEL ACTUALIZAR ESTADO PEDIDO: ' . $e->getMessage());
    torielResponder(['ok' => false, 'mensaje' => torielMensajeDB($e)], 422);
}