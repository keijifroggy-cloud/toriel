-- ============================================================================
-- FN_ACTUALIZAR_ESTADO_PEDIDO — TORIEL
-- Caso de uso "Actualizar estado del pedido" (CONFIRMADO -> EN_PREPARACION
-- -> ENVIADO -> ENTREGADO, o cancelación en los estados que lo permiten).
-- No toca stock ni factura: eso ya ocurrió en FN_CONFIRMAR_ORDEN. Solo mueve
-- la máquina de estados, deja rastro en TAB_HISTORIAL_ESTADOS_PEDIDO y
-- notifica al cliente cuando el cambio le interesa (ENVIADO/ENTREGADO/CANCELADO).
-- ============================================================================
CREATE OR REPLACE FUNCTION FN_ACTUALIZAR_ESTADO_PEDIDO(
    w_id_pedido    TAB_PEDIDOS_TEMPORALES.ID_PEDIDO%TYPE,
    w_nit_pyme     TAB_PEDIDOS_TEMPORALES.NIT_PYME%TYPE,
    w_id_usuario   TAB_USUARIOS.ID_USUARIO%TYPE,
    w_estado_nuevo VARCHAR,
    w_observacion  VARCHAR DEFAULT NULL
) RETURNS BOOLEAN AS
$$
DECLARE
    w_estado_actual VARCHAR(20);
    w_id_cliente    TAB_USUARIOS.ID_USUARIO%TYPE;
    w_titulo        VARCHAR(100);
    w_mensaje       VARCHAR(500);
BEGIN
    SELECT ESTADO_PEDIDO, ID_CLIENTE
      INTO w_estado_actual, w_id_cliente
      FROM TAB_PEDIDOS_TEMPORALES
     WHERE ID_PEDIDO = w_id_pedido AND NIT_PYME = w_nit_pyme
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'PEDIDO_NO_ENCONTRADO' USING ERRCODE = 'P0002';
    END IF;

    IF NOT FN_VALIDAR_TRANSICION_ESTADO_PEDIDO(w_estado_actual, w_estado_nuevo) THEN
        RAISE EXCEPTION 'TRANSICION_INVALIDA:%->%', w_estado_actual, w_estado_nuevo USING ERRCODE = '22023';
    END IF;

    UPDATE TAB_PEDIDOS_TEMPORALES
       SET ESTADO_PEDIDO = w_estado_nuevo, FECHA_ULT_CAMBIO_ESTADO = NOW()
     WHERE ID_PEDIDO = w_id_pedido AND NIT_PYME = w_nit_pyme;

    INSERT INTO TAB_HISTORIAL_ESTADOS_PEDIDO (
        ID_PEDIDO, NIT_PYME, ESTADO_ANTERIOR, ESTADO_NUEVO, ID_USUARIO, OBSERVACION
    ) VALUES (
        w_id_pedido, w_nit_pyme, w_estado_actual, w_estado_nuevo, w_id_usuario, w_observacion
    );

    -- Solo se notifica al cliente en los cambios que le importan directamente
    IF w_estado_nuevo IN ('ENVIADO', 'ENTREGADO', 'CANCELADO') THEN
        w_titulo = CASE w_estado_nuevo
                        WHEN 'ENVIADO'    THEN 'Tu pedido va en camino'
                        WHEN 'ENTREGADO'  THEN 'Tu pedido fue entregado'
                        WHEN 'CANCELADO'  THEN 'Tu pedido fue cancelado'
                    END;
        w_mensaje = 'El pedido ' || w_id_pedido || ' cambió de estado a ' || w_estado_nuevo || '.';

        INSERT INTO TAB_NOTIFICACIONES (ID_USUARIO, ID_PEDIDO, TIPO_NOTIFICACION, TITULO, MENSAJE)
        VALUES (w_id_cliente, w_id_pedido, 'CAMBIO_ESTADO_PEDIDO', w_titulo, w_mensaje);
    END IF;

    RETURN TRUE;
END;
$$
LANGUAGE plpgsql;