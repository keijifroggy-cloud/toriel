CREATE OR REPLACE FUNCTION FN_GENERAR_FACTURA_WOMPI(
    p_id_pedido          TEXT,
    p_forma_pago_wompi   TEXT,
    p_tipo_pago          INTEGER
)
RETURNS TEXT AS 
$$
DECLARE
    v_nit_pyme          TEXT;
    v_num_actual        INTEGER;
    v_rango_final       INTEGER;
    v_fecha_venc_res    DATE;
    v_porc_iva          NUMERIC(4,2);
    v_id_cliente        TEXT;
    v_id_factura        TEXT;
    v_precio_maestro    NUMERIC(8,2);
    v_subtotal          NUMERIC(12,2) = 0.00;
    v_iva               NUMERIC(12,2) = 0.00;
    v_total             NUMERIC(12,2) = 0.00;
    v_forma_pago_limpia VARCHAR(20);
    reg_detalle         RECORD; 
BEGIN
    -- 1. Obtener info del pedido
    SELECT nit_pyme, id_cliente INTO v_nit_pyme, v_id_cliente
    FROM tab_pedidos_temporales WHERE id_pedido = p_id_pedido;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pedido temporal [%] no existe.', p_id_pedido;
    END IF;

    -- FIX: se quitó la consulta a tab_clientes para traer id_ciudad, porque
    -- tab_encabezado_factura no tiene esa columna (no existe en el esquema).

    -- 2. Bloquear parámetros fiscales (ya se bloqueaba correctamente FOR UPDATE)
    SELECT num_actual_fac, num_final_fac, fecha_vencimiento, val_por_iva
    INTO v_num_actual, v_rango_final, v_fecha_venc_res, v_porc_iva
    FROM tab_parametros_facturacion WHERE nit_pyme = v_nit_pyme FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No hay parámetros de facturación configurados para el NIT [%].', v_nit_pyme;
    END IF;

    IF v_fecha_venc_res < CURRENT_DATE THEN
        RAISE EXCEPTION 'Resolución de facturación vencida para NIT [%].', v_nit_pyme;
    END IF;
    IF v_num_actual > v_rango_final THEN
        RAISE EXCEPTION 'Rango de consecutivos agotado para NIT [%].', v_nit_pyme;
    END IF;

    -- FIX: se valida y normaliza la forma de pago porque wompi_forma_pago
    -- tiene un CHECK que solo acepta 'PSE','CARD','NEQUI','BANCOLOMBIA'.
    v_forma_pago_limpia = UPPER(TRIM(p_forma_pago_wompi));
    IF v_forma_pago_limpia NOT IN ('PSE','CARD','NEQUI','BANCOLOMBIA') THEN
        RAISE EXCEPTION 'Forma de pago WOMPI no reconocida: [%].', p_forma_pago_wompi;
    END IF;

    -- FIX CRÍTICO: antes se descontaba inventario sin validar ni bloquear
    -- stock. Reutilizamos FN_VALIDAR_STOCK_PREVIO_PAGO, que ya hace el
    -- FOR UPDATE fila por fila. Como esta llamada ocurre dentro del mismo
    -- bloque/transacción de esta función (que tiene su propio EXCEPTION,
    -- por lo que ya corre bajo un savepoint implícito), los locks quedan
    -- vigentes hasta que terminemos de descontar el stock más abajo.
    IF NOT FN_VALIDAR_STOCK_PREVIO_PAGO(p_id_pedido) THEN
        RAISE EXCEPTION 'Stock insuficiente para procesar el pedido [%].', p_id_pedido;
    END IF;

    v_id_factura = 'FAC-' || v_num_actual;

    -- 3. Calcular subtotal, IVA y total reales del pedido
    SELECT COALESCE(SUM(d.cantidad_solicitada * t.precio_unitario_tela), 0.00) 
    INTO v_subtotal
    FROM tab_detalle_pedido_temporal d
    INNER JOIN tab_telas t ON d.id_tela = t.id_tela
    WHERE d.id_pedido = p_id_pedido;

    v_iva   = ROUND(v_subtotal * (v_porc_iva / 100.00), 2);
    v_total = v_subtotal + v_iva;

    -- 4. Insertar Encabezado
    -- FIX: se quitaron id_ciudad y tipo_pago (no existen en la tabla real).
    --      El tipo de pago se deja registrado en observacion_factura hasta
    --      que decidas si necesita su propia columna (requeriría ALTER TABLE).
    -- FIX: se agrega wompi_monto_centavos, que es NOT NULL sin default y
    --      antes no se estaba enviando -> el INSERT original fallaba.
    INSERT INTO tab_encabezado_factura (
        id_factura_codigo, nit_pyme, id_cliente, id_pedido,
        wompi_transaction_id, wompi_forma_pago, wompi_estado, wompi_monto_centavos,
        fec_compra, fecha_vencimiento, observacion_factura
    ) VALUES (
        v_id_factura, v_nit_pyme, v_id_cliente, p_id_pedido,
        'WOMPI-' || p_id_pedido || '-' || TO_CHAR(CURRENT_TIMESTAMP, 'MISS'),
        v_forma_pago_limpia, 'APPROVED', ROUND(v_total * 100)::BIGINT,
        CURRENT_DATE, (CURRENT_DATE + INTERVAL '30 days')::DATE,
        'Pago procesado vía WOMPI. Pedido: ' || p_id_pedido || '. Tipo de pago: ' || p_tipo_pago
    );

    -- 5. Insertar Detalle
    -- FIX: se quitó nit_pyme (no existe en tab_detalle_factura) y se agregó
    --      id_almacen, que sí es parte de la llave primaria compuesta real.
    FOR reg_detalle IN 
        SELECT id_almacen, id_tela, id_color_hexa, cantidad_solicitada
        FROM tab_detalle_pedido_temporal WHERE id_pedido = p_id_pedido
    LOOP
        SELECT precio_unitario_tela INTO v_precio_maestro FROM tab_telas WHERE id_tela = reg_detalle.id_tela;

        INSERT INTO tab_detalle_factura (
            id_factura_codigo, id_almacen, id_tela, id_color_hexa, cantidad_tela, precio_unitario
        ) VALUES (
            v_id_factura, reg_detalle.id_almacen, reg_detalle.id_tela, 
            reg_detalle.id_color_hexa, reg_detalle.cantidad_solicitada, v_precio_maestro
        );
    END LOOP;

    -- 6. Descontar Inventario (las filas ya están bloqueadas desde el paso de validación)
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

-- FIX: la función original no tenía manejo de excepciones; un fallo a mitad
-- de camino (ej. el CHECK de stock >= 0) quedaba como un error crudo de
-- Postgres sin contexto de negocio.
EXCEPTION
    WHEN check_violation THEN
        RAISE EXCEPTION 'WOMPI_RECHAZO: Quiebre de stock de último minuto o dato fuera de rango al generar la factura del pedido [%].', p_id_pedido;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'WOMPI_CRITICAL_ERROR: Fallo al generar la factura del pedido [%]: %', p_id_pedido, SQLERRM;
END;
$$ 
LANGUAGE plpgsql;