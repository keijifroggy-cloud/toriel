<?php
/**
 * admin_rechazar_pyme.php — TORIEL
 * Rechaza una solicitud de PYME y notifica por correo al contacto registrado
 */
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/admin_auth.php';
require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../utils/mailer.php';

$admin = requireAdmin();
$pdo = getConexionDB();

$input = json_decode(file_get_contents('php://input'), true);
$nit = trim($input['nit'] ?? '');
$motivo = trim($input['motivo'] ?? '');

if (empty($nit)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Falta el NIT']);
    exit;
}

try {
    $pdo->beginTransaction();

    // Verificar que la solicitud existe
    // IMPORTANTE: traemos correo y nombre de contacto AQUÍ porque más abajo
    // se elimina la fila de TAB_USUARIOS; si no los guardamos ahora, ya no
    // habrá forma de avisarle a la empresa por correo.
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
        echo json_encode(['ok' => false, 'error' => 'Solicitud no encontrada']);
        exit;
    }

    // ✅ Registrar en auditoría
    $pdo->prepare("
        INSERT INTO TAB_AUDITORIA_SISTEMA
            (NOMBRE_TABLA, TIPO_OPERACION, USUARIO_ACCION, LLAVE_PRIMARIA_REG, VALORES_NUEVOS)
        VALUES
            ('TAB_EMPRESAS', 'DELETE', :admin, :nit, :motivo)
    ")->execute([
        ':admin' => $admin['id'] ?? $admin['email'] ?? 'admin',
        ':nit' => $nit,
        ':motivo' => 'Rechazada: ' . ($motivo ?: 'Sin motivo especificado')
    ]);

    // ✅ Eliminar usuario PYME
    $pdo->prepare("DELETE FROM TAB_USUARIOS WHERE NIT_PYME = :nit AND ID_ROL = 'PYME'")
        ->execute([':nit' => $nit]);

    // ✅ Eliminar empresa
    $pdo->prepare("DELETE FROM TAB_EMPRESAS WHERE NIT_PYME = :nit")
        ->execute([':nit' => $nit]);

    $pdo->commit();

    // ✅ Notificar por correo (usamos los datos capturados antes del DELETE).
    // Si el envío falla, no se revierte el rechazo: solo se registra en el log.
    enviarCorreoEstadoPyme(
        $empresa['correo'],
        $empresa['NOM_PYME'],
        false,
        $motivo,
        $empresa['NOMBRES_CONTACTO'] ?? ''
    );

    echo json_encode(['ok' => true, 'mensaje' => 'Solicitud rechazada']);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('TORIEL RECHAZAR PYME ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Error al rechazar: ' . $e->getMessage()]);
}