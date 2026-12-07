<?php
/**
 * crear_usuario_restringido.php — TORIEL
 *
 * Crea (o resetea la contraseña de) una cuenta ADMIN o PYME en TAB_USUARIOS.
 * El acceso administrador solo se activa manualmente desde el servidor.
 *
 * USO (desde terminal, en la carpeta /php):
 *   php crear_usuario_restringido.php ADMIN admin@toriel.com "MiClaveSegura123" 1010101010
 *   php crear_usuario_restringido.php PYME  pyme@toriel.com  "OtraClave456"     9090909090 "900123456-7"
 *
 * Argumentos: <ROL: ADMIN|PYME> <correo> <password> <documento 6-10 dígitos> [NIT (obligatorio si PYME)]
 *
 * Reglas del esquema que respeta este script:
 *   - CHK_USUARIO_PYME_NIT: PYME exige NIT_PYME (y la empresa debe existir en
 *     TAB_EMPRESAS); ADMIN exige NIT_PYME = NULL.
 *   - La columna del correo es CORREO_USUARIO (no existe NOM_USUARIO).
 *
 * Si el documento ya existe, actualiza rol, correo y contraseña (sirve para "resetear")
 * y limpia el bloqueo por intentos fallidos.
 *
 * Nota: para las PYME normales NO uses este script; entran por registro_pyme.php y
 * las activa el admin desde su panel. Esto es solo para casos manuales/de soporte.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Este script solo puede ejecutarse desde la línea de comandos.');
}

require __DIR__ . '/../con_db/db_config.php';

[$_, $rol, $correo, $password, $documento, $nit] = $argv + [null, null, null, null, null, null];

$rol = strtoupper((string) $rol);
if (!in_array($rol, ['ADMIN', 'PYME'], true)) {
    exit("Error: el rol debe ser ADMIN o PYME.\n");
}
if (!filter_var($correo, FILTER_VALIDATE_EMAIL) || strlen((string) $correo) > 120) {
    exit("Error: correo inválido.\n");
}
if (strlen((string) $password) < 8) {
    exit("Error: la contraseña debe tener al menos 8 caracteres.\n");
}
if (!preg_match('/^\d{6,10}$/', (string) $documento)) {
    exit("Error: el documento debe tener entre 6 y 10 dígitos.\n");
}

if ($rol === 'PYME') {
    if (!preg_match('/^\d{7,10}-\d$/', (string) $nit)) {
        exit("Error: para el rol PYME debes pasar un NIT válido como 5.º argumento (ej: 900123456-7).\n");
    }
} else {
    $nit = null; // ADMIN no puede tener NIT_PYME
}

$pdo  = getConexionDB();
$hash = password_hash($password, PASSWORD_BCRYPT);

// Validación explícita (el esquema no tiene función FN_VALIDAR_ROL: se consulta la tabla).
$stmt = $pdo->prepare('SELECT 1 FROM TAB_ROLES WHERE ID_ROL = :rol');
$stmt->execute([':rol' => $rol]);
if (!$stmt->fetch()) {
    exit("Error: el rol \"$rol\" no está registrado en TAB_ROLES.\n");
}

if ($rol === 'PYME') {
    $stmt = $pdo->prepare('SELECT 1 FROM TAB_EMPRESAS WHERE NIT_PYME = :nit');
    $stmt->execute([':nit' => $nit]);
    if (!$stmt->fetch()) {
        exit("Error: no existe una empresa con NIT $nit en TAB_EMPRESAS.\n");
    }
}

$stmt = $pdo->prepare('
    INSERT INTO TAB_USUARIOS (ID_USUARIO, ID_ROL, NIT_PYME, CORREO_USUARIO, CLAVE_USUARIO, ESTADO_USUARIO)
    VALUES (:id, :rol, :nit, :correo, :clave, TRUE)
    ON CONFLICT (ID_USUARIO) DO UPDATE
        SET ID_ROL            = EXCLUDED.ID_ROL,
            NIT_PYME          = EXCLUDED.NIT_PYME,
            CORREO_USUARIO    = EXCLUDED.CORREO_USUARIO,
            CLAVE_USUARIO     = EXCLUDED.CLAVE_USUARIO,
            ESTADO_USUARIO    = TRUE,
            INTENTOS_FALLIDOS = 0,
            BLOQUEADO_HASTA   = NULL
');

try {
    $stmt->execute([
        ':id'     => $documento,
        ':rol'    => $rol,
        ':nit'    => $nit,
        ':correo' => $correo,
        ':clave'  => $hash,
    ]);
    echo "✓ Cuenta $rol creada/actualizada para $correo (documento $documento).\n";
} catch (PDOException $e) {
    if ($e->getCode() === '23505') {
        echo "Error: ese correo (o el NIT, si es PYME) ya está asignado a otra cuenta.\n";
    } else {
        echo "Error al guardar: " . $e->getMessage() . "\n";
    }
}