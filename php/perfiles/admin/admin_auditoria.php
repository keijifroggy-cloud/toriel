<?php
/**
 * admin_auditoria.php — TORIEL
 * Lista los registros de auditoría del sistema
 */
header('Content-Type: application/json; charset=utf-8');
require_once 'admin_auth.php';
require_once '../con_db/db_config.php';

$admin = requireAdmin();
$pdo = getConexionDB();

try {
    // Filtros opcionales
    $filtroTabla = isset($_GET['tabla']) ? trim($_GET['tabla']) : null;
    $filtroOperacion = isset($_GET['operacion']) ? trim($_GET['operacion']) : null;
    $filtroFecha = isset($_GET['fecha']) ? trim($_GET['fecha']) : null;
    $limite = isset($_GET['limite']) ? intval($_GET['limite']) : 100;
    
    $sql = "
        SELECT 
            ID_AUDITORIA as id,
            FECHA_ACCION as fecha,
            USUARIO_ACCION as usuario,
            NOMBRE_TABLA as tabla,
            TIPO_OPERACION as operacion,
            LLAVE_PRIMARIA_REG as registro,
            VALORES_ANTERIORES as antes,
            VALORES_NUEVOS as despues
        FROM TAB_AUDITORIA_SISTEMA
        WHERE 1=1
    ";
    
    $params = [];
    
    if ($filtroTabla) {
        $sql .= " AND NOMBRE_TABLA = :tabla";
        $params[':tabla'] = $filtroTabla;
    }
    
    if ($filtroOperacion) {
        $sql .= " AND TIPO_OPERACION = :operacion";
        $params[':operacion'] = $filtroOperacion;
    }
    
    if ($filtroFecha) {
        $sql .= " AND DATE(FECHA_ACCION) = :fecha";
        $params[':fecha'] = $filtroFecha;
    }
    
    $sql .= " ORDER BY FECHA_ACCION DESC LIMIT :limite";
    $params[':limite'] = $limite;
    
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $auditoria = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    echo json_encode(['ok' => true, 'auditoria' => $auditoria]);
    
} catch (PDOException $e) {
    error_log('TORIEL AUDITORIA ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Error en el servidor']);
}