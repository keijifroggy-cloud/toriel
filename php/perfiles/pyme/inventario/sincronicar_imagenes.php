<?php
/**
 * sincronizar_imagenes.php — TORIEL
 * Script de UNA SOLA EJECUCIÓN. Reconcilia los nombres de archivo entre
 * TAB_TELAS.NOMBRE_ARCHIVO_IMAGEN y lo que realmente existe en disco bajo
 * img/telas/<NIT_PYME>/.
 *
 * Qué hace por cada tela con imagen:
 *   1. Si el archivo ya existe con el nombre EXACTO que dice la BD → no
 *      toca nada, lo marca como OK.
 *   2. Si existe un archivo con el mismo nombre pero distinta may/min →
 *      lo renombra a minúsculas en disco Y actualiza la BD a minúsculas,
 *      dejando ambos lados sincronizados en minúsculas de ahora en más.
 *   3. Si no encuentra nada parecido → lo reporta como huérfano para que
 *      lo revises a mano (puede ser un nombre completamente distinto,
 *      no solo un tema de mayúsculas).
 *
 * CÓMO USARLO:
 *   1. Subilo a Toriel/php/inventario/ (junto a listar_telas.php).
 *   2. Abrilo una vez desde el navegador:
 *      https://web.adsoserver.site/Toriel/php/inventario/sincronizar_imagenes.php
 *   3. Leé el reporte que imprime.
 *   4. BORRALO DEL SERVIDOR apenas termines — no debe quedar público,
 *      puede renombrar archivos y escribir en la BD.
 */

require __DIR__ . '/../../../con_db/db_config.php';

header('Content-Type: text/plain; charset=utf-8');

$pdo = getConexionDB();

$telas = $pdo->query('
    SELECT ID_TELA, NIT_PYME, NOMBRE_ARCHIVO_IMAGEN
    FROM TAB_TELAS
    WHERE NOMBRE_ARCHIVO_IMAGEN IS NOT NULL
')->fetchAll();

// Ajustar esta ruta si tu carpeta de imágenes no está en Toriel/img/telas/
$baseImg = __DIR__ . '/../../img/telas/';

if (!is_dir($baseImg)) {
    die("❌ No encuentro la carpeta base de imágenes en: $baseImg\n" .
        "Ajustá la variable \$baseImg en este script a la ruta real.\n");
}

$reporte = [];
$okCount = 0;
$fixCount = 0;
$errorCount = 0;

foreach ($telas as $t) {
    $nit = $t['nit_pyme'];
    $nombreDB = $t['nombre_archivo_imagen'];
    $carpeta = $baseImg . $nit . '/';

    if (!is_dir($carpeta)) {
        $reporte[] = "❌ {$t['id_tela']} ({$nit}): la carpeta '$carpeta' no existe";
        $errorCount++;
        continue;
    }

    // Caso 1: ya coincide exacto, nada que hacer
    if (file_exists($carpeta . $nombreDB)) {
        $reporte[] = "✓  {$t['id_tela']}: '$nombreDB' ya coincide, sin cambios";
        $okCount++;
        continue;
    }

    // Buscar el mismo nombre pero ignorando mayúsculas/minúsculas
    $archivosEnCarpeta = array_diff(scandir($carpeta), ['.', '..']);
    $match = null;
    foreach ($archivosEnCarpeta as $archivo) {
        if (strcasecmp($archivo, $nombreDB) === 0) {
            $match = $archivo;
            break;
        }
    }

    // Caso 3: no hay nada parecido, reportar para revisión manual
    if ($match === null) {
        $disponibles = $archivosEnCarpeta ? implode(', ', $archivosEnCarpeta) : '(carpeta vacía)';
        $reporte[] = "⚠️  {$t['id_tela']} ({$nit}): BD dice '$nombreDB', no encontré nada parecido en '$carpeta'. Archivos disponibles ahí: $disponibles";
        $errorCount++;
        continue;
    }

    // Caso 2: mismo nombre, distinto case -> normalizar todo a minúsculas
    $nombreNuevo = strtolower($nombreDB);
    $rutaVieja = $carpeta . $match;
    $rutaNueva = $carpeta . $nombreNuevo;

    if ($match === $nombreNuevo) {
        // El archivo en disco ya está en minúsculas, solo falta actualizar la BD
        $renombroOk = true;
    } else {
        $renombroOk = rename($rutaVieja, $rutaNueva);
    }

    if (!$renombroOk) {
        $reporte[] = "❌ {$t['id_tela']}: encontré '$match' pero no pude renombrarlo (revisá permisos de escritura en '$carpeta')";
        $errorCount++;
        continue;
    }

    $stmt = $pdo->prepare('
        UPDATE TAB_TELAS
        SET NOMBRE_ARCHIVO_IMAGEN = :nuevo
        WHERE ID_TELA = :id AND NIT_PYME = :nit
    ');
    $stmt->execute(['nuevo' => $nombreNuevo, 'id' => $t['id_tela'], 'nit' => $nit]);

    $reporte[] = "✅ {$t['id_tela']}: '$match' → '$nombreNuevo' (archivo renombrado y BD actualizada)";
    $fixCount++;
}

echo "=== SINCRONIZACIÓN DE IMÁGENES — TORIEL ===\n\n";
echo implode("\n", $reporte);
echo "\n\n=== RESUMEN ===\n";
echo "OK sin cambios: $okCount\n";
echo "Corregidos:      $fixCount\n";
echo "Con problemas:   $errorCount\n";
echo "\nRecordá borrar este archivo del servidor ahora que terminaste.\n";