// ========== LOGIN — TORIEL ==========
// Depende de auth.js (login, loginRestringido, registrarUsuario, redirigirSegunRol)

// ── Tabs (Entrar / Registrarse / Olvidé mi contraseña) ──────────
function cambiarTab(tab) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.form-panel').forEach(p => p.classList.remove('active'));

    if (tab === 'login') {
        document.getElementById('tabLogin').classList.add('active');
        document.getElementById('panelLogin').classList.add('active');
    } else if (tab === 'registro') {
        document.getElementById('tabRegistro').classList.add('active');
        document.getElementById('panelRegistro').classList.add('active');
    } else if (tab === 'olvide') {
        document.getElementById('panelOlvide').classList.add('active');
    }
}

// ── Mostrar/ocultar contraseña ───────────────────────────────
function togglePass(inputId, btn) {
    const input = document.getElementById(inputId);
    const icon = btn.querySelector('i');
    const mostrar = input.type === 'password';
    input.type = mostrar ? 'text' : 'password';
    icon.classList.toggle('fa-eye', !mostrar);
    icon.classList.toggle('fa-eye-slash', mostrar);
}

function togglePassAdmin(inputId, btn) {
    togglePass(inputId, btn);
}

// ── Toast ─────────────────────────────────────────────────────
function mostrarToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 3000);
}

function limpiarError(id) {
    const el = document.getElementById(id);
    if (el) el.textContent = '';
}

// ── LOGIN de cliente ──────────────────────────────────────────
function handleLogin() {
    const email = document.getElementById('loginUsuario').value.trim();
    const password = document.getElementById('loginPass').value;

    // Asegúrate de usar los mismos IDs que tienes en tu HTML
    limpiarError('loginUsuarioError'); 
    limpiarError('loginPassError');

    if (!email) { 
        const el = document.getElementById('loginUsuarioError');
        if(el) el.textContent = 'Ingresa tu email.'; 
        return; 
    }
    if (!password) { 
        const el = document.getElementById('loginPassError');
        if(el) el.textContent = 'Ingresa tu contraseña.'; 
        return; 
    }

    login(email, password)
        .then(usuario => {
            mostrarToast(`Bienvenido, ${usuario.nombre || usuario.email}`);
            setTimeout(() => redirigirSegunRol(usuario), 800);
        })
        .catch(err => {
            // Intentar pintar el error en la interfaz de forma segura
            const elErr = document.getElementById('loginPassError') || document.getElementById('loginUsuarioError');
            if (elErr) {
                elErr.textContent = err.message;
            } else {
                // Si no existen los contenedores, usamos el toast para no perder el mensaje
                mostrarToast(err.message);
            }
        });
}

// ── REGISTRO de cliente ───────────────────────────────────────
function handleRegistro() {
    const datos = {
        documento: document.getElementById('regDocumento').value.trim(),
        tipo_doc: document.getElementById('regTipoDoc').value,
        nombres: document.getElementById('regNombres').value.trim(),
        apellidos: document.getElementById('regApellidos').value.trim(),
        fecha_nacimiento: document.getElementById('regFechaNac').value,
        telefono: document.getElementById('regTelefono').value.trim(),
        direccion: document.getElementById('regDireccion').value.trim(),
        id_ciudad: document.getElementById('regCiudad').value,
        correo: document.getElementById('regEmail').value.trim(),
        password: document.getElementById('regPass1').value,
        password2: document.getElementById('regPass2').value,
    };

    if (datos.password !== datos.password2) {
        document.getElementById('regPass2Error').textContent = 'Las contraseñas no coinciden.';
        return;
    }
    if (!document.getElementById('chkTerminos').checked) {
        document.getElementById('regTerminosError').textContent = 'Debes aceptar los términos.';
        return;
    }

    registrarUsuario(datos)
        .then(usuario => {
            mostrarToast('Cuenta creada. ¡Bienvenido!');
            setTimeout(() => redirigirSegunRol(usuario), 800);
        })
        .catch(err => mostrarToast(err.message));
}

// ── OLVIDÉ CONTRASEÑA ─────────────────────────────────────────
function handleOlvide() {
    const email = document.getElementById('olvideEmail').value.trim();
    if (!email) {
        document.getElementById('olvideEmailError').textContent = 'Ingresa tu email.';
        return;
    }
    // TODO: conectar con ../php/recuperar_password.php cuando exista ese endpoint
    mostrarToast('Si el correo existe, te enviaremos un enlace.');
    cambiarTab('login');
}

// ── ACCESO RESTRINGIDO ADMIN ──────────────────────────────────
// admin_login.php sigue siendo un único endpoint compartido (el rol lo
// decide TAB_USUARIOS.ID_ROL, no el formulario) — eso es correcto y no
// hay que duplicarlo. Lo que separamos es la UI: cada botón/modal ahora
// valida que la cuenta que respondió el backend sea del rol esperado,
// para no mezclar "Acceso administrador" con cuentas PYME ni viceversa.
function abrirAdminModal() {
    document.getElementById('modalAdmin').classList.add('visible');
}
function cerrarAdminModal() {
    const modal = document.getElementById('modalAdmin');
    if (modal) modal.classList.remove('visible');
    limpiarError('adminEmailError');
    limpiarError('adminPassError');
}

