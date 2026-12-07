-- ============================================================================
-- FN_RESOLVER_INCIDENCIA_ENVIO — TORIEL
-- Caso de uso "Gestionar incidencias de envío" (parte de resolución).
-- Solo se puede resolver una incidencia que esté ABIERTA o EN_PROCESO.
-- Notifica al cliente cuando se marca RESUELTA (no en CERRADA, que se usa
-- para archivar incidencias que la PYME decide no seguir gestionando).
-- ============================================================================
CREATE OR REPLACE FUNCTION FN_RESOLVER_INCIDENCIA_ENVIO(
    w_id_incidencia       TAB_INCIDENCIAS_ENVIO.ID_INCIDENCIA%TYPE,
    w_nit_pyme            TAB_INCIDENCIAS_ENVIO.NIT_PYME%TYPE,
    w_estado_nuevo        VARCHAR,
    w_resolucion          VARCHAR,
    w_id_usuario_resuelve TAB_USUARIOS.ID_USUARIO%TYPE
) RETURNS BOOLEAN AS
$$
DECLARE
    w_estado_actual VARCHAR(15);
    w_id_pedido     VARCHAR(20);
    w_id_cliente    TAB_USUARIOS.ID_USUARIO%TYPE;
BEGIN
    SELECT ESTADO_INCIDENCIA, ID_PEDIDO
      INTO w_estado_actual, w_id_pedido
      FROM TAB_INCIDENCIAS_ENVIO
     WHERE ID_INCIDENCIA = w_id_incidencia AND NIT_PYME = w_nit_pyme
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'INCIDENCIA_NO_ENCONTRADA' USING ERRCODE = 'P0002';
    END IF;

    IF w_estado_actual NOT IN ('ABIERTA', 'EN_PROCESO') THEN
        RAISE EXCEPTION 'INCIDENCIA_YA_CERRADA:%', w_estado_actual USING ERRCODE = '23514';
    END IF;

    IF w_estado_nuevo NOT IN ('RESUELTA', 'CERRADA') THEN
        RAISE EXCEPTION 'ESTADO_DESTINO_INVALIDO:%', w_estado_nuevo USING ERRCODE = '22023';
    END IF;

    IF w_resolucion IS NULL OR LENGTH(TRIM(w_resolucion)) < 5 THEN
        RAISE EXCEPTION 'RESOLUCION_INSUFICIENTE' USING ERRCODE = '22004';
    END IF;

    UPDATE TAB_INCIDENCIAS_ENVIO
       SET ESTADO_INCIDENCIA = w_estado_nuevo,
           RESOLUCION = TRIM(w_resolucion),
           ID_USUARIO_RESUELVE = w_id_usuario_resuelve,
           FECHA_RESOLUCION = NOW()
     WHERE ID_INCIDENCIA = w_id_incidencia AND NIT_PYME = w_nit_pyme;

    IF w_estado_nuevo = 'RESUELTA' THEN
        SELECT ID_CLIENTE INTO w_id_cliente FROM TAB_PEDIDOS_TEMPORALES WHERE ID_PEDIDO = w_id_pedido;

        INSERT INTO TAB_NOTIFICACIONES (ID_USUARIO, ID_PEDIDO, TIPO_NOTIFICACION, TITULO, MENSAJE)
        VALUES (
            w_id_cliente, w_id_pedido, 'INCIDENCIA_ENVIO',
            'Se resolvió una incidencia de tu envío',
            'La incidencia reportada en tu pedido ' || w_id_pedido || ' fue resuelta: ' || TRIM(w_resolucion)
        );
    END IF;

    RETURN TRUE;
END;
$$
LANGUAGE plpgsql;