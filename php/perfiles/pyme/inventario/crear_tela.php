<?php
/**
 * crear_tela.php — TORIEL
 * Crea la ficha de producto: TAB_TELAS + TAB_TELA_CATEGORIAS +
 * TAB_TELA_VARIANTES (colores). A propósito NO toca TAB_INVENTARIOS ni
 * TAB_ALMACENES: el stock inicial es un paso aparte que se hace después,
 * en ingreso_stock.php, porque ese es el que sabe pedir proveedor y los 3
 * umbrales (STOCK_MINIMO/PUNTO_REORDEN/STOCK_MAXIMO) que exige
 * TAB_INVENTARIOS (CHK_LOGICA_ALERTAS). Mezclar los dos pasos en un único
 * INSERT sería forzar a esta pantalla a conocer reglas que no le
 * corresponden.
 *
 * La validación de cada color reutiliza las mismas dos funciones SQL que
 * gestion_variantes.php (FN_VALIDAR_COLOR_HEXA y FN_VALIDAR_TELA_VARIANTE)
 * para que una tela nueva con colores quede exactamente en el mismo estado
 * que si se hubiera creado sin colores y luego se le hubiera llamado
 * gestion_variantes.php una vez por color.
 *
 * FORMATO DE ENTRADA: multipart/form-data con:
 *   - campo "payload": JSON con los datos de la tela (ver $campos abajo)
 *   - campo "imagen" (opcional): archivo de imagen
 * Se usa multipart en vez de JSON puro porque hay que aceptar el archivo.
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

$payloadCrudo = $_POST['payload'] ?? null;
if ($payloadCrudo === null) {
    // Fallback: si no llega archivo, también se acepta JSON puro en el body.
    $payloadCrudo = file_get_contents('php://input');
}
$data = json_decode((string)$payloadCrudo, true) ?? [];

$idTela      = trim((string)($data['id_tela'] ?? ''));
$nomTela     = trim((string)($data['nom_tela'] ?? ''));
$idUnidad    = trim((string)($data['id_unidad_medida'] ?? ''));
$composicion = trim((string)($data['composicion_tela'] ?? ''));
$anchoUtil   = $data['ancho_util'] ?? null;
$gramaje     = $data['gramaje_tela'] ?? null;
$precio      = $data['precio_unitario_tela'] ?? null;
$indIva      = filter_var($data['ind_iva'] ?? true, FILTER_VALIDATE_BOOLEAN);
$descripcion = trim((string)($data['descripcion'] ?? ''));
$categorias  = is_array($data['categorias'] ?? null) ? $data['categorias'] : [];
$colores     = is_array($data['colores'] ?? null) ? $data['colores'] : [];
// tipo_patron: 'unicolor' (default) o 'estampada' (TAB_TELAS.TIPO_PATRON).
$tipoPatron  = in_array($data['tipo_patron'] ?? '', ['unicolor', 'estampada'], true)
    ? $data['tipo_patron'] : 'unicolor';
// colores_nuevos: [{hex, nombre}] elegidos con el color picker en vez del
// checklist fijo. Antes de validarlos como variante hay que asegurarse de
// que existan en el catálogo TAB_COLORES (FK de TAB_TELA_VARIANTES), si no
// FN_VALIDAR_TELA_VARIANTE los rechaza como si el color no existiera.
$coloresNuevos = is_array($data['colores_nuevos'] ?? null) ? $data['colores_nuevos'] : [];
// visibilidad: 'publica' (default) o 'privada'. Reutiliza IND_ACTIVA, el
// mismo campo que ya usan desactivar_tela.php/restaurar_tela.php — una
// tela "privada" simplemente nace con IND_ACTIVA = FALSE (no aparece en
// listar_telas.php, que solo trae IND_ACTIVA = TRUE) y la PYME puede
// publicarla luego con restaurar_tela.php cuando esté lista. No hace falta
// una columna nueva para esto.
$visibilidad = ($data['visibilidad'] ?? 'publica') === 'privada' ? 'privada' : 'publica';
$indActiva   = $visibilidad === 'publica';

// ── Validaciones de forma (antes de tocar la BD) ──────────────────────
if (!preg_match('/^[A-Za-z0-9\-]{2,20}$/', $idTela)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'El ID de la tela debe tener entre 2 y 20 caracteres (letras, números, guiones).']);
    exit;
}
if (strlen($nomTela) === 0) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Falta el nombre de la tela.']);
    exit;
}
if (!in_array($idUnidad, ['MTR', 'RLL', 'TRA', 'BLS'], true)) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'La unidad de medida no es válida.']);
    exit;
}
if ($composicion === '' || !is_numeric($anchoUtil) || (float)$anchoUtil <= 0
    || !is_numeric($gramaje) || (int)$gramaje <= 0
    || !is_numeric($precio) || (float)$precio <= 0) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Composición, ancho útil, gramaje y precio son obligatorios y deben ser mayores a cero.']);
    exit;
}
if (count($categorias) === 0) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Selecciona al menos una categoría.']);
    exit;
}
if (count($colores) === 0 && count($coloresNuevos) === 0) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Selecciona al menos un color.']);
    exit;
}
// Foto obligatoria: sin imagen, la tarjeta del catálogo se ve rota
// (listar_telas.php igual arma una URL con urlImagenTela(), pero apuntaría
// a un archivo que nunca existió). Se exige aquí, no solo en el frontend,
// porque el frontend se puede saltar llamando el endpoint directo.
if (!isset($_FILES['imagen']) || $_FILES['imagen']['error'] === UPLOAD_ERR_NO_FILE) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'Debes adjuntar una foto de la tela.']);
    exit;
}
if ($_FILES['imagen']['error'] !== UPLOAD_ERR_OK) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => 'No se pudo subir la imagen. Intenta con otro archivo.']);
    exit;
}
// Moderación de contenido: nombre, descripción y nombres de colores
// personalizados. Ver filtro_contenido.php para los límites de este
// enfoque (no reemplaza moderación de imágenes ni revisión humana).
$textosAModerar = [$nomTela, $descripcion];
foreach ($coloresNuevos as $colorNuevo) {
    $textosAModerar[] = (string)($colorNuevo['nombre'] ?? '');
}
foreach ($textosAModerar as $texto) {
    if (torielContieneLenguajeInapropiado($texto)) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'mensaje' => 'El nombre o la descripción contienen lenguaje no permitido en el catálogo. Ajústalo e intenta de nuevo.']);
        exit;
    }
}

try {
    $pdo = getConexionDB();
    $pdo->beginTransaction();

    // Duplicado amigable antes del INSERT (la PK igual lo protegería, pero
    // así se devuelve un mensaje de negocio claro en vez de un 500 genérico).
    $stmtDup = $pdo->prepare('SELECT 1 FROM TAB_TELAS WHERE ID_TELA = :id_tela AND NIT_PYME = :nit_pyme');
    $stmtDup->execute([':id_tela' => $idTela, ':nit_pyme' => $nitPyme]);
    if ($stmtDup->fetch()) {
        $pdo->rollBack();
        http_response_code(409);
        echo json_encode(['ok' => false, 'mensaje' => 'Ya tienes una tela registrada con ese ID.']);
        exit;
    }

    // ── 1) TAB_TELAS (sin imagen todavía; se completa más abajo si llega archivo) ──
    $stmtTela = $pdo->prepare('
        INSERT INTO TAB_TELAS
            (ID_TELA, NIT_PYME, ID_UNIDAD_MEDIDA, NOM_TELA, COMPOSICION_TELA,
             ANCHO_UTIL, GRAMAJE_TELA, PRECIO_UNITARIO_TELA, IND_IVA, DESCRIPCION,
             TIPO_PATRON, IND_ACTIVA)
        VALUES
            (:id_tela, :nit_pyme, :id_unidad, :nom_tela, :composicion,
             :ancho_util, :gramaje, :precio, :ind_iva, :descripcion,
             :tipo_patron, :ind_activa)
    ');
    $stmtTela->execute([
        ':id_tela'     => $idTela,
        ':nit_pyme'    => $nitPyme,
        ':id_unidad'   => $idUnidad,
        ':nom_tela'    => $nomTela,
        ':composicion' => $composicion,
        ':ancho_util'  => (float)$anchoUtil,
        ':gramaje'     => (int)$gramaje,
        ':precio'      => (float)$precio,
        ':ind_iva'     => $indIva,
        ':descripcion' => $descripcion !== '' ? $descripcion : null,
        ':tipo_patron' => $tipoPatron,
        ':ind_activa'  => $indActiva,
    ]);

    // ── 2) TAB_TELA_CATEGORIAS ──────────────────────────────────────────
    $stmtCat = $pdo->prepare('
        INSERT INTO TAB_TELA_CATEGORIAS (ID_TELA, NIT_PYME, ID_CATEGORIA)
        VALUES (:id_tela, :nit_pyme, :id_categoria)
    ');
    foreach ($categorias as $idCategoria) {
        if (!is_numeric($idCategoria)) {
            throw new RuntimeException('CATEGORIA_INVALIDA');
        }
        $stmtCat->execute([
            ':id_tela'      => $idTela,
            ':nit_pyme'     => $nitPyme,
            ':id_categoria' => (int)$idCategoria,
        ]);
    }

    // ── 2b) Colores personalizados (hex exacto elegido con el color picker,
    //       fuera del checklist fijo): se dan de alta en el catálogo global
    //       TAB_COLORES si todavía no existen, ANTES de intentar validarlos
    //       como variante de esta tela. ON CONFLICT DO NOTHING porque el
    //       mismo color puede haber sido agregado ya por otra tela/PYME (el
    //       catálogo de colores es compartido, no es por NIT_PYME).
    if (count($coloresNuevos) > 0) {
        $stmtColorNuevo = $pdo->prepare('
            INSERT INTO TAB_COLORES (ID_COLOR_HEXA, NOM_COLOR)
            VALUES (:color, :nombre)
            ON CONFLICT (ID_COLOR_HEXA) DO NOTHING
        ');
        foreach ($coloresNuevos as $colorNuevo) {
            $hexNuevo    = strtoupper(trim((string)($colorNuevo['hex'] ?? '')));
            $nombreNuevo = trim((string)($colorNuevo['nombre'] ?? ''));
            if (!preg_match('/^[0-9A-F]{6}$/', $hexNuevo)
                || !preg_match('/^[A-Za-zÁÉÍÓÚáéíóúÑñ\s]{3,}$/u', $nombreNuevo)) {
                throw new RuntimeException('COLOR_FORMATO_INVALIDO:' . $hexNuevo);
            }
            $stmtColorNuevo->execute([':color' => $hexNuevo, ':nombre' => $nombreNuevo]);
            $colores[] = $hexNuevo; // se valida e inserta como variante junto a los demás, más abajo
        }
    }

    // ── 3) TAB_TELA_VARIANTES (colores), con las mismas validaciones que
    //      gestion_variantes.php usa para una tela ya existente ──────────
    $stmtValidarHex     = $pdo->prepare('SELECT FN_VALIDAR_COLOR_HEXA(:color)');
    $stmtValidarVariante = $pdo->prepare('SELECT FN_VALIDAR_TELA_VARIANTE(:id_tela, :color)');
    $stmtInsertVariante  = $pdo->prepare('
        INSERT INTO TAB_TELA_VARIANTES (ID_TELA, NIT_PYME, ID_COLOR_HEXA)
        VALUES (:id_tela, :nit_pyme, :color)
    ');

    $coloresNormalizados = [];
    foreach ($colores as $colorHex) {
        $colorHex = strtoupper(trim((string)$colorHex));

        $stmtValidarHex->execute([':color' => $colorHex]);
        if (!$stmtValidarHex->fetchColumn()) {
            throw new RuntimeException('COLOR_FORMATO_INVALIDO:' . $colorHex);
        }

        $stmtValidarVariante->execute([':id_tela' => $idTela, ':color' => $colorHex]);
        if (!$stmtValidarVariante->fetchColumn()) {
            throw new RuntimeException('COLOR_NO_EXISTE:' . $colorHex);
        }

        $stmtInsertVariante->execute([
            ':id_tela'  => $idTela,
            ':nit_pyme' => $nitPyme,
            ':color'    => $colorHex,
        ]);
        $coloresNormalizados[] = $colorHex;
    }

    // ── 4) Imagen (opcional) ────────────────────────────────────────────
    $nombreArchivoGuardado = null;
    if (isset($_FILES['imagen']) && $_FILES['imagen']['error'] === UPLOAD_ERR_OK) {
        $nombreArchivoGuardado = guardarImagenTela($_FILES['imagen'], $idTela, $nitPyme);

        $stmtImg = $pdo->prepare('UPDATE TAB_TELAS SET NOMBRE_ARCHIVO_IMAGEN = :archivo WHERE ID_TELA = :id_tela AND NIT_PYME = :nit_pyme');
        $stmtImg->execute([
            ':archivo'  => $nombreArchivoGuardado,
            ':id_tela'  => $idTela,
            ':nit_pyme' => $nitPyme,
        ]);
    } elseif (isset($_FILES['imagen']) && $_FILES['imagen']['error'] !== UPLOAD_ERR_NO_FILE) {
        throw new RuntimeException('IMAGEN_ERROR_SUBIDA');
    }

    $pdo->commit();

    echo json_encode([
        'ok'          => true,
        'id_tela'     => $idTela,
        'colores'     => $coloresNormalizados, // el frontend los usa para armar el paso 2 (stock inicial)
        'visibilidad' => $visibilidad,
    ]);

} catch (RuntimeException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    $codigo = $e->getMessage();
    $mensajes = [
        'CATEGORIA_INVALIDA'      => 'Una de las categorías seleccionadas no es válida.',
        'IMAGEN_ERROR_SUBIDA'     => 'No se pudo subir la imagen. Intenta con otro archivo.',
    ];
    if (str_starts_with($codigo, 'COLOR_FORMATO_INVALIDO:')) {
        $mensaje = 'El color ' . substr($codigo, strlen('COLOR_FORMATO_INVALIDO:')) . ' no tiene un formato hexadecimal válido.';
    } elseif (str_starts_with($codigo, 'COLOR_NO_EXISTE:')) {
        $mensaje = 'El color ' . substr($codigo, strlen('COLOR_NO_EXISTE:')) . ' no existe en el catálogo de colores.';
    } else {
        $mensaje = $mensajes[$codigo] ?? 'No se pudo crear la tela.';
    }
    http_response_code(422);
    echo json_encode(['ok' => false, 'mensaje' => $mensaje]);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('TORIEL CREAR TELA PDO ERROR: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'Error en el servidor al crear la tela.']);
}

/**
 * Guarda el archivo de imagen en disco y devuelve solo el NOMBRE de
 * archivo (lo que se guarda en TAB_TELAS.NOMBRE_ARCHIVO_IMAGEN). La URL
 * absoluta la arma después rutas_imagenes.php — este archivo nunca
 * construye ni guarda una URL completa.
 *
 * AJUSTA: APP_UPLOAD_DIR asume que este script vive en algo como
 * php/pyme/crear_tela.php y que el document root público tiene una carpeta
 * img/telas/ dos niveles arriba (hermana de php/). Si tu estructura real es
 * distinta, cambia solo esta constante — igual que rutas_imagenes.php hace
 * con APP_BASE_URL para la URL pública.
 */
