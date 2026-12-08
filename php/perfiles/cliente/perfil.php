<?php
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../con_db/db_config.php';
require_once __DIR__ . '/../../con_db/auth.php';

function responderPerfil(array $datos, int $estado = 200): void
{
    http_response_code($estado);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$usuario = requireAuth($pdo, ['CLIEN']);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $st = $pdo->prepare(
        "SELECT p.NOMBRES, p.APELLIDOS, p.NUM_TELEF_CEL, p.DIRECCION, u.CORREO_USUARIO
           FROM TAB_PERFILES p
           JOIN TAB_USUARIOS u ON u.ID_USUARIO = p.ID_USUARIO
          WHERE p.ID_USUARIO = :usuario"
    );
    $st->execute([':usuario' => $usuario['id_usuario']]);
    $perfil = $st->fetch(PDO::FETCH_ASSOC);
    if (!$perfil) {
        responderPerfil(['ok' => false, 'mensaje' => 'No se encontró el perfil del cliente.'], 404);
    }
    responderPerfil(['ok' => true, 'perfil' => array_change_key_case($perfil, CASE_LOWER)]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responderPerfil(['ok' => false, 'mensaje' => 'Método no permitido.'], 405);
}

$entrada = json_decode(file_get_contents('php://input'), true);
$entrada = is_array($entrada) ? $entrada : [];
$nombres = trim((string) ($entrada['nombres'] ?? ''));
$apellidos = trim((string) ($entrada['apellidos'] ?? ''));
$telefono = trim((string) ($entrada['telefono'] ?? ''));
$direccion = trim((string) ($entrada['direccion'] ?? ''));
$largo = static function (string $valor): int {
    return function_exists('mb_strlen') ? mb_strlen($valor, 'UTF-8') : strlen($valor);
};

if ($largo($nombres) < 2 || $largo($nombres) > 80 || $largo($apellidos) < 2 || $largo($apellidos) > 80) {
    responderPerfil(['ok' => false, 'mensaje' => 'Nombres y apellidos deben tener entre 2 y 80 caracteres.'], 422);
}
if ($telefono !== '' && !preg_match('/^[0-9+().\-\s]{7,20}$/', $telefono)) {
    responderPerfil(['ok' => false, 'mensaje' => 'El teléfono no tiene un formato válido.'], 422);
}
if ($largo($direccion) < 5 || $largo($direccion) > 255) {
    responderPerfil(['ok' => false, 'mensaje' => 'La dirección debe tener entre 5 y 255 caracteres.'], 422);
}

try {
    $st = $pdo->prepare(
        'UPDATE TAB_PERFILES
            SET NOMBRES = :nombres, APELLIDOS = :apellidos,
                NUM_TELEF_CEL = :telefono, DIRECCION = :direccion
          WHERE ID_USUARIO = :usuario'
    );
    $st->execute([
        ':nombres' => $nombres,
        ':apellidos' => $apellidos,
        ':telefono' => $telefono,
        ':direccion' => $direccion,
        ':usuario' => $usuario['id_usuario'],
    ]);
    if ($st->rowCount() !== 1) {
        $check = $pdo->prepare('SELECT 1 FROM TAB_PERFILES WHERE ID_USUARIO = :usuario');
        $check->execute([':usuario' => $usuario['id_usuario']]);
        if (!$check->fetchColumn()) {
            responderPerfil(['ok' => false, 'mensaje' => 'No se encontró el perfil del cliente.'], 404);
        }
    }
    responderPerfil([
        'ok' => true,
        'perfil' => [
            'nombres' => $nombres,
            'apellidos' => $apellidos,
            'telefono' => $telefono,
            'direccion' => $direccion,
        ],
        'mensaje' => 'Perfil actualizado correctamente.',
    ]);
} catch (PDOException $e) {
    error_log('TORIEL ACTUALIZAR PERFIL CLIENTE: ' . $e->getMessage());
    responderPerfil(['ok' => false, 'mensaje' => 'No se pudo actualizar el perfil. Intenta de nuevo.'], 500);
}
