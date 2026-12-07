<?php
/**
 * resolver_incidencia_envio.php — TORIEL   (php/compra/)
 * Caso de uso "Gestionar incidencias de envío" (resolución/cierre). Conecta
 * FN_RESOLVER_INCIDENCIA_ENVIO. estado_nuevo: 'RESUELTA' (notifica al cliente)
 * o 'CERRADA' (archiva sin notificar).
 *
 * [MIGRADO] Token (requirePyme) en vez de $_SESSION. Antes se llamaba
 * resolver_incidencia_pedido.php; el nombre ahora coincide con el comentario
 * del archivo — si tu front lo llama con el nombre viejo, deja una copia o cambia la URL.
 *
 * POST { id_incidencia, estado_nuevo, resolucion }
 */
header('Content-Type: application/json');

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/pyme_auth.php';

torielExigirMetodo('POST');

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$ctx = requirePyme($pdo);

$data         = json_decode(file_get_contents('php://input'), true) ?? [];
$idIncidencia = trim((string) ($data['id_incidencia'] ?? ''));
$estadoNuevo  = strtoupper(trim((string) ($data['estado_nuevo'] ?? '')));
$resolucion   = trim((string) ($data['resolucion'] ?? ''));

if ($idIncidencia === '' || $resolucion === '' || !in_array($estadoNuevo, ['RESUELTA', 'CERRADA'], true)) {
    torielResponder(['ok' => false, 'mensaje' => 'Faltan campos obligatorios o el estado debe ser RESUELTA o CERRADA.'], 422);
}

try {
    $st = $pdo->prepare('SELECT FN_RESOLVER_INCIDENCIA_ENVIO(:id_incidencia, :nit_pyme, :estado_nuevo, :resolucion, :id_usuario)');
    $st->execute([
        ':id_incidencia' => $idIncidencia,
        ':nit_pyme'      => $ctx['nit_pyme'],
        ':estado_nuevo'  => $estadoNuevo,
        ':resolucion'    => $resolucion,
        ':id_usuario'    => $ctx['id_usuario'],
    ]);
    $st->fetchColumn();
    torielResponder(['ok' => true]);

} catch (PDOException $e) {
    error_log('TORIEL RESOLVER INCIDENCIA: ' . $e->getMessage());
    torielResponder(['ok' => false, 'mensaje' => torielMensajeDB($e)], 422);
}