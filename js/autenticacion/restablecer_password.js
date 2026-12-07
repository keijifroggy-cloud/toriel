// ========== RESTABLECER CONTRASEÑA (paso 2) — TORIEL ==========
// Depende de auth.js (recuperarPassword, restablecerPassword) y de
// login.js (togglePass, ya enganchado por los botones de mostrar/
// ocultar contraseña).

function _obtenerCorreoURL() {
  const params = new URLSearchParams(window.location.search);
  return params.get('correo') || '';
}

function _limpiarErroresReset() {
  ['resetEmailError', 'resetCodigoError', 'resetPassNuevaError', 'resetPassConfirmError'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = '';
  });
}

function mostrarMensajeReset(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 4000);
}

function enviarNuevaPassword() {
  _limpiarErroresReset();

  const correo = document.getElementById('resetEmail').value.trim();
  const codigo = document.getElementById('resetCodigo').value.trim();
  const passNueva = document.getElementById('resetPassNueva').value;
  const passConfirm = document.getElementById('resetPassConfirm').value;

  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(correo)) {
    document.getElementById('resetEmailError').textContent = 'Ingresa un correo válido.';
    return;
  }
  if (!/^\d{6}$/.test(codigo)) {
    document.getElementById('resetCodigoError').textContent = 'El código debe tener 6 dígitos.';
    return;
  }
  if (!passNueva || passNueva.length < 8) {
    document.getElementById('resetPassNuevaError').textContent = 'Debe tener al menos 8 caracteres.';
    return;
  }
  if (passNueva !== passConfirm) {
    document.getElementById('resetPassConfirmError').textContent = 'Las contraseñas no coinciden.';
    return;
  }

  if (typeof restablecerPassword !== 'function') {
    console.error('restablecerPassword no está definido — revisa que auth.js se haya cargado.');
    return;
  }

  restablecerPassword(correo, codigo, passNueva, passConfirm)
    .then((data) => {
      mostrarMensajeReset(data.mensaje || 'Contraseña restablecida.');
      setTimeout(() => {
        window.location.href = 'login.html';
      }, 1500);
    })
    .catch((err) => mostrarMensajeReset(err.message));
}

// ── Reenviar código (vuelve a llamar el paso 1 con el correo actual) ──
function reenviarCodigo() {
  const correo = document.getElementById('resetEmail').value.trim();
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(correo)) {
    document.getElementById('resetEmailError').textContent = 'Ingresa tu correo para reenviar el código.';
    return;
  }
  if (typeof recuperarPassword !== 'function') {
    console.error('recuperarPassword no está definido — revisa que auth.js se haya cargado.');
    return;
  }
  recuperarPassword(correo)
    .then((data) => {
      mostrarMensajeReset(data.mensaje || 'Si el correo existe, te enviamos un nuevo código.');
      // ══════════ SOLO MODO DESARROLLO ══════════
      if (data.codigo) {
        mostrarMensajeReset('Modo desarrollo — nuevo código: ' + data.codigo);
      }
      // ════════════════════════════════════════
    })
    .catch((err) => mostrarMensajeReset(err.message));
}

document.addEventListener('DOMContentLoaded', () => {
  const correo = _obtenerCorreoURL();
  if (correo) {
    document.getElementById('resetEmail').value = correo;
  }
});

window.enviarNuevaPassword = enviarNuevaPassword;
window.reenviarCodigo = reenviarCodigo;