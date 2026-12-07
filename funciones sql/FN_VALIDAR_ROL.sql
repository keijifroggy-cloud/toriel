-- ============================================================
--  FN_VALIDAR_ROL — ajuste defensivo (no corrige un bug real)
--  TAB_ROLES.ID_ROL es CHAR(5), así que 'PYME' se guarda como
--  'PYME ' (con relleno). Postgres compara CHAR(n) ignorando
--  espacios finales por norma SQL, así que la función original
--  SÍ funcionaba. Aun así, se agrega TRIM explícito para no
--  depender de ese comportamiento implícito (por ejemplo, si en
--  el futuro cambias la columna a VARCHAR, dejaría de aplicar).
-- ============================================================
CREATE OR REPLACE FUNCTION FN_VALIDAR_ROL(
    wid_rol VARCHAR
)
RETURNS BOOLEAN AS
$$
DECLARE
    wexiste BOOLEAN;
BEGIN
    IF wid_rol IS NULL OR LENGTH(TRIM(wid_rol)) = 0 THEN
        RAISE EXCEPTION 'El identificador del rol no puede ser nulo o vacío.'
            USING ERRCODE = '22004';
    END IF;

    SELECT EXISTS(
        SELECT 1
        FROM TAB_ROLES
        WHERE TRIM(ID_ROL) = UPPER(TRIM(wid_rol))
    ) INTO wexiste;

    IF NOT wexiste THEN
        RAISE EXCEPTION 'El rol con ID "%" NO está registrado en el sistema.', wid_rol
            USING ERRCODE = 'P0002';
    END IF;

    RETURN TRUE;

EXCEPTION
    WHEN SQLSTATE '22004' THEN
        RAISE NOTICE 'EXCEPCIÓN DE ROL: Se recibió un valor nulo o vacío.';
        RETURN FALSE;

    WHEN SQLSTATE 'P0002' THEN
        RAISE NOTICE 'EXCEPCIÓN DE ROL: El rol consultado no existe en el maestro de seguridad.';
        RETURN FALSE;

    WHEN OTHERS THEN
        RAISE NOTICE 'ERROR CRÍTICO EN ROLES: SQLSTATE: %, Mensaje: %', SQLSTATE, SQLERRM;
        RETURN FALSE;
END;
$$
LANGUAGE plpgsql;