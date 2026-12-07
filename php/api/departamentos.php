<?php
/**
 * departamentos.php — TORIEL
 * Catálogo público de TAB_DEPARTAMENTOS para el primer <select> de la cascada
 * Departamento → Ciudad (registro de cliente, registro PYME, checkout y
 * formularios de perfilpyme.js). Es un catálogo de referencia: no exige sesión.
 * Siempre responde JSON, incluso si falla la conexión o la configuración.
 */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=600');
ini_set('display_errors', '0');

function torielResponder(int $codigo, array $payload): void
{
    http_response_code($codigo);
    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($json === false) {
        error_log('TORIEL DEPARTAMENTOS JSON ERROR: ' . json_last_error_msg());
        $json = '{"ok":false,"mensaje":"No se pudo codificar la respuesta."}';
    }
    echo $json;
    exit;
}

$config = __DIR__ . '/../con_db/db_config.php';
if (!is_file($config)) {
    error_log('TORIEL DEPARTAMENTOS: no se encuentra ' . $config);
    torielResponder(500, ['ok' => false, 'mensaje' => 'Configuración del servidor incompleta.']);
}
require $config;

try {
    $pdo  = getConexionDB();
    $stmt = $pdo->query('
        SELECT ID_DEPARTAMENTO, NOM_DEPARTAMENTO
        FROM TAB_DEPARTAMENTOS
        ORDER BY NOM_DEPARTAMENTO
    ');

    $departamentos = array_map(function ($d) {
        $d = array_change_key_case($d, CASE_UPPER);
        return [
            'id_departamento'  => (int)$d['ID_DEPARTAMENTO'],
            'nom_departamento' => $d['NOM_DEPARTAMENTO'],
        ];
    }, $stmt->fetchAll(PDO::FETCH_ASSOC));

    torielResponder(200, ['ok' => true, 'departamentos' => $departamentos]);
} catch (Throwable $e) {
    error_log('TORIEL DEPARTAMENTOS ERROR: ' . $e->getMessage());
    torielResponder(500, ['ok' => false, 'mensaje' => 'Error en el servidor.']);
}