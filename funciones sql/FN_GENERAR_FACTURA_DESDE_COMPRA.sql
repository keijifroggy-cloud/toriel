CREATE OR REPLACE FUNCTION FN_GENERAR_FACTURA_WOMPI(
    p_id_pedido          TEXT,       -- Cambiado a TEXT (acepta cualquier string)
    p_forma_pago_wompi   TEXT,       -- Cambiado a TEXT
    p_tipo_pago          INTEGER     -- Cambiado a INTEGER (acepta el 1 sin problemas)
)
RETURNS TEXT AS 
$$
DECLARE
    v_nit_pyme          TEXT;
    v_num_actual        INTEGER;
    v_rango_final       INTEGER;
    v_fecha_venc_res    DATE;
    v_id_cliente        TEXT;
    v_id_ciudad         INTEGER;
    v_id_factura        TEXT;
    v_precio_maestro    NUMERIC(8,2);
    reg_detalle         RECORD; 
BEGIN
    -- 1. Obtener info del pedido
    SELECT nit_pyme, id_cliente INTO v_nit_pyme, v_id_cliente
    FROM tab_pedidos_temporales WHERE id_pedido = p_id_pedido;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pedido temporal [%] no existe.', p_id_pedido;
    END IF;

    -- 2. Ciudad del cliente
    SELECT id_ciudad INTO v_id_ciudad FROM tab_clientes WHERE id_cliente = v_id_cliente;

    -- 3. Bloquear parámetros fiscales
    SELECT num_actual_fac, num_final_fac, fecha_vencimiento
    INTO v_num_actual, v_rango_final, v_fecha_venc_res
    FROM tab_parametros_facturacion WHERE nit_pyme = v_nit_pyme FOR UPDATE;

    IF v_fecha_venc_res < CURRENT_DATE THEN
        RAISE EXCEPTION 'Resolución de facturación vencida para NIT [%].', v_nit_pyme;
    END IF;
    IF v_num_actual > v_rango_final THEN
        RAISE EXCEPTION 'Rango de consecutivos agotado para NIT [%].', v_nit_pyme;
    END IF;

    v_id_factura := 'FAC-' || v_num_actual;

    -- 4. Insertar Encabezado
    INSERT INTO tab_encabezado_factura (
        id_factura_codigo, nit_pyme, id_cliente, id_ciudad, id_pedido,
        wompi_transaction_id, wompi_forma_pago, fec_compra, fecha_vencimiento, tipo_pago, observacion_factura
    ) VALUES (
        v_id_factura, v_nit_pyme, v_id_cliente, v_id_ciudad, p_id_pedido,
        'WOMPI-' || p_id_pedido || '-' || TO_CHAR(CURRENT_TIMESTAMP, 'MISS'), 
        p_forma_pago_wompi, CURRENT_DATE, (CURRENT_DATE + INTERVAL '30 days')::DATE, 
        p_tipo_pago, 'Pago procesado vía WOMPI. Pedido: ' || p_id_pedido
    );

    -- 5. Insertar Detalle
    FOR reg_detalle IN 
        SELECT id_almacen, id_tela, id_color_hexa, cantidad_solicitada
        FROM tab_detalle_pedido_temporal WHERE id_pedido = p_id_pedido
    LOOP
        SELECT precio_unitario_tela INTO v_precio_maestro FROM tab_telas WHERE id_tela = reg_detalle.id_tela;

        INSERT INTO tab_detalle_factura (
            id_factura_codigo, nit_pyme, id_almacen, id_tela, id_color_hexa, cantidad_tela, precio_unitario
        ) VALUES (
            v_id_factura, v_nit_pyme, reg_detalle.id_almacen, reg_detalle.id_tela, 
            reg_detalle.id_color_hexa, reg_detalle.cantidad_solicitada, v_precio_maestro
        );
    END LOOP;

    -- 6. Descontar Inventario
    UPDATE tab_inventarios i
    SET cantidad_en_stock = i.cantidad_en_stock - d.cantidad_solicitada,
        fecha_ult_actualizacion = CURRENT_TIMESTAMP
    FROM tab_detalle_pedido_temporal d
    WHERE i.id_almacen = d.id_almacen AND i.id_tela = d.id_tela 
      AND i.id_color_hexa = d.id_color_hexa AND d.id_pedido = p_id_pedido;

    -- 7. Actualizar consecutivo y limpiar carrito
    UPDATE tab_parametros_facturacion SET num_actual_fac = num_actual_fac + 1 WHERE nit_pyme = v_nit_pyme;
    DELETE FROM tab_detalle_pedido_temporal WHERE id_pedido = p_id_pedido;
    DELETE FROM tab_pedidos_temporales WHERE id_pedido = p_id_pedido;

    RETURN v_id_factura; 
END;
$$ LANGUAGE plpgsql;