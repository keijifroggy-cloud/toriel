<?php
/**
 * logout.php — TORIEL
 * Revoca la sesión por token (TAB_SESIONES) y destruye la sesión por
 * cookie. auth.js -> logout() ya llama a este endpoint con
 * credentials: 'include' vía authFetch(), así que el header
 * Authorization: Bearer <token> viaja automáticamente si hay token
 * guardado localmente.
 */

header('Content-Type: application/json; charset=utf-8');

require __DIR__ . '/../con_db/db_config.php';
require __DIR__ . '/../con_db/auth.php';

$headers = getallheaders();
$authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';

if (preg_match('/^Bearer\s+(.+)$/i', $authHeader, $m)) {
    $pdo = getConexionDB();
    revocarSesion($pdo, $m[1]);
}

session_start();
$_SESSION = [];
session_destroy();

echo json_encode(['ok' => true]);