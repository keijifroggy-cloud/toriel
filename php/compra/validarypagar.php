<?php
/**
 * validarypagar.php — TORIEL
 *
 * Núcleo del cobro. Lo usan la confirmación de ePayco y el simulador de pruebas.
 *
 * [REESCRITO] Cambios frente a la versión anterior, todos para que coincida
 * con BASE_DE_DATOS_TORIEL.sql:
 *   - TAB_PEDIDOS_TEMPORALES / TAB_ENCABEZADO_FACTURA usan ID_USUARIO,
 *     no ID_CLIENTE (la versión anterior fallaba con "column does not exist").
 *   - Ya NO depende de FN_VALIDAR_STOCK_PREVIO_PAGO (no existe en tu script
 *     de BD). El stock se valida y descuenta aquí, con FOR UPDATE.
 *   - El consecutivo y la resolución salen de TAB_PARAMETROS_FACTURACION
 *     (se bloquea la fila, se valida vigencia y rango).
 *   - El pedido NO se borra: tiene FK RESTRICT desde factura/pagos. Pasa de
 *     PENDIENTE_PAGO a CONFIRMADO, y eso hace al proceso IDEMPOTENTE: si el
 *     cliente recarga o se reenvía el pago, no se factura dos veces.
 *   - Registra el pago aprobado en TAB_PAGOS, descuenta lotes FIFO
 *     (TAB_DETALLE_FACTURA_LOTE) y crea las notificaciones para la PYME
 *     vendedora y para el cliente, TODO en una sola transacción.
 *
 * Los nombres de columna se normalizan a minúsculas (array_change_key_case)
 * para que funcione igual si db_config.php fija PDO::ATTR_CASE o no.
 */

/** Cálculo de una línea de factura. Se usa también al crear el pedido, para que el total coincida al centavo. */
function torielCalcularLinea(float $precioUnit, float $cantidad, bool $indIva, float $porcentajeIva): array
{
    $pct      = $indIva ? $porcentajeIva : 0.00;
    $subtotal = round($precioUnit * $cantidad, 2);
    $valorIva = round($subtotal * ($pct / 100), 2);
    return [
        'porcentaje_iva' => $pct,
        'subtotal'       => $subtotal,
        'valor_iva'      => $valorIva,
        'valor_total'    => round($subtotal + $valorIva, 2),
    ];
}

/** Longitud/recorte UTF-8 sin depender de la extensión mbstring (que no siempre está instalada). */
function torielLen(string $s): int { return (int) preg_match_all('/./us', $s); }
function torielCortar(string $s, int $max): string { return preg_match('/^.{0,' . $max . '}/us', $s, $m) ? $m[0] : substr($s, 0, $max); }

function torielFila(?array $fila): ?array
{
    return $fila ? array_change_key_case($fila, CASE_LOWER) : null;
}

/**
 * @param array $datos {
 *   id_pago        int    (obligatorio) fila de TAB_PAGOS creada por la pasarela
 *   id_transaccion string (obligatorio) id externo de la transacción aprobada
 * }
 * @return array ['ok'=>bool, 'mensaje'=>string, 'id_factura'=>?string]
 */
