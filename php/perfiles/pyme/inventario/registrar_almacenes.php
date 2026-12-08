<?php
/**
 * registrar_almacen.php — TORIEL
 * Crea un almacén nuevo (TAB_ALMACENES) para la PYME logueada.
 *
 * ID_ALMACEN es VARCHAR(5) y no tiene columna autoincremental en el schema
 * (a diferencia de ID_TELA, que el usuario escribe a mano), así que aquí se
 * genera del lado del servidor con el patrón "ALM" + 2 dígitos, calculado
 * por PYME (cada empresa tiene su propia numeración ALM01, ALM02...),
 * porque la PK real es compuesta (ID_ALMACEN, NIT_PYME) y el campo solo
 * necesita ser único DENTRO de la empresa, no globalmente.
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

$data = json_decode(file_get_contents('php://input'), true) ?? [];

$nomAlmacen  = trim((string)($data['nom_almacen'] ?? ''));
$tipoAlmacen = strtoupper(trim((string)($data['tipo_almacen'] ?? '')));
// NUEVO: datos de punto físico (requiere el ALTER de
// ALTER_almacenes_punto_fisico.sql en TAB_ALMACENES).
$idCiudad    = $data['id_ciudad'] ?? null;
$direccion   = trim((string)($data['direccion_almacen'] ?? ''));
$telefono    = trim((string)($data['telefono_almacen'] ?? ''));

if ($nomAlmacen === '' || !in_array($tipoAlmacen, ['PT', 'TR'], true)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Falta el nombre del almacén o el tipo (PT/TR) no es válido.']);
    exit;
}
if (!is_numeric($idCiudad) || $direccion === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'La ciudad y la dirección del almacén son obligatorias.']);
    exit;
}
// Dirección: al menos 4 letras y 3 dígitos (un punto físico real en
// Colombia siempre trae número de vía y de puerta, ej. "Cra 45 # 12-30").
$letrasDireccion  = preg_match_all('/[A-Za-zÁÉÍÓÚáéíóúÑñÜü]/u', $direccion);
$digitosDireccion = preg_match_all('/\d/', $direccion);
if ($letrasDireccion < 4 || $digitosDireccion < 3) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'La dirección debe incluir al menos 4 letras y 3 números (ej: Cra 45 # 12-30).']);
    exit;
}
// Teléfono opcional, pero si se envía debe ser un celular colombiano:
// empieza en 3 y tiene 10 dígitos exactos.
if ($telefono !== '' && !preg_match('/^3\d{9}$/', $telefono)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'El teléfono del almacén debe ser un celular colombiano: empieza en 3 y tiene 10 dígitos.']);
    exit;
}

try {
    $pdo = getConexionDB();
    $pdo->beginTransaction();

    // Bloquea las filas de almacenes de esta PYME mientras se calcula el
    // siguiente número, para que dos altas simultáneas no generen el mismo
    // ID_ALMACEN (condición de carrera clásica de "MAX + 1").
    $stmtMax = $pdo->prepare('
        SELECT ID_ALMACEN FROM TAB_ALMACENES
        WHERE NIT_PYME = :nit_pyme
        FOR UPDATE
    ');
    $stmtMax->execute([':nit_pyme' => $nitPyme]);
    $existentes = $stmtMax->fetchAll(PDO::FETCH_COLUMN);

    $maxNum = 0;
    foreach ($existentes as $id) {
        if (preg_match('/^ALM(\d{2})$/', $id, $m)) {
            $maxNum = max($maxNum, (int)$m[1]);
        }
    }
    $siguiente = $maxNum + 1;
    if ($siguiente > 99) {
        $pdo->rollBack();
        http_response_code(422);
        echo json_encode(['ok' => false, 'mensaje' => 'Se alcanzó el máximo de almacenes (99) para esta empresa.']);
        exit;
    }
    $idAlmacen = 'ALM' . str_pad((string)$siguiente, 2, '0', STR_PAD_LEFT);

    $stmtInsert = $pdo->prepare('
        INSERT INTO TAB_ALMACENES
            (ID_ALMACEN, NIT_PYME, NOM_ALMACEN, TIPO_ALMACEN, ID_CIUDAD, DIRECCION_ALMACEN, TELEFONO_ALMACEN)
        VALUES
            (:id_almacen, :nit_pyme, :nom_almacen, :tipo_almacen, :id_ciudad, :direccion, :telefono)
    ');
    $stmtInsert->execute([
        ':id_almacen'   => $idAlmacen,
        ':nit_pyme'     => $nitPyme,
        ':nom_almacen'  => $nomAlmacen,
        ':tipo_almacen' => $tipoAlmacen,
        ':id_ciudad'    => (int)$idCiudad,
        ':direccion'    => $direccion,
        ':telefono'     => $telefono !== '' ? $telefono : null,
    ]);

    $pdo->commit();

    echo json_encode(['ok' => true, 'id_almacen' => $idAlmacen, 'nom_almacen' => $nomAlmacen]);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('TORIEL REGISTRAR ALMACEN PDO ERROR: ' . $e->getMessage());
    // UNIQUE(NIT_PYME, NOM_ALMACEN) es el error de negocio más probable aquí.
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Ya tienes un almacén con ese nombre, o hubo un error en el servidor.']);
}