<?php
/**
 * endpoint_procesar_pedido.php — TORIEL  (vive en php/compra/)
 */
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'mensaje' => 'Método no permitido.']);
    exit;
}

require_once __DIR__ . '/../con_db/db_config.php';
require_once __DIR__ . '/../con_db/auth.php';
require_once __DIR__ . '/validarypagar.php'; // torielCalcularLinea()

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$usuario   = requireAuth($pdo, ['CLIEN']);
$idUsuario = $usuario['id_usuario'];

$data  = json_decode(file_get_contents('php://input'), true) ?? [];
$items = $data['items'] ?? [];
$envio = $data['envio'] ?? [];

if (!is_array($items) || count($items) === 0) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'El carrito está vacío.']);
    exit;
}

// ── Dirección de envío (mismas reglas que los CHECK de TAB_DIRECCIONES_ENVIO) ──
$nombreDest = trim((string) ($envio['nombreDestinatario'] ?? ''));
$direccion  = trim((string) ($envio['direccion'] ?? ''));
$ciudadId   = (int) ($envio['ciudadId'] ?? 0);
$telefono   = trim((string) ($envio['telefono'] ?? ''));
if (torielLen($nombreDest) < 3 || torielLen($nombreDest) > 80
    || torielLen($direccion) < 5 || torielLen($direccion) > 120
    || $ciudadId <= 0
    || ($telefono !== '' && !preg_match('/^3\d{9}$/', $telefono))) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Los datos de envío son inválidos.']);
    exit;
}

