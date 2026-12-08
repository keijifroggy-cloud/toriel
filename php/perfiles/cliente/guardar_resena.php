<?php
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../con_db/db_config.php';
require_once __DIR__ . '/../../con_db/auth.php';
require_once __DIR__ . '/../../api/filtro_contenido.php';

function responderResena(array $datos, int $estado = 200): void
{
    http_response_code($estado);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $idTela = trim((string) ($_GET['id_tela'] ?? ''));
    $nitPyme = trim((string) ($_GET['nit_pyme'] ?? ''));
    if (($idTela === '') !== ($nitPyme === '')) {
        responderResena(['ok' => false, 'mensaje' => 'Falta identificar la tela.'], 422);
    }
    try {
        $sql = "SELECT r.CALIFICACION, r.COMENTARIO, r.FECHA_RESENA,
                       COALESCE(NULLIF(TRIM(p.NOMBRES || ' ' || p.APELLIDOS), ''), 'Cliente') AS NOMBRE,
                       t.NOM_TELA, r.ID_TELA, r.NIT_PYME
                  FROM TAB_RESENAS r
                  JOIN TAB_TELAS t ON t.ID_TELA = r.ID_TELA AND t.NIT_PYME = r.NIT_PYME
                  LEFT JOIN TAB_PERFILES p ON p.ID_USUARIO = r.ID_USUARIO
                 WHERE t.IND_ACTIVA = TRUE";
        $parametros = [];
        if ($idTela !== '') {
            $sql .= ' AND r.ID_TELA = :tela AND r.NIT_PYME = :nit';
            $parametros = [':tela' => $idTela, ':nit' => $nitPyme];
        }
        $sql .= ' ORDER BY r.FECHA_RESENA DESC LIMIT 50';
        $st = $pdo->prepare($sql);
        $st->execute($parametros);
        responderResena([
            'ok' => true,
            'resenas' => array_map(
                static function (array $fila): array {
                    return array_change_key_case($fila, CASE_LOWER);
                },
                $st->fetchAll(PDO::FETCH_ASSOC)
            ),
        ]);
    } catch (PDOException $e) {
        error_log('TORIEL CONSULTAR RESENAS: ' . $e->getMessage());
        responderResena(['ok' => false, 'mensaje' => 'No se pudieron consultar las reseñas.'], 500);
    }
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responderResena(['ok' => false, 'mensaje' => 'Método no permitido.'], 405);
}

$usuario = requireAuth($pdo, ['CLIEN']);
$entrada = json_decode(file_get_contents('php://input'), true);
$entrada = is_array($entrada) ? $entrada : [];
$idTela = trim((string) ($entrada['id_tela'] ?? ''));
$nitPyme = trim((string) ($entrada['nit_pyme'] ?? ''));
$calificacion = $entrada['calificacion'] ?? null;
$comentario = trim((string) ($entrada['comentario'] ?? ''));

if ($idTela === '' || $nitPyme === '') {
    responderResena(['ok' => false, 'mensaje' => 'Falta identificar la tela a reseñar.'], 422);
}
if (!is_numeric($calificacion) || (float) $calificacion !== (float) (int) $calificacion
    || (int) $calificacion < 1 || (int) $calificacion > 5) {
    responderResena(['ok' => false, 'mensaje' => 'La calificación debe ser un número entero entre 1 y 5.'], 422);
}
if (strlen($comentario) > 500) {
    responderResena(['ok' => false, 'mensaje' => 'El comentario no puede superar los 500 caracteres.'], 422);
}
if ($comentario !== '' && torielContieneLenguajeInapropiado($comentario)) {
    responderResena(['ok' => false, 'mensaje' => 'Tu reseña contiene lenguaje no permitido. Ajústala e intenta de nuevo.'], 422);
}

try {
    $activa = $pdo->prepare(
        'SELECT 1 FROM TAB_TELAS WHERE ID_TELA = :tela AND NIT_PYME = :nit AND IND_ACTIVA = TRUE'
    );
    $activa->execute([':tela' => $idTela, ':nit' => $nitPyme]);
    if (!$activa->fetchColumn()) {
        responderResena(['ok' => false, 'mensaje' => 'Tela no encontrada o no disponible.'], 404);
    }

    $st = $pdo->prepare(
        'INSERT INTO TAB_RESENAS (ID_USUARIO, ID_TELA, NIT_PYME, CALIFICACION, COMENTARIO)
         VALUES (:usuario, :tela, :nit, :calificacion, :comentario)
         ON CONFLICT (ID_USUARIO, ID_TELA, NIT_PYME)
         DO UPDATE SET CALIFICACION = EXCLUDED.CALIFICACION,
                       COMENTARIO = EXCLUDED.COMENTARIO,
                       FECHA_RESENA = CURRENT_TIMESTAMP'
    );
    $st->execute([
        ':usuario' => $usuario['id_usuario'],
        ':tela' => $idTela,
        ':nit' => $nitPyme,
        ':calificacion' => (int) $calificacion,
        ':comentario' => $comentario !== '' ? $comentario : null,
    ]);
    responderResena(['ok' => true, 'mensaje' => 'Reseña guardada correctamente.']);
} catch (PDOException $e) {
    error_log('TORIEL GUARDAR RESENA: ' . $e->getMessage());
    responderResena(['ok' => false, 'mensaje' => 'No se pudo guardar la reseña. Intenta de nuevo.'], 500);
}
