<?php
/**
 * restaurar_tela.php — TORIEL
 * Reactiva una tela que la PYME había desactivado (ver desactivar_tela.php).
 */
header('Content-Type: application/json');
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

$data = json_decode(file_get_contents('php://input'), true) ?? [];
$idTela = trim($data['id_tela'] ?? '');

if ($idTela === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Falta el ID de la tela.']);
    exit;
}

try {
    $pdo = getConexionDB();

    $stmt = $pdo->prepare('
        UPDATE TAB_TELAS
        SET IND_ACTIVA = TRUE
        WHERE ID_TELA = :id_tela AND NIT_PYME = :nit_pyme
    ');
    $stmt->execute([':id_tela' => $idTela, ':nit_pyme' => $nitPyme]);

    if ($stmt->rowCount() === 0) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'mensaje' => 'Tela no encontrada.']);
        exit;
    }

    echo json_encode(['ok' => true]);

} catch (PDOException $e) {
    error_log('TORIEL RESTAURAR TELA PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor.']);
}