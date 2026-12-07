<?php
/**
 * obtener_incidencias_envio.php — TORIEL
 * Caso de uso "Gestionar incidencias de envío" (listado). Consulta directa,
 * misma lógica que obtener_historial_pedidos.php.
 *
 * GET ?estado=ABIERTA   (opcional; por defecto trae ABIERTA + EN_PROCESO,
 *                         que es lo que la PYME necesita atender primero)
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
$nitPyme = $usuarioSesion['id'];

$estadoFiltro = strtoupper(trim((string)($_GET['estado'] ?? '')));

try {
    $pdo = getConexionDB();

    $sql = '
        SELECT ID_INCIDENCIA, ID_PEDIDO, TIPO_INCIDENCIA, DESCRIPCION, ESTADO_INCIDENCIA,
               ID_USUARIO_REPORTA, ID_USUARIO_RESUELVE, RESOLUCION, FECHA_REPORTE, FECHA_RESOLUCION
          FROM TAB_INCIDENCIAS_ENVIO
         WHERE NIT_PYME = :nit_pyme
    ';
    $params = [':nit_pyme' => $nitPyme];

    if ($estadoFiltro !== '') {
        $sql .= ' AND ESTADO_INCIDENCIA = :estado';
        $params[':estado'] = $estadoFiltro;
    } else {
        $sql .= " AND ESTADO_INCIDENCIA IN ('ABIERTA', 'EN_PROCESO')";
    }

    $sql .= ' ORDER BY FECHA_REPORTE DESC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    echo json_encode(['ok' => true, 'incidencias' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);

} catch (PDOException $e) {
    error_log('TORIEL INCIDENCIAS ENVIO PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor.']);
}