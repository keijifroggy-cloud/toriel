CREATE OR REPLACE FUNCTION FN_VERIFICAR_RESOLUCION_DIAN_TRIGGER()
RETURNS TRIGGER AS $$
DECLARE
    W_NUM_ACTUAL        TAB_PARAMETROS_FACTURACION.NUM_ACTUAL_FAC%TYPE;
    W_RANGO_FINAL       TAB_PARAMETROS_FACTURACION.NUM_FINAL_FAC%TYPE;
    W_FECHA_VENC_RES    TAB_PARAMETROS_FACTURACION.FECHA_VENCIMIENTO%TYPE;
BEGIN
    -- Obtener los parámetros comerciales vigentes de la PYME emisora
    SELECT NUM_ACTUAL_FAC, NUM_FINAL_FAC, FECHA_VENCIMIENTO
    INTO W_NUM_ACTUAL, W_RANGO_FINAL, W_FECHA_VENC_RES
    FROM TAB_PARAMETROS_FACTURACION
    WHERE NIT_PYME = NEW.NIT_PYME;

    -- si el NIT no tiene fila en TAB_PARAMETROS_FACTURACION, las variables
    -- quedan NULL y las comparaciones de abajo (NULL < fecha, NULL > NULL) se
    -- evalúan como NULL, que en un IF se trata como "falso" -> el trigger dejaba
    -- pasar la factura sin bloquear nada. Bloqueamos explícitamente ese caso.
    IF NOT FOUND THEN
        RAISE EXCEPTION 'BLOQUEO FISCAL: No existe una resolución de facturación configurada para el NIT %.', 
                        NEW.NIT_PYME;
    END IF;

    -- Validación A: Caducidad de la fecha
    IF W_FECHA_VENC_RES < CURRENT_DATE THEN
        RAISE EXCEPTION 'BLOQUEO FISCAL: La resolución de facturación para el NIT % caducó el %. No se pueden emitir facturas.', 
                        NEW.NIT_PYME, W_FECHA_VENC_RES;
    END IF;

    -- Validación B: Agotamiento de numeración legal
    IF W_NUM_ACTUAL > W_RANGO_FINAL THEN
        RAISE EXCEPTION 'BLOQUEO FISCAL: Rango de consecutivos legales agotado para el NIT %. Consecutivo actual: %, Máximo permitido: %.', 
                        NEW.NIT_PYME, W_NUM_ACTUAL, W_RANGO_FINAL;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Asociación estricta antes de impactar las tablas definitivas
CREATE OR REPLACE TRIGGER TRG_PREVENTIVO_DIAN
BEFORE INSERT ON TAB_ENCABEZADO_FACTURA
FOR EACH ROW EXECUTE FUNCTION FN_VERIFICAR_RESOLUCION_DIAN_TRIGGER();