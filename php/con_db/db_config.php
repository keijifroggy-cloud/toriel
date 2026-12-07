<?php
/**
 * db_config.php — TORIEL
 * Conexión centralizada a PostgreSQL (hosting remoto).
 *
 */
if (!defined('DB_HOST'))    define('DB_HOST', 'localhost');
if (!defined('DB_PORT'))    define('DB_PORT', '5432');
if (!defined('DB_NAME'))    define('DB_NAME', 'db_toriel');
if (!defined('DB_USER'))    define('DB_USER', 'ytolosa');       // o el usuario que creaste
if (!defined('DB_PASS'))    define('DB_PASS', 'toriel2026*');
if (!defined('DB_SSLMODE')) define('DB_SSLMODE', 'prefer');

// Base pública del sitio, usada por rutas_imagenes.php para armar URLs
// absolutas de imágenes (ej. https://midominio.com/img/telas/...).
// Si el dominio cambia, solo se toca esta línea.
if (!defined('APP_BASE_URL')) define('APP_BASE_URL', 'https://web.adsoserver.site/Toriel');

/**
 * Devuelve una única conexión PDO reutilizable (patrón singleton simple).
 * Cualquier script que necesite la BD hace: $pdo = getConexionDB();
 */
function getConexionDB(): PDO {
    static $pdo = null;

    if ($pdo === null) {
        try {
            $dsn = sprintf(
                'pgsql:host=%s;port=%s;dbname=%s;sslmode=%s',
                DB_HOST, DB_PORT, DB_NAME, DB_SSLMODE
            );
            $pdo = new PDO($dsn, DB_USER, DB_PASS, [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ]);
        } catch (PDOException $e) {
            error_log('DB CONNECT ERROR: ' . $e->getMessage());
            http_response_code(500);
            header('Content-Type: application/json');
            echo json_encode([
                'ok' => false,
                'error' => 'No se pudo conectar a la base de datos.',
                'detalle' => $e->getMessage(),
                'codigo' => $e->getCode()
            ]);
            exit;
        }
    }

    return $pdo;
}

/**
 * Llama a una función SQL que devuelve BOOLEAN (ej. FN_VALIDAR_CLIENTE) y
 * regresa el resultado como bool de PHP. Úsala como respaldo NO EVADIBLE
 * después de validar en PHP (que da mensajes específicos al usuario) —
 * si alguien llama al endpoint sin pasar por el formulario, esta capa
 * lo bloquea igual, aunque el mensaje que demos sea genérico
 * (las funciones usan RAISE NOTICE, que no llega hasta PHP vía PDO).
 *
 * @param string $expresionSQL Ej: "FN_VALIDAR_CLIENTE(:id, :ciudad, :nombres, ...)"
 * @param array  $params       Parámetros nombrados para el prepare()
 */
function llamarValidacionSQL(PDO $pdo, string $expresionSQL, array $params): bool {
    $stmt = $pdo->prepare("SELECT $expresionSQL AS resultado");
    $stmt->execute($params);
    $fila = $stmt->fetch();
    return $fila ? filter_var($fila['resultado'], FILTER_VALIDATE_BOOLEAN) : false;
}