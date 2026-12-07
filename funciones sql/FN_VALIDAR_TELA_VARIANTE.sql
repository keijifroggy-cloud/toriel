CREATE OR REPLACE FUNCTION FN_VALIDAR_TELA_VARIANTE(
    wid_tela        TAB_TELA_VARIANTES.ID_TELA%TYPE,      
    wid_color_hexa  TAB_TELA_VARIANTES.ID_COLOR_HEXA%TYPE 
)
RETURNS BOOLEAN AS 
$$
DECLARE
    wexiste_tela  BOOLEAN = FALSE;
    wcolor_valido BOOLEAN = FALSE;
    v_color_clean VARCHAR; 
BEGIN
    -- 1. Validar parámetros nulos o vacíos
    IF wid_tela IS NULL OR wid_color_hexa IS NULL OR LENGTH(TRIM(wid_color_hexa::VARCHAR)) = 0 THEN
        RAISE EXCEPTION 'NULO' USING ERRCODE = '22004'; 
    END IF;

    -- Estandarizamos el texto quitando espacios y pasando a mayúsculas
    v_color_clean = UPPER(TRIM(wid_color_hexa::VARCHAR));

    -- 2. CORREGIDO: Validación directa contra tu tabla character varying(6) 
    -- Esto elimina la dependencia de la subfunción y asegura coincidencia exacta
    SELECT EXISTS(
        SELECT 1 
        FROM TAB_COLORES -- Reemplaza con el nombre real de tu tabla si varía (ej: TAB_COLOR)
        WHERE UPPER(TRIM(id_color_hexa::VARCHAR)) = v_color_clean
    ) INTO wcolor_valido;
    
    -- Si el color no existe en el catálogo maestro, disparamos la excepción
    IF NOT wcolor_valido THEN
        RAISE EXCEPTION 'COLOR_INVALIDO' USING ERRCODE = '23503';
    END IF;

    -- 3. Verificar si el producto base existe
    SELECT EXISTS(
        SELECT 1 
        FROM TAB_TELAS 
        WHERE ID_TELA = wid_tela
    ) INTO wexiste_tela;

    -- 4. Excepción si la tela no existe
    IF NOT wexiste_tela THEN
        RAISE EXCEPTION 'TELA_INVALIDA' USING ERRCODE = 'P0002'; 
    END IF;

    -- Único punto de éxito
    RETURN TRUE;

-- ============================================================
--  BLOQUE DE MANEJO DE EXCEPCIONES GENERAL
-- ============================================================
EXCEPTION
    WHEN SQLSTATE '22004' THEN
        RAISE NOTICE 'EXCEPCIÓN DE VARIANTE: Se recibieron parámetros nulos en la solicitud.';
        RETURN FALSE;

    WHEN SQLSTATE '23503' THEN
        RAISE NOTICE 'EXCEPCIÓN DE INTEGRIDAD: El color enviado no existe o tiene un formato incorrecto.';
        RETURN FALSE;

    WHEN SQLSTATE 'P0002' THEN
        RAISE NOTICE 'EXCEPCIÓN DE NEGOCIO: Intento de asociar un color a una tela que no existe.';
        RETURN FALSE;

    WHEN OTHERS THEN
        RAISE NOTICE 'ERROR CRÍTICO EN VARIACIÓN DE PRODUCTOS: %', SQLERRM;
        RETURN FALSE;
END;
$$ 
LANGUAGE plpgsql;