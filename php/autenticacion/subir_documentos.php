<?php
declare(strict_types=1);
/**
 * php/empresas/subir_documentos.php
 *  GET  -> estado de la empresa del usuario PYME autenticado
 *  POST -> multipart con rut_pdf + camara_pdf; deja la empresa EN_REVISION
 * Auth: token Bearer (igual que el resto de tu API).
 */
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/pyme_auth.php';
require_once __DIR__ . '/cloudinary_docs.php';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB por archivo

function out(array $payload, int $code = 200): void {
    http_response_code($code);
    echo json_encode($payload);
    exit;
}

$p   = requirePyme();      // no exige APROBADA: justamente esta pantalla es para verificarse
$pdo = $p['pdo'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    out(['ok' => true, 'nombre' => $p['nombre_pyme'], 'estado' => $p['estado_empresa'], 'motivo' => $p['motivo']]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['ok' => false, 'error' => 'Método no permitido.'], 405);

if ($p['estado_empresa'] !== 'DOCS_PENDIENTES') {
    out(['ok' => false, 'error' => 'Tu empresa no está en etapa de carga de documentos.'], 409);
}

/** Valida que sea un PDF real (MIME por contenido + firma %PDF-) y tamaño. */
function validarPdf(string $campo): string {
    if (!isset($_FILES[$campo]) || $_FILES[$campo]['error'] !== UPLOAD_ERR_OK) {
        out(['ok' => false, 'error' => 'Falta el archivo: ' . $campo . '.'], 422);
    }
    $f = $_FILES[$campo];
    if ($f['size'] <= 0 || $f['size'] > MAX_BYTES) out(['ok' => false, 'error' => 'Cada archivo debe pesar máximo 5 MB.'], 422);
    if (!is_uploaded_file($f['tmp_name']))          out(['ok' => false, 'error' => 'Carga inválida.'], 422);

    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
    $cab  = file_get_contents($f['tmp_name'], false, null, 0, 5);
    if ($mime !== 'application/pdf' || $cab !== '%PDF-') {
        out(['ok' => false, 'error' => 'Solo se permiten archivos PDF válidos.'], 422);
    }
    return $f['tmp_name'];
}

$tmpRut    = validarPdf('rut_pdf');
$tmpCamara = validarPdf('camara_pdf');

try {
    $idRut    = cld_subir_pdf($tmpRut,    'rut',    $p['nit']);
    $idCamara = cld_subir_pdf($tmpCamara, 'camara', $p['nit']);

    $st = $pdo->prepare("UPDATE TAB_EMPRESAS
                            SET RUTA_PDF_RUT = :r, RUTA_PDF_CAMARA = :c, FECHA_ENVIO_DOCS = NOW(),
                                MOTIVO_RECHAZO_DOCS = NULL, IND_ESTADO_EMPRESA = 'EN_REVISION'
                          WHERE NIT_PYME = :n AND IND_ESTADO_EMPRESA = 'DOCS_PENDIENTES'");
    $st->execute([':r' => $idRut, ':c' => $idCamara, ':n' => $p['nit']]);
    if ($st->rowCount() !== 1) throw new RuntimeException('El estado de la empresa cambió.');
} catch (Throwable $e) {
    error_log('subir_documentos.php: ' . $e->getMessage());
    out(['ok' => false, 'error' => 'No se pudieron guardar los documentos. Intenta de nuevo.'], 500);
}

out(['ok' => true, 'mensaje' => 'Documentos enviados. Un administrador los revisará pronto.']);