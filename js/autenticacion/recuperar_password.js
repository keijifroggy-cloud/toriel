// ========== RECUPERAR CONTRASEÑA (paso 1) — TORIEL ==========
// Depende de auth.js (recuperarPassword).

function _limpiarErrorRecuperar() {
  const el = document.getElementById('recuperarEmailError');
  if (el) el.textContent = '';
}

function mostrarMensajeRecuperar(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 4000);
}

function enviarRecuperacion() {
  _limpiarErrorRecuperar();
  const email = document.getElementById('recuperarEmail').value.trim();

  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
    document.getElementById('recuperarEmailError').textContent = 'Ingresa un correo válido.';
    return;
  }

  if (typeof recuperarPassword !== 'function') {
    console.error('recuperarPassword no está definido — revisa que auth.js se haya cargado.');
    return;
  }

  recuperarPassword(email)
    .then((data) => {
      mostrarMensajeRecuperar(data.mensaje || 'Si el correo existe, te enviaremos un código.');

      // ══════════ SOLO MODO DESARROLLO ══════════
      // Mientras no haya envío real de correo, recuperar_password.php
      // devuelve `codigo` para poder probar el flujo. Este bloque (y el
      // <div id="devEnlaceBox"> en el HTML) se debe quitar cuando el
      // correo se envíe de verdad.
      const devBox = document.getElementById('devEnlaceBox');
      if (data.codigo && devBox) {
        devBox.innerHTML =
          '<strong>Modo desarrollo</strong> — código generado (esto llegaría por correo):<br>' +
          `<span class="dev-codigo">${data.codigo}</span>`;
        devBox.classList.add('visible');
      }
      // ════════════════════════════════════════

      // Pasamos a la pantalla de restablecer, con el correo precargado.
      setTimeout(() => {
        window.location.href = 'restablecer_password.html?correo=' + encodeURIComponent(email);
      }, data.codigo ? 2500 : 1200); // si hay código de dev, dar tiempo a leerlo
    })
    .catch((err) => {
      document.getElementById('recuperarEmailError').textContent = err.message;
    });
}

window.enviarRecuperacion = enviarRecuperacion;