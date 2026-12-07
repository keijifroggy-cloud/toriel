-- ============================================================================
-- FN_REGISTRAR_INCIDENCIA_ENVIO — TORIEL
-- Caso de uso "Gestionar incidencias de envío" (parte de creación).
-- Solo tiene sentido reportar una incidencia sobre un pedido que ya salió
-- (o está en camino de salir) del almacén, por eso se exige que
-- ESTADO_PEDIDO esté en EN_PREPARACION, ENVIADO o ENTREGADO.
-- Devuelve el ID_INCIDENCIA generado.
-- ============================================================================
CREATE OR REPLACE FUNCTION FN_REGISTRAR_INCIDENCIA_ENVIO(
    w_id_pedido        TAB_PEDIDOS_TEMPORALES.ID_PEDIDO%TYPE,
    w_nit_pyme         TAB_PEDIDOS_TEMPORALES.NIT_PYME%TYPE,
    w_tipo_incidencia  SMALLINT,
    w_descripcion      VARCHAR,
    w_id_usuario_reporta TAB_USUARIOS.ID_USUARIO%TYPE
) RETURNS VARCHAR AS
$$
DECLARE
    w_estado_pedido VARCHAR(20);
    w_id_incidencia VARCHAR(20);
BEGIN
    SELECT ESTADO_PEDIDO INTO w_estado_pedido
      FROM TAB_PEDIDOS_TEMPORALES
     WHERE ID_PEDIDO = w_id_pedido AND NIT_PYME = w_nit_pyme;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'PEDIDO_NO_ENCONTRADO' USING ERRCODE = 'P0002';
    END IF;

    IF w_estado_pedido NOT IN ('EN_PREPARACION', 'ENVIADO', 'ENTREGADO') THEN
        RAISE EXCEPTION 'PEDIDO_SIN_ENVIO_ACTIVO:%', w_estado_pedido USING ERRCODE = '23514';
    END IF;

    IF w_tipo_incidencia NOT IN (1,2,3,4,5) THEN
        RAISE EXCEPTION 'TIPO_INCIDENCIA_INVALIDO:%', w_tipo_incidencia USING ERRCODE = '22023';
    END IF;

    IF w_descripcion IS NULL OR LENGTH(TRIM(w_descripcion)) < 10 THEN
        RAISE EXCEPTION 'DESCRIPCION_INSUFICIENTE' USING ERRCODE = '22004';
    END IF;

    w_id_incidencia = 'INC-' || TO_CHAR(NOW(), 'YYYYMMDDHH24MISS') || '-' || SUBSTR(MD5(RANDOM()::TEXT), 1, 4);

    INSERT INTO TAB_INCIDENCIAS_ENVIO (
        ID_INCIDENCIA, ID_PEDIDO, NIT_PYME, TIPO_INCIDENCIA, DESCRIPCION, ID_USUARIO_REPORTA
    ) VALUES (
        w_id_incidencia, w_id_pedido, w_nit_pyme, w_tipo_incidencia, TRIM(w_descripcion), w_id_usuario_reporta
    );

    RETURN w_id_incidencia;
END;
$$
LANGUAGE plpgsql;