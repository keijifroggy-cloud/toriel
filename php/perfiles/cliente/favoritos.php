<?php
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../../con_db/db_config.php';
require_once __DIR__ . '/../../con_db/auth.php';
require_once __DIR__ . '/../pyme/inventario/rutas_imagenes.php';

function responderFavoritos(array $datos, int $estado = 200): void
{
    http_response_code($estado);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

$pdo = getConexionDB();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$usuario = requireAuth($pdo, ['CLIEN']);
$metodo = $_SERVER['REQUEST_METHOD'];

try {
    if ($metodo === 'GET') {
        $st = $pdo->prepare(
            "SELECT d.ID_TELA, d.NIT_PYME, t.NOM_TELA, t.PRECIO_UNITARIO_TELA,
                    t.NOMBRE_ARCHIVO_IMAGEN, d.FECHA_AGREGADO
               FROM TAB_DESEOS d
               JOIN TAB_TELAS t ON t.ID_TELA = d.ID_TELA AND t.NIT_PYME = d.NIT_PYME
              WHERE d.ID_USUARIO = :usuario AND t.IND_ACTIVA = TRUE
              ORDER BY d.FECHA_AGREGADO DESC"
        );
        $st->execute([':usuario' => $usuario['id_usuario']]);
        $favoritos = [];
        foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $fila) {
            $fila = array_change_key_case($fila, CASE_LOWER);
            $idTela = (string) $fila['id_tela'];
            $nitPyme = (string) $fila['nit_pyme'];
            $favoritos[] = [
                'id' => $idTela . '::' . $nitPyme,
                'id_tela' => $idTela,
                'nit_pyme' => $nitPyme,
                'nombre' => $fila['nom_tela'],
                'precio' => (float) $fila['precio_unitario_tela'],
                'img' => urlImagenTela($fila['nombre_archivo_imagen'], $nitPyme),
                'fecha' => $fila['fecha_agregado'],
            ];
        }
        responderFavoritos(['ok' => true, 'favoritos' => $favoritos]);
    }

    if (!in_array($metodo, ['POST', 'DELETE'], true)) {
        responderFavoritos(['ok' => false, 'mensaje' => 'Método no permitido.'], 405);
    }

    $entrada = json_decode(file_get_contents('php://input'), true);
    $entrada = is_array($entrada) ? $entrada : [];
    $idTela = trim((string) ($entrada['id_tela'] ?? ''));
    $nitPyme = trim((string) ($entrada['nit_pyme'] ?? ''));
    if ($idTela === '' || $nitPyme === '') {
        responderFavoritos(['ok' => false, 'mensaje' => 'Falta identificar la tela y su PYME.'], 422);
    }

    if ($metodo === 'POST') {
        $activa = $pdo->prepare(
            'SELECT 1 FROM TAB_TELAS WHERE ID_TELA = :tela AND NIT_PYME = :nit AND IND_ACTIVA = TRUE'
        );
        $activa->execute([':tela' => $idTela, ':nit' => $nitPyme]);
        if (!$activa->fetchColumn()) {
            responderFavoritos(['ok' => false, 'mensaje' => 'La tela no está disponible.'], 404);
        }
        $st = $pdo->prepare(
            'INSERT INTO TAB_DESEOS (ID_USUARIO, ID_TELA, NIT_PYME)
             VALUES (:usuario, :tela, :nit)
             ON CONFLICT (ID_USUARIO, ID_TELA, NIT_PYME) DO NOTHING'
        );
        $st->execute([':usuario' => $usuario['id_usuario'], ':tela' => $idTela, ':nit' => $nitPyme]);
        responderFavoritos(['ok' => true, 'activo' => true]);
    }

    $st = $pdo->prepare(
        'DELETE FROM TAB_DESEOS WHERE ID_USUARIO = :usuario AND ID_TELA = :tela AND NIT_PYME = :nit'
    );
    $st->execute([':usuario' => $usuario['id_usuario'], ':tela' => $idTela, ':nit' => $nitPyme]);
    responderFavoritos(['ok' => true, 'activo' => false]);
} catch (PDOException $e) {
    error_log('TORIEL FAVORITOS CLIENTE: ' . $e->getMessage());
    responderFavoritos(['ok' => false, 'mensaje' => 'No se pudieron consultar o actualizar los favoritos.'], 500);
}
