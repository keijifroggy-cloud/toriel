<?php
/**
 * recuperar_password.php — TORIEL
 * Paso 1 de la recuperación de contraseña.
 *
 * Genera un código numérico de 6 dígitos, guarda SOLO su hash SHA-256
 * en TAB_TOKENS_RECUPERACION (TIPO_TOKEN='RESET_CLAVE') y lo envía por
 * correo al usuario. El código en texto plano NUNCA se guarda en BD.
 *
 * Por seguridad, la respuesta es genérica sin importar si el correo
 * existe o no (no revela qué correos están registrados).
 *
 * ══════════ SOLO MODO DESARROLLO ══════════
 * Mientras no haya envío real de correo (función enviarCorreoCodigo()
 * más abajo), este endpoint también devuelve `codigo` en el JSON para
 * poder probar el flujo. QUITA ese campo del array de respuesta en
 * cuanto conectes un servicio SMTP/PHPMailer real.
 * ═══════════════════════════════════════════
 */

ini_set('display_errors', 1);
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');

require __DIR__ . '/../con_db/db_config.php';

const DURACION_CODIGO_MIN = 10;      // minutos de validez del código
const ESPERA_REENVIO_SEG  = 60;      // anti-spam: tiempo mínimo entre solicitudes

$body   = json_decode(file_get_contents('php://input'), true) ?? [];
$correo = trim($body['correo'] ?? '');

if ($correo === '' || !preg_match('/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/', $correo)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Ingresa un correo válido.']);
    exit;
}

$pdo = getConexionDB();
$ip  = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';

// Mensaje genérico que se devuelve SIEMPRE, exista o no el correo.
$mensajeGenerico = 'Si el correo existe, te enviaremos un código de verificación.';

$stmt = $pdo->prepare('SELECT ID_USUARIO FROM TAB_USUARIOS WHERE LOWER(TRIM(CORREO_USUARIO)) = LOWER(:correo)');
$stmt->execute(['correo' => $correo]);
$usuario = $stmt->fetch();

if (!$usuario) {
    // No revelamos que el correo no existe.
    echo json_encode(['ok' => true, 'mensaje' => $mensajeGenerico]);
    exit;
}

$idUsuario = $usuario['id_usuario'];

// ── Anti-spam: no dejar pedir otro código si acaban de pedir uno ──
$stmt = $pdo->prepare("
    SELECT FECHA_CREACION FROM TAB_TOKENS_RECUPERACION
    WHERE ID_USUARIO = :id AND TIPO_TOKEN = 'RESET_CLAVE' AND NOT USADO
      AND FECHA_CREACION > NOW() - INTERVAL '" . ESPERA_REENVIO_SEG . " seconds'
    ORDER BY FECHA_CREACION DESC LIMIT 1
");
$stmt->execute(['id' => $idUsuario]);
if ($stmt->fetch()) {
    http_response_code(429);
    echo json_encode(['ok' => false, 'error' => 'Espera un momento antes de solicitar otro código.']);
    exit;
}

// ── Invalidar códigos anteriores sin usar (solo el último código sirve) ──
$pdo->prepare("
    UPDATE TAB_TOKENS_RECUPERACION SET USADO = TRUE, FECHA_USO = NOW()
    WHERE ID_USUARIO = :id AND TIPO_TOKEN = 'RESET_CLAVE' AND NOT USADO
")->execute(['id' => $idUsuario]);

// ── Generar código de 6 dígitos (con ceros a la izquierda si aplica) ──
$codigo     = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
$codigoHash = hash('sha256', $codigo);

$stmt = $pdo->prepare("
    INSERT INTO TAB_TOKENS_RECUPERACION (ID_USUARIO, TOKEN_HASH, TIPO_TOKEN, FECHA_EXPIRA, IP_SOLICITUD)
    VALUES (:id, :hash, 'RESET_CLAVE', NOW() + INTERVAL '" . DURACION_CODIGO_MIN . " minutes', :ip)
");
$stmt->execute(['id' => $idUsuario, 'hash' => $codigoHash, 'ip' => $ip]);

// ── Envío real de correo (implementa esto con PHPMailer / tu SMTP) ──
function enviarCorreoCodigo(string $correo, string $codigo): bool {
    // Ejemplo con PHPMailer (requiere composer require phpmailer/phpmailer):
    //
    // $mail = new PHPMailer\PHPMailer\PHPMailer(true);
    // $mail->isSMTP();
    // $mail->Host       = 'smtp.tu-proveedor.com';
    // $mail->SMTPAuth   = true;
    // $mail->Username   = 'no-reply@toriel.com';
    // $mail->Password   = getenv('SMTP_PASSWORD');
    // $mail->SMTPSecure = PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS;
    // $mail->Port       = 587;
    // $mail->setFrom('no-reply@toriel.com', 'TORIEL');
    // $mail->addAddress($correo);
    // $mail->Subject = 'Tu código de recuperación — TORIEL';
    // $mail->Body    = "Tu código de verificación es: $codigo\nVence en " . DURACION_CODIGO_MIN . " minutos.";
    // return $mail->send();

    return true; // placeholder mientras no hay SMTP configurado
}

enviarCorreoCodigo($correo, $codigo);

$respuesta = ['ok' => true, 'mensaje' => $mensajeGenerico];

// ══════════ SOLO MODO DESARROLLO — quitar en producción ══════════
$respuesta['codigo'] = $codigo;
// ═══════════════════════════════════════════════════════════════

echo json_encode($respuesta);