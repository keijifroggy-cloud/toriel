<?php
/**
 * registrar_proveedor.php — TORIEL
 * Crea un proveedor nuevo (TAB_PROVEEDORES) para la PYME logueada.
 *
 * A diferencia de TAB_ALMACENES (donde el ID_ALMACEN se genera en el
 * servidor), aquí el ID_PROVEEDOR SÍ lo escribe el usuario: es el
 * NIT/documento del proveedor (VARCHAR(13), CHECK '^\d{6,10}(-\d)?$' en
 * el schema), así que solo se valida el formato y se inserta tal cual.
 *
 * Este endpoint no existía todavía: perfilpyme.js ya lo llamaba desde
 * crearProveedorInline() (modal de Stock Inicial → "+ Nuevo proveedor")
 * porque ingreso_stock.php exige un id_proveedor y hasta ahora no había
 * forma de dar de alta un proveedor sin tocar la base de datos a mano.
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

$idProveedor  = trim((string)($data['id_proveedor'] ?? ''));
$nomProveedor = trim((string)($data['nom_proveedor'] ?? ''));
$idCiudad     = $data['id_ciudad'] ?? null;
$telefono     = trim((string)($data['telefono_prov'] ?? ''));
$direccion    = trim((string)($data['direccion_prov'] ?? ''));
$correo       = trim((string)($data['correo_prov'] ?? ''));

// ── Validaciones de forma (antes de tocar la BD) ──────────────────────
// Mismo patrón que TAB_PROVEEDORES.ID_PROVEEDOR: 6 a 10 dígitos, con
// guion de verificación opcional (ej: 900123456-7).
if (!preg_match('/^\d{6,10}(-\d)?$/', $idProveedor)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'El NIT/Documento debe tener de 6 a 10 dígitos (guion de verificación opcional).']);
    exit;
}
if (strlen($nomProveedor) < 2) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'El nombre del proveedor es obligatorio.']);
    exit;
}
if (!is_numeric($idCiudad)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Selecciona el departamento y la ciudad del proveedor.']);
    exit;
}
// Dirección: al menos 4 letras y 3 dígitos (ej: "Cra 45 # 12-30").
$letrasDireccion  = preg_match_all('/[A-Za-zÁÉÍÓÚáéíóúÑñÜü]/u', $direccion);
$digitosDireccion = preg_match_all('/\d/', $direccion);
if ($direccion === '' || $letrasDireccion < 4 || $digitosDireccion < 3) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'La dirección debe incluir al menos 4 letras y 3 números (ej: Cra 45 # 12-30).']);
    exit;
}
// Teléfono obligatorio para proveedores: celular colombiano (empieza en
// 3, 10 dígitos).
if (!preg_match('/^3\d{9}$/', $telefono)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'El teléfono debe ser un celular colombiano: empieza en 3 y tiene 10 dígitos.']);
    exit;
}
if (!preg_match('/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/', $correo)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'El correo del proveedor no tiene un formato válido.']);
    exit;
}

try {
    $pdo = getConexionDB();

    $stmtInsert = $pdo->prepare('
        INSERT INTO TAB_PROVEEDORES
            (ID_PROVEEDOR, NIT_PYME, ID_CIUDAD, NOM_PROVEEDOR, DIRECCION_PROV, TELEFONO_PROV, CORREO_PROV)
        VALUES
            (:id_proveedor, :nit_pyme, :id_ciudad, :nom_proveedor, :direccion, :telefono, :correo)
    ');
    $stmtInsert->execute([
        ':id_proveedor'  => $idProveedor,
        ':nit_pyme'      => $nitPyme,
        ':id_ciudad'     => (int)$idCiudad,
        ':nom_proveedor' => $nomProveedor,
        ':direccion'     => $direccion,
        ':telefono'      => $telefono,
        ':correo'        => $correo,
    ]);

    echo json_encode(['ok' => true, 'id_proveedor' => $idProveedor, 'nom_proveedor' => $nomProveedor], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    error_log('TORIEL REGISTRAR PROVEEDOR PDO ERROR: ' . $e->getMessage());
    // PK duplicada (ID_PROVEEDOR, NIT_PYME) o UNIQUE(NIT_PYME, CORREO_PROV)
    // son los errores de negocio más probables aquí.
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Ya tienes un proveedor con ese NIT/documento o ese correo, o hubo un error en el servidor.']);
}