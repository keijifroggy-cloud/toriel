<?php
/**
 * admin_wompi.php — TORIEL
 * Estado de Wompi (activado/desactivado)
 */
header('Content-Type: application/json; charset=utf-8');
require_once 'admin_auth.php';
require_once '../con_db/db_config.php';

$admin = requireAdmin();
$pdo = getConexionDB();

$action = $_GET['action'] ?? 'status';

try {
    if ($action === 'toggle') {
        // Cambiar estado de Wompi
        $input = json_decode(file_get_contents('php://input'), true);
        $activo = isset($input['activo']) ? (bool)$input['activo'] : null;
        
        if ($activo === null) {
            http_response_code(422);
            echo json_encode(['ok' => false, 'error' => 'Falta el estado']);
            exit;
        }
        
        // Actualizar configuración
        $stmt = $pdo->prepare("
            INSERT INTO TAB_CONFIGURACION (CLAVE, VALOR, DESCRIPCION, FECHA_ACTUALIZACION)
            VALUES ('wompi_activo', :valor, 'Wompi activo para pagos', NOW())
            ON CONFLICT (CLAVE) 
            DO UPDATE SET VALOR = :valor, FECHA_ACTUALIZACION = NOW()
        ");
        $stmt->execute([':valor' => $activo ? 'true' : 'false']);
        
        // Auditoría
        $pdo->prepare("
            INSERT INTO TAB_AUDITORIA_SISTEMA
                (NOMBRE_TABLA, TIPO_OPERACION, USUARIO_ACCION, LLAVE_PRIMARIA_REG,
                 VALORES_ANTERIORES, VALORES_NUEVOS)
            VALUES
                ('TAB_CONFIGURACION', 'UPDATE', :admin, 'wompi_activo',
                 :antes, :despues)
        ")->execute([
            ':admin' => $admin['id'] ?? $admin['email'] ?? 'admin',
            ':antes' => $activo ? 'activo=false' : 'activo=true',
            ':despues' => $activo ? 'activo=true' : 'activo=false',
        ]);
        
        echo json_encode([
            'ok' => true,
            'activo' => $activo,
            'mensaje' => $activo ? 'Wompi activado' : 'Wompi desactivado'
        ]);
        
    } else {
        // Obtener estado actual
        $stmt = $pdo->query("
            SELECT VALOR FROM TAB_CONFIGURACION WHERE CLAVE = 'wompi_activo'
        ");
        $valor = $stmt->fetchColumn();
        $activo = $valor === 'true';
        
        // También obtener entorno
        $stmt = $pdo->query("
            SELECT VALOR FROM TAB_CONFIGURACION WHERE CLAVE = 'wompi_entorno'
        ");
        $entorno = $stmt->fetchColumn() ?: 'test';
        
        echo json_encode([
            'ok' => true,
            'activo' => $activo,
            'entorno' => $entorno
        ]);
    }
    
} catch (PDOException $e) {
    error_log('TORIEL WOMPI ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Error en el servidor']);
}