-- ============================================================================
-- FN_CONFIRMAR_ORDEN — TORIEL
-- Caso de uso "Confirmar orden" (incluye "Notificar compra al usuario").
--
-- Requisitos de negocio para poder confirmar:
--   1) El pedido existe, es de esta PYME y está en PENDIENTE_PAGO.
--   2) Ya existe una TAB_TRANSACCIONES_PAGO con WOMPI_ESTADO = 'APPROVED'
--      asociada a la factura de ese pedido (no se confirma nada sin pago).
--   3) El stock se revalida en el momento (FN_VALIDAR_STOCK_PREVIO_PAGO),
--      por si pasó tiempo entre el checkout y la confirmación.
--
-- Efectos:
--   - Descuenta CANTIDAD_EN_STOCK definitivamente y registra el movimiento
--     en TAB_MOVIMIENTOS_STOCK (TIPO_MOVIMIENTO = 2, salida).
--   - Cambia ESTADO_PEDIDO a 'CONFIRMADO' y registra el salto en
--     TAB_HISTORIAL_ESTADOS_PEDIDO.
--   - Inserta una fila en TAB_NOTIFICACIONES para el cliente
--     (<<include>> Notificar compra al usuario).
--
-- Sigue el patrón de FN_REGISTRAR_INGRESO_STOCK: no atrapa sus propios
-- errores, los deja subir como RAISE EXCEPTION con mensaje de negocio claro,
-- para que el PHP los muestre directamente (ver confirmar_orden.php).
-- Devuelve el ID_FACTURA_CODIGO generado.
-- ============================================================================
CREATE OR REPLACE FUNCTION FN_CONFIRMAR_ORDEN(
    w_id_pedido  TAB_PEDIDOS_TEMPORALES.ID_PEDIDO%TYPE,
    w_nit_pyme   TAB_PEDIDOS_TEMPORALES.NIT_PYME%TYPE,
    w_id_usuario TAB_USUARIOS.ID_USUARIO%TYPE
) RETURNS VARCHAR AS
$$
DECLARE
    w_estado_actual   VARCHAR(20);
    w_id_cliente      TAB_USUARIOS.ID_USUARIO%TYPE;
    w_pago_aprobado   BOOLEAN = FALSE;
    w_num_resolucion  VARCHAR(30);
    w_prefijo         VARCHAR(5);
    w_num_actual      INT;
    w_id_factura      VARCHAR(20);
    reg_detalle       RECORD;
    w_cant_anterior   NUMERIC(10,2);
    w_cant_nueva      NUMERIC(10,2);
    w_subtotal        NUMERIC(12,2);
    w_valor_iva       NUMERIC(12,2);
    w_valor_total     NUMERIC(12,2);
