-- Elimina la versión INTEGER que causaba la ambigüedad de sobrecarga
DROP FUNCTION IF EXISTS FN_VALIDAR_CIUDAD(INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION FN_VALIDAR_CIUDAD(
    wid_ciudad       VARCHAR,
    wid_departamento VARCHAR
)
RETURNS BOOLEAN AS 
$$
DECLARE
    wexiste_ciudad     BOOLEAN;
    wdepartamento_real TAB_CIUDADES.ID_DEPARTAMENTO%TYPE;
BEGIN
    -- 1. Validar nulidad
    IF wid_ciudad IS NULL OR wid_departamento IS NULL THEN
        RAISE EXCEPTION 'NULO' USING ERRCODE = '22004';
    END IF;

    -- 2. Validar que ambos parámetros sean numéricos
    IF wid_ciudad !~ '^\d+$' OR wid_departamento !~ '^\d+$' THEN
        RAISE EXCEPTION 'FORMATO_INVALIDO' USING ERRCODE = '22023';
    END IF;

    -- 3. Validar rango numérico DANE de ciudad
    IF wid_ciudad::INTEGER NOT BETWEEN 1 AND 99999 THEN
        RAISE EXCEPTION 'RANGO_INVALIDO' USING ERRCODE = '23514';
    END IF;

    -- 4. Verificar existencia de la ciudad
    SELECT EXISTS(
        SELECT 1 FROM TAB_CIUDADES WHERE ID_CIUDAD = wid_ciudad::INTEGER
    ) INTO wexiste_ciudad;

    IF NOT wexiste_ciudad THEN
        RAISE EXCEPTION 'CIUDAD_INEXISTENTE' USING ERRCODE = 'P0002';
    END IF;

    -- 5. Verificar coherencia ciudad-departamento
    SELECT ID_DEPARTAMENTO INTO wdepartamento_real
    FROM TAB_CIUDADES WHERE ID_CIUDAD = wid_ciudad::INTEGER;

    IF wdepartamento_real::INTEGER <> wid_departamento::INTEGER THEN
        RAISE EXCEPTION 'DEPARTAMENTO_INCOHERENTE' USING ERRCODE = '23514';
    END IF;

    RETURN TRUE;

EXCEPTION
    WHEN SQLSTATE '22004' THEN
        RAISE NOTICE 'EXCEPCIÓN DE CIUDAD: Se recibió un valor nulo.';
        RETURN FALSE;

    WHEN SQLSTATE '22023' THEN
        RAISE NOTICE 'EXCEPCIÓN DE CIUDAD: Se ingresó otro valor que no sea INTEGER o número.';
        RETURN FALSE;

    WHEN SQLSTATE '23514' THEN
        IF SQLERRM = 'RANGO_INVALIDO' THEN
            RAISE NOTICE 'EXCEPCIÓN DE CIUDAD: El ID de ciudad está fuera del rango permitido (1-99999).';
        ELSE
            RAISE NOTICE 'EXCEPCIÓN DE CIUDAD: El departamento indicado no corresponde a la ciudad.';
        END IF;
        RETURN FALSE;

    WHEN SQLSTATE 'P0002' THEN
        RAISE NOTICE 'EXCEPCIÓN DE CIUDAD: La ciudad consultada no existe en la base de datos.';
        RETURN FALSE;

    WHEN OTHERS THEN
        RAISE NOTICE 'ERROR CRÍTICO EN VALIDACIÓN DE CIUDAD: %', SQLERRM;
        RETURN FALSE;
END;
$$ 
LANGUAGE plpgsql;