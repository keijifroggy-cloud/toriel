<?php
/**
 * registrar_incidencia_envio.php — TORIEL   (php/compra/)
 * Caso de uso "Gestionar incidencias de envío" (creación). Conecta
 * FN_REGISTRAR_INCIDENCIA_ENVIO, que exige que el pedido ya esté en
 * EN_PREPARACION, ENVIADO o ENTREGADO.
 *
 * [MIGRADO] Token (requirePyme) en vez de $_SESSION; NIT e ID de usuario separados.
 *
 * POST { id_pedido, tipo_incidencia, descripcion }
 * TIPO_INCIDENCIA: 1 Retraso, 2 Producto dañado, 3 Extravío, 4 Dirección incorrecta, 5 Otro
 */
header('Content-Type: application/json');

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/pyme_auth.php';

torielExigirMetodo('POST');

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$ctx = requirePyme($pdo);

$data           = json_decode(file_get_contents('php://input'), true) ?? [];
$idPedido       = trim((string) ($data['id_pedido'] ?? ''));
$tipoIncidencia = (int) ($data['tipo_incidencia'] ?? 0);
$descripcion    = trim((string) ($data['descripcion'] ?? ''));

if ($idPedido === '' || $tipoIncidencia < 1 || $tipoIncidencia > 5 || $descripcion === '') {
    torielResponder(['ok' => false, 'mensaje' => 'Faltan campos obligatorios o el tipo de incidencia es inválido.'], 422);
}

try {
    $st = $pdo->prepare('SELECT FN_REGISTRAR_INCIDENCIA_ENVIO(:id_pedido, :nit_pyme, :tipo, :descripcion, :id_usuario)');
    $st->execute([
        ':id_pedido'   => $idPedido,
        ':nit_pyme'    => $ctx['nit_pyme'],
        ':tipo'        => $tipoIncidencia,
        ':descripcion' => $descripcion,
        ':id_usuario'  => $ctx['id_usuario'],
    ]);
    torielResponder(['ok' => true, 'id_incidencia' => $st->fetchColumn()]);

} catch (PDOException $e) {
    error_log('TORIEL REGISTRAR INCIDENCIA: ' . $e->getMessage());
    torielResponder(['ok' => false, 'mensaje' => torielMensajeDB($e)], 422);
}