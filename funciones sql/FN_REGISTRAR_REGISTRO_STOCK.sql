-- ============================================================
--  FN_REGISTRAR_INGRESO_STOCK — CORREGIDA
--  [BUG ENCONTRADO]: el INSERT original a TAB_DETALLE_INGRESO
--  mandaba una columna ID_DET_INGRESO que NO EXISTE en esa tabla
--  (su llave primaria real es compuesta: ID_INGRESO, ID_ALMACEN,
--  NIT_PYME, ID_TELA, ID_COLOR_HEXA) y además no enviaba NIT_PYME
--  ni ID_ALMACEN, que son NOT NULL y parte de esa llave. El INSERT
--  fallaba con "column ID_DET_INGRESO does not exist".
--  [FIX]: se quita ID_DET_INGRESO (y su secuencia, que ya no hace
--  falta) y se agregan ID_ALMACEN y NIT_PYME, que la función ya
--  recibe como parámetros (P_ID_ALMACEN, P_NIT_PYME).
-- ============================================================

CREATE SEQUENCE IF NOT EXISTS SEQ_INGRESO_STOCK;
CREATE SEQUENCE IF NOT EXISTS SEQ_MOVIMIENTO_STOCK;

DROP TYPE IF EXISTS TIPO_DETALLE_INGRESO CASCADE;
CREATE TYPE TIPO_DETALLE_INGRESO AS (
    ID_TELA             VARCHAR(20),
    ID_COLOR_HEXA       CHAR(6),
    CANTIDAD_INGRESADA  NUMERIC(10,2),
    PRECIO_COMPRA       NUMERIC(8,2),
    STOCK_MINIMO        NUMERIC(8,2),
    PUNTO_REORDEN       NUMERIC(8,2),
    STOCK_MAXIMO        NUMERIC(10,2)
);

CREATE OR REPLACE FUNCTION FN_REGISTRAR_INGRESO_STOCK(
    P_ID_PROVEEDOR   VARCHAR(13),
    P_ID_ALMACEN     VARCHAR(5),
    P_NIT_PYME       VARCHAR(13),
    P_ID_USUARIO     VARCHAR(13),
    P_DETALLES       TIPO_DETALLE_INGRESO[]
)
RETURNS VARCHAR(20)
LANGUAGE plpgsql
AS $$
DECLARE
    V_ID_INGRESO        VARCHAR(20);
    V_ID_MOVIMIENTO     VARCHAR(20);
    V_DETALLE           TIPO_DETALLE_INGRESO;
    V_CANTIDAD_ANTERIOR NUMERIC(10,2);
    V_CANTIDAD_NUEVA    NUMERIC(10,2);
