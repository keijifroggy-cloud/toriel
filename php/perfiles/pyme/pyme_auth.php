<?php
/**
 * pyme_auth.php — TORIEL   (va en php/con_db/, junto a auth.php)
 *
 * Utilidades comunes de los endpoints de la EMPRESA (rol PYME), para no repetir
 * el mismo bloque de autenticación en cada archivo.
 *
 *   requirePyme($pdo)          → ['id_usuario' => ..., 'nit_pyme' => ...]
 *   torielMensajeDB($e)        → texto seguro para mostrar al usuario
 *
 * Reemplaza el patrón anterior, que leía $_SESSION['toriel_usuario'] y usaba el
 * NIT de la empresa como si fuera el ID del usuario. Son dos datos distintos:
 *   - ID_USUARIO = quién hace la acción (queda en historiales y auditoría)
 *   - NIT_PYME   = a qué empresa pertenece (filtra TODOS los datos que ve)
 */
require_once __DIR__ . '/auth.php';

function requirePyme(PDO $pdo): array
{
    // Valida token, sesión vigente, usuario activo y rol PYME; si falla responde 401/403 y termina.
    $u  = requireAuth($pdo, ['PYME']);
    $st = $pdo->prepare('SELECT NIT_PYME FROM TAB_USUARIOS WHERE ID_USUARIO = :u');
    $st->execute([':u' => $u['id_usuario']]);
    $nit = $st->fetchColumn();

    if (empty($nit)) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'mensaje' => 'Tu cuenta no tiene una empresa (NIT) asociada.']);
        exit;
    }
    return ['id_usuario' => $u['id_usuario'], 'nit_pyme' => $nit];
}

/**
 * Los errores de negocio de las funciones SQL (RAISE EXCEPTION 'PEDIDO_NO_ENCONTRADO')
 * son mensajes pensados para el usuario. Cualquier otro error de la base (columna
 * inexistente, FK, etc.) es interno: se registra en el log y NO se le muestra al cliente.
 */
function torielMensajeDB(PDOException $e): string
{
    $sqlstate = $e->errorInfo[0] ?? '';
    $texto    = (string) ($e->errorInfo[2] ?? '');

    if ($sqlstate === 'P0001' && preg_match('/^ERROR:\s+(.+?)(\R|$)/', $texto, $m)) {
        return trim($m[1]);
    }
    return 'No se pudo completar la operación. Intenta de nuevo.';
}

/** Responde JSON y termina. */
function torielResponder(array $datos, int $http = 200): void
{
    http_response_code($http);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

/** Exige el método HTTP indicado. */
function torielExigirMetodo(string $metodo): void
{
    if ($_SERVER['REQUEST_METHOD'] !== $metodo) {
        torielResponder(['ok' => false, 'mensaje' => 'Método no permitido.'], 405);
    }
}