<?php
/**
 * admin_login.php — TORIEL
 * Login restringido compartido por ADMIN y PYME.
 */
header('Content-Type: application/json; charset=utf-8');
require __DIR__ . '/db_config.php';
require __DIR__ . '/auth.php';

$data     = json_decode(file_get_contents('php://input'), true);
$correo   = trim($data['correo'] ?? '');
$password = (string)($data['password'] ?? '');

if ($correo === '' || $password === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Correo y contraseña son obligatorios.']);
    exit;
}

$pdo = getConexionDB();

$stmt = $pdo->prepare('
    SELECT u.ID_USUARIO     AS id_usuario,
           u.ID_ROL         AS id_rol,
           u.CORREO_USUARIO AS correo,
           u.CLAVE_USUARIO  AS clave,
           u.ESTADO_USUARIO AS estado_usuario,
           u.NIT_PYME       AS nit_pyme,
           e.IND_ESTADO_EMPRESA AS estado_empresa,
           p.NOMBRES        AS nombres,
           p.APELLIDOS      AS apellidos
    FROM TAB_USUARIOS u
    JOIN TAB_PERFILES p ON p.ID_USUARIO = u.ID_USUARIO
    LEFT JOIN TAB_EMPRESAS e ON e.NIT_PYME = u.NIT_PYME
    WHERE u.CORREO_USUARIO = :correo
      AND TRIM(u.ID_ROL) IN (\'ADMIN\', \'PYME\')
    LIMIT 1
');
$stmt->execute([':correo' => $correo]);
$fila = $stmt->fetch();

$credencialesInvalidas = ['ok' => false, 'error' => 'Acceso denegado.'];

if (!$fila || !password_verify($password, $fila['clave'])) {
    http_response_code(401);
    echo json_encode($credencialesInvalidas);
    exit;
}

if (!$fila['estado_usuario']) {
    http_response_code(403);
    echo json_encode([
        'ok' => false,
        'error' => 'Tu cuenta está inactiva o pendiente de aprobación por el administrador.',
    ]);
    exit;
}

$rol = trim($fila['id_rol']) === 'ADMIN' ? 'admin' : 'pyme';

// Empresas: el acceso depende de la etapa de verificación.
if ($rol === 'pyme' && in_array($fila['estado_empresa'], ['PENDIENTE', 'RECHAZADA', 'SUSPENDIDA'], true)) {
    http_response_code(403);
    echo json_encode([
        'ok' => false,
        'error' => $fila['estado_empresa'] === 'PENDIENTE'
            ? 'Tu solicitud aún está pendiente de aprobación por el administrador.'
            : 'Tu empresa no tiene acceso a la plataforma. Contáctanos para más información.',
    ]);
    exit;
}

$token = crearSesion($pdo, $fila['id_usuario']);

echo json_encode([
    'ok'      => true,
    'token'   => $token,
    'expiraEnHoras' => DURACION_SESION_HORAS,
    'usuario' => [
        'id'      => $fila['id_usuario'],
        'nombre'  => trim($fila['nombres'] . ' ' . $fila['apellidos']),
        'email'   => $fila['correo'],
        'rol'     => $rol,
        'nitPyme' => $fila['nit_pyme'],
        'estadoEmpresa' => $rol === 'pyme' ? $fila['estado_empresa'] : null,
    ],
]);