<?php
/**
 * gestion_variantes.php — TORIEL
 * Asocia un color (de TAB_COLORES) a una tela existente de la PYME
 * (TAB_TELA_VARIANTES). Es el paso previo obligatorio antes de poder
 * crear inventario para esa combinación tela+color (TAB_INVENTARIOS
 * tiene FK a TAB_TELA_VARIANTES).
 *
 * Conecta DOS funciones, en cascada:
 *   1) FN_VALIDAR_COLOR_HEXA  → falla rápido si el formato del hex
 *      está mal, sin gastar una consulta a la tabla.
 *   2) FN_VALIDAR_TELA_VARIANTE → valida que el color exista en el
 *      catálogo TAB_COLORES y que la tela exista.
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

$idTela      = trim((string)($data['id_tela'] ?? ''));
$idColorHexa = trim((string)($data['id_color_hexa'] ?? ''));

if ($idTela === '' || $idColorHexa === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Faltan campos obligatorios.']);
    exit;
}

try {
    $pdo = getConexionDB();

    // 1) Formato del color
    $stmtColor = $pdo->prepare('SELECT FN_VALIDAR_COLOR_HEXA(:color)');
    $stmtColor->execute([':color' => $idColorHexa]);
    if (!$stmtColor->fetchColumn()) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'mensaje' => 'El código de color no tiene un formato hexadecimal válido (6 caracteres, 0-9/A-F).']);
        exit;
    }

    // 2) Que el color exista en el catálogo y la tela exista.
    //    OJO: FN_VALIDAR_TELA_VARIANTE en tu .sql valida la existencia de la
    //    tela con "WHERE ID_TELA = wid_tela" SIN filtrar por NIT_PYME. Aquí,
    //    además, se verifica que la tela sea de ESTA pyme (más abajo), porque
    //    la función por sí sola no distingue de qué empresa es la tela.
    $stmtVariante = $pdo->prepare('SELECT FN_VALIDAR_TELA_VARIANTE(:id_tela, :color)');
    $stmtVariante->execute([':id_tela' => $idTela, ':color' => $idColorHexa]);
    if (!$stmtVariante->fetchColumn()) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'mensaje' => 'El color o la tela indicados no son válidos.']);
        exit;
    }

    $stmtTelaPropia = $pdo->prepare('SELECT 1 FROM TAB_TELAS WHERE ID_TELA = :id_tela AND NIT_PYME = :nit_pyme');
    $stmtTelaPropia->execute([':id_tela' => $idTela, ':nit_pyme' => $nitPyme]);
    if (!$stmtTelaPropia->fetch()) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'mensaje' => 'Esa tela no pertenece a tu empresa.']);
        exit;
    }

    $stmtDup = $pdo->prepare('
        SELECT 1 FROM TAB_TELA_VARIANTES
        WHERE ID_TELA = :id_tela AND NIT_PYME = :nit_pyme AND ID_COLOR_HEXA = :color
    ');
    $stmtDup->execute([':id_tela' => $idTela, ':nit_pyme' => $nitPyme, ':color' => strtoupper($idColorHexa)]);
    if ($stmtDup->fetch()) {
        http_response_code(409);
        echo json_encode(['ok' => false, 'mensaje' => 'Esa tela ya tiene registrado ese color.']);
        exit;
    }

    $stmtInsert = $pdo->prepare('
        INSERT INTO TAB_TELA_VARIANTES (ID_TELA, NIT_PYME, ID_COLOR_HEXA)
        VALUES (:id_tela, :nit_pyme, :color)
    ');
    $stmtInsert->execute([
        ':id_tela'  => $idTela,
        ':nit_pyme' => $nitPyme,
        ':color'    => strtoupper($idColorHexa),
    ]);

    echo json_encode(['ok' => true]);

} catch (PDOException $e) {
    error_log('TORIEL GESTION VARIANTES PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor.']);
}