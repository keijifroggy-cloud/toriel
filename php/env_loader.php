<?php
/**
 * env_loader.php — TORIEL
 * Carga variables desde el archivo .env a getenv()/$_ENV, sin depender
 * de Composer. Debe incluirse UNA sola vez, antes de leer cualquier
 * variable de entorno (por eso se hace require, no require_once, con
 * guardia manual abajo).
 */
if (defined('TORIEL_ENV_CARGADO')) {
    return;
}
define('TORIEL_ENV_CARGADO', true);

$rutaEnv = __DIR__ . '/../.env'; // ajusta si tu .env vive en otro lugar

if (!file_exists($rutaEnv)) {
    // No revientes en producción si el hosting ya inyecta las variables
    // por su propio panel (ver paso 4) en vez de usar un archivo .env.
    return;
}

foreach (file($rutaEnv, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $linea) {
    $linea = trim($linea);
    if ($linea === '' || str_starts_with($linea, '#')) {
        continue; // saltar líneas vacías y comentarios
    }
    if (!str_contains($linea, '=')) {
        continue;
    }
    [$clave, $valor] = explode('=', $linea, 2);
    $clave = trim($clave);
    $valor = trim($valor);
    // Quitar comillas si el valor las trae
    $valor = trim($valor, "\"'");

    if (getenv($clave) === false) { // no pisar variables ya definidas por el servidor
        putenv("$clave=$valor");
        $_ENV[$clave] = $valor;
    }
}