BEGIN
    -- 1. Traer y bloquear el pedido (evita doble confirmación concurrente)
    SELECT ESTADO_PEDIDO, ID_CLIENTE
      INTO w_estado_actual, w_id_cliente
      FROM TAB_PEDIDOS_TEMPORALES
     WHERE ID_PEDIDO = w_id_pedido AND NIT_PYME = w_nit_pyme
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'PEDIDO_NO_ENCONTRADO' USING ERRCODE = 'P0002';
    END IF;

    IF NOT FN_VALIDAR_TRANSICION_ESTADO_PEDIDO(w_estado_actual, 'CONFIRMADO') THEN
        RAISE EXCEPTION 'TRANSICION_INVALIDA:% no se puede confirmar (estado actual: %)', w_id_pedido, w_estado_actual
            USING ERRCODE = '22023';
    END IF;

    -- 2. Debe existir un pago aprobado en Wompi para la factura de este pedido
    SELECT EXISTS(
        SELECT 1
          FROM TAB_TRANSACCIONES_PAGO tp
          JOIN TAB_ENCABEZADO_FACTURA ef ON ef.ID_FACTURA_CODIGO = tp.ID_FACTURA_CODIGO
         WHERE ef.ID_PEDIDO = w_id_pedido AND tp.WOMPI_ESTADO = 'APPROVED'
    ) INTO w_pago_aprobado;

    IF NOT w_pago_aprobado THEN
        RAISE EXCEPTION 'PAGO_NO_APROBADO:%', w_id_pedido USING ERRCODE = '23514';
    END IF;

    -- 3. Revalidar stock en el instante de confirmar (defensa en profundidad)
    IF NOT FN_VALIDAR_STOCK_PREVIO_PAGO(w_id_pedido) THEN
        RAISE EXCEPTION 'STOCK_INSUFICIENTE_AL_CONFIRMAR:%', w_id_pedido USING ERRCODE = '23514';
    END IF;

    -- 4. Numeración de factura: tomar la resolución DIAN vigente de la PYME
    --    e incrementar su consecutivo de forma atómica.
    SELECT NUM_RESOLUCION_DIAN, PREFIJO_FAC, NUM_ACTUAL_FAC + 1
      INTO w_num_resolucion, w_prefijo, w_num_actual
      FROM TAB_PARAMETROS_FACTURACION
     WHERE NIT_PYME = w_nit_pyme AND IND_VIGENTE
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'SIN_RESOLUCION_DIAN_VIGENTE:%', w_nit_pyme USING ERRCODE = 'P0002';
    END IF;

    UPDATE TAB_PARAMETROS_FACTURACION
       SET NUM_ACTUAL_FAC = w_num_actual
     WHERE NIT_PYME = w_nit_pyme AND IND_VIGENTE;

    w_id_factura = COALESCE(w_prefijo, 'FAC') || '-' || LPAD(w_num_actual::TEXT, 8, '0');

    INSERT INTO TAB_ENCABEZADO_FACTURA (
        ID_FACTURA_CODIGO, NIT_PYME, ID_CLIENTE, ID_PEDIDO, FEC_COMPRA, FECHA_VENCIMIENTO
    ) VALUES (
        w_id_factura, w_nit_pyme, w_id_cliente, w_id_pedido, CURRENT_DATE, CURRENT_DATE + INTERVAL '30 days'
    );

    -- 5. Recorrer el detalle del pedido: descontar stock, dejar rastro del
    --    movimiento y armar el detalle de la factura.
    FOR reg_detalle IN
        SELECT d.ID_ALMACEN, d.ID_TELA, d.ID_COLOR_HEXA, d.CANTIDAD_SOLICITADA,
               i.CANTIDAD_EN_STOCK, t.PRECIO_UNITARIO_TELA, t.IND_IVA
          FROM TAB_DETALLE_PEDIDO_TEMPORAL d
          JOIN TAB_INVENTARIOS i ON i.ID_ALMACEN = d.ID_ALMACEN AND i.NIT_PYME = d.NIT_PYME
                                 AND i.ID_TELA = d.ID_TELA AND i.ID_COLOR_HEXA = d.ID_COLOR_HEXA
          JOIN TAB_TELAS t ON t.ID_TELA = d.ID_TELA AND t.NIT_PYME = d.NIT_PYME
         WHERE d.ID_PEDIDO = w_id_pedido AND d.NIT_PYME = w_nit_pyme
         FOR UPDATE OF i
    LOOP
        w_cant_anterior = reg_detalle.CANTIDAD_EN_STOCK;
        w_cant_nueva    = w_cant_anterior - reg_detalle.CANTIDAD_SOLICITADA;

        UPDATE TAB_INVENTARIOS
           SET CANTIDAD_EN_STOCK = w_cant_nueva, FECHA_ULT_ACTUALIZACION = NOW()
         WHERE ID_ALMACEN = reg_detalle.ID_ALMACEN AND NIT_PYME = w_nit_pyme
           AND ID_TELA = reg_detalle.ID_TELA AND ID_COLOR_HEXA = reg_detalle.ID_COLOR_HEXA;

        INSERT INTO TAB_MOVIMIENTOS_STOCK (
            ID_MOVIMIENTO_STOCK, ID_ALMACEN, NIT_PYME, ID_TELA, ID_COLOR_HEXA, ID_USUARIO,
            TIPO_MOVIMIENTO, CANTIDAD_ANTERIOR, CANTIDAD_NUEVA, ESTADO_STOCK, OBSERVACION
        ) VALUES (
            'MOV-' || TO_CHAR(NOW(), 'YYYYMMDDHH24MISS') || '-' || SUBSTR(MD5(RANDOM()::TEXT), 1, 4),
            reg_detalle.ID_ALMACEN, w_nit_pyme, reg_detalle.ID_TELA, reg_detalle.ID_COLOR_HEXA, w_id_usuario,
            2, w_cant_anterior, w_cant_nueva, 1, 'Descuento por confirmación de orden ' || w_id_pedido
        );

        w_subtotal    = ROUND(reg_detalle.CANTIDAD_SOLICITADA * reg_detalle.PRECIO_UNITARIO_TELA, 2);
        w_valor_iva   = CASE WHEN reg_detalle.IND_IVA THEN ROUND(w_subtotal * 0.19, 2) ELSE 0.00 END;
        w_valor_total = w_subtotal + w_valor_iva;

        INSERT INTO TAB_DETALLE_FACTURA (
            ID_FACTURA_CODIGO, ID_ALMACEN, NIT_PYME, ID_TELA, ID_COLOR_HEXA,
            CANTIDAD_TELA, PRECIO_UNITARIO, PORCENTAJE_IVA, SUBTOTAL, VALOR_IVA, VALOR_TOTAL
        ) VALUES (
            w_id_factura, reg_detalle.ID_ALMACEN, w_nit_pyme, reg_detalle.ID_TELA, reg_detalle.ID_COLOR_HEXA,
            reg_detalle.CANTIDAD_SOLICITADA, reg_detalle.PRECIO_UNITARIO_TELA,
            CASE WHEN reg_detalle.IND_IVA THEN 19.00 ELSE 0.00 END,
            w_subtotal, w_valor_iva, w_valor_total
        );
    END LOOP;

    -- 6. Cambiar el estado del pedido y dejar el historial
    UPDATE TAB_PEDIDOS_TEMPORALES
       SET ESTADO_PEDIDO = 'CONFIRMADO', FECHA_ULT_CAMBIO_ESTADO = NOW()
     WHERE ID_PEDIDO = w_id_pedido AND NIT_PYME = w_nit_pyme;

    INSERT INTO TAB_HISTORIAL_ESTADOS_PEDIDO (
        ID_PEDIDO, NIT_PYME, ESTADO_ANTERIOR, ESTADO_NUEVO, ID_USUARIO, OBSERVACION
    ) VALUES (
        w_id_pedido, w_nit_pyme, w_estado_actual, 'CONFIRMADO', w_id_usuario,
        'Orden confirmada, factura ' || w_id_factura || ' generada.'
    );

    -- 7. Notificar compra al usuario 
    INSERT INTO TAB_NOTIFICACIONES (ID_USUARIO, ID_PEDIDO, TIPO_NOTIFICACION, TITULO, MENSAJE)
    VALUES (
        w_id_cliente, w_id_pedido, 'COMPRA_CONFIRMADA',
        '¡Tu compra fue confirmada!',
        'Tu pedido ' || w_id_pedido || ' fue confirmado. La factura ' || w_id_factura || ' ya está disponible.'
    );

    RETURN w_id_factura;
END;
$$
LANGUAGE plpgsql;