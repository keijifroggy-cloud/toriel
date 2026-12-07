<?php
declare(strict_types=1);
/**
 * php/admin/revisar_empresa.php — SOLO ADMIN (token Bearer, vía requireAdmin()).
 * Reemplaza el flujo de admin_aprobar_pyme.php / admin_rechazar_pyme.php.
 *
 * GET  ?accion=listar&estado=PENDIENTE|DOCS_PENDIENTES|EN_REVISION|APROBADA|RECHAZADA
 * GET  ?accion=ver_documento&nit=...&doc=rut|camara   -> { ok, url } (URL privada de 5 min)
 *
 * POST (JSON) { accion, nit, motivo? }
 *   aceptar_solicitud   PENDIENTE   -> DOCS_PENDIENTES  (activa la cuenta para que pueda subir documentos)
 *   rechazar_solicitud  PENDIENTE   -> se borra la solicitud (el NIT queda libre, igual que antes)
 *   aprobar_docs        EN_REVISION -> APROBADA          (empresa verificada)
 *   devolver_docs       EN_REVISION -> DOCS_PENDIENTES   (motivo obligatorio: vuelve a subir)
 *   rechazar_empresa    EN_REVISION -> RECHAZADA         (no es real; cuenta desactivada, motivo obligatorio)
 */
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/admin_auth.php';
require_once __DIR__ . '/../empresas/cloudinary_docs.php';

function out(array $payload, int $code = 200): void {
    http_response_code($code);
    echo json_encode($payload);
    exit;
}

$admin = requireAdmin();
$pdo   = getConexionDB();

// ── Lectura ──────────────────────────────────────────────────
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $accion = $_GET['accion'] ?? '';

    if ($accion === 'listar') {
        $st = $pdo->prepare('SELECT e.NIT_PYME AS nit, e.NOM_PYME AS nombre, e.NOMBRES_CONTACTO AS nombres,
                                    e.APELLIDOS_CONTACTO AS apellidos, e.NUM_TELEF_CEL AS telefono,
                                    e.IND_ESTADO_EMPRESA AS estado, e.FECHA_ENVIO_DOCS AS fecha_docs,
                                    e.MOTIVO_RECHAZO_DOCS AS motivo,
                                    (e.RUTA_PDF_RUT IS NOT NULL) AS tiene_rut,
                                    (e.RUTA_PDF_CAMARA IS NOT NULL) AS tiene_camara
                               FROM TAB_EMPRESAS e WHERE e.IND_ESTADO_EMPRESA = :e ORDER BY e.NOM_PYME');
        $st->execute([':e' => $_GET['estado'] ?? 'PENDIENTE']);
        out(['ok' => true, 'empresas' => $st->fetchAll(PDO::FETCH_ASSOC)]);
    }

    if ($accion === 'ver_documento') {
        $col = ($_GET['doc'] ?? '') === 'camara' ? 'RUTA_PDF_CAMARA' : 'RUTA_PDF_RUT'; // lista cerrada
        $st = $pdo->prepare("SELECT $col FROM TAB_EMPRESAS WHERE NIT_PYME = :n");
        $st->execute([':n' => $_GET['nit'] ?? '']);
        $publicId = (string)$st->fetchColumn();
        if ($publicId === '' || strpos($publicId, 'toriel_docs/') !== 0) {
            out(['ok' => false, 'error' => 'Documento no disponible.'], 404);
        }
        out(['ok' => true, 'url' => cld_url_descarga($publicId)]);
    }
    out(['ok' => false, 'error' => 'Acción no válida.'], 400);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['ok' => false, 'error' => 'Método no permitido.'], 405);

// ── Escritura ────────────────────────────────────────────────
$body   = json_decode(file_get_contents('php://input'), true) ?: [];
$accion = (string)($body['accion'] ?? '');
$nit    = trim((string)($body['nit'] ?? ''));
$motivo = trim((string)($body['motivo'] ?? ''));

// accion => [estado requerido, ¿exige motivo?, plantilla de correo]
$reglas = [
    'aceptar_solicitud'  => ['PENDIENTE',   false, 'EMPRESA_SOLICITAR_DOCS'],
    'rechazar_solicitud' => ['PENDIENTE',   false, 'EMPRESA_RECHAZADA'],
    'aprobar_docs'       => ['EN_REVISION', false, 'EMPRESA_APROBADA'],
    'devolver_docs'      => ['EN_REVISION', true,  'EMPRESA_DOCS_RECHAZADOS'],
    'rechazar_empresa'   => ['EN_REVISION', true,  'EMPRESA_RECHAZADA'],
];
if (!isset($reglas[$accion])) out(['ok' => false, 'error' => 'Acción no válida.'], 400);
[$estadoRequerido, $exigeMotivo, $plantilla] = $reglas[$accion];

