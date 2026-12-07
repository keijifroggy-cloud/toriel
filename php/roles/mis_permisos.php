<?php
/**
 * mis_permisos.php — TORIEL
 * Devuelve los códigos de permiso (TAB_ROL_PERMISOS) del usuario
 * autenticado, según el rol verificado por su token (TAB_SESIONES) —
 * NUNCA según un "rol" que mande el cliente. El frontend usa esta lista
 * solo para decidir qué botones mostrar (aplicarPermisosEnUI() en
 * auth.js); la autorización real de cada acción la hace cada endpoint
 * individual con requireAuth($pdo, [...]).
 */
header('Content-Type: application/json; charset=utf-8');
require __DIR__ . '/db_config.php';
require __DIR__ . '/auth.php';

$pdo = getConexionDB();

// Cualquier usuario autenticado puede pedir SUS propios permisos
// (no se restringe por rol aquí; el rol ya viene fijo por su sesión).
$usuario = requireAuth($pdo);

$stmt = $pdo->prepare('
    SELECT p.COD_PERMISO AS cod_permiso
    FROM TAB_ROL_PERMISOS rp
    JOIN TAB_PERMISOS p ON p.ID_PERMISO = rp.ID_PERMISO
    WHERE rp.ID_ROL = :rol
    ORDER BY p.COD_PERMISO
');
$stmt->execute([':rol' => $usuario['id_rol']]);
$permisos = array_column($stmt->fetchAll(), 'cod_permiso');

echo json_encode(['ok' => true, 'permisos' => $permisos]);