<?php
/**
 * codigo_postal.php — TORIEL
 * UBICACIÓN: php/comun/codigo_postal.php.
 */

function torielCodigoPostalPorCiudad(PDO $pdo, int $idCiudad): ?string
{
    if ($idCiudad <= 0) {
        return null;
    }
    $stmt = $pdo->prepare('SELECT VAL_ZIP FROM TAB_CIUDADES WHERE ID_CIUDAD = :id');
    $stmt->execute([':id' => $idCiudad]);
    $fila = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$fila) {
        return null;
    }
    $fila = array_change_key_case($fila, CASE_UPPER);
    $zip = trim((string)($fila['VAL_ZIP'] ?? ''));
    return $zip !== '' ? $zip : null;
}