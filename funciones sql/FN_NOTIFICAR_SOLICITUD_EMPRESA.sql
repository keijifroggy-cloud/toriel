DROP FUNCTION IF EXISTS FN_NOTIFICAR_SOLICITUD_EMPRESA();

-- -----------------------------------------------------------------------------------
-- Aviso automático a los ADMIN cuando una empresa solicita ingreso.
-- Vive en la BD, así que funciona sin importar qué PHP inserte/actualice la empresa.
-- Notifica cuando la empresa nace como PENDIENTE o pasa a EN_REVISION (envió docs).
-- -----------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION FN_NOTIFICAR_SOLICITUD_EMPRESA() 
RETURNS TRIGGER AS 
$$
BEGIN
    IF NEW.IND_ESTADO_EMPRESA IN ('PENDIENTE', 'EN_REVISION')
       AND (TG_OP = 'INSERT' OR OLD.IND_ESTADO_EMPRESA IS DISTINCT FROM NEW.IND_ESTADO_EMPRESA) THEN
        INSERT INTO TAB_NOTIFICACIONES (ID_USUARIO, TIPO_NOTIFICACION, TITULO, MENSAJE)
        SELECT u.ID_USUARIO,
               'SOLICITUD_EMPRESA',
               CASE WHEN NEW.IND_ESTADO_EMPRESA = 'EN_REVISION' THEN 'Empresa lista para revisión' ELSE 'Nueva solicitud de empresa' END,
               LEFT('La empresa ' || NEW.NOM_PYME || ' (NIT ' || NEW.NIT_PYME || ') está en estado '
                    || NEW.IND_ESTADO_EMPRESA || '. Revisa y acepta o rechaza la solicitud.', 500)
          FROM TAB_USUARIOS u
         WHERE u.ID_ROL = 'ADMIN' AND u.ESTADO_USUARIO;
    END IF;
    RETURN NEW;
END;
$$
LANGUAGE plpgsql;

CREATE TRIGGER TRG_SOLICITUD_EMPRESA
AFTER INSERT OR UPDATE OF IND_ESTADO_EMPRESA ON TAB_EMPRESAS
FOR EACH ROW EXECUTE FUNCTION FN_NOTIFICAR_SOLICITUD_EMPRESA();