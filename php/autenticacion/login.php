<?php
/**
 * login.php — TORIEL
 * Endpoint único de login, compartido por login() (tab cliente) y
 * loginRestringido() (modales admin/pyme) — igual que el comentario
 * de login.js: "admin_login.php sigue siendo un único endpoint
 * compartido".
 *
 * La restricción de rol (solo dejar pasar 'admin' por el modal admin,
 * etc.) la hace login.js del lado del cliente después de recibir la
 * respuesta — este endpoint solo autentica, no filtra por rol.
 *
 * [FIX] PostgreSQL guarda los nombres de columna sin comillas en
 * minúsculas, así que PDO::fetch() devuelve las claves del array en
 * minúsculas. Todo el acceso a $row de aquí en adelante usa minúsculas.
 *
 * [FIX] _registrarIntento() usa bindValue(..., PDO::PARAM_BOOL) para
 * EXITOSO, porque con PDO::ATTR_EMULATE_PREPARES => false un booleano
 * de PHP pasado directo en execute() se manda como cadena vacía en vez
 * de como booleano, y Postgres lo rechaza.
 *
 * [NUEVO] Ahora, además de $_SESSION, crea una sesión por token
 * (TAB_SESIONES vía crearSesion() en con_db/auth.php) y la devuelve
 * como `token` en la respuesta JSON, para que auth.js la use con
 * authFetch()/Authorization: Bearer en endpoints como mis_permisos.php
 * y asignar_rol.php.
 */
ini_set('display_errors', 1);
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');
session_start();

require __DIR__ . '/../con_db/db_config.php';
require __DIR__ . '/../con_db/auth.php';

$body = json_decode(file_get_contents('php://input'), true) ?? [];
$correo = trim($body['correo'] ?? '');
$password = (string) ($body['password'] ?? '');

if ($correo === '' || $password === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Correo y contraseña son obligatorios.']);
    exit;
}

$pdo = getConexionDB();

const MAX_INTENTOS = 5;
const MINUTOS_BLOQUEO = 15;

$ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
$userAgent = substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 255);

function _registrarIntento(PDO $pdo, string $correo, ?string $idUsuario, string $ip, ?string $userAgent, bool $exitoso): void {
    $stmt = $pdo->prepare('
        INSERT INTO TAB_INTENTOS_LOGIN (CORREO_INTENTADO, ID_USUARIO, IP_ORIGEN, USER_AGENT, EXITOSO)
        VALUES (:correo, :id_usuario, :ip, :ua, :exitoso)
    ');
    $stmt->bindValue(':correo', $correo, PDO::PARAM_STR);
    $stmt->bindValue(':id_usuario', $idUsuario, $idUsuario === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
    $stmt->bindValue(':ip', $ip, PDO::PARAM_STR);
    $stmt->bindValue(':ua', $userAgent, $userAgent === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
    $stmt->bindValue(':exitoso', $exitoso, PDO::PARAM_BOOL);
    $stmt->execute();
}

$stmt = $pdo->prepare('
    SELECT u.ID_USUARIO, u.ID_ROL, u.NIT_PYME, u.CORREO_USUARIO, u.CLAVE_USUARIO, u.ESTADO_USUARIO,
           u.FECHA_ACEPTO_TERMINOS, u.INTENTOS_FALLIDOS, u.BLOQUEADO_HASTA,
           p.NOMBRES, p.APELLIDOS, p.NUM_TELEF_CEL, p.DIRECCION
    FROM TAB_USUARIOS u
    LEFT JOIN TAB_PERFILES p ON p.ID_USUARIO = u.ID_USUARIO
    WHERE LOWER(TRIM(u.CORREO_USUARIO)) = LOWER(:correo)
');
$stmt->execute(['correo' => $correo]);
$row = $stmt->fetch();

// ── Bloqueo temporal por fuerza bruta ──
if ($row && $row['bloqueado_hasta'] && strtotime($row['bloqueado_hasta']) > time()) {
    _registrarIntento($pdo, $correo, $row['id_usuario'], $ip, $userAgent, false);
    http_response_code(429);
    echo json_encode(['ok' => false, 'error' => 'Demasiados intentos fallidos. Intenta de nuevo en unos minutos.']);
    exit;
}

// Mensaje genérico a propósito: no revelar si falló el correo o la clave
if (!$row || !password_verify($password, $row['clave_usuario'])) {
    if ($row) {
        $intentos = (int) $row['intentos_fallidos'] + 1;
        $bloqueoHasta = $intentos >= MAX_INTENTOS
            ? (new DateTime())->modify('+' . MINUTOS_BLOQUEO . ' minutes')->format('Y-m-d H:i:s')
            : null;

        $pdo->prepare('UPDATE TAB_USUARIOS SET INTENTOS_FALLIDOS = :intentos, BLOQUEADO_HASTA = :bloqueo WHERE ID_USUARIO = :id')
            ->execute(['intentos' => $intentos, 'bloqueo' => $bloqueoHasta, 'id' => $row['id_usuario']]);
    }
    _registrarIntento($pdo, $correo, $row['id_usuario'] ?? null, $ip, $userAgent, false);

    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Correo o contraseña incorrectos.']);
    exit;
}

if (!$row['estado_usuario']) {
    _registrarIntento($pdo, $correo, $row['id_usuario'], $ip, $userAgent, false);
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Tu cuenta aún no ha sido aprobada por un administrador.']);
    exit;
}

// ── Login exitoso: resetear contador y registrar ──────────────────
$pdo->prepare('UPDATE TAB_USUARIOS SET INTENTOS_FALLIDOS = 0, BLOQUEADO_HASTA = NULL WHERE ID_USUARIO = :id')
    ->execute(['id' => $row['id_usuario']]);
_registrarIntento($pdo, $correo, $row['id_usuario'], $ip, $userAgent, true);

// ── Mapa de códigos de rol, según TAB_ROLES real: ADMIN / PYME / CLIEN ──
$mapaRoles = ['CLIEN' => 'cliente', 'PYME' => 'pyme', 'ADMIN' => 'admin'];
$rolCrudo = trim($row['id_rol']); // trim por si CHAR(5) viene con padding de espacios
$rol = $mapaRoles[$rolCrudo] ?? strtolower($rolCrudo);

$nombreCompleto = trim(($row['nombres'] ?? '') . ' ' . ($row['apellidos'] ?? ''));

$usuario = [
    'id'           => $row['id_usuario'],
    'nitPyme'      => $row['nit_pyme'], // null salvo para rol PYME — es el NIT de la empresa, NO el id del empleado
    'nombre'       => $nombreCompleto !== '' ? $nombreCompleto : $row['correo_usuario'],
    'email'        => $row['correo_usuario'],
    'rol'          => $rol,
    'telefono'     => $row['num_telef_cel'],
    'direccion'    => $row['direccion'],
    'miembroDesde' => $row['fecha_acepto_terminos'],
];

// ── Sesión clásica por cookie (se mantiene por compatibilidad) ──
$_SESSION['toriel_usuario'] = $usuario;

// ── Sesión por token (TAB_SESIONES), para endpoints con requireAuth() ──
$token = crearSesion($pdo, $row['id_usuario']);

echo json_encode(['ok' => true, 'usuario' => $usuario, 'token' => $token]);