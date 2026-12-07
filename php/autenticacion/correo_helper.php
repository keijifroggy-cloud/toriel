<?php
/**
 * correo_helper.php — TORIEL
 * Envío de correos transaccionales (bienvenida cliente, aprobación PYME,
 * rechazo PYME) usando PHPMailer + SMTP.
 *
 * REQUISITO: PHPMailer instalado vía Composer.
 *   composer require phpmailer/phpmailer
 *
 * CONFIGURACIÓN: las credenciales SMTP se leen de variables de entorno
 * (nunca hardcodeadas). En desarrollo puedes definirlas en tu servidor
 * (ej. en la config de Apache/Nginx, o con un .env + librería dotenv):
 *   SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_PORT, SMTP_FROM
 *
 * DISEÑO IMPORTANTE: enviarCorreo() NUNCA lanza excepción hacia afuera.
 * Si el correo falla (SMTP caído, credenciales mal puestas, etc.), se
 * loguea el error y se devuelve false — el flujo que llama (registro,
 * aprobación PYME) NO debe fallar ni revertirse solo porque el correo
 * no salió. El usuario/PYME ya quedó registrado/aprobado en la base de
 * datos; el correo es una notificación, no una condición de éxito.
 */

require __DIR__ . '/vendor/autoload.php';

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception as PHPMailerException;

/**
 * Envía un correo HTML simple.
 *
 * @param string $destinatario Correo del destinatario
 * @param string $asunto       Asunto del correo
 * @param string $htmlBody     Cuerpo en HTML (usar las plantillas de abajo)
 * @return bool                true si se envió, false si falló (ver error_log)
 */
function enviarCorreo(string $destinatario, string $asunto, string $htmlBody): bool {
    $mail = new PHPMailer(true);
    try {
        $mail->isSMTP();
        $mail->Host       = getenv('SMTP_HOST') ?: 'smtp.tu-proveedor.com';
        $mail->SMTPAuth   = true;
        $mail->Username   = getenv('SMTP_USER');
        $mail->Password   = getenv('SMTP_PASS');
        $mail->SMTPSecure = 'tls';
        $mail->Port       = (int)(getenv('SMTP_PORT') ?: 587);
        $mail->CharSet    = 'UTF-8';

        $mail->setFrom(getenv('SMTP_FROM') ?: 'no-responder@toriel.com', 'TORIEL');
        $mail->addAddress($destinatario);
        $mail->isHTML(true);
        $mail->Subject = $asunto;
        $mail->Body    = $htmlBody;
        // Fallback simple para clientes de correo sin soporte HTML
        $mail->AltBody = strip_tags(str_replace('</p>', "\n\n", $htmlBody));

        $mail->send();
        return true;

    } catch (PHPMailerException $e) {
        error_log('TORIEL CORREO ERROR: ' . $mail->ErrorInfo);
        return false;
    }
}

// ════════════════════════════════════════════════════════════
//  PLANTILLAS — cada una dirige a UNA acción concreta, no solo
//  agradece el registro. Ese es el punto que discutimos: la
//  adopción se mueve con el llamado a la acción, no con el saludo.
// ════════════════════════════════════════════════════════════

/**
 * Bienvenida al CLIENTE, justo tras un registro exitoso
 * (usar en registro_cliente.php).
 */
function plantillaBienvenidaCliente(string $nombre): string {
    $nombreSeguro = htmlspecialchars($nombre, ENT_QUOTES, 'UTF-8');
    return "
        <div style=\"font-family:Arial,sans-serif;color:#3D3028;\">
            <h2>¡Bienvenido a TORIEL, {$nombreSeguro}!</h2>
            <p>Tu cuenta ya está activa. Puedes empezar a explorar telas de PYME de todo el país.</p>
            <p>
                <a href=\"https://toriel.com/html/tienda.html\"
                   style=\"background:#00C2A8;color:#10241F;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600;\">
                   Ver catálogo
                </a>
            </p>
        </div>
    ";
}

/**
 * Aprobación de la solicitud PYME (usar en admin_aceptar_pyme.php,
 * DESPUÉS de que el UPDATE que activa la empresa/usuario tuvo éxito).
 * No se envía en registro_pyme.php: en ese punto la cuenta sigue
 * pendiente y "bienvenido" sería confuso.
 */
function plantillaBienvenidaPyme(string $nombrePyme): string {
    $nombreSeguro = htmlspecialchars($nombrePyme, ENT_QUOTES, 'UTF-8');
    return "
        <div style=\"font-family:Arial,sans-serif;color:#3D3028;\">
            <h2>¡{$nombreSeguro} ya está activa en TORIEL!</h2>
            <p>Tu solicitud fue aprobada. El siguiente paso es cargar tu primer producto para que los clientes puedan encontrarte.</p>
            <p>
                <a href=\"https://toriel.com/html/perfiles/perfilpyme.html\"
                   style=\"background:#00C2A8;color:#10241F;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600;\">
                   Cargar mi primer producto
                </a>
            </p>
        </div>
    ";
}

/**
 * Notificación de rechazo de la solicitud PYME (usar en
 * admin_rechazar_pyme.php). Incluye el motivo si el admin lo escribió
 * en el modal de rechazo del panel.
 */
function plantillaRechazoPyme(string $nombrePyme, string $motivo = ''): string {
    $nombreSeguro = htmlspecialchars($nombrePyme, ENT_QUOTES, 'UTF-8');
    $motivoHtml = $motivo !== ''
        ? '<p><strong>Motivo indicado:</strong> ' . htmlspecialchars($motivo, ENT_QUOTES, 'UTF-8') . '</p>'
        : '';
    return "
        <div style=\"font-family:Arial,sans-serif;color:#3D3028;\">
            <h2>Tu solicitud para {$nombreSeguro} no fue aprobada</h2>
            <p>Puedes revisar tus datos y volver a registrarte cuando gustes.</p>
            {$motivoHtml}
            <p>
                <a href=\"https://toriel.com/html/autenticacion/registro.html\">Volver a registrar mi empresa</a>
            </p>
        </div>
    ";
}