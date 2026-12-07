<?php
/**
 * obtener_incidencias_envio.php — TORIEL   (php/compra/)
 * Listado de incidencias de envío de la empresa. Esta es la ÚNICA versión vigente
 * (había tres copias distintas del archivo).
 *
 * [MIGRADO] Token (requirePyme) en vez de $_SESSION; ya no usa el ID del usuario
 * como si fuera el NIT.
 *
 * GET ?estado=ABIERTA   (opcional; por defecto ABIERTA + EN_PROCESO)
 */
header('Content-Type: application/json');

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/pyme_auth.php';

torielExigirMetodo('GET');

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$ctx = requirePyme($pdo);

$estadoFiltro = strtoupper(trim((string) ($_GET['estado'] ?? '')));

try {
    $sql = 'SELECT ID_INCIDENCIA, ID_PEDIDO, TIPO_INCIDENCIA, DESCRIPCION, ESTADO_INCIDENCIA,
                   ID_USUARIO_REPORTA, ID_USUARIO_RESUELVE, RESOLUCION, FECHA_REPORTE, FECHA_RESOLUCION
              FROM TAB_INCIDENCIAS_ENVIO
             WHERE NIT_PYME = :nit_pyme';
    $params = [':nit_pyme' => $ctx['nit_pyme']];

    if ($estadoFiltro !== '') {
        $sql .= ' AND ESTADO_INCIDENCIA = :estado';
        $params[':estado'] = $estadoFiltro;
    } else {
        $sql .= " AND ESTADO_INCIDENCIA IN ('ABIERTA', 'EN_PROCESO')";
    }
    $sql .= ' ORDER BY FECHA_REPORTE DESC';

    $st = $pdo->prepare($sql);
    $st->execute($params);
    torielResponder(['ok' => true, 'incidencias' => array_map(fn($f) => array_change_key_case($f, CASE_LOWER), $st->fetchAll(PDO::FETCH_ASSOC))]);

} catch (PDOException $e) {
    error_log('TORIEL INCIDENCIAS ENVIO: ' . $e->getMessage());
    torielResponder(['ok' => false, 'mensaje' => 'Error en el servidor.'], 500);
}