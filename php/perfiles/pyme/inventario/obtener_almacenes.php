<?php
/**
 * obtener_almacenes.php — TORIEL
 * Lista los almacenes (TAB_ALMACENES) que pertenecen a la PYME logueada.
 * Se usa para poblar el <select id="telaAlmacen"> y el selector de almacén
 * del ingreso de stock inicial. Nunca se listan almacenes de otras PYME.
 */
header('Content-Type: application/json; charset=utf-8');
session_start();

require __DIR__ . '/../../../con_db/db_config.php';

$usuarioSesion = $_SESSION['toriel_usuario'] ?? null;
if (!$usuarioSesion || $usuarioSesion['rol'] !== 'pyme') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Sesión de empresa requerida.']);
    exit;
}
$nitPyme = $usuarioSesion['nitPyme'] ?? '';
if ($nitPyme === '') {
    http_response_code(403);
    echo json_encode(['ok' => false, 'mensaje' => 'La sesión no tiene una empresa asociada.']);
    exit;
}

try {
    $pdo = getConexionDB();

    // LEFT JOIN porque almacenes creados antes del ALTER de punto físico
    // pueden tener ID_CIUDAD nulo.
    $stmt = $pdo->prepare('
        SELECT a.ID_ALMACEN, a.NOM_ALMACEN, a.TIPO_ALMACEN,
               a.ID_CIUDAD, a.DIRECCION_ALMACEN, a.TELEFONO_ALMACEN,
               c.NOM_CIUDAD
        FROM TAB_ALMACENES a
        LEFT JOIN TAB_CIUDADES c ON c.ID_CIUDAD = a.ID_CIUDAD
        WHERE a.NIT_PYME = :nit_pyme
        ORDER BY a.NOM_ALMACEN
    ');
    $stmt->execute([':nit_pyme' => $nitPyme]);
    $almacenes = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode(['ok' => true, 'almacenes' => array_map(function ($a) {
        return [
            'id_almacen'        => $a['ID_ALMACEN'],
            'nom_almacen'       => $a['NOM_ALMACEN'],
            'tipo_almacen'      => $a['TIPO_ALMACEN'], // 'PT' = Producto Terminado, 'TR' = Tránsito/Materia prima
            'id_ciudad'         => $a['ID_CIUDAD'],
            'nom_ciudad'        => $a['NOM_CIUDAD'],
            'direccion_almacen' => $a['DIRECCION_ALMACEN'],
            'telefono_almacen'  => $a['TELEFONO_ALMACEN'],
        ];
    }, $almacenes)], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    error_log('TORIEL OBTENER ALMACENES PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor.']);
}