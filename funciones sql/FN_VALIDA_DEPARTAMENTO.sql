CREATE OR REPLACE FUNCTION FN_VALIDAR_DEPARTAMENTO(
    wid_departamento INTEGER
)
RETURNS BOOLEAN AS 
$$
DECLARE
    wexiste BOOLEAN;
BEGIN
    -- 1. Validación de Nulidad
    IF wid_departamento IS NULL THEN
        RAISE EXCEPTION 'El ID del departamento no puede ser nulo.' USING ERRCODE = '22004';
    END IF;

    -- 2. Validación de Rango Numérico DANE (1 al 99)
    IF wid_departamento NOT BETWEEN 1 AND 99 THEN
        RAISE EXCEPTION 'El ID % está fuera del rango permitido (01-99).', wid_departamento USING ERRCODE = '23514';
    END IF;

    -- 3. Búsqueda directa (Compara INTEGER contra el SMALLINT de la tabla sin problemas)
    SELECT EXISTS(
        SELECT 1 
        FROM TAB_DEPARTAMENTOS 
        WHERE ID_DEPARTAMENTO = wid_departamento
    ) INTO wexiste;

    -- 4. Validación de Existencia
    IF NOT wexiste THEN
        RAISE EXCEPTION 'El departamento con ID % NO existe en la base de datos.', wid_departamento USING ERRCODE = 'P0002';
    END IF;

    RETURN TRUE;

EXCEPTION
    WHEN SQLSTATE '22004' THEN
        RAISE NOTICE 'EXCEPCIÓN CONTROLADA: Intento de validación con valor nulo.';
        RETURN FALSE;
    WHEN SQLSTATE '23514' THEN
        RAISE NOTICE 'EXCEPCIÓN CONTROLADA: Violación de rango numérico DANE (1-99).';
        RETURN FALSE;
    WHEN SQLSTATE 'P0002' THEN
        RAISE NOTICE 'EXCEPCIÓN CONTROLADA: El registro buscado no fue encontrado.';
        RETURN FALSE;
    WHEN OTHERS THEN
        RAISE NOTICE 'ERROR CRÍTICO INESPERADO: %', SQLERRM;
        RETURN FALSE;
END;
$$ 
LANGUAGE plpgsql;