<?php
/**
 * filtro_contenido.php — TORIEL*/
const TORIEL_PALABRAS_PROHIBIDAS = [
    'puta', 'puto', 'mierda', 'pendejo', 'pendeja', 'gonorrea', 'malparido',
    'malparida', 'hijueputa', 'hpta', 'marica', 'maricon', 'verga', 'coño',
    'cabron', 'cabrona', 'imbecil', 'idiota', 'estupido', 'estupida',
    'gilipollas', 'zorra', 'perra', 'culiado', 'culiada', 'chimba de',
];

/**
 * Normaliza un texto para comparar contra la lista negra: minúsculas, sin
 * acentos, sin caracteres que no sean letras/números (para pescar
 * "p.u.t.o" o "p-u-t-0"), y sin letras repetidas consecutivas (para pescar
 * "puuuuuto").
 */
function torielNormalizarTexto(string $texto): string
{
    $texto = mb_strtolower($texto, 'UTF-8');
    $texto = strtr($texto, [
        'á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ñ' => 'n',
        '0' => 'o', '1' => 'i', '3' => 'e', '4' => 'a', '5' => 's', '7' => 't',
    ]);
    $soloAlfanumerico = preg_replace('/[^a-z0-9\s]/u', '', $texto);
    $sinRepetidos = preg_replace('/(.)\1{2,}/u', '$1', $soloAlfanumerico);
    return $sinRepetidos;
}

/**
 * Devuelve true si el texto contiene lenguaje que consideramos inapropiado
 * para el catálogo público (groserías/insultos). No distingue falsos
 * positivos dentro de palabras legítimas más largas (revisa con cuidado si
 * amplías la lista con términos muy cortos).
 */
function torielContieneLenguajeInapropiado(string $texto): bool
{
    if (trim($texto) === '') {
        return false;
    }
    $normalizado = torielNormalizarTexto($texto);
    $comprimido = str_replace(' ', '', $normalizado); // pesca "p u t o"
    foreach (TORIEL_PALABRAS_PROHIBIDAS as $palabra) {
        $palabraNormalizada = torielNormalizarTexto($palabra);
        if ($palabraNormalizada === '') {
            continue;
        }
        if (str_contains($comprimido, str_replace(' ', '', $palabraNormalizada))) {
            return true;
        }
    }
    return false;
}