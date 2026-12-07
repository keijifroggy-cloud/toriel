CREATE OR REPLACE FUNCTION FN_VALIDAR_COLOR_HEXA(
    wcolor_hexa VARCHAR -- Pasamos a VARCHAR para evitar problemas de firmas y espacios
)
RETURNS BOOLEAN AS 
$$
DECLARE
    v_color_clean VARCHAR;
BEGIN
    -- 1. Validar que el parámetro no sea nulo o vacío
    IF wcolor_hexa IS NULL OR LENGTH(TRIM(wcolor_hexa)) = 0 THEN
        RAISE EXCEPTION 'NULO' USING ERRCODE = '22004'; 
    END IF;

    -- Limpiamos espacios y estandarizamos a mayúsculas
    v_color_clean = UPPER(TRIM(wcolor_hexa));

    -- 2. Validar formato (6 caracteres Hex)
    IF v_color_clean !~ '^[0-9A-F]{6}$' THEN
        RAISE EXCEPTION 'FORMATO_INVALIDO' USING ERRCODE = '22023'; 
    END IF;

    -- Si el formato es totalmente válido, la función dice TRUE.
    -- La comprobación de si existe o no en la tabla se hace en las tablas de negocio (como variantes).
    RETURN TRUE;

-- ============================================================
--  BLOQUE DE MANEJO DE EXCEPCIONES
-- ============================================================
EXCEPTION
    WHEN SQLSTATE '22004' THEN
        RAISE NOTICE 'EXCEPCIÓN DE COLOR: Se envió un valor nulo o vacío.';
        RETURN FALSE;

    WHEN SQLSTATE '22023' THEN
        RAISE NOTICE 'EXCEPCIÓN DE COLOR: El formato del código hexadecimal es incorrecto (debe ser de 6 caracteres, entre 0-9 y A-F, sin #).';
        RETURN FALSE;

    WHEN OTHERS THEN
        RAISE NOTICE 'ERROR CRÍTICO EN COLOR: SQLSTATE: %, Mensaje: %', SQLSTATE, SQLERRM;
        RETURN FALSE;
END;
$$
LANGUAGE plpgsql;