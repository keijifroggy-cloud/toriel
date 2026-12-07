CREATE OR REPLACE FUNCTION FN_VALIDAR_CLIENTE(
    wid_cliente          VARCHAR,
    wid_ciudad           VARCHAR,
    wnombres_cliente     VARCHAR,
    wapellidos_cliente   VARCHAR,
    wfecha_nacimiento    DATE,
    wind_tipo_doc        INTEGER,
    wnum_telef_cel_clien VARCHAR,
    wcorreo_cliente      VARCHAR
)
RETURNS BOOLEAN AS 
$$
DECLARE
    -- Variables locales de limpieza
    v_id_cliente       VARCHAR;
    v_celular          VARCHAR;
    v_correo           VARCHAR;
    
    -- Control lógico
    w_edad_cliente     INT;
    w_id_departamento  VARCHAR; -- Modificado a VARCHAR para consistencia absoluta
BEGIN
    -- 1. Validar Nulidad
    IF wid_cliente IS NULL OR wid_ciudad IS NULL OR wfecha_nacimiento IS NULL OR wnum_telef_cel_clien IS NULL OR wcorreo_cliente IS NULL THEN
        RAISE EXCEPTION 'DATOS_INCOMPLETOS' USING ERRCODE = '22004'; 
    END IF;

    -- Limpieza de cadenas
    v_id_cliente       = TRIM(wid_cliente);
    v_celular          = TRIM(wnum_telef_cel_clien);
    v_correo           = LOWER(TRIM(wcorreo_cliente));

    -- 2. Formato Identificación (6 a 10 dígitos)
    IF v_id_cliente !~ '^\d{6,10}(-\d)?$' THEN
        RAISE EXCEPTION 'ID_INVALIDO' USING ERRCODE = '22023'; 
    END IF;

    -- 3. Tipo de Documento (1 = Cédula, 2 = NIT)
    IF wind_tipo_doc NOT IN (1, 2) THEN
        RAISE EXCEPTION 'TIPO_DOC_INVALIDO' USING ERRCODE = '23514'; 
    END IF;

    -- 4. Mayoría de Edad (18 años)
    w_edad_cliente := EXTRACT(YEAR FROM AGE(wfecha_nacimiento));
    IF w_edad_cliente < 18 THEN
        RAISE EXCEPTION 'MENOR_DE_EDAD' USING ERRCODE = '23514';
    END IF;

    -- 5. Formato Celular Colombiano
    IF v_celular !~ '^3\d{9}$' THEN
        RAISE EXCEPTION 'CELULAR_INVALIDO' USING ERRCODE = '22023';
    END IF;

    -- 6. Estructura de Correo
    IF v_correo !~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
        RAISE EXCEPTION 'CORREO_INVALIDO' USING ERRCODE = '22023';
    END IF;

    -- 7. Validación Geopolítica Directa (Texto contra la tabla maestra)
    IF wid_ciudad !~ '^\d+$' THEN
        RAISE EXCEPTION 'CIUDAD_INVALIDA' USING ERRCODE = '23503';
    END IF;

    SELECT ID_DEPARTAMENTO::VARCHAR INTO w_id_departamento 
    FROM TAB_CIUDADES 
    WHERE ID_CIUDAD = wid_ciudad::NUMERIC;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'CIUDAD_INEXISTENTE' USING ERRCODE = '23503';
    END IF;

    RETURN TRUE;

-- ============================================================
--  MANEJO DE EXCEPCIONES UNIFICADO
-- ============================================================
EXCEPTION
    WHEN SQLSTATE '22004' THEN
        RAISE NOTICE 'EXCEPCIÓN DE CLIENTE: Existen campos obligatorios vacíos o nulos.';
        RETURN FALSE;

    WHEN SQLSTATE '22023' THEN
        IF SQLERRM = 'ID_INVALIDO' THEN
            RAISE NOTICE 'EXCEPCIÓN DE CLIENTE: La identificación debe contener únicamente números (entre 6 y 10 dígitos).';
        ELSIF SQLERRM = 'CELULAR_INVALIDO' THEN
            RAISE NOTICE 'EXCEPCIÓN DE CLIENTE: El número celular debe iniciar con 3 y tener exactamente 10 dígitos.';
        ELSIF SQLERRM = 'CORREO_INVALIDO' THEN
            RAISE NOTICE 'EXCEPCIÓN DE CLIENTE: La estructura del correo electrónico ingresado no es válida.';
        ELSE
            RAISE NOTICE 'EXCEPCIÓN DE CLIENTE: Parámetro de datos inválido. %', SQLERRM;
        END IF;
        RETURN FALSE;

    WHEN SQLSTATE '23514' THEN
        IF SQLERRM = 'MENOR_DE_EDAD' THEN
            RAISE NOTICE 'EXCEPCIÓN DE CLIENTE: Operación rechazada. El comprador debe ser mayor de 18 años.';
        ELSIF SQLERRM = 'TIPO_DOC_INVALIDO' THEN
            RAISE NOTICE 'EXCEPCIÓN DE CLIENTE: Tipo de documento no permitido (Solo Cédula o NIT).';
        ELSE
            RAISE NOTICE 'EXCEPCIÓN DE CLIENTE: Violación de restricción CHECK. %', SQLERRM;
        END IF;
        RETURN FALSE;

    WHEN SQLSTATE '23503' THEN
        RAISE NOTICE 'EXCEPCIÓN DE CLIENTE: La ciudad especificada no se encuentra registrada o genera incoherencia territorial.';
        RETURN FALSE;

    WHEN OTHERS THEN
        RAISE NOTICE 'ERROR CRÍTICO EN CONTROL DE COMPRADORES: %', SQLERRM;
        RETURN FALSE;
END;
$$ 
LANGUAGE plpgsql;