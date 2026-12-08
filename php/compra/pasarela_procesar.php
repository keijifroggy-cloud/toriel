<?php
/**
 * pasarela_procesar.php — TORIEL "TorielPay" (pasarela SIMULADA, solo pruebas)  (php/compra/)
 *
 *   GET  ?id_pedido=PED...                         → resumen del pedido para pintar el checkout
 *   POST {id_pedido, metodo, datos}                → simula el cobro
 *   POST {accion:"resolver", id_pago, resultado}   → simula el webhook de un pago PENDING
 *
 * Esto NO mueve dinero. Nunca guarda número completo de tarjeta ni CVV: solo los últimos 4.
 * Registra cada intento en TAB_PAGOS (PROVEEDOR='SIMULADOR') y, si es APPROVED, llama a
 * validarYPagar() que factura, descuenta stock y notifica a la PYME vendedora.
 *
 * Se apaga solo en producción: define TORIEL_ENV=production en el servidor.
 */
header('Content-Type: application/json');

require_once __DIR__ . '/../env_loader.php';

if (getenv('TORIEL_ENV') === 'production') {
    http_response_code(403);
    echo json_encode(['ok' => false, 'mensaje' => 'La pasarela de pruebas está deshabilitada en producción.']);
    exit;
}

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/auth.php';
require_once __DIR__ . '/validarypagar.php';

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$usuario   = requireAuth($pdo, ['CLIEN']);
$idUsuario = $usuario['id_usuario'];

const METODOS = ['CARD', 'NEQUI', 'PSE', 'BANCOLOMBIA', 'DAVIPLATA'];

function responder(array $a, int $http = 200): void { http_response_code($http); echo json_encode($a); exit; }

/** Pedido del cliente autenticado (si es de otro cliente, responde como si no existiera). */
function cargarPedido(PDO $pdo, string $idPedido, string $idUsuario): ?array
{
    $st = $pdo->prepare(
        "SELECT p.ID_PEDIDO, p.NIT_PYME, p.TOTAL_A_PAGAR, p.ESTADO_PEDIDO, e.NOM_PYME
           FROM TAB_PEDIDOS_TEMPORALES p JOIN TAB_EMPRESAS e ON e.NIT_PYME = p.NIT_PYME
          WHERE p.ID_PEDIDO = :id AND p.ID_USUARIO = :u"
    );
    $st->execute([':id' => $idPedido, ':u' => $idUsuario]);
    return torielFila($st->fetch(PDO::FETCH_ASSOC));
}

/** Resultado simulado según el método y los datos de prueba. Devuelve [estado, codigo, detalle, ult4]. */
function simular(string $metodo, array $d): array
{
    switch ($metodo) {
        case 'CARD':
            $n = preg_replace('/\D/', '', (string) ($d['numero'] ?? ''));
            $mapa = [
                '4242424242424242' => ['APPROVED', '00_APROBADA'],
                '4000000000000002' => ['DECLINED', '05_RECHAZADA'],
                '4000000000009995' => ['DECLINED', '51_FONDOS_INSUFICIENTES'],
                '4000000000000077' => ['PENDING',  'PENDIENTE_REVISION'],
                '4000000000000119' => ['ERROR',    '96_ERROR_SISTEMA'],
            ];
            [$e, $c] = $mapa[$n] ?? ['DECLINED', '14_TARJETA_NO_DE_PRUEBA'];
            return [$e, $c, '**** ' . substr($n, -4), substr($n, -4)];
        case 'NEQUI':
        case 'DAVIPLATA':
            $t = preg_replace('/\D/', '', (string) ($d['telefono'] ?? ''));
            $mapa = ['3991111111' => ['APPROVED', '00_APROBADA'], '3992222222' => ['DECLINED', '05_RECHAZADA'], '3993333333' => ['PENDING', 'PENDIENTE_APROBACION_APP']];
            [$e, $c] = $mapa[$t] ?? ['DECLINED', 'TELEFONO_NO_DE_PRUEBA'];
            return [$e, $c, substr($t, 0, 3) . '***' . substr($t, -4), null];
        case 'PSE':
            $b = (string) ($d['banco'] ?? '');
            $mapa = ['aprueba' => ['APPROVED', '00_APROBADA'], 'rechaza' => ['DECLINED', '05_RECHAZADA'], 'pendiente' => ['PENDING', 'PENDIENTE_BANCO']];
            [$e, $c] = $mapa[$b] ?? ['DECLINED', 'BANCO_INVALIDO'];
            return [$e, $c, 'PSE ' . $b, null];
        default: // BANCOLOMBIA
            $r = (string) ($d['resultado'] ?? '');
            return $r === 'aprobar' ? ['APPROVED', '00_APROBADA', 'Bancolombia', null] : ['DECLINED', '05_RECHAZADA', 'Bancolombia', null];
    }
}

