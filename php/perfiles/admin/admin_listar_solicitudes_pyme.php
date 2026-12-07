<?php
/**
 * admin_listar_solicitudes_pyme.php — TORIEL
 * Lista las solicitudes de PYME pendientes
 */
ini_set('display_errors', 0);
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/admin_auth.php';
require_once __DIR__ . '/../con_db/db_config.php';

try {
    $admin = requireAdmin();
    $pdo = getConexionDB();

    // ✅ PostgreSQL: usar comillas dobles para nombres de columna con mayúsculas
    // o mejor, usar alias en minúsculas
    $stmt = $pdo->query("
        SELECT
            e.NIT_PYME AS nit,
            e.NOM_PYME AS nombre_pyme,
            e.NOMBRES_CONTACTO AS nombres_contacto,
            e.APELLIDOS_CONTACTO AS apellidos_contacto,
            u.CORREO_USUARIO AS correo,
            c.NOM_CIUDAD AS ciudad,
            cat.NOM_CATEGORIA AS categoria,
            e.RUTA_PDF_RUT AS ruta_pdf_rut
        FROM TAB_EMPRESAS e
        JOIN TAB_USUARIOS u ON u.NIT_PYME = e.NIT_PYME AND u.ID_ROL = 'PYME'
        LEFT JOIN TAB_CIUDADES c ON c.ID_CIUDAD = e.ID_CIUDAD
        LEFT JOIN TAB_CATEGORIAS_EMPRESA cat ON cat.ID_CATEGORIA = e.ID_CATEGORIA
        WHERE e.IND_ESTADO_EMPRESA = FALSE
        ORDER BY e.NOM_PYME
    ");

    $solicitudes = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode(['ok' => true, 'solicitudes' => $solicitudes]);

} catch (PDOException $e) {
    error_log('TORIEL LISTAR SOLICITUDES PYME ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'ok' => false, 
        'error' => 'Error al cargar solicitudes: ' . $e->getMessage()
    ]);
} catch (Exception $e) {
    error_log('TORIEL LISTAR SOLICITUDES PYME EXCEPTION: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Error general: ' . $e->getMessage()
    ]);
}