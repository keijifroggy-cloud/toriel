CREATE OR REPLACE FUNCTION FN_VALIDAR_TELA(
    wid_tela              TAB_TELAS.ID_TELA%TYPE,
    wid_unidad_medida     TAB_UNIDADES_MEDIDA.ID_UNIDAD_MEDIDA%TYPE,
    wnom_tela             TAB_TELAS.NOM_TELA%TYPE,
    wancho_util           TAB_TELAS.ANCHO_UTIL%TYPE,
    wgramaje_tela         TAB_TELAS.GRAMAJE_TELA%TYPE,
    wprecio_unitario_tela TAB_TELAS.PRECIO_UNITARIO_TELA%TYPE
)
RETURNS BOOLEAN AS 
$$
DECLARE
    wunidad_valida BOOLEAN = FALSE;
BEGIN
    -- 1. Validar que los campos críticos no sean nulos o vacíos
    IF wid_tela IS NULL OR LENGTH(TRIM(wid_tela::VARCHAR)) < 2 THEN
        RAISE EXCEPTION 'ID_TELA_INVALIDO' USING ERRCODE = '22023'; 
    END IF;
    
    IF wnom_tela IS NULL OR LENGTH(TRIM(wnom_tela)) < 2 THEN
        RAISE EXCEPTION 'NOMBRE_TELA_VACIO' USING ERRCODE = '22004'; 
    END IF;

    -- 2. Validar coherencia con la tabla maestra de Unidades de Medida
    BEGIN
        wunidad_valida = FN_VALIDAR_UNIDAD_MEDIDA(wid_unidad_medida);
    EXCEPTION 
        WHEN OTHERS THEN
            RAISE EXCEPTION 'UNIDAD_ERROR_SISTEMA' USING ERRCODE = '23503';
    END; 

    -- CORRECCIÓN CRÍTICA: Validamos el resultado booleano devuelto por el maestro
    IF wunidad_valida IS NOT TRUE THEN
        RAISE EXCEPTION 'UNIDAD_INEXISTENTE' USING ERRCODE = '23503';
    END IF;

    -- 3. Validaciones físicas y comerciales de la tela
    IF wancho_util IS NULL OR wancho_util <= 0 THEN
        RAISE EXCEPTION 'ANCHO_INVALIDO' USING ERRCODE = '23514'; 
    END IF;

    IF wgramaje_tela IS NULL OR wgramaje_tela <= 0 THEN
        RAISE EXCEPTION 'GRAMAJE_INVALIDO' USING ERRCODE = '23514';
    END IF;

    IF wprecio_unitario_tela IS NULL OR wprecio_unitario_tela <= 0 THEN
        RAISE EXCEPTION 'PRECIO_INVALIDO' USING ERRCODE = '23514';
    END IF;

    -- Pasó todos los controles
    RETURN TRUE;

-- ============================================================
--  BLOQUE DE MANEJO DE EXCEPCIONES MEJORADO
-- ============================================================
EXCEPTION
    WHEN SQLSTATE '22004' OR SQLSTATE '22023' THEN
        RAISE NOTICE 'EXCEPCIÓN DE CATÁLOGO: Parámetros de identificación del textil incorrectos o nulos.';
        RETURN FALSE;

    WHEN SQLSTATE '23503' THEN
        RAISE NOTICE 'EXCEPCIÓN DE INTEGRIDAD: La unidad de medida especificada no existe en la base de datos o está mal escrita.';
        RETURN FALSE;

    WHEN SQLSTATE '23514' THEN
        RAISE NOTICE 'EXCEPCIÓN DE NEGOCIO: Violación de límites comerciales (Precios, anchos o pesos menores o iguales a cero).';
        RETURN FALSE;

    WHEN OTHERS THEN
        RAISE NOTICE 'ERROR CRÍTICO EN CATÁLOGO DE TELAS: SQLSTATE: %, Mensaje: %', SQLSTATE, SQLERRM;
        RETURN FALSE;
END;
$$ 
LANGUAGE plpgsql;