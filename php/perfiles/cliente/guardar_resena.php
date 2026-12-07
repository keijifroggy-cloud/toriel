<?php
/**
 * guardar_resena.php — TORIEL
 * UBICACIÓN SUGERIDA: php/cliente/guardar_resena.php (ajusta el require de
 * abajo si tu carpeta real para endpoints de cliente se llama distinto —
 * el resto del proyecto usa php/pyme/, php/admin/, php/con_db/, así que
 * asumo php/cliente/ como hermana de esas).
 *
 * Crea o actualiza la reseña de UN cliente sobre UNA tela de UNA pyme.
 * TAB_RESENAS tiene UNIQUE (ID_USUARIO, ID_TELA, NIT_PYME) — "un usuario
 * reseña una tela una sola vez (puede editar, no duplicar)" — así que este
 * endpoint hace UPSERT (INSERT ... ON CONFLICT ... DO UPDATE) en vez de
 * exigirle al frontend que sepa si ya existía una reseña previa para
 * decidir entre crear_resena.php/actualizar_resena.php por separado.
 *
 * FORMATO DE ENTRADA: JSON puro (no hay archivo que subir aquí, a
 * diferencia de crear_tela.php).
 *   { "id_tela": "...", "nit_pyme": "...", "calificacion": 1-5, "comentario": "..." }
 */
header('Content-Type: application/json; charset=utf-8');
session_start();

require __DIR__ . '/../con_db/db_config.php';
require __DIR__ . '/../comun/filtro_contenido.php';

// Las reseñas las escribe el "Comprador Final" (TAB_ROLES.CLIEN). Ajusta
// este string si tu login.php guarda el rol de cliente con otro valor en
// $_SESSION['toriel_usuario']['rol'] (los endpoints de pyme usan 'pyme'
// en minúscula, así que asumo el mismo criterio para 'cliente').
$usuarioSesion = $_SESSION['toriel_usuario'] ?? null;
if (!$usuarioSesion || $usuarioSesion['rol'] !== 'cliente') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Debes iniciar sesión como cliente para dejar una reseña.']);
    exit;
}
$idUsuario = $usuarioSesion['id'];

$data = json_decode(file_get_contents('php://input'), true) ?? [];

$idTela       = trim((string)($data['id_tela'] ?? ''));
$nitPyme      = trim((string)($data['nit_pyme'] ?? ''));
$calificacion = $data['calificacion'] ?? null;
$comentario   = trim((string)($data['comentario'] ?? ''));

if ($idTela === '' || $nitPyme === '') {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Falta identificar la tela a reseñar.']);
    exit;
}
if (!is_numeric($calificacion) || (int)$calificacion < 1 || (int)$calificacion > 5) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'La calificación debe ser un número entre 1 y 5.']);
    exit;
}
if (strlen($comentario) > 500) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'El comentario no puede superar los 500 caracteres.']);
    exit;
}
// Moderación de contenido — mismo filtro que usan crear_tela.php y
// actualizar_tela.php. El comentario es opcional (COMENTARIO NULL en la
// tabla), así que un comentario vacío simplemente no se modera.
if ($comentario !== '' && torielContieneLenguajeInapropiado($comentario)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Tu reseña contiene lenguaje no permitido. Ajústala e intenta de nuevo.']);
    exit;
}

try {
    $pdo = getConexionDB();

    // La tela debe existir y estar activa (una reseña sobre un borrador
    // privado o una tela desactivada no tiene sentido: el cliente no
    // debería poder verla para llegar a reseñarla).
    $stmtTela = $pdo->prepare('
        SELECT 1 FROM TAB_TELAS
        WHERE ID_TELA = :id_tela AND NIT_PYME = :nit_pyme AND IND_ACTIVA = TRUE
    ');
    $stmtTela->execute([':id_tela' => $idTela, ':nit_pyme' => $nitPyme]);
    if (!$stmtTela->fetch()) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'mensaje' => 'Tela no encontrada o no disponible.']);
        exit;
    }

    // Upsert: si este usuario ya reseñó esta tela (UNIQUE de la tabla),
    // se actualiza calificación/comentario/fecha en vez de duplicar.
    $stmt = $pdo->prepare('
        INSERT INTO TAB_RESENAS (ID_USUARIO, ID_TELA, NIT_PYME, CALIFICACION, COMENTARIO)
        VALUES (:id_usuario, :id_tela, :nit_pyme, :calificacion, :comentario)
        ON CONFLICT (ID_USUARIO, ID_TELA, NIT_PYME)
        DO UPDATE SET
            CALIFICACION = EXCLUDED.CALIFICACION,
            COMENTARIO   = EXCLUDED.COMENTARIO,
            FECHA_RESENA = CURRENT_TIMESTAMP
    ');
    $stmt->execute([
        ':id_usuario'   => $idUsuario,
        ':id_tela'      => $idTela,
        ':nit_pyme'     => $nitPyme,
        ':calificacion' => (int)$calificacion,
        ':comentario'   => $comentario !== '' ? $comentario : null,
    ]);

    echo json_encode(['ok' => true, 'mensaje' => 'Reseña guardada correctamente.']);

} catch (PDOException $e) {
    error_log('TORIEL GUARDAR RESENA PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor al guardar la reseña.']);
}