try {
    // ── Consolidar líneas repetidas (la PK del detalle no permite duplicados) ──
    $lineas = [];
    foreach ($items as $it) {
        $alm   = trim((string) ($it['idAlmacen'] ?? ''));
        $tela  = trim((string) ($it['idTela'] ?? ''));
        $color = strtoupper(trim((string) ($it['idColorHexa'] ?? '')));
        $cant  = $it['cantidad'] ?? null;
        if ($alm === '' || $tela === '' || $color === '' || !is_numeric($cant) || (float) $cant <= 0) {
            throw new RuntimeException('Uno de los productos del carrito tiene datos inválidos.');
        }
        $key = "$alm|$tela|$color";
        $lineas[$key] = ($lineas[$key] ?? ['alm' => $alm, 'tela' => $tela, 'color' => $color, 'cant' => 0.0]);
        $lineas[$key]['cant'] += (float) $cant;
    }
    ksort($lineas, SORT_STRING);

    $pdo->beginTransaction();

    // ── Precio, IVA y NIT desde la BD. Todas las líneas deben ser de UNA sola PYME. ──
    $st = $pdo->prepare(
        "SELECT t.NIT_PYME, t.PRECIO_UNITARIO_TELA, t.IND_IVA, t.IND_ACTIVA,
                i.CANTIDAD_EN_STOCK, i.CANTIDAD_RESERVADA, e.IND_ESTADO_EMPRESA
           FROM TAB_INVENTARIOS i
           JOIN TAB_TELAS t    ON t.ID_TELA = i.ID_TELA AND t.NIT_PYME = i.NIT_PYME
           JOIN TAB_EMPRESAS e ON e.NIT_PYME = t.NIT_PYME
          WHERE i.ID_ALMACEN = :alm AND i.ID_TELA = :tela AND i.ID_COLOR_HEXA = :color
          FOR UPDATE OF i"
    );
    $stReservar = $pdo->prepare(
        "UPDATE TAB_INVENTARIOS
            SET CANTIDAD_RESERVADA = CANTIDAD_RESERVADA + :cant,
                FECHA_ULT_ACTUALIZACION = NOW()
          WHERE ID_ALMACEN = :alm AND NIT_PYME = :nit AND ID_TELA = :tela AND ID_COLOR_HEXA = :color"
    );
    $nit = null;
    $detalle = [];
    foreach ($lineas as $l) {
        $st->execute([':alm' => $l['alm'], ':tela' => $l['tela'], ':color' => $l['color']]);
        $r = $st->fetch(PDO::FETCH_ASSOC);
        $r = $r ? array_change_key_case($r, CASE_LOWER) : null;
        if (!$r || !$r['ind_activa'] || $r['ind_estado_empresa'] !== 'APROBADA') {
            throw new RuntimeException("El producto {$l['tela']} ya no está disponible.");
        }
        $disponible = (float) $r['cantidad_en_stock'] - (float) $r['cantidad_reservada'];
        if ($disponible < $l['cant']) {
            throw new RuntimeException("Stock insuficiente para {$l['tela']} (disponible: " . max(0, $disponible) . ').');
        }
        if ($nit !== null && $nit !== $r['nit_pyme']) {
            throw new RuntimeException('El carrito mezcla productos de varias tiendas. Paga una tienda a la vez.');
        }
        $nit = $r['nit_pyme'];
        $stReservar->execute([
            ':cant' => $l['cant'], ':alm' => $l['alm'], ':nit' => $nit,
            ':tela' => $l['tela'], ':color' => $l['color'],
        ]);
        $detalle[] = $l + [
            'precio' => (float) $r['precio_unitario_tela'],
            'porcentaje_iva' => 0.0,
            'iva' => (bool) $r['ind_iva'],
        ];
    }

    $st = $pdo->prepare("SELECT VAL_POR_IVA FROM TAB_PARAMETROS_FACTURACION WHERE NIT_PYME = :n AND IND_VIGENTE");
    $st->execute([':n' => $nit]);
    $porcIva = $st->fetchColumn();
    if ($porcIva === false) {
        throw new RuntimeException('La tienda aún no tiene facturación configurada, no puede recibir pagos.');
    }

    $total = 0.0;
    foreach ($detalle as &$d) {
        $d['porcentaje_iva'] = $d['iva'] ? (float) $porcIva : 0.0;
        $total += torielCalcularLinea($d['precio'], $d['cant'], $d['iva'], (float) $porcIva)['valor_total'];
    }
    unset($d);
    $total = round($total, 2);

    // ── Encabezado ──
    $idPedido = 'PED' . date('ymdHis') . random_int(100, 999);      // 18 caracteres (máx. 20)
    $pdo->prepare(
        "INSERT INTO TAB_PEDIDOS_TEMPORALES (ID_PEDIDO, ID_USUARIO, NIT_PYME, TOTAL_A_PAGAR, ESTADO_PEDIDO, FECHA_EXPIRACION_RESERVA)
         VALUES (:id, :usu, :nit, :total, 'PENDIENTE_PAGO', NOW() + INTERVAL '30 minutes')"
    )->execute([':id' => $idPedido, ':usu' => $idUsuario, ':nit' => $nit, ':total' => $total]);
    $pdo->prepare(
        "INSERT INTO TAB_HISTORIAL_ESTADOS_PEDIDO
            (ID_PEDIDO, NIT_PYME, ESTADO_ANTERIOR, ESTADO_NUEVO, ID_USUARIO, OBSERVACION)
         VALUES (:id, :nit, NULL, 'PENDIENTE_PAGO', :usuario, 'Pedido creado y reserva de stock iniciada.')"
    )->execute([':id' => $idPedido, ':nit' => $nit, ':usuario' => $idUsuario]);

    // ── Detalle ──
    $stDet = $pdo->prepare(
        "INSERT INTO TAB_DETALLE_PEDIDO_TEMPORAL
            (ID_PEDIDO, ID_ALMACEN, NIT_PYME, ID_TELA, ID_COLOR_HEXA, CANTIDAD_SOLICITADA, PRECIO_UNITARIO, PORCENTAJE_IVA)
         VALUES (:id, :alm, :nit, :tela, :color, :cant, :precio, :iva)"
    );
    foreach ($detalle as $d) {
        $stDet->execute([
            ':id' => $idPedido, ':alm' => $d['alm'], ':nit' => $nit,
            ':tela' => $d['tela'], ':color' => $d['color'], ':cant' => $d['cant'],
            ':precio' => $d['precio'], ':iva' => $d['porcentaje_iva'],
        ]);
    }

    // ── Dirección de envío (1:1 con el pedido) ──
    $pdo->prepare(
        "INSERT INTO TAB_DIRECCIONES_ENVIO (ID_PEDIDO, NOMBRE_DESTINATARIO, DIRECCION_ENVIO, ID_CIUDAD, TELEFONO_CONTACTO_ENVIO)
         VALUES (:id, :nom, :dir, :ciu, :tel)"
    )->execute([':id' => $idPedido, ':nom' => $nombreDest, ':dir' => $direccion, ':ciu' => $ciudadId, ':tel' => $telefono !== '' ? $telefono : null]);

    $pdo->commit();

    echo json_encode([
        'ok'          => true,
        'id_pedido'   => $idPedido,
        'total'       => $total,
        'url_pasarela' => '../../html/compra/pasarela.html?ref=' . urlencode($idPedido),
    ]);

} catch (RuntimeException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => $e->getMessage()]);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('TORIEL ENDPOINT PEDIDO PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'No se pudo registrar el pedido.']);
}