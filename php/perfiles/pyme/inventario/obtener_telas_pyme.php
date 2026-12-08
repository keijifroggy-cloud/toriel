<?php
/**
 * obtener_telas.php — TORIEL
 * A diferencia de listar_telas.php (catálogo PÚBLICO: todas las PYME,
 * solo telas IND_ACTIVA = TRUE, shape pensado para productos.js), este
 * endpoint es PRIVADO: solo las telas de LA PYME logueada, activas E
 * inactivas, en el shape plano que espera cargarMisTelas() en
 * perfilpyme.js (data.telas[].{id_tela, nom_tela, composicion_tela,
 * precio_unitario_tela, categorias:[nombres], colores:[{id_color_hexa,
 * nom_color}], ind_activa}).
 *
 * Antes este endpoint no existía: la tabla "Mis Telas" nunca cargaba
 * datos reales y por lo tanto tampoco había forma de probar
 * desactivar/restaurar desde la UI.
 */
header('Content-Type: application/json; charset=utf-8');
session_start();

require __DIR__ . '/../../../con_db/db_config.php';

$usuarioSesion = $_SESSION['toriel_usuario'] ?? null;
if (!$usuarioSesion || $usuarioSesion['rol'] !== 'pyme') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Sesión de empresa requerida.']);
    exit;
}
$nitPyme = $usuarioSesion['nitPyme'] ?? '';
if ($nitPyme === '') {
    http_response_code(403);
    echo json_encode(['ok' => false, 'mensaje' => 'La sesión no tiene una empresa asociada.']);
    exit;
}

try {
    $pdo = getConexionDB();

    $stmtTelas = $pdo->prepare('
        SELECT ID_TELA, NOM_TELA, COMPOSICION_TELA, PRECIO_UNITARIO_TELA,
               IND_IVA, IND_ACTIVA, DESCRIPCION, TIPO_PATRON
        FROM TAB_TELAS
        WHERE NIT_PYME = :nit_pyme
        ORDER BY NOM_TELA
    ');
    $stmtTelas->execute([':nit_pyme' => $nitPyme]);
    $telas = $stmtTelas->fetchAll(PDO::FETCH_ASSOC);

    if (count($telas) === 0) {
        echo json_encode(['ok' => true, 'telas' => []]);
        exit;
    }

    $stmtCat = $pdo->prepare('
        SELECT tc.ID_TELA, cat.NOM_CATEGORIA
        FROM TAB_TELA_CATEGORIAS tc
        JOIN TAB_CATEGORIAS_TELA cat ON cat.ID_CATEGORIA = tc.ID_CATEGORIA
        WHERE tc.NIT_PYME = :nit_pyme
    ');
    $stmtCat->execute([':nit_pyme' => $nitPyme]);
    $categoriasPorTela = [];
    foreach ($stmtCat->fetchAll(PDO::FETCH_ASSOC) as $c) {
        $categoriasPorTela[$c['id_tela']][] = $c['nom_categoria'];
    }

    $stmtVar = $pdo->prepare('
        SELECT v.ID_TELA, v.ID_COLOR_HEXA, col.NOM_COLOR
        FROM TAB_TELA_VARIANTES v
        JOIN TAB_COLORES col ON col.ID_COLOR_HEXA = v.ID_COLOR_HEXA
        WHERE v.NIT_PYME = :nit_pyme
    ');
    $stmtVar->execute([':nit_pyme' => $nitPyme]);
    $coloresPorTela = [];
    foreach ($stmtVar->fetchAll(PDO::FETCH_ASSOC) as $v) {
        $coloresPorTela[$v['id_tela']][] = [
            'id_color_hexa' => $v['id_color_hexa'],
            'nom_color'     => $v['nom_color'],
        ];
    }

    $resultado = array_map(function ($t) use ($categoriasPorTela, $coloresPorTela) {
        return [
            'id_tela'              => $t['id_tela'],
            'nom_tela'             => $t['nom_tela'],
            'composicion_tela'     => $t['composicion_tela'],
            'precio_unitario_tela' => $t['precio_unitario_tela'],
            'ind_iva'              => (bool) $t['ind_iva'],
            'ind_activa'           => (bool) $t['ind_activa'],
            'descripcion_tela'     => $t['descripcion'],
            'tipo_patron'          => $t['tipo_patron'],
            'categorias'           => $categoriasPorTela[$t['id_tela']] ?? [],
            'colores'              => $coloresPorTela[$t['id_tela']] ?? [],
        ];
    }, $telas);

    echo json_encode(['ok' => true, 'telas' => $resultado], JSON_UNESCAPED_UNICODE);

} catch (PDOException $e) {
    error_log('TORIEL OBTENER TELAS PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error consultando tus telas.']);
}