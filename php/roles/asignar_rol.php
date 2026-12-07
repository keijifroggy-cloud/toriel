<?php
/**
 * asignar_rol.php — TORIEL
 * Cambia el ID_ROL de un usuario. Solo el admin puede usarlo.
 * Conecta FN_VALIDAR_ROL antes del UPDATE.
 *
 * OJO con CHK_PYME_NIT en TAB_USUARIOS: si el nuevo rol es 'PYME',
 * la fila DEBE tener NIT_PYME (y si no es PYME, NIT_PYME debe quedar
 * NULL). Por eso este endpoint pide nit_pyme solo cuando aplica y
 * limpia la columna en el resto de los casos.
 */
header('Content-Type: application/json');
session_start();

require __DIR__ . '/db_config.php';

$usuarioSesion = $_SESSION['toriel_usuario'] ?? null;
if (!$usuarioSesion || $usuarioSesion['rol'] !== 'admin') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Sesión de administrador requerida.']);
    exit;
}

$data = json_decode(file_get_contents('php://input'), true) ?? [];

$idUsuario = trim((string)($data['id_usuario'] ?? ''));
$nuevoRol  = trim(strtoupper((string)($data['nuevo_rol'] ?? '')));
$nitPyme   = trim((string)($data['nit_pyme'] ?? '')) ?: null;

if ($idUsuario === '' || $nuevoRol === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Faltan campos obligatorios.']);
    exit;
}

if ($nuevoRol === 'PYME' && $nitPyme === null) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'El rol PYME requiere indicar el NIT de la empresa (nit_pyme).']);
    exit;
}

try {
    $pdo = getConexionDB();

    // ── FN_VALIDAR_ROL(wid_rol) ──
    $stmtValidar = $pdo->prepare('SELECT FN_VALIDAR_ROL(:rol)');
    $stmtValidar->execute([':rol' => $nuevoRol]);
    if (!$stmtValidar->fetchColumn()) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'mensaje' => 'El rol indicado no existe en el catálogo (TAB_ROLES).']);
        exit;
    }

    $stmtUpdate = $pdo->prepare('
        UPDATE TAB_USUARIOS
        SET ID_ROL = :rol,
            NIT_PYME = :nit_pyme
        WHERE ID_USUARIO = :id_usuario
    ');
    $stmtUpdate->execute([
        ':rol'        => $nuevoRol,
        ':nit_pyme'   => $nuevoRol === 'PYME' ? $nitPyme : null,
        ':id_usuario' => $idUsuario,
    ]);

    if ($stmtUpdate->rowCount() === 0) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'mensaje' => 'Usuario no encontrado.']);
        exit;
    }

    echo json_encode(['ok' => true]);

} catch (PDOException $e) {
    // Si CHK_PYME_NIT o la FK a TAB_EMPRESAS fallan, Postgres lanza aquí.
    error_log('TORIEL ASIGNAR ROL PDO ERROR: ' . $e->getMessage());
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'No se pudo asignar el rol. Verifica los datos (ej. que el NIT de la PYME exista).']);
}