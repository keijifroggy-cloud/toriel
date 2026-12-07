<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
session_start();

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/correo_helper.php';
$pdo = getConexionDB();

function responder(array $payload, int $status = 200): void {
    http_response_code($status);
    echo json_encode($payload);
    exit;
}

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) {
    responder(['ok' => false, 'error' => 'Datos inválidos.'], 400);
}

// ── 1) Volver a validar TODO en el servidor (nunca confiar en registro.js) ──
$documento = trim($body['documento'] ?? '');
$tipoDoc   = (int)($body['tipo_doc'] ?? 0);
$nombres   = trim($body['nombres'] ?? '');
$apellidos = trim($body['apellidos'] ?? '');
$fechaNac  = trim($body['fecha_nacimiento'] ?? '');
$telefono  = trim($body['telefono'] ?? '');
$idCiudad  = (int)($body['id_ciudad'] ?? 0);
$direccion = trim($body['direccion'] ?? '');
$correo    = trim($body['correo'] ?? '');
$password  = (string)($body['password'] ?? '');
$password2 = (string)($body['password2'] ?? '');

$errores = [];
if (!preg_match('/^\d{6,10}(-\d)?$/', $documento))              $errores[] = 'Documento inválido.';
if (!in_array($tipoDoc, [1, 2], true))                           $errores[] = 'Tipo de documento inválido.';
if (mb_strlen($nombres) < 2 || mb_strlen($nombres) > 80)         $errores[] = 'Nombres inválidos.';
if (mb_strlen($apellidos) < 2 || mb_strlen($apellidos) > 80)     $errores[] = 'Apellidos inválidos.';

$fecha = DateTime::createFromFormat('Y-m-d', $fechaNac);
if (!$fecha) {
    $errores[] = 'Fecha de nacimiento inválida.';
} elseif ((new DateTime())->diff($fecha)->y < 18) {
    $errores[] = 'Debes ser mayor de 18 años.';
}

if (!preg_match('/^3\d{9}$/', $telefono))                        $errores[] = 'Teléfono inválido.';
if ($idCiudad <= 0)                                               $errores[] = 'Selecciona una ciudad válida.';
if ($direccion === '' || mb_strlen($direccion) > 150)            $errores[] = 'Dirección inválida.';
if (!filter_var($correo, FILTER_VALIDATE_EMAIL) || mb_strlen($correo) > 120) $errores[] = 'Correo inválido.';
if (mb_strlen($password) < 8)                                     $errores[] = 'La contraseña debe tener al menos 8 caracteres.';
if ($password !== $password2)                                     $errores[] = 'Las contraseñas no coinciden.';

if ($errores) {
    responder(['ok' => false, 'error' => implode(' ', $errores)], 400);
}

// ── 2) La ciudad debe existir en TAB_CIUDADES ──
$stmt = $pdo->prepare('SELECT 1 FROM TAB_CIUDADES WHERE ID_CIUDAD = :id');
$stmt->execute([':id' => $idCiudad]);
if (!$stmt->fetch()) {
    responder(['ok' => false, 'error' => 'La ciudad seleccionada no existe.'], 400);
}

$hash = password_hash($password, PASSWORD_BCRYPT); // cumple ^\$2[aby]\$\d{2}\$.{53}$

$pdo->beginTransaction();
try {
    // TAB_USUARIOS primero: TAB_PERFILES tiene FK hacia ella
    $stmt = $pdo->prepare("
        INSERT INTO TAB_USUARIOS
            (ID_USUARIO, ID_ROL, NIT_PYME, CORREO_USUARIO, CLAVE_USUARIO,
             IND_ACEPTO_TERMINOS, FECHA_ACEPTO_TERMINOS)
        VALUES (:doc, 'CLIEN', NULL, :correo, :hash, TRUE, CURRENT_TIMESTAMP(0))
    ");
    $stmt->execute([':doc' => $documento, ':correo' => $correo, ':hash' => $hash]);

    $stmt = $pdo->prepare("
        INSERT INTO TAB_PERFILES
            (ID_USUARIO, ID_CIUDAD, NOMBRES, APELLIDOS, FECHA_NACIMIENTO,
             IND_TIPO_DOC, NUM_TELEF_CEL, DIRECCION)
        VALUES (:doc, :ciudad, :nombres, :apellidos, :fecha, :tipoDoc, :tel, :dir)
    ");
    $stmt->execute([
        ':doc' => $documento, ':ciudad' => $idCiudad, ':nombres' => $nombres,
        ':apellidos' => $apellidos, ':fecha' => $fechaNac, ':tipoDoc' => $tipoDoc,
        ':tel' => $telefono, ':dir' => $direccion,
    ]);

    // ── 3) Iniciar sesión de una vez, para poder redirigir ya logueado ──
    // Mismo formato que login.php guarda en $_SESSION['toriel_usuario'],
    // así perfilusuario.php (o cualquier endpoint protegido) reconoce
    // la sesión sin importar si el usuario entró por login o por registro.
    $usuarioSesion = [
        'id'           => $documento,
        'nombre'       => trim($nombres . ' ' . $apellidos),
        'email'        => $correo,
        'rol'          => 'cliente',
        'telefono'     => $telefono,
        'direccion'    => $direccion,
        'miembroDesde' => date('Y-m-d H:i:s'),
    ];

    $pdo->commit();
} catch (PDOException $e) {
    $pdo->rollBack();
    if ($e->getCode() === '23505') { // unique_violation: correo o documento repetido
        responder(['ok' => false, 'error' => 'Ese correo o documento ya está registrado.'], 409);
    }
    error_log('registrar_cliente.php: ' . $e->getMessage());
    responder(['ok' => false, 'error' => 'No se pudo completar el registro.'], 500);
}

$_SESSION['toriel_usuario'] = $usuarioSesion;

// Correo de bienvenida — no bloquea ni revierte el registro si falla
// (enviarCorreo() ya loguea el error internamente y devuelve false).
enviarCorreo($correo, '¡Bienvenido a TORIEL!', plantillaBienvenidaCliente($nombres));

// 'rol' en minúsculas: es el contrato que ya usan login.js
// (usuario.rol !== 'admin' / 'pyme') y redirigirSegunRol() en auth.js.
responder([
    'ok' => true,
    'usuario' => [
        'id'     => $documento,
        'nombre' => $nombres,
        'correo' => $correo,
        'rol'    => 'cliente',
    ],
]);