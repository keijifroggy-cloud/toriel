<?php
/**
 * Cliente mínimo de ePayco Smart Checkout. Las llaves solo se leen del entorno.
 */
require_once __DIR__ . '/../env_loader.php';

function epaycoConfiguracion(): array
{
    $modoPruebasRaw = getenv('EPAYCO_TEST_MODE');
    $modoPruebas = filter_var($modoPruebasRaw === false || $modoPruebasRaw === '' ? 'true' : $modoPruebasRaw, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
    $splitRaw = getenv('EPAYCO_SPLIT_ENABLED');
    $splitActivo = filter_var($splitRaw === false || $splitRaw === '' ? 'false' : $splitRaw, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
    if ($modoPruebas === null || $splitActivo === null) {
        throw new RuntimeException('La configuración de ePayco no es válida.');
    }

    $comisionRaw = getenv('EPAYCO_COMMISSION_PERCENT');
    if ($comisionRaw === false || $comisionRaw === '') {
        $comision = 15.0;
    } elseif (is_numeric($comisionRaw)) {
        $comision = (float) $comisionRaw;
    } else {
        throw new RuntimeException('El porcentaje de comisión de ePayco debe ser numérico.');
    }
    if (!is_finite($comision) || $comision < 0 || $comision > 100) {
        throw new RuntimeException('El porcentaje de comisión de ePayco debe estar entre 0 y 100.');
    }

    return [
        'public_key' => trim((string) getenv('EPAYCO_PUBLIC_KEY')),
        'private_key' => trim((string) getenv('EPAYCO_PRIVATE_KEY')),
        'customer_id' => trim((string) getenv('EPAYCO_CUSTOMER_ID')),
        'p_key' => trim((string) getenv('EPAYCO_P_KEY')),
        'account_name' => trim((string) (getenv('EPAYCO_ACCOUNT_NAME') ?: 'TORIEL')),
        'test_mode' => $modoPruebas,
        'split_enabled' => $splitActivo,
        'commission_percent' => $comision,
    ];
}

function epaycoPeticion(string $url, string $metodo, array $headers, ?string $body = null): array
{
    if (!function_exists('curl_init')) {
        throw new RuntimeException('La extensión cURL de PHP no está disponible.');
    }

    $curl = curl_init($url);
    if ($curl === false) {
        throw new RuntimeException('No se pudo inicializar la conexión con ePayco.');
    }

    $opciones = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => $metodo,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ];
    if ($body !== null) {
        $opciones[CURLOPT_POSTFIELDS] = $body;
    }
    curl_setopt_array($curl, $opciones);

    $respuesta = curl_exec($curl);
    $codigoHttp = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $errorCurl = curl_error($curl);
    curl_close($curl);

    if ($respuesta === false || $errorCurl !== '') {
        error_log('TORIEL EPAYCO: error de transporte al consultar el proveedor.');
        throw new RuntimeException('No fue posible comunicarse con ePayco.');
    }

    $datos = json_decode($respuesta, true);
    if ($codigoHttp < 200 || $codigoHttp >= 300 || !is_array($datos)) {
        error_log('TORIEL EPAYCO: respuesta no exitosa del proveedor (HTTP ' . $codigoHttp . ').');
        throw new RuntimeException('ePayco no pudo crear la sesión de pago.');
    }

    return $datos;
}

function epaycoCrearSesion(array $config, array $datosSesion): string
{
    if ($config['public_key'] === '' || $config['private_key'] === '') {
        throw new RuntimeException('Faltan las llaves de API de ePayco en la configuración del servidor.');
    }

    $basic = base64_encode($config['public_key'] . ':' . $config['private_key']);
    $auth = epaycoPeticion(
        'https://apify.epayco.co/login',
        'POST',
        ['Content-Type: application/json', 'Authorization: Basic ' . $basic],
        '{}'
    );
    $token = trim((string) ($auth['token'] ?? ''));
    if ($token === '') {
        throw new RuntimeException('ePayco no entregó un token para crear el checkout.');
    }

    $sesion = epaycoPeticion(
        'https://apify.epayco.co/payment/session/create',
        'POST',
        ['Content-Type: application/json', 'Authorization: Bearer ' . $token],
        json_encode($datosSesion, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
    );
    $sessionId = trim((string) ($sesion['data']['sessionId'] ?? ''));
    if (empty($sesion['success']) || $sessionId === '') {
        throw new RuntimeException('ePayco no devolvió una sesión válida de checkout.');
    }

    return $sessionId;
}

function epaycoIdReceptor(string $nitPyme): string
{
    $sufijo = preg_replace('/[^A-Za-z0-9]/', '_', $nitPyme);
    return trim((string) getenv('EPAYCO_RECEIVER_' . $sufijo));
}
