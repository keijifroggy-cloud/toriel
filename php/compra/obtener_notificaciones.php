<?php
/**
 * obtener_notificaciones.php — TORIEL  (php/compra/)
 *
 * Bandeja de TAB_NOTIFICACIONES del usuario autenticado. Sirve a los tres roles:
 *   - PYME  → recibe NUEVA_VENTA cuando un cliente le paga (lo crea validarYPagar)
 *   - ADMIN → recibe SOLICITUD_EMPRESA (lo crea el trigger TRG_SOLICITUD_EMPRESA)
 *   - CLIEN → recibe COMPRA_CONFIRMADA
 * La notificación llega "al vendedor específico" porque se inserta para el
 * ID_USUARIO operador de la NIT_PYME dueña del pedido.
 *
 * GET                          → { ok, no_leidas, notificaciones: [...] }   (últimas 50)
 * POST {id: 12}                → marca una como leída
 * POST {todas: true}           → marca todas como leídas
 *
 * Solo toca filas del propio usuario: el WHERE siempre incluye ID_USUARIO.
 */
header('Content-Type: application/json');

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/auth.php';

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$u = requireAuth($pdo);                 // cualquier rol autenticado
$idUsuario = $u['id_usuario'];

try {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode(file_get_contents('php://input'), true) ?? [];
        if (!empty($in['todas'])) {
            $st = $pdo->prepare('UPDATE TAB_NOTIFICACIONES SET IND_LEIDA = TRUE WHERE ID_USUARIO = :u AND NOT IND_LEIDA');
            $st->execute([':u' => $idUsuario]);
        } else {
            $st = $pdo->prepare('UPDATE TAB_NOTIFICACIONES SET IND_LEIDA = TRUE WHERE ID_NOTIFICACION = :id AND ID_USUARIO = :u');
            $st->execute([':id' => (int) ($in['id'] ?? 0), ':u' => $idUsuario]);
        }
        echo json_encode(['ok' => true, 'actualizadas' => $st->rowCount()]);
        exit;
    }

    $st = $pdo->prepare(
        "SELECT n.ID_NOTIFICACION, n.TIPO_NOTIFICACION, n.TITULO, n.MENSAJE, n.IND_LEIDA,
                n.ID_PEDIDO, n.ID_FACTURA_CODIGO, n.FECHA_CREACION,
                (SELECT SUM(d.VALOR_TOTAL) FROM TAB_DETALLE_FACTURA d WHERE d.ID_FACTURA_CODIGO = n.ID_FACTURA_CODIGO) AS TOTAL_FACTURA
           FROM TAB_NOTIFICACIONES n
          WHERE n.ID_USUARIO = :u
          ORDER BY n.FECHA_CREACION DESC, n.ID_NOTIFICACION DESC
          LIMIT 50"
    );
    $st->execute([':u' => $idUsuario]);
    $filas = array_map(fn($f) => array_change_key_case($f, CASE_LOWER), $st->fetchAll(PDO::FETCH_ASSOC));

    $st = $pdo->prepare('SELECT COUNT(*) FROM TAB_NOTIFICACIONES WHERE ID_USUARIO = :u AND NOT IND_LEIDA');
    $st->execute([':u' => $idUsuario]);

    echo json_encode(['ok' => true, 'no_leidas' => (int) $st->fetchColumn(), 'notificaciones' => $filas]);

} catch (PDOException $e) {
    error_log('TORIEL NOTIFICACIONES PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor.']);
}