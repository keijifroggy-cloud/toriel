<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/../con_db/db_config.php';
$pdo = getConexionDB();

function responder(array $payload, int $status = 200): void {
    http_response_code($status);
    echo json_encode($payload);
    exit;
}

// El RUT y la Cámara de Comercio se solicitan después,
// cuando el admin acepta la solicitud (php/empresas/subir_documentos.php).
$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) {
    responder(['ok' => false, 'error' => 'Datos inválidos.'], 400);
}

$nit               = trim($body['nit'] ?? '');
$razonSocial       = trim($body['nombrePyme'] ?? '');
$idCiudad          = (int)($body['idCiudad'] ?? 0);
$direccion         = trim($body['direccion'] ?? '');
$telefono          = trim($body['telefono'] ?? '');
$documento         = trim($body['documento'] ?? '');
$nombresContacto   = trim($body['nombresContacto'] ?? '');
$apellidosContacto = trim($body['apellidosContacto'] ?? '');
$idCategoria       = (int)($body['idCategoria'] ?? 0);
$correo            = trim($body['correo'] ?? '');
$password          = (string)($body['password'] ?? '');
$fechaNacContacto  = trim($body['fechaNacimientoContacto'] ?? '');

$errores = [];
if (!preg_match('/^\d{7,10}-\d$/', $nit))              $errores[] = 'NIT inválido (requiere dígito de verificación, ej: 900123456-7).';
if (mb_strlen($razonSocial) < 2)                       $errores[] = 'Razón social inválida.';
if ($idCiudad <= 0)                                    $errores[] = 'Ciudad inválida.';
if (mb_strlen($direccion) < 5)                         $errores[] = 'Dirección inválida.';
if (!preg_match('/^3\d{9}$/', $telefono))              $errores[] = 'Teléfono inválido.';
if (!preg_match('/^\d{6,10}$/', $documento))           $errores[] = 'Documento del encargado inválido.';
if (mb_strlen($nombresContacto) < 2 || mb_strlen($apellidosContacto) < 2) $errores[] = 'Datos del contacto incompletos.';
if ($idCategoria <= 0)                                 $errores[] = 'Categoría inválida.';
if (!filter_var($correo, FILTER_VALIDATE_EMAIL))       $errores[] = 'Correo inválido.';
if (mb_strlen($password) < 8)                          $errores[] = 'Contraseña muy corta.';

$fecha = DateTime::createFromFormat('Y-m-d', $fechaNacContacto);
if (!$fecha) {
    $errores[] = 'Fecha de nacimiento del encargado inválida.';
} elseif ((new DateTime())->diff($fecha)->y < 18) {
    $errores[] = 'El encargado debe ser mayor de 18 años.';
}

if ($errores) {
    responder(['ok' => false, 'error' => implode(' ', $errores)], 400);
}

// Verificación explícita de duplicados ANTES de intentar el INSERT, con
// mensajes puntuales por campo. Nota: si una solicitud fue rechazada
// (admin_rechazar_pyme.php borra la fila de TAB_EMPRESAS), el NIT queda
// libre de nuevo y esta verificación lo permite sin problema.
try {
    $stmt = $pdo->prepare('SELECT 1 FROM TAB_EMPRESAS WHERE NIT_PYME = :nit');
    $stmt->execute([':nit' => $nit]);
    if ($stmt->fetch()) {
        responder(['ok' => false, 'error' => 'Ya existe una empresa registrada con este NIT en TORIEL.'], 409);
    }

    $stmt = $pdo->prepare('SELECT 1 FROM TAB_EMPRESAS WHERE LOWER(NOM_PYME) = LOWER(:nom)');
    $stmt->execute([':nom' => $razonSocial]);
    if ($stmt->fetch()) {
        responder(['ok' => false, 'error' => 'Ya existe una empresa registrada con ese nombre.'], 409);
    }

    $stmt = $pdo->prepare('SELECT 1 FROM TAB_USUARIOS WHERE CORREO_USUARIO = :correo');
    $stmt->execute([':correo' => $correo]);
    if ($stmt->fetch()) {
        responder(['ok' => false, 'error' => 'Ese correo electrónico ya está registrado.'], 409);
    }

    $stmt = $pdo->prepare('SELECT 1 FROM TAB_USUARIOS WHERE ID_USUARIO = :doc');
    $stmt->execute([':doc' => $documento]);
    if ($stmt->fetch()) {
        responder(['ok' => false, 'error' => 'Ese número de documento ya está registrado.'], 409);
    }
} catch (PDOException $e) {
    error_log('registro_pyme.php (verificación duplicados): ' . $e->getMessage());
    responder(['ok' => false, 'error' => 'No se pudo verificar la disponibilidad de tus datos. Intenta de nuevo.'], 500);
}

