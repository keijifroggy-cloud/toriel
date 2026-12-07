<?php
/**
 * admin_listar_usuarios.php — TORIEL
 * Lista todos los usuarios del sistema
 */
header('Content-Type: application/json; charset=utf-8');
require_once 'admin_auth.php';
require_once '../con_db/db_config.php';

$admin = requireAdmin();
$pdo = getConexionDB();

try {
    $stmt = $pdo->query("
        SELECT 
            u.ID_USUARIO as id,
            u.CORREO_USUARIO as email,
            u.ID_ROL as rol,
            u.ESTADO_USUARIO as activo,
            u.BLOQUEADO_HASTA as bloqueado_hasta,
            p.NOMBRES as nombre,
            p.APELLIDOS as apellidos,
            p.NUM_TELEF_CEL as telefono
        FROM TAB_USUARIOS u
        LEFT JOIN TAB_PERFILES p ON u.ID_USUARIO = p.ID_USUARIO
        ORDER BY u.ID_USUARIO
    ");
    
    $usuarios = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    echo json_encode(['ok' => true, 'usuarios' => $usuarios]);
    
} catch (PDOException $e) {
    error_log('TORIEL LISTAR USUARIOS ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Error en el servidor']);
}