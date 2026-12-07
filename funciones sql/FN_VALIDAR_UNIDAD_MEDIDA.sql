CREATE OR REPLACE FUNCTION FN_VALIDAR_UNIDAD_MEDIDA(
    wid_unidad_medida TAB_UNIDADES_MEDIDA.ID_UNIDAD_MEDIDA%TYPE
)
RETURNS BOOLEAN AS 
$$
DECLARE
    wexiste BOOLEAN;
BEGIN
    -- 1. Validar que el parámetro no sea nulo o esté vacío
    IF wid_unidad_medida IS NULL OR LENGTH(TRIM(wid_unidad_medida)) = 0 THEN
        RAISE EXCEPTION 'El código de la unidad de medida no puede ser nulo o vacío.'
            USING ERRCODE = '22004'; -- Null Value Not Allowed
    END IF;

    -- 2. Validar formato mediante la restricción de tu tabla (De 2 a 4 letras mayúsculas)
    IF wid_unidad_medida !~ '^[A-Z]{2,4}$' THEN
        RAISE EXCEPTION 'Formato inválido: "%" no cumple la norma (De 2 a 4 letras mayúsculas).', wid_unidad_medida
            USING ERRCODE = '22023'; -- Invalid Parameter Value
    END IF;

    -- 3. Verificar si la unidad ya existe en el catálogo maestro
    SELECT EXISTS(
        SELECT 1 
        FROM TAB_UNIDADES_MEDIDA 
        WHERE ID_UNIDAD_MEDIDA = wid_unidad_medida
    ) INTO wexiste;

    -- 4. Excepción si la unidad no está registrada
    IF NOT wexiste THEN
        RAISE EXCEPTION 'La unidad de medida "%" NO está registrada en el sistema.', wid_unidad_medida
            USING ERRCODE = 'P0002'; -- No Data Found
    END IF;

    RETURN TRUE;

-- ============================================================
--  BLOQUE DE MANEJO DE EXCEPCIONES
-- ============================================================
EXCEPTION
    WHEN SQLSTATE '22004' THEN
        RAISE NOTICE 'EXCEPCIÓN DE UNIDAD: Se recibió un valor vacío o nulo.';
        RETURN FALSE;

    WHEN SQLSTATE '22023' THEN
        RAISE NOTICE 'EXCEPCIÓN DE UNIDAD: El código enviado debe estar en mayúsculas y tener entre 2 y 4 caracteres (Ej: MTR, RLL).';
        RETURN FALSE;

    WHEN SQLSTATE 'P0002' THEN
        RAISE NOTICE 'EXCEPCIÓN DE UNIDAD: La sigla no existe en el catálogo maestro del e-commerce.';
        RETURN FALSE;

    WHEN OTHERS THEN
        RAISE NOTICE 'ERROR CRÍTICO EN UNIDAD DE MEDIDA: SQLSTATE: %, Mensaje: %', SQLSTATE, SQLERRM;
        RETURN FALSE;
END;
$$
LANGUAGE plpgsql;