$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare('SELECT 1 FROM TAB_CIUDADES WHERE ID_CIUDAD = :id');
    $stmt->execute([':id' => $idCiudad]);
    if (!$stmt->fetch()) throw new RuntimeException('Ciudad no encontrada.');

    $stmt = $pdo->prepare('SELECT 1 FROM TAB_CATEGORIAS_EMPRESA WHERE ID_CATEGORIA = :id');
    $stmt->execute([':id' => $idCategoria]);
    if (!$stmt->fetch()) throw new RuntimeException('Categoría no encontrada.');

    // 1) TAB_EMPRESAS — nace PENDIENTE (RUT y Cámara se piden tras aceptar la solicitud).
    // CORREGIDO: antes se insertaba FALSE en IND_ESTADO_EMPRESA (VARCHAR con CHECK de
    // textos), lo que PostgreSQL rechaza.
    $stmt = $pdo->prepare("
        INSERT INTO TAB_EMPRESAS
            (NIT_PYME, NOM_PYME, ID_CIUDAD, DIRECCION_PYME, NUM_TELEF_CEL,
             NOMBRES_CONTACTO, APELLIDOS_CONTACTO, ID_CATEGORIA, IND_ESTADO_EMPRESA)
        VALUES (:nit, :nom, :ciudad, :dir, :tel, :nombres, :apellidos, :cat, 'PENDIENTE')
    ");
    $stmt->execute([
        ':nit' => $nit, ':nom' => $razonSocial, ':ciudad' => $idCiudad, ':dir' => $direccion,
        ':tel' => $telefono, ':nombres' => $nombresContacto, ':apellidos' => $apellidosContacto,
        ':cat' => $idCategoria,
    ]);

    // 2) TAB_USUARIOS — rol PYME, INACTIVO hasta que se apruebe la empresa
    $hash = password_hash($password, PASSWORD_BCRYPT);
    $stmt = $pdo->prepare("
        INSERT INTO TAB_USUARIOS
            (ID_USUARIO, ID_ROL, NIT_PYME, CORREO_USUARIO, CLAVE_USUARIO,
             ESTADO_USUARIO, IND_ACEPTO_TERMINOS, FECHA_ACEPTO_TERMINOS)
        VALUES (:doc, 'PYME', :nit, :correo, :hash, FALSE, TRUE, CURRENT_TIMESTAMP(0))
    ");
    $stmt->execute([':doc' => $documento, ':nit' => $nit, ':correo' => $correo, ':hash' => $hash]);

    // 3) TAB_PERFILES del encargado (IND_TIPO_DOC=1 ⇒ Cédula de Ciudadanía por defecto)
    $stmt = $pdo->prepare("
        INSERT INTO TAB_PERFILES
            (ID_USUARIO, ID_CIUDAD, NOMBRES, APELLIDOS, FECHA_NACIMIENTO,
             IND_TIPO_DOC, NUM_TELEF_CEL, DIRECCION)
        VALUES (:doc, :ciudad, :nombres, :apellidos, :fecha, 1, :tel, :dir)
    ");
    $stmt->execute([
        ':doc' => $documento, ':ciudad' => $idCiudad, ':nombres' => $nombresContacto,
        ':apellidos' => $apellidosContacto, ':fecha' => $fechaNacContacto,
        ':tel' => $telefono, ':dir' => $direccion,
    ]);

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    if ($e instanceof PDOException && $e->getCode() === '23505') {
        responder(['ok' => false, 'error' => 'Ese NIT, correo o documento ya está registrado.'], 409);
    }
    error_log('registro_pyme.php: ' . $e->getMessage());
    responder(['ok' => false, 'error' => 'No se pudo enviar la solicitud.'], 500);
}

// No se inicia sesión: la cuenta queda inactiva hasta que el admin la apruebe.
responder(['ok' => true, 'mensaje' => 'Solicitud enviada. Si es aceptada, te pediremos el RUT y la Cámara de Comercio para verificar tu empresa.']);