function guardarImagenTela(array $archivo, string $idTela, string $nitPyme): string
{
    $extensionesPermitidas = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
    $mime = mime_content_type($archivo['tmp_name']);
    $ext = array_search($mime, $extensionesPermitidas, true);

    if ($ext === false) {
        throw new RuntimeException('IMAGEN_ERROR_SUBIDA');
    }
    if ($archivo['size'] > 5 * 1024 * 1024) {
        throw new RuntimeException('IMAGEN_ERROR_SUBIDA');
    }

    $baseUpload = rtrim(getenv('APP_UPLOAD_DIR') ?: (__DIR__ . '/../../img/telas'), '/');
    $carpetaPyme = $baseUpload . '/' . $nitPyme;

    if (!is_dir($carpetaPyme) && !mkdir($carpetaPyme, 0755, true) && !is_dir($carpetaPyme)) {
        throw new RuntimeException('IMAGEN_ERROR_SUBIDA');
    }

    $nombreArchivo = $idTela . '-' . bin2hex(random_bytes(4)) . '.' . $ext;
    $destino = $carpetaPyme . '/' . $nombreArchivo;

    if (!move_uploaded_file($archivo['tmp_name'], $destino)) {
        throw new RuntimeException('IMAGEN_ERROR_SUBIDA');
    }

    return $nombreArchivo;
}