BEGIN
    IF P_DETALLES IS NULL OR array_length(P_DETALLES, 1) IS NULL THEN
        RAISE EXCEPTION 'Debe incluir al menos un detalle de ingreso (tela/color/cantidad/precio).';
    END IF;

    V_ID_INGRESO := 'ING-' || LPAD(NEXTVAL('SEQ_INGRESO_STOCK')::TEXT, 8, '0');

    INSERT INTO TAB_INGRESO_STOCK (ID_INGRESO, ID_PROVEEDOR, ID_ALMACEN, NIT_PYME)
    VALUES (V_ID_INGRESO, P_ID_PROVEEDOR, P_ID_ALMACEN, P_NIT_PYME);

    FOREACH V_DETALLE IN ARRAY P_DETALLES
    LOOP
        IF V_DETALLE.CANTIDAD_INGRESADA IS NULL OR V_DETALLE.CANTIDAD_INGRESADA <= 0 THEN
            RAISE EXCEPTION 'CANTIDAD_INGRESADA debe ser mayor a 0 (tela=%, color=%).',
                V_DETALLE.ID_TELA, V_DETALLE.ID_COLOR_HEXA;
        END IF;

        -- FIX: ya no se manda ID_DET_INGRESO (no existe); se agregan
        -- ID_ALMACEN y NIT_PYME, obligatorias en el esquema real.
        INSERT INTO TAB_DETALLE_INGRESO
            (ID_INGRESO, ID_ALMACEN, NIT_PYME, ID_TELA, ID_COLOR_HEXA, CANTIDAD_INGRESADA, PRECIO_COMPRA)
        VALUES
            (V_ID_INGRESO, P_ID_ALMACEN, P_NIT_PYME, V_DETALLE.ID_TELA, V_DETALLE.ID_COLOR_HEXA,
             V_DETALLE.CANTIDAD_INGRESADA, V_DETALLE.PRECIO_COMPRA);

        SELECT CANTIDAD_EN_STOCK
          INTO V_CANTIDAD_ANTERIOR
          FROM TAB_INVENTARIOS
         WHERE ID_ALMACEN    = P_ID_ALMACEN
           AND NIT_PYME      = P_NIT_PYME
           AND ID_TELA       = V_DETALLE.ID_TELA
           AND ID_COLOR_HEXA = V_DETALLE.ID_COLOR_HEXA
         FOR UPDATE;

        IF NOT FOUND THEN
            -- No existe inventario todavía para esa combinación almacén/tela/color.
            -- Recuerda: TAB_INVENTARIOS tiene FK a TAB_TELA_VARIANTES, así que la
            -- variante (tela+color) debe existir ahí ANTES de poder crear inventario
            -- (usa gestion_variantes.php / FN_VALIDAR_TELA_VARIANTE primero).
            IF V_DETALLE.STOCK_MINIMO IS NULL OR V_DETALLE.PUNTO_REORDEN IS NULL
               OR V_DETALLE.STOCK_MAXIMO IS NULL THEN
                RAISE EXCEPTION
                    'No existe inventario para almacén=%, tela=%, color=%. Debe enviar STOCK_MINIMO, PUNTO_REORDEN y STOCK_MAXIMO para crearlo.',
                    P_ID_ALMACEN, V_DETALLE.ID_TELA, V_DETALLE.ID_COLOR_HEXA;
            END IF;

            V_CANTIDAD_ANTERIOR = 0.00;
            V_CANTIDAD_NUEVA    = V_DETALLE.CANTIDAD_INGRESADA;

            INSERT INTO TAB_INVENTARIOS
                (ID_ALMACEN, NIT_PYME, ID_TELA, ID_COLOR_HEXA, CANTIDAD_EN_STOCK,
                 STOCK_MINIMO, PUNTO_REORDEN, STOCK_MAXIMO, FECHA_ULT_ACTUALIZACION)
            VALUES
                (P_ID_ALMACEN, P_NIT_PYME, V_DETALLE.ID_TELA, V_DETALLE.ID_COLOR_HEXA, V_CANTIDAD_NUEVA,
                 V_DETALLE.STOCK_MINIMO, V_DETALLE.PUNTO_REORDEN, V_DETALLE.STOCK_MAXIMO, NOW());
        ELSE
            V_CANTIDAD_NUEVA := V_CANTIDAD_ANTERIOR + V_DETALLE.CANTIDAD_INGRESADA;

            UPDATE TAB_INVENTARIOS
               SET CANTIDAD_EN_STOCK       = V_CANTIDAD_NUEVA,
                   FECHA_ULT_ACTUALIZACION = NOW()
             WHERE ID_ALMACEN    = P_ID_ALMACEN
               AND NIT_PYME      = P_NIT_PYME
               AND ID_TELA       = V_DETALLE.ID_TELA
               AND ID_COLOR_HEXA = V_DETALLE.ID_COLOR_HEXA;
        END IF;

        V_ID_MOVIMIENTO := 'MOV-' || LPAD(NEXTVAL('SEQ_MOVIMIENTO_STOCK')::TEXT, 8, '0');

        INSERT INTO TAB_MOVIMIENTOS_STOCK
            (ID_MOVIMIENTO_STOCK, ID_ALMACEN, NIT_PYME, ID_TELA, ID_COLOR_HEXA, ID_USUARIO,
             TIPO_MOVIMIENTO, CANTIDAD_ANTERIOR, CANTIDAD_NUEVA, ESTADO_STOCK, OBSERVACION)
        VALUES
            (V_ID_MOVIMIENTO, P_ID_ALMACEN, P_NIT_PYME, V_DETALLE.ID_TELA, V_DETALLE.ID_COLOR_HEXA, P_ID_USUARIO,
             1, V_CANTIDAD_ANTERIOR, V_CANTIDAD_NUEVA, 1,
             'Ingreso de stock ' || V_ID_INGRESO || ' - proveedor ' || P_ID_PROVEEDOR);
    END LOOP;

    RETURN V_ID_INGRESO;
END;
$$;