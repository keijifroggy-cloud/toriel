<?php
/**
 * confirmar_orden.php — TORIEL
 * Caso de uso "Confirmar orden". Conecta FN_CONFIRMAR_ORDEN, que:
 *   - exige que el pedido esté en PENDIENTE_PAGO y tenga un pago Wompi
 *     APPROVED asociado,
 *   - revalida stock, lo descuenta y genera la factura,
 *   - notifica al cliente (<<include>> Notificar compra al usuario).
 *
 * Los mensajes de negocio (PEDIDO_NO_ENCONTRADO, PAGO_NO_APROBADO,
 * STOCK_INSUFICIENTE_AL_CONFIRMAR, etc.) llegan como texto plano del
 * RAISE EXCEPTION de la función, igual que en ingreso_stock.php.
 *
 * [MIGRACIÓN] Antes autenticaba leyendo $_SESSION['toriel_usuario']
 * (cookie de sesión PHP). Ahora usa requireAuth() por token Bearer
 * (con_db/auth.php), igual que roles/mis_permisos.php, para ser
 * consistente con el resto de endpoints que auth.js ya llama con
 * authFetch().
 *
 * requireAuth($pdo, ['PYME']) ya se encarga de: validar el token contra
 * TAB_SESIONES (no expirada, no revocada), exigir ESTADO_USUARIO activo,
 * leer ID_ROL en vivo de TAB_USUARIOS, y devolver 401/403 + exit si algo
 * de eso falla. Devuelve ['id_usuario', 'id_rol', 'estado_usuario'] — NO
 * incluye NIT_PYME, así que ese dato se sigue consultando aparte (igual
 * que antes), porque es el único que este endpoint necesita y que
 * requireAuth() no trae.
 */
header('Content-Type: application/json');

// 1. Validar Método HTTP
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'mensaje' => 'Método no permitido.']);
    exit;
}

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/auth.php';

$pdo = getConexionDB();

// 2. Control de Sesión por TOKEN (Bearer), no por cookie
// requireAuth() valida el token contra TAB_SESIONES, exige
// ESTADO_USUARIO activo y ya filtra por rol 'PYME' — responde 401/403
// + exit por su cuenta si algo de eso falla, así que si llegamos a la
// siguiente línea el usuario ya está autenticado y es PYME.
$usuarioAuth = requireAuth($pdo, ['PYME']);
$idUsuario   = $usuarioAuth['id_usuario'];

// NIT_PYME no viene en lo que devuelve requireAuth() (solo trae
// id_usuario/id_rol/estado_usuario), así que se sigue consultando
// aparte — igual que antes, el NIT de la empresa NUNCA es el
// ID_USUARIO del empleado, no coincidiría con
// TAB_PEDIDOS_TEMPORALES.NIT_PYME si se usara ese valor directo.
$stmtUsuario = $pdo->prepare('SELECT NIT_PYME FROM TAB_USUARIOS WHERE ID_USUARIO = :id_usuario');
$stmtUsuario->execute([':id_usuario' => $idUsuario]);
$nitPyme = $stmtUsuario->fetchColumn();

if (empty($nitPyme)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'mensaje' => 'Tu cuenta no tiene una empresa (NIT) asociada.']);
    exit;
}

// 3. Captura y Sanitización de Parámetros
$data = json_decode(file_get_contents('php://input'), true) ?? [];
$idPedido = trim((string)($data['id_pedido'] ?? ''));

if ($idPedido === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Falta el ID del pedido.']);
    exit;
}

// 4. Invocación Atómica de la Función PL/pgSQL
try {
    // No requerimos beginTransaction() en PHP; la función PL/pgSQL ejecuta su propia transacción atómica
    $stmt = $pdo->prepare('SELECT FN_CONFIRMAR_ORDEN(:id_pedido, :nit_pyme, :id_usuario)');
    $stmt->execute([
        ':id_pedido'  => $idPedido,
        ':nit_pyme'   => $nitPyme,
        ':id_usuario' => $idUsuario,
    ]);

    $idFactura = $stmt->fetchColumn();

    echo json_encode([
        'ok'         => true,
        'id_factura' => $idFactura,
        'mensaje'    => 'Orden confirmada y facturada exitosamente.'
    ]);

} catch (PDOException $e) {
    error_log('TORIEL CONFIRMAR ORDEN PDO ERROR: ' . $e->getMessage());

    // Captura las excepciones elevadas por RAISE EXCEPTION en PostgreSQL
    http_response_code(422);
    echo json_encode([
        'ok'      => false,
        'mensaje' => $e->getMessage()
    ]);
}