function handleLoginAdmin() {
    const email = document.getElementById('adminEmail').value.trim();
    const password = document.getElementById('adminPass').value;

    limpiarError('adminEmailError');
    limpiarError('adminPassError');

    if (!email) { document.getElementById('adminEmailError').textContent = 'Ingresa tu correo.'; return; }
    if (!password) { document.getElementById('adminPassError').textContent = 'Ingresa tu contraseña.'; return; }

    loginRestringido(email, password)
        .then(usuario => {
            if (usuario.rol !== 'admin') {
                // Es una cuenta válida, pero no de administrador: no la dejamos
                // pasar por este modal para no generar confusión de roles.
                document.getElementById('adminPassError').textContent =
                    'Esta cuenta es de tipo empresa (PYME). Usa el botón "Acceso empresa".';
                return;
            }
            cerrarAdminModal();
            mostrarToast(`Bienvenido, ${usuario.nombre}`);
            setTimeout(() => redirigirSegunRol(usuario), 600);
        })
        .catch(err => {
            document.getElementById('adminPassError').textContent = err.message;
        });
}

// ── ACCESO RESTRINGIDO PYME (nuevo: separado del de administrador) ──
function abrirPymeAccesoModal() {
    document.getElementById('modalPymeAcceso').classList.add('visible');
}
function cerrarPymeAccesoModal() {
    const modal = document.getElementById('modalPymeAcceso');
    if (modal) modal.classList.remove('visible');
    limpiarError('pymeAccesoEmailError');
    limpiarError('pymeAccesoPassError');
}

function handleLoginPyme() {
    const email = document.getElementById('pymeAccesoEmail').value.trim();
    const password = document.getElementById('pymeAccesoPass').value;

    limpiarError('pymeAccesoEmailError');
    limpiarError('pymeAccesoPassError');

    if (!email) { document.getElementById('pymeAccesoEmailError').textContent = 'Ingresa tu correo.'; return; }
    if (!password) { document.getElementById('pymeAccesoPassError').textContent = 'Ingresa tu contraseña.'; return; }

    loginRestringido(email, password)
        .then(usuario => {
            if (usuario.rol !== 'pyme') {
                document.getElementById('pymeAccesoPassError').textContent =
                    'Esta cuenta es de administrador. Usa el botón "Acceso administrador".';
                return;
            }
            cerrarPymeAccesoModal();
            mostrarToast(`Bienvenido, ${usuario.nombre}`);
            setTimeout(() => redirigirSegunRol(usuario), 600);
        })
        .catch(err => {
            document.getElementById('pymeAccesoPassError').textContent = err.message;
        });
}

// ── SOLICITUD DE REGISTRO PYME (nuevo) ───────────────────────
// Esto NO inicia sesión: crea una solicitud pendiente que el
// administrador debe aprobar desde su panel.
function abrirPymeModal() {
    document.getElementById('pymeOverlay').classList.add('active');
}
function cerrarPymeModal() {
    document.getElementById('pymeOverlay').classList.remove('active');
}

// handleRegistroPyme() vive ahora en auth.js (sube el PDF con
// subir_rut.php y luego llama a registro_pyme.php con la ruta ya
// resuelta). No se define aquí para no pisarla — auth.js se carga
// primero, así que si esta función existiera aquí también, ganaría
// la de este archivo y se perdería el flujo de subida real del PDF.

// ── Cargar ciudades desde la BD (select de registro y de PYME) ──
// ── Cargar ciudades desde la BD (select de registro y de PYME) ──
// ⚠️ COMENTADO: Ahora se usa ciudades_cascada.js con departamento + ciudad
/*
function cargarCiudades() {
     fetch('../../php/ciudades/ciudades.php')
        .then(res => res.json())
        .then(data => {
            if (!data.ok) return;
            const opciones = data.ciudades
                .map(c => `<option value="${c.id_ciudad}">${c.nom_ciudad}</option>`)
                .join('');
            document.querySelectorAll('select[id$="Ciudad"]').forEach(select => {
                select.innerHTML = '<option value="">Selecciona tu ciudad…</option>' + opciones;
            });
        })
        .catch(() => mostrarToast('No se pudo cargar la lista de ciudades.'));
}
*/

// ── Cerrar modales con click afuera o tecla Escape ───────────
document.addEventListener('DOMContentLoaded', () => {
    // ⚠️ COMENTADO: Ya no se llama cargarCiudades()
    // cargarCiudades();

    ['adminOverlay', 'pymeOverlay'].forEach(id => {
        const overlay = document.getElementById(id);
        if (!overlay) return;
        overlay.addEventListener('click', e => {
            if (e.target === overlay) overlay.classList.remove('active');
        });
    });
});

document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        cerrarAdminModal();
        cerrarPymeAccesoModal();
        cerrarPymeModal();
    }
});

// ── Exports globales (para los onclick del HTML) ─────────────
window.cambiarTab = cambiarTab;
window.togglePass = togglePass;
window.togglePassAdmin = togglePassAdmin;
window.mostrarToast = mostrarToast;
window.handleLogin = handleLogin;
window.handleRegistro = handleRegistro;
window.handleOlvide = handleOlvide;
window.abrirAdminModal = abrirAdminModal;
window.cerrarAdminModal = cerrarAdminModal;
window.handleLoginAdmin = handleLoginAdmin;
window.abrirPymeAccesoModal = abrirPymeAccesoModal;
window.cerrarPymeAccesoModal = cerrarPymeAccesoModal;
window.handleLoginPyme = handleLoginPyme;
window.abrirPymeModal = abrirPymeModal;
window.cerrarPymeModal = cerrarPymeModal;
// handleRegistroPyme ya se exporta desde auth.js.