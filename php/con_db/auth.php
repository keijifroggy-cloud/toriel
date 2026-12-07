<?php
/**
 * auth.php — TORIEL
 * Manejo de sesiones por token (TAB_SESIONES), alterno a $_SESSION.
 * Colócalo junto a db_config.php (carpeta con_db/).
 *
 * Columnas reales de TAB_SESIONES (según BASE_DE_DATOS_TORIEL.sql):
 *   ID_SESION, ID_USUARIO (VARCHAR(13)), TOKEN_HASH (CHAR(64) hex),
 *   FECHA_CREACION, FECHA_EXPIRA, IP_CREACION, USER_AGENT, REVOCADA
 */

const SESION_DURACION_HORAS = 12;

/**
 * Genera un token opaco, guarda su HASH (sha256) en TAB_SESIONES,
 * y devuelve el token en crudo. Esa es la única vez que existe en texto
 * plano — ni la BD ni los logs deben verlo nunca así.
 */
function crearSesion(PDO $pdo, string $idUsuario): string {
    $token  = bin2hex(random_bytes(32)); // 64 caracteres hex
    $hash   = hash('sha256', $token);
    $expira = (new DateTime())->modify('+' . SESION_DURACION_HORAS . ' hours')->format('Y-m-d H:i:s');

    $stmt = $pdo->prepare('
        INSERT INTO TAB_SESIONES (ID_USUARIO, TOKEN_HASH, FECHA_EXPIRA, IP_CREACION, USER_AGENT)
        VALUES (:id_usuario, :hash, :expira, :ip, :ua)
    ');
    $stmt->execute([
        ':id_usuario' => $idUsuario,
        ':hash'       => $hash,
        ':expira'     => $expira,
        ':ip'         => $_SERVER['REMOTE_ADDR'] ?? null,
        ':ua'         => substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 255),
    ]);

    return $token;
}

/**
 * Lee el header Authorization: Bearer <token>, lo valida contra
 * TAB_SESIONES (no expirada, no revocada) y devuelve el usuario con
 * su ID_ROL LEÍDO EN VIVO de TAB_USUARIOS (nunca cacheado en el token).
 * Si $rolesPermitidos no está vacío, exige que el rol esté en esa lista.
 * Códigos de rol tal como están en TAB_ROLES: 'ADMIN', 'PYME', 'CLIEN'.
 */
function requireAuth(PDO $pdo, array $rolesPermitidos = []): array {
    $headers = getallheaders();
    $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';

    if (!preg_match('/^Bearer\s+(.+)$/i', $authHeader, $m)) {
        http_response_code(401);
        echo json_encode(['ok' => false, 'error' => 'No autenticado.']);
        exit;
    }

    $hash = hash('sha256', $m[1]);

    $stmt = $pdo->prepare('
        SELECT u.ID_USUARIO AS id_usuario, u.ID_ROL AS id_rol, u.ESTADO_USUARIO AS estado_usuario
        FROM TAB_SESIONES s
        JOIN TAB_USUARIOS u ON u.ID_USUARIO = s.ID_USUARIO
        WHERE s.TOKEN_HASH = :hash
          AND s.REVOCADA = FALSE
          AND s.FECHA_EXPIRA > NOW()
    ');
    $stmt->execute([':hash' => $hash]);
    $usuario = $stmt->fetch();

    if (!$usuario || !$usuario['estado_usuario']) {
        http_response_code(401);
        echo json_encode(['ok' => false, 'error' => 'Sesión inválida o expirada.']);
        exit;
    }

    $rol = trim($usuario['id_rol']); // CHAR(5) puede venir con padding
    if ($rolesPermitidos && !in_array($rol, $rolesPermitidos, true)) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'No tienes permiso para esta acción.']);
        exit;
    }

    $usuario['id_rol'] = $rol;
    return $usuario;
}

/** Revoca la sesión asociada a un token (usado por logout.php). */
function revocarSesion(PDO $pdo, string $token): void {
    $hash = hash('sha256', $token);
    $pdo->prepare('UPDATE TAB_SESIONES SET REVOCADA = TRUE WHERE TOKEN_HASH = :hash')
        ->execute([':hash' => $hash]);
}