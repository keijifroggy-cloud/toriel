<?php
/**
 * obtener_ventas_pyme.php — TORIEL   (php/compra/)
 * "Mis ventas": qué clientes compraron qué productos de ESTA empresa, para el dashboard.
 * Sale de lo facturado (TAB_DETALLE_FACTURA), es decir, de ventas con pago aprobado:
 * lo que ves aquí coincide siempre con las facturas y con lo que se cobró.
 *
 * GET ?desde=2026-01-01&hasta=2026-12-31   (opcionales, formato AAAA-MM-DD)
 *
 * Responde:
 *   resumen      → { facturas, unidades, total_vendido }
 *   por_producto → total vendido por tela (para el ranking del dashboard)
 *   ventas       → últimas 100 líneas: cliente, producto, cantidad, valor, estado del pedido
 *
 * Solo ve su propia empresa (NIT_PYME sale del token, nunca de la URL). Del cliente solo
 * se muestra el nombre: el correo y el documento no se comparten con la empresa.
 */
header('Content-Type: application/json');

require_once __DIR__ . '/../../con_db/db_config.php';
require_once __DIR__ . '/../../con_db/pyme_auth.php';

torielExigirMetodo('GET');

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$ctx = requirePyme($pdo);

$fecha = function (string $clave): ?string {
    $v = trim((string) ($_GET[$clave] ?? ''));
    return preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : null;
};
$desde = $fecha('desde');
$hasta = $fecha('hasta');

$filtro = ' WHERE f.NIT_PYME = :nit';
$params = [':nit' => $ctx['nit_pyme']];
if ($desde) { $filtro .= ' AND f.FEC_COMPRA >= :desde';                        $params[':desde'] = $desde; }
if ($hasta) { $filtro .= " AND f.FEC_COMPRA < CAST(:hasta AS DATE) + INTERVAL '1 day'"; $params[':hasta'] = $hasta; }

$minus = fn(array $f) => array_change_key_case($f, CASE_LOWER);

try {
    $st = $pdo->prepare(
        "SELECT COUNT(DISTINCT f.ID_FACTURA_CODIGO) AS FACTURAS,
                COALESCE(SUM(d.CANTIDAD_TELA), 0)   AS UNIDADES,
                COALESCE(SUM(d.VALOR_TOTAL), 0)     AS TOTAL_VENDIDO
           FROM TAB_ENCABEZADO_FACTURA f
           JOIN TAB_DETALLE_FACTURA d ON d.ID_FACTURA_CODIGO = f.ID_FACTURA_CODIGO" . $filtro
    );
    $st->execute($params);
    $resumen = $minus($st->fetch(PDO::FETCH_ASSOC));

    $st = $pdo->prepare(
        "SELECT d.ID_TELA, t.NOM_TELA, SUM(d.CANTIDAD_TELA) AS UNIDADES, SUM(d.VALOR_TOTAL) AS TOTAL_VENDIDO
           FROM TAB_ENCABEZADO_FACTURA f
           JOIN TAB_DETALLE_FACTURA d ON d.ID_FACTURA_CODIGO = f.ID_FACTURA_CODIGO
           JOIN TAB_TELAS t ON t.ID_TELA = d.ID_TELA AND t.NIT_PYME = d.NIT_PYME" . $filtro . "
          GROUP BY d.ID_TELA, t.NOM_TELA
          ORDER BY TOTAL_VENDIDO DESC LIMIT 20"
    );
    $st->execute($params);
    $porProducto = array_map($minus, $st->fetchAll(PDO::FETCH_ASSOC));

    $st = $pdo->prepare(
        "SELECT f.ID_FACTURA_CODIGO, f.ID_PEDIDO, f.FEC_COMPRA, p.ESTADO_PEDIDO,
                TRIM(COALESCE(pf.NOMBRES,'') || ' ' || COALESCE(pf.APELLIDOS,'')) AS CLIENTE,
                d.ID_TELA, t.NOM_TELA, d.ID_COLOR_HEXA, d.CANTIDAD_TELA, d.PRECIO_UNITARIO, d.VALOR_TOTAL
           FROM TAB_ENCABEZADO_FACTURA f
           JOIN TAB_DETALLE_FACTURA d ON d.ID_FACTURA_CODIGO = f.ID_FACTURA_CODIGO
           JOIN TAB_TELAS t ON t.ID_TELA = d.ID_TELA AND t.NIT_PYME = d.NIT_PYME
           JOIN TAB_PEDIDOS_TEMPORALES p ON p.ID_PEDIDO = f.ID_PEDIDO
           LEFT JOIN TAB_PERFILES pf ON pf.ID_USUARIO = f.ID_USUARIO" . $filtro . "
          ORDER BY f.FEC_COMPRA DESC, f.ID_FACTURA_CODIGO DESC, t.NOM_TELA
          LIMIT 100"
    );
    $st->execute($params);
    $ventas = array_map($minus, $st->fetchAll(PDO::FETCH_ASSOC));

    torielResponder(['ok' => true, 'resumen' => $resumen, 'por_producto' => $porProducto, 'ventas' => $ventas]);

} catch (PDOException $e) {
    error_log('TORIEL VENTAS PYME: ' . $e->getMessage());
    torielResponder(['ok' => false, 'mensaje' => 'Error en el servidor.'], 500);
}