<?php
/**
 * obtener_categorias_tela.php — TORIEL
 * Lista TAB_CATEGORIAS_TELA (catálogo global, no depende del NIT_PYME) para
 * poblar dinámicamente el checkbox-group "Categorías" del formulario de
 * Agregar Tela. Antes estaba hardcodeado en el HTML con solo 'Ropa'/'Hogar';
 * con esto, una categoría nueva que un admin inserte queda disponible sin
 * tocar el frontend.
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

try {
    $pdo = getConexionDB();

    $stmt = $pdo->query('
        SELECT ID_CATEGORIA, NOM_CATEGORIA
        FROM TAB_CATEGORIAS_TELA
        ORDER BY NOM_CATEGORIA
    ');
    $categorias = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode(['ok' => true, 'categorias' => array_map(function ($c) {
        return [
            'id_categoria'  => (int)$c['id_categoria'],
            'nom_categoria' => $c['nom_categoria'],
        ];
    }, $categorias)]);

} catch (PDOException $e) {
    error_log('TORIEL OBTENER CATEGORIAS TELA PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor.']);
}