function validarYPagar(PDO $pdo, string $idPedido, array $datos): array
{
    $idPago        = (int) ($datos['id_pago'] ?? 0);
    $idTransaccion = (string) ($datos['id_transaccion'] ?? '');
    if ($idPago <= 0 || $idTransaccion === '') {
        return ['ok' => false, 'mensaje' => 'Faltan datos del pago (id_pago / id_transaccion).', 'id_factura' => null];
    }

    try {
        $pdo->beginTransaction();

        // 1. Bloquear el pedido: si dos requests llegan a la vez, el segundo espera aquí.
        $st = $pdo->prepare(
            "SELECT p.ID_PEDIDO, p.ID_USUARIO, p.NIT_PYME, p.TOTAL_A_PAGAR, p.ESTADO_PEDIDO
               FROM TAB_PEDIDOS_TEMPORALES p
              WHERE p.ID_PEDIDO = :id FOR UPDATE"
        );
        $st->execute([':id' => $idPedido]);
        $pedido = torielFila($st->fetch(PDO::FETCH_ASSOC));

        if (!$pedido) {
            $pdo->rollBack();
            return ['ok' => false, 'mensaje' => 'Pedido no encontrado.', 'id_factura' => null];
        }
        if ($pedido['estado_pedido'] !== 'PENDIENTE_PAGO') {
            $pdo->rollBack();
            return ['ok' => false, 'mensaje' => 'El pedido ya fue procesado o no está pendiente de pago (estado: ' . $pedido['estado_pedido'] . ').', 'id_factura' => null];
        }

        // 2. Resolución de facturación vigente de la PYME (bloqueada: el consecutivo no se repite)
        $st = $pdo->prepare(
            "SELECT NUM_RESOLUCION_DIAN, PREFIJO_FAC, NUM_ACTUAL_FAC, NUM_FINAL_FAC, VAL_POR_IVA, FECHA_VENCIMIENTO
               FROM TAB_PARAMETROS_FACTURACION
              WHERE NIT_PYME = :nit AND IND_VIGENTE FOR UPDATE"
        );
        $st->execute([':nit' => $pedido['nit_pyme']]);
        $param = torielFila($st->fetch(PDO::FETCH_ASSOC));

        if (!$param) {
            $pdo->rollBack();
            return ['ok' => false, 'mensaje' => 'La empresa no tiene una resolución de facturación vigente.', 'id_factura' => null];
        }
        if ($param['fecha_vencimiento'] < date('Y-m-d')) {
            $pdo->rollBack();
            return ['ok' => false, 'mensaje' => 'La resolución de facturación de la empresa está vencida.', 'id_factura' => null];
        }
        if ((int) $param['num_actual_fac'] > (int) $param['num_final_fac']) {
            $pdo->rollBack();
            return ['ok' => false, 'mensaje' => 'Se agotó el rango de consecutivos de la empresa.', 'id_factura' => null];
        }

        // 3. Líneas del pedido con precio e IVA de la tela (el precio sale de la BD, nunca del navegador)
        $st = $pdo->prepare(
            "SELECT d.ID_ALMACEN, d.NIT_PYME, d.ID_TELA, d.ID_COLOR_HEXA, d.CANTIDAD_SOLICITADA,
                    d.PRECIO_UNITARIO, d.PORCENTAJE_IVA
               FROM TAB_DETALLE_PEDIDO_TEMPORAL d
              WHERE d.ID_PEDIDO = :id
              ORDER BY d.ID_ALMACEN, d.ID_TELA, d.ID_COLOR_HEXA"
        );
        $st->execute([':id' => $idPedido]);
        $lineas = array_map('torielFila', $st->fetchAll(PDO::FETCH_ASSOC));

        if (!$lineas) {
            $pdo->rollBack();
            return ['ok' => false, 'mensaje' => 'El pedido no tiene productos.', 'id_factura' => null];
        }

        $porcIva = (float) $param['val_por_iva'];
        $total   = 0.0;
        foreach ($lineas as &$l) {
            $porcentajeIva = (float) $l['porcentaje_iva'];
            $l['calc'] = torielCalcularLinea(
                (float) $l['precio_unitario'],
                (float) $l['cantidad_solicitada'],
                $porcentajeIva > 0,
                $porcentajeIva
            );
            $total    += $l['calc']['valor_total'];
        }
        unset($l);
        $total = round($total, 2);

        // El monto aprobado por la pasarela debe coincidir con lo que vale el pedido hoy.
        $st = $pdo->prepare(
            "SELECT MONTO_CENTAVOS, ESTADO, ID_TRANSACCION, PROVEEDOR
               FROM TAB_PAGOS
              WHERE ID_PAGO = :p AND ID_PEDIDO = :ped
              FOR UPDATE"
        );
        $st->execute([':p' => $idPago, ':ped' => $idPedido]);
        $pago = torielFila($st->fetch(PDO::FETCH_ASSOC));
        if (!$pago) {
            $pdo->rollBack();
            return ['ok' => false, 'mensaje' => 'El pago no corresponde a este pedido.', 'id_factura' => null];
        }
        if ($pago['estado'] !== 'PENDING') {
            $pdo->rollBack();
            return ['ok' => false, 'mensaje' => 'El intento de pago ya no está pendiente.', 'id_factura' => null];
        }
        if ($pago['id_transaccion'] !== null && $pago['id_transaccion'] !== $idTransaccion) {
            $pdo->rollBack();
            return ['ok' => false, 'mensaje' => 'La transacción no corresponde al intento de pago.', 'id_factura' => null];
        }
        if ((int) $pago['monto_centavos'] !== (int) round($total * 100)) {
            $pdo->rollBack();
            return ['ok' => false, 'mensaje' => 'El monto pagado no coincide con el total actual del pedido (precios cambiaron). Genera el pedido de nuevo.', 'id_factura' => null];
        }

        // 4. Factura
        $idFactura = ($param['prefijo_fac'] !== null && trim($param['prefijo_fac']) !== '' ? trim($param['prefijo_fac']) : 'FAC')
                   . '-' . (int) $param['num_actual_fac'];

        $pdo->prepare(
            "INSERT INTO TAB_ENCABEZADO_FACTURA (ID_FACTURA_CODIGO, NIT_PYME, ID_USUARIO, ID_PEDIDO)
             VALUES (:f, :nit, :usu, :ped)"
        )->execute([':f' => $idFactura, ':nit' => $pedido['nit_pyme'], ':usu' => $pedido['id_usuario'], ':ped' => $idPedido]);

        $stDetalle = $pdo->prepare(
            "INSERT INTO TAB_DETALLE_FACTURA
                (ID_FACTURA_CODIGO, ID_ALMACEN, NIT_PYME, ID_TELA, ID_COLOR_HEXA, CANTIDAD_TELA,
                 PRECIO_UNITARIO, PORCENTAJE_IVA, SUBTOTAL, VALOR_IVA, VALOR_TOTAL)
             VALUES (:f, :alm, :nit, :tela, :color, :cant, :precio, :pct, :sub, :iva, :tot)"
        );
        $stInv = $pdo->prepare(
            "SELECT CANTIDAD_EN_STOCK, CANTIDAD_RESERVADA FROM TAB_INVENTARIOS
              WHERE ID_ALMACEN = :alm AND NIT_PYME = :nit AND ID_TELA = :tela AND ID_COLOR_HEXA = :color
              FOR UPDATE"
        );
        $stDescuento = $pdo->prepare(
            "UPDATE TAB_INVENTARIOS
                SET CANTIDAD_EN_STOCK = CANTIDAD_EN_STOCK - :cant,
                    CANTIDAD_RESERVADA = CANTIDAD_RESERVADA - :cant_reservada,
                    FECHA_ULT_ACTUALIZACION = NOW()
              WHERE ID_ALMACEN = :alm AND NIT_PYME = :nit AND ID_TELA = :tela AND ID_COLOR_HEXA = :color
                AND CANTIDAD_EN_STOCK >= :cant_disponible
                AND CANTIDAD_RESERVADA >= :cant_reservada_check"
        );
        $stMov = $pdo->prepare(
            "INSERT INTO TAB_MOVIMIENTOS_STOCK
                (ID_MOVIMIENTO_STOCK, ID_ALMACEN, NIT_PYME, ID_TELA, ID_COLOR_HEXA, ID_USUARIO,
                 TIPO_MOVIMIENTO, CANTIDAD_ANTERIOR, CANTIDAD_NUEVA, ESTADO_STOCK, OBSERVACION)
             VALUES (:id, :alm, :nit, :tela, :color, :usu, 2, :ant, :nue, 1, :obs)"
        );
        $stLotes = $pdo->prepare(
            "SELECT ID_LOTE, CANTIDAD_DISPONIBLE FROM TAB_LOTES
              WHERE ID_ALMACEN = :alm AND NIT_PYME = :nit AND ID_TELA = :tela AND ID_COLOR_HEXA = :color
                AND ESTADO_LOTE = 'ACTIVO' AND CANTIDAD_DISPONIBLE > 0
              ORDER BY FECHA_INGRESO ASC, ID_LOTE ASC FOR UPDATE"
        );
        $stLoteUpd = $pdo->prepare(
            "UPDATE TAB_LOTES
                SET CANTIDAD_DISPONIBLE = CANTIDAD_DISPONIBLE - :c,
                    ESTADO_LOTE = CASE WHEN CANTIDAD_DISPONIBLE - :c2 <= 0 THEN 'AGOTADO' ELSE ESTADO_LOTE END
              WHERE ID_LOTE = :l"
        );
        $stLoteDet = $pdo->prepare(
            "INSERT INTO TAB_DETALLE_FACTURA_LOTE
                (ID_FACTURA_CODIGO, ID_ALMACEN, NIT_PYME, ID_TELA, ID_COLOR_HEXA, ID_LOTE, CANTIDAD_DESCONTADA)
             VALUES (:f, :alm, :nit, :tela, :color, :lote, :c)"
        );

        $n = 0;
        foreach ($lineas as $l) {
            $n++;
            $k = [':alm' => $l['id_almacen'], ':nit' => $l['nit_pyme'], ':tela' => $l['id_tela'], ':color' => $l['id_color_hexa']];
            $cantidad = (float) $l['cantidad_solicitada'];

            // Stock: se bloquea la fila y se valida ANTES de facturar.
            $stInv->execute($k);
            $inventario = torielFila($stInv->fetch(PDO::FETCH_ASSOC));
            if (!$inventario || (float) $inventario['cantidad_en_stock'] < $cantidad
                || (float) $inventario['cantidad_reservada'] < $cantidad) {
                $pdo->rollBack();
                return ['ok' => false, 'mensaje' => 'La reserva de stock para ' . $l['id_tela'] . ' (color ' . $l['id_color_hexa'] . ') ya no está disponible.', 'id_factura' => null];
            }
            $anterior = (float) $inventario['cantidad_en_stock'];

            $c = $l['calc'];
            $stDetalle->execute($k + [
                ':f' => $idFactura, ':cant' => $cantidad, ':precio' => (float) $l['precio_unitario'],
                ':pct' => $c['porcentaje_iva'], ':sub' => $c['subtotal'], ':iva' => $c['valor_iva'], ':tot' => $c['valor_total'],
            ]);

            $stDescuento->execute($k + [
                ':cant' => $cantidad, ':cant_disponible' => $cantidad,
                ':cant_reservada' => $cantidad, ':cant_reservada_check' => $cantidad,
            ]);
            if ($stDescuento->rowCount() !== 1) {
                $pdo->rollBack();
                return ['ok' => false, 'mensaje' => 'No se pudo descontar la reserva de inventario.', 'id_factura' => null];
            }
            $stMov->execute($k + [
                ':id'  => 'MOV' . date('ymdHis') . random_int(10, 99) . str_pad((string) $n, 3, '0', STR_PAD_LEFT),
                ':usu' => $pedido['id_usuario'],
                ':ant' => $anterior,
                ':nue' => $anterior - $cantidad,
                ':obs' => 'Venta — Pedido ' . $idPedido . ' / ' . $idFactura,
            ]);

            // Lotes FIFO (trazabilidad). Si el inventario tiene más stock que lotes, no bloquea la venta.
            $stLotes->execute($k);
            $porDescontar = $cantidad;
            foreach ($stLotes->fetchAll(PDO::FETCH_ASSOC) as $lote) {
                $lote = torielFila($lote);
                if ($porDescontar <= 0) break;
                $toma = min($porDescontar, (float) $lote['cantidad_disponible']);
                $stLoteUpd->execute([':c' => $toma, ':c2' => $toma, ':l' => $lote['id_lote']]);
                $stLoteDet->execute($k + [':f' => $idFactura, ':lote' => $lote['id_lote'], ':c' => $toma]);
                $porDescontar -= $toma;
            }
        }

        // 5. Consecutivo, estado del pedido y pago
        $pdo->prepare(
            "UPDATE TAB_PARAMETROS_FACTURACION SET NUM_ACTUAL_FAC = NUM_ACTUAL_FAC + 1
              WHERE NIT_PYME = :nit AND NUM_RESOLUCION_DIAN = :res"
        )->execute([':nit' => $pedido['nit_pyme'], ':res' => $param['num_resolucion_dian']]);

        $pdo->prepare("UPDATE TAB_PEDIDOS_TEMPORALES
                          SET ESTADO_PEDIDO = 'CONFIRMADO', FECHA_EXPIRACION_RESERVA = NULL,
                              FECHA_ULT_CAMBIO_ESTADO = NOW()
                        WHERE ID_PEDIDO = :id")
            ->execute([':id' => $idPedido]);
        $pdo->prepare(
            "INSERT INTO TAB_HISTORIAL_ESTADOS_PEDIDO
                (ID_PEDIDO, NIT_PYME, ESTADO_ANTERIOR, ESTADO_NUEVO, ID_USUARIO, OBSERVACION)
             VALUES (:ped, :nit, 'PENDIENTE_PAGO', 'CONFIRMADO', :usu, :obs)"
        )->execute([
            ':ped' => $idPedido, ':nit' => $pedido['nit_pyme'], ':usu' => $pedido['id_usuario'],
            ':obs' => 'Pago aprobado por ' . $pago['proveedor'],
        ]);

        $pdo->prepare(
            "UPDATE TAB_PAGOS
                SET ESTADO = 'APPROVED', ID_TRANSACCION = :tx, ID_FACTURA_CODIGO = :f,
                    MENSAJE_ESTADO = COALESCE(:msg, MENSAJE_ESTADO),
                    FECHA_ACTUALIZACION = NOW(), FECHA_FINALIZACION = NOW()
              WHERE ID_PAGO = :p"
        )->execute([':tx' => $idTransaccion, ':f' => $idFactura, ':msg' => $datos['mensaje'] ?? null, ':p' => $idPago]);

        // 6. Notificaciones: a la PYME vendedora (su operador) y al cliente
        $st = $pdo->prepare(
            "SELECT TRIM(COALESCE(pf.NOMBRES,'') || ' ' || COALESCE(pf.APELLIDOS,'')) AS NOMBRE
               FROM TAB_USUARIOS u LEFT JOIN TAB_PERFILES pf ON pf.ID_USUARIO = u.ID_USUARIO
              WHERE u.ID_USUARIO = :u"
        );
        $st->execute([':u' => $pedido['id_usuario']]);
        $nombreCliente = trim((string) $st->fetchColumn()) ?: $pedido['id_usuario'];
        $montoTxt = '$ ' . number_format($total, 0, ',', '.') . ' COP';

        $pdo->prepare(
            "INSERT INTO TAB_NOTIFICACIONES (ID_USUARIO, ID_PEDIDO, ID_FACTURA_CODIGO, TIPO_NOTIFICACION, TITULO, MENSAJE)
             SELECT u.ID_USUARIO, :ped, :f, 'NUEVA_VENTA', 'Nueva venta recibida', LEFT(:msg, 500)
               FROM TAB_USUARIOS u
              WHERE u.NIT_PYME = :nit AND u.ID_ROL = 'PYME' AND u.ESTADO_USUARIO"
        )->execute([
            ':ped' => $idPedido, ':f' => $idFactura, ':nit' => $pedido['nit_pyme'],
            ':msg' => "$nombreCliente pagó $montoTxt (factura $idFactura, pedido $idPedido, " . count($lineas) . ' producto(s)).',
        ]);

        $pdo->prepare(
            "INSERT INTO TAB_NOTIFICACIONES (ID_USUARIO, ID_PEDIDO, ID_FACTURA_CODIGO, TIPO_NOTIFICACION, TITULO, MENSAJE)
             VALUES (:u, :ped, :f, 'COMPRA_CONFIRMADA', 'Compra confirmada', LEFT(:msg, 500))"
        )->execute([
            ':u' => $pedido['id_usuario'], ':ped' => $idPedido, ':f' => $idFactura,
            ':msg' => "Tu pago de $montoTxt fue aprobado. Factura $idFactura.",
        ]);

        $pdo->commit();
        return ['ok' => true, 'mensaje' => 'Pago procesado correctamente.', 'id_factura' => $idFactura, 'total' => $total];

    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('TORIEL validarYPagar: ' . $e->getMessage());
        return ['ok' => false, 'mensaje' => 'No se pudo facturar el pedido: ' . $e->getMessage(), 'id_factura' => null];
    }
}