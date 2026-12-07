<?php
/**
 * restablecer_password.php — TORIEL
 * Paso 2 de la recuperación de contraseña.
 *
 * Recibe correo + código de 6 dígitos + nueva contraseña. Verifica el
 * código contra TAB_TOKENS_RECUPERACION (comparando hashes, nunca en
 * texto plano), actualiza CLAVE_USUARIO, marca el código como usado y
 * revoca TODAS las sesiones activas del usuario (no hay "sesión
 * actual" que conservar, a diferencia de cambiar_password.php).
 */

ini_set('display_errors', 1);
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');

require __DIR__ . '/../con_db/db_config.php';

$body           = json_decode(file_get_contents('php://input'), true) ?? [];
$correo         = trim($body['correo'] ?? '');
$codigo         = trim($body['codigo'] ?? '');
$passwordNueva  = (string) ($body['password_nueva'] ?? '');
$passwordNueva2 = (string) ($body['password_nueva2'] ?? '');

if ($correo === '' || $codigo === '' || $passwordNueva === '' || $passwordNueva2 === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Completa todos los campos.']);
    exit;
}

if (!preg_match('/^\d{6}$/', $codigo)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'El código debe tener 6 dígitos.']);
    exit;
}

if ($passwordNueva !== $passwordNueva2) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Las contraseñas no coinciden.']);
    exit;
}

if (strlen($passwordNueva) < 8) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'La nueva contraseña debe tener al menos 8 caracteres.']);
    exit;
}

$pdo = getConexionDB();

$stmt = $pdo->prepare('SELECT ID_USUARIO FROM TAB_USUARIOS WHERE LOWER(TRIM(CORREO_USUARIO)) = LOWER(:correo)');
$stmt->execute(['correo' => $correo]);
$usuario = $stmt->fetch();

// Mensaje genérico: no revelamos si el problema fue el correo o el código.
$errorGenerico = 'Código incorrecto o expirado. Solicita uno nuevo.';

if (!$usuario) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => $errorGenerico]);
    exit;
}

$idUsuario  = $usuario['id_usuario'];
$codigoHash = hash('sha256', $codigo);

$stmt = $pdo->prepare("
    SELECT ID_TOKEN FROM TAB_TOKENS_RECUPERACION
    WHERE ID_USUARIO = :id
      AND TOKEN_HASH = :hash
      AND TIPO_TOKEN = 'RESET_CLAVE'
      AND NOT USADO
      AND FECHA_EXPIRA > NOW()
    LIMIT 1
");
$stmt->execute(['id' => $idUsuario, 'hash' => $codigoHash]);
$token = $stmt->fetch();

if (!$token) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => $errorGenerico]);
    exit;
}

$hashNuevo = password_hash($passwordNueva, PASSWORD_BCRYPT);

$pdo->beginTransaction();
try {
    $pdo->prepare('UPDATE TAB_USUARIOS SET CLAVE_USUARIO = :hash, INTENTOS_FALLIDOS = 0, BLOQUEADO_HASTA = NULL WHERE ID_USUARIO = :id')
        ->execute(['hash' => $hashNuevo, 'id' => $idUsuario]);

    $pdo->prepare('UPDATE TAB_TOKENS_RECUPERACION SET USADO = TRUE, FECHA_USO = NOW() WHERE ID_TOKEN = :id_token')
        ->execute(['id_token' => $token['id_token']]);

    // Reset de contraseña = se cierra sesión en TODOS los dispositivos
    // (aquí no hay "sesión actual" que conservar, el usuario no estaba logueado).
    $pdo->prepare('UPDATE TAB_SESIONES SET REVOCADA = TRUE WHERE ID_USUARIO = :id')
        ->execute(['id' => $idUsuario]);

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'No se pudo restablecer la contraseña. Intenta de nuevo.']);
    exit;
}

echo json_encode(['ok' => true, 'mensaje' => 'Contraseña restablecida correctamente. Ya puedes iniciar sesión.']);