// ───────────────────────── GET: resumen del pedido ─────────────────────────
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $idPedido = trim((string) ($_GET['id_pedido'] ?? ''));
    $ped = cargarPedido($pdo, $idPedido, $idUsuario);
    if (!$ped) responder(['ok' => false, 'mensaje' => 'Pedido no encontrado.'], 404);

    $st = $pdo->prepare(
        "SELECT t.NOM_TELA, d.ID_COLOR_HEXA, d.CANTIDAD_SOLICITADA, t.PRECIO_UNITARIO_TELA
           FROM TAB_DETALLE_PEDIDO_TEMPORAL d JOIN TAB_TELAS t ON t.ID_TELA = d.ID_TELA AND t.NIT_PYME = d.NIT_PYME
          WHERE d.ID_PEDIDO = :id ORDER BY t.NOM_TELA"
    );
    $st->execute([':id' => $idPedido]);
    responder([
        'ok' => true, 'id_pedido' => $ped['id_pedido'], 'empresa' => $ped['nom_pyme'],
        'estado' => $ped['estado_pedido'], 'total' => (float) $ped['total_a_pagar'],
        'items' => array_map('torielFila', $st->fetchAll(PDO::FETCH_ASSOC)),
    ]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') responder(['ok' => false, 'mensaje' => 'Método no permitido.'], 405);

$in = json_decode(file_get_contents('php://input'), true) ?? [];

// ───────────── POST accion=resolver: simula el webhook de un PENDING ─────────────
if (($in['accion'] ?? '') === 'resolver') {
    $idPago    = (int) ($in['id_pago'] ?? 0);
    $resultado = strtoupper((string) ($in['resultado'] ?? ''));
    if (!in_array($resultado, ['APPROVED', 'DECLINED'], true)) responder(['ok' => false, 'mensaje' => 'Resultado inválido.'], 422);

    $st = $pdo->prepare(
        "SELECT g.ID_PAGO, g.ID_PEDIDO, g.ID_TRANSACCION, g.ESTADO FROM TAB_PAGOS g
           JOIN TAB_PEDIDOS_TEMPORALES p ON p.ID_PEDIDO = g.ID_PEDIDO
          WHERE g.ID_PAGO = :id AND p.ID_USUARIO = :u AND g.PROVEEDOR = 'SIMULADOR'"
    );
    $st->execute([':id' => $idPago, ':u' => $idUsuario]);
    $pago = torielFila($st->fetch(PDO::FETCH_ASSOC));
    if (!$pago) responder(['ok' => false, 'mensaje' => 'Pago no encontrado.'], 404);
    if ($pago['estado'] !== 'PENDING') responder(['ok' => false, 'mensaje' => 'El pago ya no está pendiente (estado: ' . $pago['estado'] . ').'], 409);

    // Registro del "webhook" (idempotencia por UQ_EVENTO_EXT)
    $pdo->prepare("INSERT INTO TAB_EVENTOS_PAGO (PROVEEDOR, ID_EVENTO_EXTERNO, ID_PAGO, TIPO_EVENTO, PAYLOAD) VALUES ('SIMULADOR', :e, :p, :t, :j)")
        ->execute([':e' => 'EVT-' . $pago['id_transaccion'] . '-' . $resultado, ':p' => $idPago, ':t' => 'transaction.updated', ':j' => json_encode(['resultado' => $resultado])]);

    if ($resultado === 'APPROVED') {
        $r = validarYPagar($pdo, $pago['id_pedido'], ['id_pago' => $idPago, 'id_transaccion' => $pago['id_transaccion'], 'mensaje' => 'Aprobado tras confirmación pendiente']);
        if (!$r['ok']) {
            $pdo->prepare("UPDATE TAB_PAGOS SET ESTADO='ERROR', MENSAJE_ESTADO=:m, FECHA_ACTUALIZACION=NOW(), FECHA_FINALIZACION=NOW() WHERE ID_PAGO=:p")
                ->execute([':m' => $r['mensaje'], ':p' => $idPago]);
            responder(['ok' => false, 'estado' => 'ERROR', 'mensaje' => $r['mensaje']], 409);
        }
        responder(['ok' => true, 'estado' => 'APPROVED', 'id_factura' => $r['id_factura']]);
    }
    $pdo->prepare("UPDATE TAB_PAGOS SET ESTADO='DECLINED', MENSAJE_ESTADO='Rechazado tras confirmación pendiente', FECHA_ACTUALIZACION=NOW(), FECHA_FINALIZACION=NOW() WHERE ID_PAGO=:p")
        ->execute([':p' => $idPago]);
    responder(['ok' => true, 'estado' => 'DECLINED']);
}

// ───────────────────────── POST: pagar ─────────────────────────
$idPedido = trim((string) ($in['id_pedido'] ?? ''));
$metodo   = strtoupper(trim((string) ($in['metodo'] ?? '')));
$datos    = is_array($in['datos'] ?? null) ? $in['datos'] : [];

if ($idPedido === '' || !in_array($metodo, METODOS, true)) responder(['ok' => false, 'mensaje' => 'Datos inválidos.'], 422);

// Validación de formato (no de fondos), como haría una pasarela real antes de cobrar
if ($metodo === 'CARD') {
    $n = preg_replace('/\D/', '', (string) ($datos['numero'] ?? ''));
    if (strlen($n) !== 16) responder(['ok' => false, 'mensaje' => 'El número de tarjeta debe tener 16 dígitos.'], 422);
    if (!preg_match('/^(0[1-9]|1[0-2])\/(\d{2})$/', (string) ($datos['venc'] ?? ''), $m)
        || ((int) ('20' . $m[2]) * 12 + (int) $m[1]) < ((int) date('Y') * 12 + (int) date('n'))) {
        responder(['ok' => false, 'mensaje' => 'Fecha de vencimiento inválida o vencida (MM/AA).'], 422);
    }
    if (!preg_match('/^\d{3,4}$/', (string) ($datos['cvv'] ?? ''))) responder(['ok' => false, 'mensaje' => 'CVV inválido.'], 422);
} elseif ($metodo === 'NEQUI' || $metodo === 'DAVIPLATA') {
    if (!preg_match('/^3\d{9}$/', preg_replace('/\D/', '', (string) ($datos['telefono'] ?? '')))) {
        responder(['ok' => false, 'mensaje' => 'Celular inválido (10 dígitos, empieza en 3).'], 422);
    }
}

$ped = cargarPedido($pdo, $idPedido, $idUsuario);
if (!$ped) responder(['ok' => false, 'mensaje' => 'Pedido no encontrado.'], 404);
if ($ped['estado_pedido'] !== 'PENDIENTE_PAGO') responder(['ok' => false, 'mensaje' => 'Este pedido ya fue pagado o no admite pagos.', 'estado' => 'YA_PROCESADO'], 409);

// Si ya hay un pago pendiente de confirmar, no se abre otro en paralelo
$st = $pdo->prepare("SELECT COUNT(*) FROM TAB_PAGOS WHERE ID_PEDIDO = :id AND ESTADO = 'PENDING'");
$st->execute([':id' => $idPedido]);
if ((int) $st->fetchColumn() > 0) responder(['ok' => false, 'mensaje' => 'Ya tienes un pago pendiente de confirmación para este pedido.', 'estado' => 'PENDING_EXISTENTE'], 409);

$montoCentavos = (int) round(((float) $ped['total_a_pagar']) * 100);   // el monto sale de la BD, nunca del navegador
[$estado, $codigo, $detalle, $ult4] = simular($metodo, $datos);
$idTxn = 'SIM-' . date('ymdHis') . '-' . random_int(1000, 9999);

$st = $pdo->prepare(
    "INSERT INTO TAB_PAGOS (ID_PEDIDO, PROVEEDOR, ID_EXTERNO, ID_TRANSACCION, COD_METODO, ESTADO, MONTO_CENTAVOS, MENSAJE_ESTADO, ULT4_TARJETA, DETALLE_METODO)
     VALUES (:ped, 'SIMULADOR', :ext, :tx, :met, 'PENDING', :monto, :msg, :ult4, :det) RETURNING ID_PAGO"
);
$st->execute([':ped' => $idPedido, ':ext' => $idTxn, ':tx' => $idTxn, ':met' => $metodo, ':monto' => $montoCentavos, ':msg' => $codigo, ':ult4' => $ult4, ':det' => $detalle]);
$idPago = (int) $st->fetchColumn();

if ($estado === 'APPROVED') {
    $r = validarYPagar($pdo, $idPedido, ['id_pago' => $idPago, 'id_transaccion' => $idTxn, 'mensaje' => $codigo]);
    if (!$r['ok']) {
        $pdo->prepare("UPDATE TAB_PAGOS SET ESTADO='ERROR', MENSAJE_ESTADO=:m, FECHA_ACTUALIZACION=NOW(), FECHA_FINALIZACION=NOW() WHERE ID_PAGO=:p")
            ->execute([':m' => torielCortar($r['mensaje'], 500), ':p' => $idPago]);
        responder(['ok' => false, 'estado' => 'ERROR', 'id_pago' => $idPago, 'mensaje' => $r['mensaje']], 409);
    }
    responder(['ok' => true, 'estado' => 'APPROVED', 'codigo' => $codigo, 'id_pago' => $idPago, 'id_transaccion' => $idTxn, 'id_factura' => $r['id_factura']]);
}

if ($estado !== 'PENDING') {   // DECLINED o ERROR: queda registrado y el pedido sigue PENDIENTE_PAGO para reintentar
    $pdo->prepare("UPDATE TAB_PAGOS SET ESTADO=:e, FECHA_ACTUALIZACION=NOW(), FECHA_FINALIZACION=NOW() WHERE ID_PAGO=:p")
        ->execute([':e' => $estado, ':p' => $idPago]);
}
responder(['ok' => true, 'estado' => $estado, 'codigo' => $codigo, 'id_pago' => $idPago, 'id_transaccion' => $idTxn, 'id_factura' => null]);