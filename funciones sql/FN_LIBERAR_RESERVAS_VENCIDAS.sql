DROP FUNCTION IF EXISTS FN_LIBERAR_RESERVAS_VENCIDAS();

-- ----------------------------------------------------------------------------
-- Libera las reservas de pedidos que no se pagaron a tiempo.
-- La llama el cron cada minuto:  SELECT FN_LIBERAR_RESERVAS_VENCIDAS();
-- Por cada pedido PENDIENTE_PAGO vencido: devuelve lo reservado al inventario,
-- lo pasa a CANCELADO, deja rastro en el historial y avisa al cliente.
-- No toca pedidos con un pago PENDING reciente (menos de 2 horas): PSE o una app
-- pueden tardar en confirmar y, si aprueban, el pedido debe seguir vivo.
-- SKIP LOCKED: si otro proceso (el pago) tiene el pedido bloqueado, se salta.
-- Devuelve cuántos pedidos liberó.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION FN_LIBERAR_RESERVAS_VENCIDAS() RETURNS INT AS $$
DECLARE
    reg_pedido  RECORD;
    reg_linea   RECORD;
    w_liberados INT = 0;
BEGIN
    FOR reg_pedido IN
        SELECT ID_PEDIDO, NIT_PYME, ID_USUARIO
          FROM TAB_PEDIDOS_TEMPORALES
         WHERE ESTADO_PEDIDO = 'PENDIENTE_PAGO'
           AND FECHA_EXPIRACION_RESERVA < NOW()
         ORDER BY ID_PEDIDO
           FOR UPDATE SKIP LOCKED
    LOOP
        CONTINUE WHEN EXISTS (
            SELECT 1 FROM TAB_PAGOS
             WHERE ID_PEDIDO = reg_pedido.ID_PEDIDO
               AND ESTADO = 'PENDING'
               AND FECHA_CREACION > NOW() - INTERVAL '2 hours'
        );

        -- Mismo orden que usa el endpoint al reservar, para evitar bloqueos cruzados.
        FOR reg_linea IN
            SELECT ID_ALMACEN, ID_TELA, ID_COLOR_HEXA, CANTIDAD_SOLICITADA
              FROM TAB_DETALLE_PEDIDO_TEMPORAL
             WHERE ID_PEDIDO = reg_pedido.ID_PEDIDO
             ORDER BY ID_ALMACEN, ID_TELA, ID_COLOR_HEXA
        LOOP
            UPDATE TAB_INVENTARIOS
               SET CANTIDAD_RESERVADA = GREATEST(CANTIDAD_RESERVADA - reg_linea.CANTIDAD_SOLICITADA, 0),
                   FECHA_ULT_ACTUALIZACION = NOW()
             WHERE ID_ALMACEN = reg_linea.ID_ALMACEN AND NIT_PYME = reg_pedido.NIT_PYME
               AND ID_TELA = reg_linea.ID_TELA AND ID_COLOR_HEXA = reg_linea.ID_COLOR_HEXA;
        END LOOP;

        UPDATE TAB_PEDIDOS_TEMPORALES
           SET ESTADO_PEDIDO = 'CANCELADO', FECHA_ULT_CAMBIO_ESTADO = NOW()
         WHERE ID_PEDIDO = reg_pedido.ID_PEDIDO;

        INSERT INTO TAB_HISTORIAL_ESTADOS_PEDIDO (ID_PEDIDO, NIT_PYME, ESTADO_ANTERIOR, ESTADO_NUEVO, ID_USUARIO, OBSERVACION)
        VALUES (reg_pedido.ID_PEDIDO, reg_pedido.NIT_PYME, 'PENDIENTE_PAGO', 'CANCELADO', NULL,
                'Reserva vencida: stock liberado automáticamente.');

        INSERT INTO TAB_NOTIFICACIONES (ID_USUARIO, ID_PEDIDO, TIPO_NOTIFICACION, TITULO, MENSAJE)
        VALUES (reg_pedido.ID_USUARIO, reg_pedido.ID_PEDIDO, 'CAMBIO_ESTADO_PEDIDO', 'Tu pedido venció',
                'El pedido ' || reg_pedido.ID_PEDIDO || ' no se pagó a tiempo y fue cancelado. Puedes volver a intentarlo desde el carrito.');

        w_liberados := w_liberados + 1;
    END LOOP;

    RETURN w_liberados;
END;
$$
LANGUAGE plpgsql;