if ($exigeMotivo && (mb_strlen($motivo) < 5 || mb_strlen($motivo) > 300)) {
    out(['ok' => false, 'error' => 'Escribe un motivo (5 a 300 caracteres).'], 422);
}

$pdo->beginTransaction();
try {
    // FOR UPDATE: si dos admins actúan a la vez, el segundo ve el estado ya cambiado
    $st = $pdo->prepare("SELECT e.IND_ESTADO_EMPRESA AS estado, u.ID_USUARIO AS id_usuario, u.CORREO_USUARIO AS correo
                           FROM TAB_EMPRESAS e
                           JOIN TAB_USUARIOS u ON u.NIT_PYME = e.NIT_PYME AND u.ID_ROL = 'PYME'
                          WHERE e.NIT_PYME = :n FOR UPDATE OF e");
    $st->execute([':n' => $nit]);
    $emp = $st->fetch(PDO::FETCH_ASSOC);

    if (!$emp) { $pdo->rollBack(); out(['ok' => false, 'error' => 'Empresa no encontrada.'], 404); }
    if ($emp['estado'] !== $estadoRequerido) {
        $pdo->rollBack();
        out(['ok' => false, 'error' => "La empresa está en estado {$emp['estado']}; esta acción requiere $estadoRequerido."], 409);
    }

    // El correo se encola ANTES de cualquier borrado (solo guarda destino + plantilla)
    $pdo->prepare('INSERT INTO TAB_COLA_CORREOS (CORREO_DESTINO, TIPO_PLANTILLA) VALUES (:c, :p)')
        ->execute([':c' => $emp['correo'], ':p' => $plantilla]);

    switch ($accion) {
        case 'aceptar_solicitud':
            $pdo->prepare("UPDATE TAB_EMPRESAS SET IND_ESTADO_EMPRESA = 'DOCS_PENDIENTES', MOTIVO_RECHAZO_DOCS = NULL WHERE NIT_PYME = :n")
                ->execute([':n' => $nit]);
            // La cuenta nace inactiva (registro_pyme.php); se activa para que pueda entrar a subir documentos
            $pdo->prepare('UPDATE TAB_USUARIOS SET ESTADO_USUARIO = TRUE WHERE ID_USUARIO = :u')
                ->execute([':u' => $emp['id_usuario']]);
            break;

        case 'rechazar_solicitud':
            $pdo->prepare('DELETE FROM TAB_PERFILES  WHERE ID_USUARIO = :u')->execute([':u' => $emp['id_usuario']]);
            $pdo->prepare('DELETE FROM TAB_USUARIOS  WHERE ID_USUARIO = :u')->execute([':u' => $emp['id_usuario']]);
            $pdo->prepare('DELETE FROM TAB_EMPRESAS  WHERE NIT_PYME   = :n')->execute([':n' => $nit]);
            break;

        case 'aprobar_docs':
            $pdo->prepare("UPDATE TAB_EMPRESAS SET IND_ESTADO_EMPRESA = 'APROBADA', MOTIVO_RECHAZO_DOCS = NULL,
                                  FECHA_REVISION_DOCS = NOW(), ID_ADMIN_REVISOR = :a WHERE NIT_PYME = :n")
                ->execute([':a' => $admin['id'], ':n' => $nit]);
            break;

        case 'devolver_docs':
            $pdo->prepare("UPDATE TAB_EMPRESAS SET IND_ESTADO_EMPRESA = 'DOCS_PENDIENTES', MOTIVO_RECHAZO_DOCS = :m,
                                  FECHA_REVISION_DOCS = NOW(), ID_ADMIN_REVISOR = :a WHERE NIT_PYME = :n")
                ->execute([':m' => $motivo, ':a' => $admin['id'], ':n' => $nit]);
            break;

        case 'rechazar_empresa':
            $pdo->prepare("UPDATE TAB_EMPRESAS SET IND_ESTADO_EMPRESA = 'RECHAZADA', MOTIVO_RECHAZO_DOCS = :m,
                                  FECHA_REVISION_DOCS = NOW(), ID_ADMIN_REVISOR = :a WHERE NIT_PYME = :n")
                ->execute([':m' => $motivo, ':a' => $admin['id'], ':n' => $nit]);
            $pdo->prepare('UPDATE TAB_USUARIOS SET ESTADO_USUARIO = FALSE WHERE ID_USUARIO = :u')
                ->execute([':u' => $emp['id_usuario']]);
            $pdo->prepare('UPDATE TAB_SESIONES SET REVOCADA = TRUE WHERE ID_USUARIO = :u')
                ->execute([':u' => $emp['id_usuario']]);
            break;
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('revisar_empresa.php: ' . $e->getMessage());
    out(['ok' => false, 'error' => 'No se pudo completar la acción.'], 500);
}
out(['ok' => true, 'mensaje' => 'Acción aplicada correctamente.']);