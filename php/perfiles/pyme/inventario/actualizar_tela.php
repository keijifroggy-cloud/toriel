<?php
/**
 * actualizar_tela.php — TORIEL
 * Actualiza los campos editables de una tela propia (nombre, precio,
 * IVA, descripción y, opcionalmente, la foto). Antes no existía: el
 * botón "Actualizar" del modal Editar Tela no tenía a dónde apuntar.
 *
 * Igual que crear_tela.php, usa multipart/form-data (campo "payload" con
 * el JSON + campo "imagen" opcional) porque puede reemplazar la foto.
 * Reutiliza el mismo criterio de guardarImagenTela() de crear_tela.php.
 */
header('Content-Type: application/json; charset=utf-8');
session_start();

require __DIR__ . '/../../../con_db/db_config.php';
require __DIR__ . '/../../../api/filtro_contenido.php';

$usuarioSesion = $_SESSION['toriel_usuario'] ?? null;
if (!$usuarioSesion || $usuarioSesion['rol'] !== 'pyme') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'mensaje' => 'Sesión de empresa requerida.']);
    exit;
}
$nitPyme = $usuarioSesion['nitPyme'] ?? '';
if ($nitPyme === '') {
    http_response_code(403);
    echo json_encode(['ok' => false, 'mensaje' => 'La sesión no tiene una empresa asociada.']);
    exit;
}

$payloadCrudo = $_POST['payload'] ?? file_get_contents('php://input');
$data = json_decode((string)$payloadCrudo, true) ?? [];

$idTela      = trim((string)($data['id_tela'] ?? ''));
$nomTela     = trim((string)($data['nom_tela'] ?? ''));
$precio      = $data['precio_unitario_tela'] ?? null;
$indIva      = filter_var($data['ind_iva'] ?? true, FILTER_VALIDATE_BOOLEAN);
$descripcion = trim((string)($data['descripcion_tela'] ?? $data['descripcion'] ?? ''));
// visibilidad es opcional aquí: si el modal de edición no manda el campo,
// no se toca IND_ACTIVA (evita reactivar sin querer una tela que el
// usuario había desactivado desde la tabla "Mis Telas").
$visibilidadEnviada = array_key_exists('visibilidad', $data);
$indActiva = ($data['visibilidad'] ?? null) === 'privada' ? false : true;

if ($idTela === '' || $nomTela === '' || !is_numeric($precio) || (float)$precio <= 0) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Nombre y precio son obligatorios y el precio debe ser mayor a cero.']);
    exit;
}
if (torielContieneLenguajeInapropiado($nomTela) || torielContieneLenguajeInapropiado($descripcion)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'El nombre o la descripción contienen lenguaje no permitido en el catálogo. Ajústalo e intenta de nuevo.']);
    exit;
}

try {
    $pdo = getConexionDB();

    $campos = 'NOM_TELA = :nom_tela, PRECIO_UNITARIO_TELA = :precio, IND_IVA = :ind_iva, DESCRIPCION = :descripcion';
    $params = [
        ':nom_tela'    => $nomTela,
        ':precio'      => (float)$precio,
        ':ind_iva'     => $indIva,
        ':descripcion' => $descripcion !== '' ? $descripcion : null,
        ':id_tela'     => $idTela,
        ':nit_pyme'    => $nitPyme,
    ];
    if ($visibilidadEnviada) {
        $campos .= ', IND_ACTIVA = :ind_activa';
        $params[':ind_activa'] = $indActiva;
    }

    $stmt = $pdo->prepare("UPDATE TAB_TELAS SET {$campos} WHERE ID_TELA = :id_tela AND NIT_PYME = :nit_pyme");
    $stmt->execute($params);

    if ($stmt->rowCount() === 0) {
        // Puede ser "no existe" o "no cambió nada"; distinguimos con un SELECT
        // para no devolver 404 cuando el usuario guarda sin tocar campos.
        $stmtExiste = $pdo->prepare('SELECT 1 FROM TAB_TELAS WHERE ID_TELA = :id_tela AND NIT_PYME = :nit_pyme');
        $stmtExiste->execute([':id_tela' => $idTela, ':nit_pyme' => $nitPyme]);
        if (!$stmtExiste->fetch()) {
            http_response_code(404);
            echo json_encode(['ok' => false, 'mensaje' => 'Tela no encontrada.']);
            exit;
        }
    }

    // Imagen (opcional): mismo criterio que crear_tela.php.
    if (isset($_FILES['imagen']) && $_FILES['imagen']['error'] === UPLOAD_ERR_OK) {
        $nombreArchivo = guardarImagenTela($_FILES['imagen'], $idTela, $nitPyme);
        $stmtImg = $pdo->prepare('UPDATE TAB_TELAS SET NOMBRE_ARCHIVO_IMAGEN = :archivo WHERE ID_TELA = :id_tela AND NIT_PYME = :nit_pyme');
        $stmtImg->execute([':archivo' => $nombreArchivo, ':id_tela' => $idTela, ':nit_pyme' => $nitPyme]);
    } elseif (isset($_FILES['imagen']) && $_FILES['imagen']['error'] !== UPLOAD_ERR_NO_FILE) {
        throw new RuntimeException('No se pudo subir la imagen. Intenta con otro archivo.');
    }

    echo json_encode(['ok' => true]);

} catch (RuntimeException $e) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => $e->getMessage()]);
} catch (PDOException $e) {
    error_log('TORIEL ACTUALIZAR TELA PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor al actualizar la tela.']);
}

/**
 * Copia reducida de guardarImagenTela() de crear_tela.php. Si prefieres no
 * duplicar código, mueve esa función a un archivo común (p. ej.
 * helpers_imagenes.php) e inclúyelo desde ambos scripts.
 */
function guardarImagenTela(array $archivo, string $idTela, string $nitPyme): string
{
    $extensionesPermitidas = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
    $mime = mime_content_type($archivo['tmp_name']);
    $ext = array_search($mime, $extensionesPermitidas, true);

    if ($ext === false) {
        throw new RuntimeException('El archivo de imagen no tiene un formato válido (jpg/png/webp).');
    }
    if ($archivo['size'] > 5 * 1024 * 1024) {
        throw new RuntimeException('La imagen supera los 5MB permitidos.');
    }

    $baseUpload = rtrim(getenv('APP_UPLOAD_DIR') ?: (__DIR__ . '/../../img/telas'), '/');
    $carpetaPyme = $baseUpload . '/' . $nitPyme;

    if (!is_dir($carpetaPyme) && !mkdir($carpetaPyme, 0755, true) && !is_dir($carpetaPyme)) {
        throw new RuntimeException('No se pudo preparar la carpeta de imágenes.');
    }

    $nombreArchivo = $idTela . '-' . bin2hex(random_bytes(4)) . '.' . $ext;
    $destino = $carpetaPyme . '/' . $nombreArchivo;

    if (!move_uploaded_file($archivo['tmp_name'], $destino)) {
        throw new RuntimeException('No se pudo guardar la imagen en el servidor.');
    }

    return $nombreArchivo;
}