<?php
/**
 * rutas_imagenes.php — TORIEL
 * Único lugar que arma la URL absoluta de la imagen de una tela.
 * TAB_TELAS.NOMBRE_ARCHIVO_IMAGEN guarda solo el nombre de archivo
 * (ej. 'TELA001-1A1A1A.jpg'), no la URL completa. Si el dominio cambia,
 * solo se toca APP_BASE_URL — ninguna fila de la BD.
 */

function urlImagenTela(?string $nombreArchivo, string $nitPyme): ?string
{
    if ($nombreArchivo === null || $nombreArchivo === '') {
        return null;
    }

    $base = defined('APP_BASE_URL') ? rtrim(APP_BASE_URL, '/') : '';

    // NOTA: se probó en el servidor real que las imágenes quedaron subidas
    // planas en Toriel/img/, sin subcarpeta por NIT_PYME. Si en el futuro
    // se organiza por PYME (necesario cuando haya más de una vendiendo
    // telas con nombres de archivo repetidos), volver a agregar
    // "/telas/{$nitPyme}" acá Y mover los archivos a esa subcarpeta.
    return "{$base}/img/{$nombreArchivo}";
}