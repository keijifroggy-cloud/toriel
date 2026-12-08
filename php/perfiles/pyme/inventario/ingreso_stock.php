<?php
header('Content-Type: application/json; charset=utf-8');
session_start();

require __DIR__ . '/../../../con_db/db_config.php';

$usuario = $_SESSION['toriel_usuario'] ?? null;
$nitPyme = is_array($usuario) && ($usuario['rol'] ?? '') === 'pyme'
    ? trim((string) ($usuario['nitPyme'] ?? ''))
    : '';
$idUsuario = is_array($usuario) ? trim((string) ($usuario['id'] ?? '')) : '';
if ($nitPyme === '' || $idUsuario === '') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Sesión de empresa requerida.']);
    exit;
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'mensaje' => 'Método no permitido.']);
    exit;
}

$data = json_decode(file_get_contents('php://input'), true);
$data = is_array($data) ? $data : [];
$idProveedor = trim((string) ($data['id_proveedor'] ?? ''));
$idAlmacen = trim((string) ($data['id_almacen'] ?? ''));
$detalles = $data['detalles'] ?? null;
if ($idProveedor === '' || $idAlmacen === '' || !is_array($detalles) || count($detalles) === 0 || count($detalles) > 100) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Selecciona proveedor y almacén e incluye al menos un detalle de stock.']);
    exit;
}

$filasSql = [];
$params = [
    ':proveedor' => $idProveedor,
    ':almacen' => $idAlmacen,
    ':nit' => $nitPyme,
    ':usuario' => $idUsuario,
];
$vistos = [];
foreach ($detalles as $indice => $detalle) {
    if (!is_array($detalle)) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'mensaje' => 'Uno de los detalles de stock no es válido.']);
        exit;
    }

    $tela = trim((string) ($detalle['id_tela'] ?? ''));
    $color = strtoupper(trim((string) ($detalle['id_color_hexa'] ?? '')));
    $cantidad = $detalle['cantidad_ingresada'] ?? null;
    $precio = $detalle['precio_compra'] ?? null;
    $minimo = $detalle['stock_minimo'] ?? null;
    $reorden = $detalle['punto_reorden'] ?? null;
    $maximo = $detalle['stock_maximo'] ?? null;
    $clave = $tela . '|' . $color;

    if ($tela === '' || !preg_match('/^[0-9A-F]{6}$/', $color)
        || !is_numeric($cantidad) || (float) $cantidad <= 0
        || !is_numeric($precio) || (float) $precio < 0
        || !is_numeric($minimo) || !is_numeric($reorden) || !is_numeric($maximo)
        || !((float) $minimo < (float) $reorden && (float) $reorden < (float) $maximo)
        || isset($vistos[$clave])) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'mensaje' => 'Revisa tela, color, cantidad, precio y umbrales de inventario.']);
        exit;
    }
    $vistos[$clave] = true;

    $sufijo = (string) $indice;
    $filasSql[] = 'ROW(:tela_' . $sufijo . ', :color_' . $sufijo . ', :cantidad_' . $sufijo
        . ', :precio_' . $sufijo . ', :minimo_' . $sufijo . ', :reorden_' . $sufijo
        . ', :maximo_' . $sufijo . ')::TIPO_DETALLE_INGRESO';
    $params[':tela_' . $sufijo] = $tela;
    $params[':color_' . $sufijo] = $color;
    $params[':cantidad_' . $sufijo] = (float) $cantidad;
    $params[':precio_' . $sufijo] = (float) $precio;
    $params[':minimo_' . $sufijo] = (float) $minimo;
    $params[':reorden_' . $sufijo] = (float) $reorden;
    $params[':maximo_' . $sufijo] = (float) $maximo;
}

try {
    $pdo = getConexionDB();
    $stmt = $pdo->prepare(
        'SELECT FN_REGISTRAR_INGRESO_STOCK(
            :proveedor, :almacen, :nit, :usuario,
            ARRAY[' . implode(', ', $filasSql) . ']'
        . ')'
    );
    $stmt->execute($params);
    $idIngreso = $stmt->fetchColumn();

    echo json_encode(['ok' => true, 'id_ingreso' => $idIngreso], JSON_UNESCAPED_UNICODE);
} catch (PDOException $e) {
    error_log('TORIEL INGRESO STOCK: ' . $e->getMessage());
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'No se pudo registrar el ingreso de stock. Verifica que el proveedor, almacén, tela y variante pertenezcan a tu empresa.']);
}
