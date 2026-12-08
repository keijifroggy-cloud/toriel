<?php
/**
 * listar_telas.php — TORIEL
 */
ini_set('display_errors', 1);
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');

require __DIR__ . '/../../../con_db/db_config.php';
require __DIR__ . '/rutas_imagenes.php';

try {
    $pdo = getConexionDB();

    // ── 1) Telas activas + datos base ────────────────────────────────────
    $stmtTelas = $pdo->query('
        SELECT
            t.ID_TELA, t.NIT_PYME, t.NOM_TELA, t.COMPOSICION_TELA,
            t.ANCHO_UTIL, t.GRAMAJE_TELA, t.PRECIO_UNITARIO_TELA,
            t.NOMBRE_ARCHIVO_IMAGEN, t.DESCRIPCION, t.TIPO_PATRON,
            u.NOM_UNIDAD_MEDIDA
        FROM TAB_TELAS t
        JOIN TAB_UNIDADES_MEDIDA u ON u.ID_UNIDAD_MEDIDA = t.ID_UNIDAD_MEDIDA
        WHERE t.IND_ACTIVA = TRUE
        ORDER BY t.NOM_TELA
    ');
    $telas = $stmtTelas->fetchAll(PDO::FETCH_ASSOC);

    if (count($telas) === 0) {
        echo json_encode(['ok' => true, 'productos' => new stdClass()]);
        exit;
    }
        
    $stmtVariantes = $pdo->query('
        SELECT DISTINCT ON (v.ID_TELA, v.NIT_PYME, v.ID_COLOR_HEXA)
            v.ID_TELA, v.NIT_PYME, v.ID_COLOR_HEXA, v.NOMBRE_ARCHIVO_IMAGEN,
            c.NOM_COLOR,
            i.ID_ALMACEN,
            COALESCE(i.CANTIDAD_EN_STOCK, 0) AS CANTIDAD_EN_STOCK
        FROM TAB_TELA_VARIANTES v
        JOIN TAB_COLORES c ON c.ID_COLOR_HEXA = v.ID_COLOR_HEXA
        LEFT JOIN TAB_INVENTARIOS i
            ON i.ID_TELA = v.ID_TELA
           AND i.NIT_PYME = v.NIT_PYME
           AND i.ID_COLOR_HEXA = v.ID_COLOR_HEXA
        ORDER BY v.ID_TELA, v.NIT_PYME, v.ID_COLOR_HEXA, CANTIDAD_EN_STOCK DESC NULLS LAST
    ');
    $variantes = $stmtVariantes->fetchAll(PDO::FETCH_ASSOC);

    // Agrupar variantes por tela (clave compuesta ID_TELA::NIT_PYME)
    $variantesPorTela = [];
    foreach ($variantes as $v) {
        $clave = $v['id_tela'] . '::' . $v['nit_pyme'];
        $variantesPorTela[$clave][] = $v;
    }

    // ── 1b) Usos (categorías) por tela ───────────────────────────────────
    // Alimenta p.uso[] en el JSON, que catalogo.js usa tal cual para el
    // filtro "Uso" y para decidir la silueta del mockup (camiseta/sofá):
    // los slugs de NOM_CATEGORIA deben coincidir con USOS_LABEL en catalogo.js.
    $stmtUsos = $pdo->query('
        SELECT tc.ID_TELA, tc.NIT_PYME, cat.NOM_CATEGORIA
        FROM TAB_TELA_CATEGORIAS tc
        JOIN TAB_CATEGORIAS_TELA cat ON cat.ID_CATEGORIA = tc.ID_CATEGORIA
    ');
    $usosPorTela = [];
    foreach ($stmtUsos->fetchAll(PDO::FETCH_ASSOC) as $u) {
        $clave = $u['id_tela'] . '::' . $u['nit_pyme'];
        $usosPorTela[$clave][] = $u['nom_categoria'];
    }

    // ── 1c) Reseñas: promedio y total por tela ───────────────────────────
    $stmtResenas = $pdo->query('
        SELECT ID_TELA, NIT_PYME,
               ROUND(AVG(CALIFICACION)::numeric, 1) AS PROMEDIO,
               COUNT(*) AS TOTAL
        FROM TAB_RESENAS
        GROUP BY ID_TELA, NIT_PYME
    ');
    $resenasPorTela = [];
    foreach ($stmtResenas->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $clave = $r['id_tela'] . '::' . $r['nit_pyme'];
        $resenasPorTela[$clave] = [
            'promedio' => (float) $r['promedio'],
            'total'    => (int) $r['total'],
        ];
    }

    // ── 3) Armar el objeto final en el shape que espera productos.js ────
    $productos = [];
    foreach ($telas as $t) {
        $clave = $t['id_tela'] . '::' . $t['nit_pyme'];
        $variantesTela = $variantesPorTela[$clave] ?? [];

        // Sin ninguna variante de color registrada (gestion_variantes.php
        // nunca corrió para esta tela) no se puede armar un color-selector
        // ni hay idAlmacen/idColorHexa para vender — se omite del catálogo
        // en vez de mostrar un producto que rompería el checkout.
        if (count($variantesTela) === 0) {
            continue;
        }

        // Imagen: cada color puede tener su propia foto (v.NOMBRE_ARCHIVO_IMAGEN);
        // si esa variante no tiene una asignada, usamos la imagen general de
        // la tela como respaldo. La de la tela también sirve como imagen de
        // portada (tarjeta del catálogo antes de elegir color).
        $urlImagenTelaBase = urlImagenTela($t['nombre_archivo_imagen'], $t['nit_pyme']);

        $stockTotal = 0;
        $colores = [];
        foreach ($variantesTela as $v) {
            // [CORRECCIÓN] El LEFT JOIN con TAB_INVENTARIOS de la consulta de
            // arriba trae ID_ALMACEN = NULL cuando el color SÍ está registrado
            // en TAB_TELA_VARIANTES (pasó por gestion_variantes.php) pero
            // JAMÁS se le hizo un ingreso de stock (ingreso_stock.php nunca
            // corrió para esa combinación tela+color+almacén). Antes ese
            // NULL viajaba tal cual hasta el JSON como "idAlmacen": null, y
            // el catálogo dejaba seleccionar ese color como si fuera
            // comprable. El carrito lo aceptaba sin problema (agregarAlCarrito
            // no valida nada), pero al llegar a finalizarCompra() en
            // carrito.js, la validación de idTela/nitPyme/idAlmacen/idColorHexa
            // rechazaba TODO el ítem — con un mensaje que no deja claro cuál
            // de los 4 campos era el que faltaba. Ahora se omite directamente
            // el color sin inventario: si no hay ID_ALMACEN, no hay de dónde
            // despacharlo, así que no tiene sentido ofrecerlo como opción.
            if (empty($v['id_almacen'])) {
                continue;
            }

            $stockTotal += (float) $v['cantidad_en_stock'];
            $urlImagenVariante = !empty($v['nombre_archivo_imagen'])
                ? urlImagenTela($v['nombre_archivo_imagen'], $v['nit_pyme'])
                : $urlImagenTelaBase;
            $colores[] = [
                'nombre'      => $v['nom_color'],
                'hex'         => '#' . $v['id_color_hexa'],
                'img'         => $urlImagenVariante,
                'idAlmacen'   => $v['id_almacen'],
                'idColorHexa' => $v['id_color_hexa'],
            ];
        }

        // [CORRECCIÓN] Si TODOS los colores de esta tela quedaron sin
        // inventario (el bloque de arriba los descartó uno por uno), no
        // queda nada vendible — mismo criterio que ya se usaba arriba para
        // telas sin ninguna variante de color registrada.
        if (count($colores) === 0) {
            continue;
        }

        $resena = $resenasPorTela[$clave] ?? null;

        $productos[$clave] = [
            'nombre'      => $t['nom_tela'],
            'precio'      => (float) $t['precio_unitario_tela'],
            'img'         => $urlImagenTelaBase,
            'descripcion' => $t['descripcion'] ?? '',
            'colores'     => $colores,
            'specs'       => [
                ['label' => 'Composición',     'valor' => $t['composicion_tela']],
                ['label' => 'Tipo',            'valor' => ucfirst($t['tipo_patron'])],
                ['label' => 'Ancho útil',      'valor' => $t['ancho_util'] . ' m'],
                ['label' => 'Gramaje',         'valor' => $t['gramaje_tela'] . ' g/m²'],
                ['label' => 'Unidad de venta', 'valor' => $t['nom_unidad_medida']],
                ['label' => 'Disponibilidad',  'valor' => (string) $stockTotal],
            ],
            // idTela/nitPyme a nivel de producto (compartidos por todos los
            // colores); idAlmacen/idColorHexa van DENTRO de cada color,
            // porque cada color puede vivir en un almacén distinto.
            'idTela'      => $t['id_tela'],
            'nitPyme'     => $t['nit_pyme'],
            // Usos recomendados (blusas, cortinas, tapicería...) — vacío si
            // el PYME todavía no categorizó esta tela. catalogo.js ya
            // esconde el filtro/badge solo si NINGÚN producto trae 'uso'.
            'uso'                  => $usosPorTela[$clave] ?? [],
            'tipo'                 => $t['tipo_patron'],
            'calificacionPromedio' => $resena['promedio'] ?? null,
            'totalResenas'         => $resena['total'] ?? 0,
        ];
    }

    echo json_encode(['ok' => true, 'productos' => $productos], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    error_log('TORIEL LISTAR TELAS PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error consultando el catálogo.']);
}