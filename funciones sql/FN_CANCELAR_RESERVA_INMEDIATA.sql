CREATE OR REPLACE FUNCTION FN_CANCELAR_RESERVA_INMEDIATA(
    p_id_pedido TEXT -- Usamos TEXT para garantizar compatibilidad y evitar error 42883
)
RETURNS VOID AS 
$$
DECLARE
    w_existe INT;
BEGIN
    -- 1. Verificar existencia usando los nombres reales del esquema Toriel
    SELECT COUNT(1) INTO w_existe 
    FROM tab_pedidos_temporales 
    WHERE id_pedido = p_id_pedido;

    IF w_existe > 0 THEN
        -- 2. Eliminar detalles PRIMERO (Para respetar la integridad referencial de las FKs)
        DELETE FROM tab_detalle_pedido_temporal 
        WHERE id_pedido = p_id_pedido;
        
        -- 3. Eliminar el encabezado temporal DESPUÉS
        DELETE FROM tab_pedidos_temporales 
        WHERE id_pedido = p_id_pedido;

        RAISE NOTICE 'WEBHOOK: Reserva del pedido % liberada inmediatamente por cancelación o fallo en el pago.', p_id_pedido;
    ELSE
        RAISE NOTICE 'WEBHOOK: El pedido % ya no existía en el entorno temporal o ya fue procesado.', p_id_pedido;
    END IF;
END;
$$
LANGUAGE plpgsql;