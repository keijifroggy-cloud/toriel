<?php
/**
 * obtener_historial_pedidos.php — TORIEL   (php/compra/)
 * Caso de uso "Ver historial de pedidos" de la empresa.
 *
 * [MIGRADO] Token (requirePyme) en vez de $_SESSION. La columna del comprador
 * es ID_USUARIO (antes ID_CLIENTE); se devuelve también como "id_cliente" para no
 * romper el front, junto con el nombre del cliente.
 *
 * GET ?estado=CONFIRMADO   (opcional) filtra por ESTADO_PEDIDO
 * GET ?id_pedido=XXX       (opcional) detalle: productos, dirección de entrega y
 *                          línea de tiempo (TAB_HISTORIAL_ESTADOS_PEDIDO)
 *
 * Solo se muestran pedidos de la empresa autenticada (NIT_PYME en todos los WHERE)
 * y nunca los que siguen en CARRITO o PENDIENTE_PAGO: eso aún no es una venta.
 */
header('Content-Type: application/json');

require_once __DIR__ . '/../../con_db/db_config.php';
require_once __DIR__ . '/../../con_db/pyme_auth.php';

torielExigirMetodo('GET');

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$ctx = requirePyme($pdo);

$estadoFiltro = strtoupper(trim((string) ($_GET['estado'] ?? '')));
$idPedido     = trim((string) ($_GET['id_pedido'] ?? ''));
$minus        = fn(array $f) => array_change_key_case($f, CASE_LOWER);

try {
    if ($idPedido !== '') {
        $st = $pdo->prepare(
            "SELECT p.ID_PEDIDO, p.ID_USUARIO AS ID_CLIENTE,
                    TRIM(COALESCE(pf.NOMBRES,'') || ' ' || COALESCE(pf.APELLIDOS,'')) AS NOMBRE_CLIENTE,
                    p.TOTAL_A_PAGAR, p.ESTADO_PEDIDO, p.FECHA_CREACION, p.FECHA_ULT_CAMBIO_ESTADO
               FROM TAB_PEDIDOS_TEMPORALES p
               LEFT JOIN TAB_PERFILES pf ON pf.ID_USUARIO = p.ID_USUARIO
              WHERE p.ID_PEDIDO = :ped AND p.NIT_PYME = :nit
                AND p.ESTADO_PEDIDO NOT IN ('CARRITO', 'PENDIENTE_PAGO')"
        );
        $st->execute([':ped' => $idPedido, ':nit' => $ctx['nit_pyme']]);
        $pedido = $st->fetch(PDO::FETCH_ASSOC);
        if (!$pedido) {
            torielResponder(['ok' => false, 'mensaje' => 'Pedido no encontrado.'], 404);
        }
        $pedido = $minus($pedido);

        // Qué hay que alistar
        $st = $pdo->prepare(
            "SELECT t.NOM_TELA, d.ID_TELA, d.ID_COLOR_HEXA, d.CANTIDAD_SOLICITADA, d.ID_ALMACEN
               FROM TAB_DETALLE_PEDIDO_TEMPORAL d
               JOIN TAB_TELAS t ON t.ID_TELA = d.ID_TELA AND t.NIT_PYME = d.NIT_PYME
              WHERE d.ID_PEDIDO = :ped AND d.NIT_PYME = :nit ORDER BY t.NOM_TELA"
        );
        $st->execute([':ped' => $idPedido, ':nit' => $ctx['nit_pyme']]);
        $pedido['productos'] = array_map($minus, $st->fetchAll(PDO::FETCH_ASSOC));

        // A dónde se envía (solo lo necesario para despachar)
        $st = $pdo->prepare(
            "SELECT e.NOMBRE_DESTINATARIO, e.DIRECCION_ENVIO, c.NOM_CIUDAD, e.TELEFONO_CONTACTO_ENVIO
               FROM TAB_DIRECCIONES_ENVIO e LEFT JOIN TAB_CIUDADES c ON c.ID_CIUDAD = e.ID_CIUDAD
              WHERE e.ID_PEDIDO = :ped"
        );
        $st->execute([':ped' => $idPedido]);
        $dir = $st->fetch(PDO::FETCH_ASSOC);
        $pedido['envio'] = $dir ? $minus($dir) : null;

        $st = $pdo->prepare(
            "SELECT ESTADO_ANTERIOR, ESTADO_NUEVO, ID_USUARIO, OBSERVACION, FECHA_CAMBIO
               FROM TAB_HISTORIAL_ESTADOS_PEDIDO
              WHERE ID_PEDIDO = :ped AND NIT_PYME = :nit ORDER BY FECHA_CAMBIO ASC"
        );
        $st->execute([':ped' => $idPedido, ':nit' => $ctx['nit_pyme']]);
        $pedido['historial'] = array_map($minus, $st->fetchAll(PDO::FETCH_ASSOC));

        torielResponder(['ok' => true, 'pedido' => $pedido]);
    }

    $sql = "SELECT p.ID_PEDIDO, p.ID_USUARIO AS ID_CLIENTE,
                   TRIM(COALESCE(pf.NOMBRES,'') || ' ' || COALESCE(pf.APELLIDOS,'')) AS NOMBRE_CLIENTE,
                   p.TOTAL_A_PAGAR, p.ESTADO_PEDIDO, p.FECHA_CREACION, p.FECHA_ULT_CAMBIO_ESTADO
              FROM TAB_PEDIDOS_TEMPORALES p
              LEFT JOIN TAB_PERFILES pf ON pf.ID_USUARIO = p.ID_USUARIO
             WHERE p.NIT_PYME = :nit AND p.ESTADO_PEDIDO NOT IN ('CARRITO', 'PENDIENTE_PAGO')";
    $params = [':nit' => $ctx['nit_pyme']];
    if ($estadoFiltro !== '') {
        $sql .= ' AND p.ESTADO_PEDIDO = :estado';
        $params[':estado'] = $estadoFiltro;
    }
    $sql .= ' ORDER BY p.FECHA_CREACION DESC LIMIT 200';

    $st = $pdo->prepare($sql);
    $st->execute($params);
    torielResponder(['ok' => true, 'pedidos' => array_map($minus, $st->fetchAll(PDO::FETCH_ASSOC))]);

} catch (PDOException $e) {
    error_log('TORIEL HISTORIAL PEDIDOS: ' . $e->getMessage());
    torielResponder(['ok' => false, 'mensaje' => 'Error en el servidor.'], 500);
}