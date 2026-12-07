<?php
/**
 * eliminar_cuenta.php — TORIEL
 * Baja lógica de la cuenta del usuario autenticado: NO se borra el
 * registro de TAB_USUARIOS (evitaría romper llaves foráneas de
 * pedidos, facturas, direcciones, etc.). Se marca ESTADO_USUARIO =
 * FALSE, que requireAuth() ya rechaza en cualquier llamada futura.
 *
 * Restringido a rol CLIEN por ahora: eliminar una cuenta PYME o ADMIN
 * tiene implicaciones distintas (una PYME arrastra su empresa/catálogo)
 * que no están cubiertas por este endpoint todavía.
 */

header('Content-Type: application/json; charset=utf-8');

require __DIR__ . '/../con_db/db_config.php';
require __DIR__ . '/../con_db/auth.php';

$pdo = getConexionDB();
$usuario = requireAuth($pdo, ['CLIEN']);

$body = json_decode(file_get_contents('php://input'), true) ?? [];
$password = (string) ($body['password'] ?? '');

if ($password === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Ingresa tu contraseña para confirmar.']);
    exit;
}

$stmt = $pdo->prepare('SELECT CLAVE_USUARIO FROM TAB_USUARIOS WHERE ID_USUARIO = :id');
$stmt->execute([':id' => $usuario['id_usuario']]);
$row = $stmt->fetch();

if (!$row || !password_verify($password, $row['clave_usuario'])) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Contraseña incorrecta.']);
    exit;
}

$pdo->prepare('UPDATE TAB_USUARIOS SET ESTADO_USUARIO = FALSE WHERE ID_USUARIO = :id')
    ->execute([':id' => $usuario['id_usuario']]);

// Cierra sesión en TODOS los dispositivos: la cuenta queda inutilizable ya.
$pdo->prepare('UPDATE TAB_SESIONES SET REVOCADA = TRUE WHERE ID_USUARIO = :id')
    ->execute([':id' => $usuario['id_usuario']]);

echo json_encode(['ok' => true, 'mensaje' => 'Tu cuenta ha sido eliminada.']);