<?php
/**
 * obtener_tela.php — TORIEL
 * Detalle de UNA tela de la PYME logueada (?id=ID_TELA), para precargar
 * el modal "Editar Tela" en perfilpyme.js (abrirEditarTela()). Antes no
 * existía: el modal de edición nunca se llenaba con datos reales.
 * Ojo con IND_ACTIVA: se permite editar tanto activas como inactivas.
 */
header('Content-Type: application/json; charset=utf-8');
session_start();

require __DIR__ . '/../../../con_db/db_config.php';

$usuarioSesion = $_SESSION['toriel_usuario'] ?? null;
if (!$usuarioSesion || $usuarioSesion['rol'] !== 'pyme') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Sesión de empresa requerida.']);
    exit;
}
$nitPyme = $usuarioSesion['nitPyme'] ?? '';
if ($nitPyme === '') {
    http_response_code(403);
    echo json_encode(['ok' => false, 'mensaje' => 'La sesión no tiene una empresa asociada.']);
    exit;
}
$idTela = trim((string)($_GET['id'] ?? ''));

if ($idTela === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Falta el ID de la tela.']);
    exit;
}

try {
    $pdo = getConexionDB();

    $stmt = $pdo->prepare('
        SELECT ID_TELA, NOM_TELA, PRECIO_UNITARIO_TELA, IND_IVA,
               IND_ACTIVA, DESCRIPCION AS DESCRIPCION_TELA, TIPO_PATRON,
               NOMBRE_ARCHIVO_IMAGEN
        FROM TAB_TELAS
        WHERE ID_TELA = :id_tela AND NIT_PYME = :nit_pyme
    ');
    $stmt->execute([':id_tela' => $idTela, ':nit_pyme' => $nitPyme]);
    $tela = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$tela) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'mensaje' => 'Tela no encontrada.']);
        exit;
    }

    $tela['ind_iva'] = (bool) $tela['ind_iva'];
    $tela['ind_activa'] = (bool) $tela['ind_activa'];

    echo json_encode(['ok' => true, 'tela' => $tela], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    error_log('TORIEL OBTENER TELA PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor.']);
}