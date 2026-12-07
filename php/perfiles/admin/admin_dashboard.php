<?php
/**
 * admin_dashboard.php — TORIEL
 * Estadísticas del dashboard para el administrador
 */
ini_set('display_errors', 0);
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/admin_auth.php';
require_once __DIR__ . '/../con_db/db_config.php';

try {
    $usuario = requireAdmin();
    $pdo = getConexionDB();

    // ✅ PostgreSQL: usar CURRENT_DATE en lugar de CURDATE()
    $stmt = $pdo->query("
        SELECT COALESCE(SUM(df.VALOR_TOTAL), 0) as ventas_hoy
        FROM TAB_ENCABEZADO_FACTURA f
        JOIN TAB_DETALLE_FACTURA df ON f.ID_FACTURA_CODIGO = df.ID_FACTURA_CODIGO
        WHERE DATE(f.FEC_COMPRA) = CURRENT_DATE
    ");
    $ventas_hoy = $stmt->fetch(PDO::FETCH_ASSOC)['ventas_hoy'] ?? 0;
    
    // Total pedidos (facturas)
    $stmt = $pdo->query("SELECT COUNT(*) as total FROM TAB_ENCABEZADO_FACTURA");
    $total_pedidos = $stmt->fetch(PDO::FETCH_ASSOC)['total'] ?? 0;
    
    // Total clientes
    $stmt = $pdo->query("
        SELECT COUNT(*) as total 
        FROM TAB_USUARIOS 
        WHERE ID_ROL = 'CLIEN'
    ");
    $total_clientes = $stmt->fetch(PDO::FETCH_ASSOC)['total'] ?? 0;
    
    // Total productos (telas activas)
    $stmt = $pdo->query("
        SELECT COUNT(DISTINCT ID_TELA) as total 
        FROM TAB_TELAS 
        WHERE IND_ACTIVA = TRUE
    ");
    $total_productos = $stmt->fetch(PDO::FETCH_ASSOC)['total'] ?? 0;
    
    // ✅ Últimos 5 pedidos - PostgreSQL
    $stmt = $pdo->query("
        SELECT 
            f.ID_FACTURA_CODIGO as id,
            u.CORREO_USUARIO as cliente_nombre,
            f.FEC_COMPRA as fecha,
            p.ESTADO_PEDIDO as estado,
            COALESCE((
                SELECT SUM(VALOR_TOTAL) 
                FROM TAB_DETALLE_FACTURA df 
                WHERE df.ID_FACTURA_CODIGO = f.ID_FACTURA_CODIGO
            ), 0) as total
        FROM TAB_ENCABEZADO_FACTURA f
        JOIN TAB_USUARIOS u ON f.ID_CLIENTE = u.ID_USUARIO
        LEFT JOIN TAB_PEDIDOS_TEMPORALES p ON f.ID_PEDIDO = p.ID_PEDIDO
        ORDER BY f.FEC_COMPRA DESC
        LIMIT 5
    ");
    $ultimos_pedidos = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    echo json_encode([
        'ok' => true,
        'ventas_hoy' => (float)$ventas_hoy,
        'total_pedidos' => (int)$total_pedidos,
        'total_clientes' => (int)$total_clientes,
        'total_productos' => (int)$total_productos,
        'ultimos_pedidos' => $ultimos_pedidos
    ]);
    
} catch (PDOException $e) {
    error_log('TORIEL DASHBOARD PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Error de base de datos: ' . $e->getMessage()]);
} catch (Exception $e) {
    error_log('TORIEL DASHBOARD ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Error: ' . $e->getMessage()]);
}