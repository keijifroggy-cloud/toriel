CREATE OR REPLACE FUNCTION FN_VALIDAR_STOCK_PREVIO_PAGO(
    W_ID_PEDIDO_TEMPORAL VARCHAR
) RETURNS BOOLEAN AS $$
DECLARE
    REG_DETALLE         RECORD;
    WSTOCK_DISPONIBLE   TAB_INVENTARIOS.CANTIDAD_EN_STOCK%TYPE;
    W_TIENE_ITEMS       BOOLEAN = FALSE;
BEGIN
    -- 1. Validar que el pedido temporal exista y tenga ítems
    SELECT EXISTS(
        SELECT 1 FROM TAB_DETALLE_PEDIDO_TEMPORAL 
        WHERE ID_PEDIDO = W_ID_PEDIDO_TEMPORAL AND CANTIDAD_SOLICITADA > 0
    ) INTO W_TIENE_ITEMS;

    IF NOT W_TIENE_ITEMS THEN
        RAISE EXCEPTION 'PEDIDO_VACIO' USING ERRCODE = '22004';
    END IF;

    -- 2. Recorrer cada ítem del pedido temporal
    FOR REG_DETALLE IN 
        SELECT d.ID_ALMACEN, d.ID_TELA, d.ID_COLOR_HEXA, d.CANTIDAD_SOLICITADA, t.NOM_TELA
        FROM TAB_DETALLE_PEDIDO_TEMPORAL d
        INNER JOIN TAB_TELAS t ON d.ID_TELA = t.ID_TELA
        WHERE d.ID_PEDIDO = W_ID_PEDIDO_TEMPORAL  
          AND d.CANTIDAD_SOLICITADA > 0
    LOOP
        -- Reseteamos la variable para evitar contaminación de ciclos previos
        WSTOCK_DISPONIBLE = NULL;
        
        -- 3. Consultar el stock actual y aplicar bloqueo concurrente pesimista (FOR UPDATE)
        SELECT CANTIDAD_EN_STOCK INTO WSTOCK_DISPONIBLE
        FROM TAB_INVENTARIOS
        WHERE ID_ALMACEN = REG_DETALLE.ID_ALMACEN 
          AND ID_TELA = REG_DETALLE.ID_TELA
          AND ID_COLOR_HEXA = REG_DETALLE.ID_COLOR_HEXA
        FOR UPDATE;

        -- Capturar si la fila de inventario directamente no existe en la base de datos
        IF NOT FOUND OR WSTOCK_DISPONIBLE IS NULL OR WSTOCK_DISPONIBLE <= 0 THEN
            RAISE EXCEPTION 'SIN_STOCK:%', REG_DETALLE.NOM_TELA USING ERRCODE = 'P0002';
        END IF;

        -- 4. Comparar cantidad solicitada v.s. Stock real bloqueado (comparación)
        IF REG_DETALLE.CANTIDAD_SOLICITADA > WSTOCK_DISPONIBLE THEN
            RAISE EXCEPTION 'STOCK_INSUFICIENTE:%,%', REG_DETALLE.NOM_TELA, WSTOCK_DISPONIBLE USING ERRCODE = '23514';
        END IF;
    END LOOP;

    -- Pasó todos los bloqueos concurrentes con éxito
    RETURN TRUE;

-- ============================================================
--  MANEJO DE EXCEPCIONES UNIFICADO (Retorna FALSE de forma limpia)
-- ============================================================
EXCEPTION
    WHEN SQLSTATE '22004' THEN
        RAISE NOTICE 'EXCEPCIÓN DE STOCK: El pedido temporal no tiene productos asignados o válidos.';
        RETURN FALSE;

    WHEN SQLSTATE 'P0002' THEN
        RAISE NOTICE 'EXCEPCIÓN DE STOCK: Lo sentimos, el producto % ya no se encuentra disponible en este almacén.', SQLERRM;
        RETURN FALSE;

    WHEN SQLSTATE '23514' THEN
        RAISE NOTICE 'EXCEPCIÓN DE STOCK: Modificación de stock concurrente. %', SQLERRM;
        RETURN FALSE;

    WHEN not_null_violation THEN
        RAISE NOTICE 'ERROR DE SISTEMA: Uno de los campos obligatorios del pedido o inventario está vacío.';
        RETURN FALSE;
        
    WHEN foreign_key_violation THEN
        RAISE NOTICE 'ERROR DE INTEGRIDAD: El almacén o el producto especificado no son válidos en el sistema.';
        RETURN FALSE;

    WHEN OTHERS THEN
        RAISE NOTICE 'ERROR CRÍTICO EN VALIDACIÓN DE PAGO: %', SQLERRM;
        RETURN FALSE;
END;
$$ 
LANGUAGE plpgsql;