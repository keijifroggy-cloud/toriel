CREATE OR REPLACE FUNCTION FN_VALIDAR_TRANSICION_ESTADO_PEDIDO(
    w_estado_actual VARCHAR,
    w_estado_nuevo  VARCHAR
) RETURNS BOOLEAN AS
$$
BEGIN
    IF w_estado_actual IS NULL OR w_estado_nuevo IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Máquina de estados del pedido:
    --   CARRITO -> PENDIENTE_PAGO -> CONFIRMADO -> EN_PREPARACION -> ENVIADO -> ENTREGADO
    -- CANCELADO es alcanzable desde cualquier estado previo a ENVIADO.
    -- ENTREGADO y CANCELADO son estados terminales (sin salida).
    RETURN (w_estado_actual, w_estado_nuevo) IN (
        ('CARRITO',         'PENDIENTE_PAGO'),
        ('CARRITO',         'CANCELADO'),
        ('PENDIENTE_PAGO',  'CONFIRMADO'),
        ('PENDIENTE_PAGO',  'CANCELADO'),
        ('CONFIRMADO',      'EN_PREPARACION'),
        ('CONFIRMADO',      'CANCELADO'),
        ('EN_PREPARACION',  'ENVIADO'),
        ('EN_PREPARACION',  'CANCELADO'),
        ('ENVIADO',         'ENTREGADO')
    );
END;
$$
LANGUAGE plpgsql;