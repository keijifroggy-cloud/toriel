<?php
/**
 * obtener_stock.php — TORIEL
 * Stock (TAB_INVENTARIOS) de la PYME logueada, cruzado con tela, color y
 * almacén, para la sección "Mi Stock" de perfilpyme.js. Antes no
 * existía. La privacidad del inventario ("que solo puede ver la pyme")
 * queda garantizada por el filtro NIT_PYME = :nit_pyme, aplicado sobre
 * TAB_INVENTARIOS directamente (que además tiene NIT_PYME en su PK), no
 * solo sobre las tablas con las que hace join.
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

try {
    $pdo = getConexionDB();

    $stmt = $pdo->prepare('
        SELECT
            i.ID_ALMACEN, alm.NOM_ALMACEN,
            i.ID_TELA, t.NOM_TELA,
            i.ID_COLOR_HEXA, col.NOM_COLOR,
            i.CANTIDAD_EN_STOCK, i.STOCK_MINIMO, i.PUNTO_REORDEN, i.STOCK_MAXIMO
        FROM TAB_INVENTARIOS i
        JOIN TAB_TELAS t     ON t.ID_TELA = i.ID_TELA AND t.NIT_PYME = i.NIT_PYME
        JOIN TAB_COLORES col ON col.ID_COLOR_HEXA = i.ID_COLOR_HEXA
        JOIN TAB_ALMACENES alm ON alm.ID_ALMACEN = i.ID_ALMACEN AND alm.NIT_PYME = i.NIT_PYME
        WHERE i.NIT_PYME = :nit_pyme
        ORDER BY t.NOM_TELA, col.NOM_COLOR
    ');
    $stmt->execute([':nit_pyme' => $nitPyme]);
    $filas = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode(['ok' => true, 'stock' => $filas], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    error_log('TORIEL OBTENER STOCK PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error consultando tu stock.']);
}