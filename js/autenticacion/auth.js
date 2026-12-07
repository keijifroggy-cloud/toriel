// ========== AUTH — TORIEL ==========
// Dependencias: login.js, registro.js, registro_pyme.js
//
// CONTRATO CON EL BACKEND (php/autenticacion/*.php)
//   - Éxito:  { ok: true,  ...datos, mensaje?: string }
//   - Error:  { ok: false, error: "texto legible" }   <- _postJSON lee `error`
//   - login.php y registro_cliente.php devuelven además:
//       usuario: { id, nombre, email, rol: 'cliente'|'pyme'|'admin', ... }
//       token:   string (se guarda y se envía como Authorization: Bearer)

const BASE_API = '../../php/';
const BASE_API_ADMIN = '../php/';
const SESION_KEY = 'toriel_sesion';
const TOKEN_KEY = 'toriel_token';

// ── Utilidades ──────────────────────────────────────────────────

async function _postJSON(ruta, body) {
  const resp = await fetch(BASE_API + ruta, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  let data;
  try {
    data = await resp.json();
  } catch {
    throw new Error('Respuesta inválida del servidor.');
  }

  if (!data.ok) {
    throw new Error(data.error || data.mensaje || 'Ocurrió un error. Intenta de nuevo.');
  }
  return data;
}

function guardarSesionLocal(usuario, token) {
  localStorage.setItem(SESION_KEY, JSON.stringify(usuario));
  if (token) localStorage.setItem(TOKEN_KEY, token);
}

function obtenerSesion() {
  try {
    const raw = localStorage.getItem(SESION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function obtenerToken() {
  return localStorage.getItem(TOKEN_KEY);
}

async function authFetch(ruta, opciones = {}, base = BASE_API) {
  const token = obtenerToken();
  const headers = {
    ...(opciones.headers || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  return fetch(base + ruta, { credentials: 'include', ...opciones, headers });
}

// ── Toast ──────────────────────────────────────────────────────

function mostrarToast(msg) {
  const t = document.getElementById('toast') || document.getElementById('adminToast');
  if (!t) {
    alert(msg);
    return;
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 4000);
}

// ── Login ──────────────────────────────────────────────────────

async function login(correo, password) {
  const data = await _postJSON('autenticacion/login.php', { correo, password });
  guardarSesionLocal(data.usuario, data.token);
  return data.usuario;
}

// Mismo endpoint que login(): el rol lo decide TAB_USUARIOS.ID_ROL.
// login.js valida después que el rol sea el esperado por cada modal.
async function loginRestringido(correo, password) {
  const data = await _postJSON('autenticacion/login.php', { correo, password });
  guardarSesionLocal(data.usuario, data.token);
  return data.usuario;
}

// ── Registro Cliente ───────────────────────────────────────────

async function registrarUsuario(datos) {
  const data = await _postJSON('autenticacion/registro_cliente.php', datos);
  // registro_cliente.php debe devolver también `token` (ver crearSesion()).
  // Si no lo devuelve, el usuario queda con sesión por cookie pero sin Bearer.
  guardarSesionLocal(data.usuario, data.token);
  return data.usuario;
}

// ── Recuperar contraseña ──────────────────────────────────────

async function recuperarPassword(correo) {
  return await _postJSON('autenticacion/recuperar_password.php', { correo });
}

async function restablecerPassword(correo, codigo, passwordNueva, passwordNueva2) {
  return await _postJSON('autenticacion/restablecer_password.php', {
    correo,
    codigo,
    password_nueva: passwordNueva,
    password_nueva2: passwordNueva2,
  });
}

// ── Redirección por rol ───────────────────────────────────────

function redirigirSegunRol(usuario) {
  const destinos = {
    cliente: '../perfiles/perfilusuario.html',
    pyme: '../perfiles/perfilpyme.html',
    admin: '../perfiles/perfiladmin.html',
  };
  window.location.href = destinos[usuario.rol] || '../../index.html';
}

// ── Logout ─────────────────────────────────────────────────────

async function logout() {
  try {
    await authFetch('autenticacion/logout.php', { method: 'POST' });
  } catch {
    // Ignorar errores de red: igual se limpia la sesión local
  }
  localStorage.removeItem(SESION_KEY);
  localStorage.removeItem(TOKEN_KEY);
  window.location.href = '../autenticacion/login.html';
}

// ── Registro PYME ─────────────────────────────────────────────
// Solicitud pública (no inicia sesión, no usa token). El RUT y la Cámara de
// Comercio se piden después, en documentos_empresa.html, cuando el admin acepta.
//
// [CORREGIDO] La versión anterior abría `if (btn) {` y luego cerraba con
// `} catch` sin `try`: error de sintaxis que impedía cargar TODO auth.js.
// También usaba `dataSubida` y `token`, que no existen, y enviaba un
// Authorization: Bearer en un registro público.

async function handleRegistroPyme() {
  const btn =
    document.getElementById('btnRegistroPyme') ||
    document.querySelector('.btn-primary[onclick*="registrarPymeConValidacion"]');
  const textoOriginal = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = 'Enviando solicitud…';
  }

  try {
    const getVal = (id) => document.getElementById(id)?.value?.trim() || '';
    const getInt = (id) => parseInt(getVal(id), 10) || 0;

    const body = {
      nit: getVal('pymeNit'),
      nombrePyme: getVal('pymeRazonSocial'),
      idCiudad: getInt('pymeCiudad'),
      direccion: getVal('pymeDireccion'),
      telefono: getVal('pymeTelefono'),
      // Si el HTML aún no tiene <select id="pymeTipoDoc">, se asume 1 (igual que
      // el valor por defecto que usa registro_pyme.php).
      tipoDoc: getInt('pymeTipoDoc') || 1,
      documento: getVal('pymeDocumento'),
      nombresContacto: getVal('pymeContactoNombres'),
      apellidosContacto: getVal('pymeContactoApellidos'),
      fechaNacimientoContacto: getVal('pymeContactoFechaNac'),
      idCategoria: getInt('pymeCategoria'),
      correo: getVal('pymeEmail'),
      password: document.getElementById('pymePass1')?.value || '',
    };

    const etiquetas = {
      nit: 'NIT',
      nombrePyme: 'razón social',
      idCiudad: 'ciudad',
      direccion: 'dirección',
      telefono: 'teléfono',
      documento: 'documento del encargado',
      nombresContacto: 'nombres del contacto',
      apellidosContacto: 'apellidos del contacto',
      fechaNacimientoContacto: 'fecha de nacimiento del contacto',
      idCategoria: 'categoría',
      correo: 'correo',
      password: 'contraseña',
    };
    for (const [campo, etiqueta] of Object.entries(etiquetas)) {
      if (!body[campo]) throw new Error(`El campo "${etiqueta}" es obligatorio.`);
    }

    const data = await _postJSON('autenticacion/registro_pyme.php', body);

    mostrarToast(data.mensaje || 'Solicitud enviada. Queda pendiente de aprobación.');
    setTimeout(() => {
      window.location.href = 'login.html';
    }, 2500);
  } catch (err) {
    console.error('Error en registro PYME:', err);
    mostrarToast(err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = textoOriginal;
    }
  }
}
window.handleRegistroPyme = handleRegistroPyme;

// ── Permisos ──────────────────────────────────────────────────
// mis_permisos.php debe responder { ok: true, permisos: ['COD_PERMISO', ...] }
// (TAB_ROL_PERMISOS -> TAB_PERMISOS.COD_PERMISO).

async function obtenerMisPermisos() {
  try {
    const resp = await authFetch('mis_permisos.php', {}, BASE_API_ADMIN);
    if (resp.status === 401) {
      window.location.href = '../autenticacion/login.html';
      return [];
    }
    const data = await resp.json();
    return data.ok ? data.permisos : [];
  } catch {
    return [];
  }
}

function aplicarPermisosEnUI(permisos) {
  document.querySelectorAll('[data-permiso]').forEach((el) => {
    const requerido = el.getAttribute('data-permiso');
    el.style.display = permisos.includes(requerido) ? '' : 'none';
  });
}

// ── Exports ──────────────────────────────────────────────────

window.login = login;
window.loginRestringido = loginRestringido;
window.registrarUsuario = registrarUsuario;
window.recuperarPassword = recuperarPassword;
window.restablecerPassword = restablecerPassword;
window.redirigirSegunRol = redirigirSegunRol;
window.obtenerSesion = obtenerSesion;
window.obtenerToken = obtenerToken;
window.authFetch = authFetch;
window.logout = logout;
window.mostrarToast = mostrarToast;
window.obtenerMisPermisos = obtenerMisPermisos;
window.aplicarPermisosEnUI = aplicarPermisosEnUI;