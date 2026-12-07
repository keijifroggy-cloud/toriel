<?php
/**
 * admin_aceptar_pyme.php — TORIEL
 * Acepta una solicitud de PYME y notifica por correo al contacto registrado
 */
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/admin_auth.php';
require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../utils/mailer.php';

$admin = requireAdmin();
$pdo = getConexionDB();

$input = json_decode(file_get_contents('php://input'), true);
$nit = trim($input['nit'] ?? '');

if (empty($nit)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Falta el NIT']);
    exit;
}

try {
    $pdo->beginTransaction();

    // Verificar que la solicitud existe y está pendiente
    // (traemos también correo y nombre de contacto para el aviso por email)
    $stmt = $pdo->prepare("
        SELECT e.NOM_PYME, e.NOMBRES_CONTACTO, u.CORREO_USUARIO AS correo
        FROM TAB_EMPRESAS e
        JOIN TAB_USUARIOS u ON u.NIT_PYME = e.NIT_PYME AND u.ID_ROL = 'PYME'
        WHERE e.NIT_PYME = :nit AND e.IND_ESTADO_EMPRESA = FALSE
    ");
    $stmt->execute([':nit' => $nit]);
    $empresa = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$empresa) {
        $pdo->rollBack();
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Solicitud no encontrada o ya procesada']);
        exit;
    }

    // ✅ Activar empresa
    $pdo->prepare("UPDATE TAB_EMPRESAS SET IND_ESTADO_EMPRESA = TRUE WHERE NIT_PYME = :nit")
        ->execute([':nit' => $nit]);

    // ✅ Activar usuario PYME
    $pdo->prepare("UPDATE TAB_USUARIOS SET ESTADO_USUARIO = TRUE WHERE NIT_PYME = :nit AND ID_ROL = 'PYME'")
        ->execute([':nit' => $nit]);

    // ✅ Registrar en auditoría
    $pdo->prepare("
        INSERT INTO TAB_AUDITORIA_SISTEMA
            (NOMBRE_TABLA, TIPO_OPERACION, USUARIO_ACCION, LLAVE_PRIMARIA_REG, VALORES_NUEVOS)
        VALUES
            ('TAB_EMPRESAS', 'UPDATE', :admin, :nit, 'Aceptada por administrador')
    ")->execute([
        ':admin' => $admin['id'] ?? $admin['email'] ?? 'admin',
        ':nit' => $nit
    ]);

    $pdo->commit();

    // ✅ Notificar por correo. Si el envío falla, no se revierte la
    // aprobación: solo queda registrado el error en el log del servidor.
    enviarCorreoEstadoPyme(
        $empresa['correo'],
        $empresa['NOM_PYME'],
        true,
        '',
        $empresa['NOMBRES_CONTACTO'] ?? ''
    );

    echo json_encode(['ok' => true, 'mensaje' => 'PYME aceptada correctamente']);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('TORIEL ACEPTAR PYME ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Error al aceptar: ' . $e->getMessage()]);
}