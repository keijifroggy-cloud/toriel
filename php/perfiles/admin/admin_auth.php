<?php
/**
 * admin_auth.php — TORIEL
 * Verifica que el usuario sea administrador autenticado
 */

require_once __DIR__ . '/../con_db/db_config.php';

function requireAdmin(): array
{
    $token = _extraerTokenBearer();

    if ($token === null || $token === '') {
        http_response_code(401);
        echo json_encode(['ok' => false, 'error' => 'No autorizado. Token requerido.']);
        exit;
    }

    try {
        $pdo = getConexionDB();
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => 'Error de conexión a la base de datos: ' . $e->getMessage()]);
        exit;
    }

    $tokenHash = hash('sha256', $token);

    // ✅ PostgreSQL: usar NOW() en lugar de NOW() sin paréntesis (funciona igual)
    $stmt = $pdo->prepare('
        SELECT u.ID_USUARIO AS id,
               u.CORREO_USUARIO AS email,
               u.ID_ROL AS id_rol,
               u.ESTADO_USUARIO AS estado_usuario
        FROM TAB_SESIONES s
        JOIN TAB_USUARIOS u ON u.ID_USUARIO = s.ID_USUARIO
        WHERE s.TOKEN_HASH = :hash
          AND s.REVOCADA = FALSE
          AND s.FECHA_EXPIRA > NOW()
        LIMIT 1
    ');
    $stmt->execute(['hash' => $tokenHash]);
    $fila = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$fila || trim($fila['id_rol']) !== 'ADMIN' || !$fila['estado_usuario']) {
        http_response_code(401);
        echo json_encode(['ok' => false, 'error' => 'No autorizado. Se requiere rol ADMIN.']);
        exit;
    }

    return [
        'id' => $fila['id'],
        'email' => $fila['email'],
        'rol' => 'admin',
    ];
}

function _extraerTokenBearer(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? null;

    if (!$header && function_exists('getallheaders')) {
        $headers = getallheaders();
        $header = $headers['Authorization'] ?? $headers['authorization'] ?? null;
    }

    if (!$header || !preg_match('/^Bearer\s+(.+)$/i', trim($header), $m)) {
        return null;
    }

    return trim($m[1]);
}