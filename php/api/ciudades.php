<?php
/**
 * ciudades.php — TORIEL
 *
 *   ciudades.php                      → todas las ciudades
 *   ciudades.php?id_departamento=11   → ciudades de un departamento
 *   ciudades.php?id_ciudad=5          → una sola ciudad (para deducir su código postal)
 *
 * Siempre responde JSON, incluso si falla la conexión o la configuración.
 */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=600'); // catálogo de referencia
ini_set('display_errors', '0');               // un warning HTML rompería el JSON

function torielResponder(int $codigo, array $payload): void
{
    http_response_code($codigo);
    // INVALID_UTF8_SUBSTITUTE: si la BD entrega tildes en otra codificación,
    // json_encode() devolvería false y la respuesta saldría VACÍA.
    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($json === false) {
        error_log('TORIEL CIUDADES JSON ERROR: ' . json_last_error_msg());
        $json = '{"ok":false,"mensaje":"No se pudo codificar la respuesta."}';
    }
    echo $json;
    exit;
}

$config = __DIR__ . '/../con_db/db_config.php';
if (!is_file($config)) {
    error_log('TORIEL CIUDADES: no se encuentra ' . $config);
    torielResponder(500, ['ok' => false, 'mensaje' => 'Configuración del servidor incompleta.']);
}
require $config;

function torielMapearCiudad(array $c): array
{
    $c   = array_change_key_case($c, CASE_UPPER);
    $zip = trim((string)($c['VAL_ZIP'] ?? ''));
    return [
        'id_ciudad'        => (int)$c['ID_CIUDAD'],
        'nom_ciudad'       => $c['NOM_CIUDAD'],
        'id_departamento'  => (int)$c['ID_DEPARTAMENTO'],
        'nom_departamento' => $c['NOM_DEPARTAMENTO'],
        // null si la ciudad no tiene código cargado: el frontend solo en ese
        // caso pide el código manualmente.
        'cod_postal'       => $zip !== '' ? $zip : null,
    ];
}

$idDepartamento = $_GET['id_departamento'] ?? null;
$idCiudad       = $_GET['id_ciudad'] ?? null;

foreach (['id_departamento' => $idDepartamento, 'id_ciudad' => $idCiudad] as $nombre => $valor) {
    if ($valor !== null && $valor !== '' && !ctype_digit((string)$valor)) {
        torielResponder(422, ['ok' => false, 'mensaje' => "$nombre no es válido."]);
    }
}

$sqlBase = '
    SELECT c.ID_CIUDAD, c.NOM_CIUDAD, c.ID_DEPARTAMENTO, d.NOM_DEPARTAMENTO, c.VAL_ZIP
    FROM TAB_CIUDADES c
    JOIN TAB_DEPARTAMENTOS d ON d.ID_DEPARTAMENTO = c.ID_DEPARTAMENTO';

try {
    $pdo = getConexionDB();

    if ($idCiudad !== null && $idCiudad !== '') {
        $stmt = $pdo->prepare($sqlBase . ' WHERE c.ID_CIUDAD = :id');
        $stmt->execute([':id' => (int)$idCiudad]);
    } elseif ($idDepartamento !== null && $idDepartamento !== '') {
        $stmt = $pdo->prepare($sqlBase . ' WHERE c.ID_DEPARTAMENTO = :id ORDER BY c.NOM_CIUDAD');
        $stmt->execute([':id' => (int)$idDepartamento]);
    } else {
        $stmt = $pdo->query($sqlBase . ' ORDER BY d.NOM_DEPARTAMENTO, c.NOM_CIUDAD');
    }

    $ciudades = array_map('torielMapearCiudad', $stmt->fetchAll(PDO::FETCH_ASSOC));
    torielResponder(200, ['ok' => true, 'ciudades' => $ciudades]);
} catch (Throwable $e) { // PDOException y también errores de db_config / driver
    error_log('TORIEL CIUDADES ERROR: ' . $e->getMessage());
    torielResponder(500, ['ok' => false, 'mensaje' => 'Error en el servidor.']);
}