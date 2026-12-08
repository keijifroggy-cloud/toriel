<?php
header('Content-Type: application/json; charset=utf-8');
session_start();

require __DIR__ . '/../../../con_db/db_config.php';

$usuario = $_SESSION['toriel_usuario'] ?? null;
$nitPyme = is_array($usuario) && ($usuario['rol'] ?? '') === 'pyme'
    ? trim((string) ($usuario['nitPyme'] ?? ''))
    : '';
if ($nitPyme === '') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Sesión de empresa requerida.']);
    exit;
}

try {
    $pdo = getConexionDB();
    $st = $pdo->prepare(
        "SELECT p.ID_PROVEEDOR, p.NOM_PROVEEDOR, c.NOM_CIUDAD
           FROM TAB_PROVEEDORES p
           JOIN TAB_CIUDADES c ON c.ID_CIUDAD = p.ID_CIUDAD
          WHERE p.NIT_PYME = :nit
          ORDER BY p.NOM_PROVEEDOR"
    );
    $st->execute([':nit' => $nitPyme]);
    $proveedores = array_map(function (array $fila): array {
        return array_change_key_case($fila, CASE_LOWER);
    }, $st->fetchAll(PDO::FETCH_ASSOC));

    echo json_encode(['ok' => true, 'proveedores' => $proveedores], JSON_UNESCAPED_UNICODE);
} catch (PDOException $e) {
    error_log('TORIEL OBTENER PROVEEDORES: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'No se pudieron consultar los proveedores.']);
}
