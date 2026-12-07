// ══════════ VALIDACIÓN DEL REGISTRO PYME (registro_pyme.html) ══════════
// Página independiente de registro.html (Cliente). No hay pestañas:
// cada formulario vive en su propio archivo con su propio script.

// NOTA: el RUT y la Cámara de Comercio YA NO se piden en este formulario.
// Se solicitan en documentos_empresa.html cuando el admin acepta la solicitud.

// Limita visualmente el selector de fecha a "hace 18 años o más"
// (mismo criterio que registro.js usa para regFechaNac).
document.addEventListener("DOMContentLoaded", () => {
  const fechaInput = document.getElementById("pymeContactoFechaNac");
  if (fechaInput) {
    const hoy = new Date();
    const maxFecha = new Date(hoy.getFullYear() - 18, hoy.getMonth(), hoy.getDate());
    fechaInput.max = maxFecha.toISOString().split("T")[0];
  }
});

function _limpiarErroresPyme() {
  [
    "pymeRazonSocialError",
    "pymeNitError",
    "pymeContactoError",
    "pymeDocumentoError",
    "pymeContactoFechaNacError",
    "pymeTelefonoError",
    "pymeCiudadError",
    "pymeDireccionError",
    "pymeCategoriaError",
    "pymeEmailError",
    "pymePass1Error",
    "pymePass2Error",
    "pymeTerminosError",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = "";
  });
}

function validarRegistroPymeCompleto() {
  _limpiarErroresPyme();
  let ok = true;
  const setErr = (id, msg) => {
    const el = document.getElementById(id);
    if (el) el.textContent = msg;
    ok = false;
  };

  const getVal = (id) => document.getElementById(id)?.value?.trim() || '';

  const razonSocial = getVal('pymeRazonSocial');
  const nit = getVal('pymeNit');
  const nombres = getVal('pymeContactoNombres');
  const apellidos = getVal('pymeContactoApellidos');
  const documento = getVal('pymeDocumento');
  const telefono = getVal('pymeTelefono');
  const ciudad = getVal('pymeCiudad');
  const direccion = getVal('pymeDireccion');
  const categoria = getVal('pymeCategoria');
  const email = getVal('pymeEmail');
  const pass1 = document.getElementById('pymePass1')?.value || '';
  const pass2 = document.getElementById('pymePass2')?.value || '';
  const terminos = document.getElementById('chkTerminosPyme')?.checked || false;
  const fechaNacContacto = getVal('pymeContactoFechaNac');

  // Razón social
  if (razonSocial.length < 2) {
    setErr('pymeRazonSocialError', 'Ingresa el nombre o razón social de la empresa.');
  }

  // NIT
  if (!/^\d{7,10}-\d$/.test(nit)) {
    setErr('pymeNitError', 'Ingresa un NIT válido con dígito de verificación (ej: 900123456-7).');
  }

  // Contacto
  if (nombres.length < 2 || apellidos.length < 2) {
    setErr('pymeContactoError', 'Ingresa nombres y apellidos del contacto.');
  }

  // Documento
  if (!/^\d{6,10}$/.test(documento)) {
    setErr('pymeDocumentoError', 'El documento del encargado debe tener entre 6 y 10 dígitos.');
  }

  // Fecha de nacimiento del contacto — debe ser mayor de 18 años
  // (registro_pyme.php ya lo exige server-side; esto solo adelanta el aviso)
  if (!fechaNacContacto) {
    setErr('pymeContactoFechaNacError', 'Ingresa la fecha de nacimiento del contacto.');
  } else {
    const hoy = new Date();
    const nacimiento = new Date(fechaNacContacto + 'T00:00:00');
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const aunNoCumple =
      hoy.getMonth() < nacimiento.getMonth() ||
      (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() < nacimiento.getDate());
    if (aunNoCumple) edad--;
    if (isNaN(nacimiento.getTime()) || edad < 18) {
      setErr('pymeContactoFechaNacError', 'El encargado debe ser mayor de 18 años.');
    }
  }

  // Teléfono
  if (!/^3\d{9}$/.test(telefono)) {
    setErr('pymeTelefonoError', 'Celular colombiano válido: 10 dígitos, empieza en 3.');
  }

  // Ciudad
  if (!ciudad) {
    setErr('pymeCiudadError', 'Selecciona una ciudad.');
  }

  // Dirección
  if (direccion.length < 5) {
    setErr('pymeDireccionError', 'La dirección es muy corta.');
  }

  // Categoría
  if (!categoria || categoria === '') {
    setErr('pymeCategoriaError', 'Selecciona una categoría.');
  }

  // Email
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
    setErr('pymeEmailError', 'Ingresa un correo electrónico válido.');
  }

  // Contraseña
  if (pass1.length < 8) {
    setErr('pymePass1Error', 'Usa al menos 8 caracteres.');
  }
  if (pass1 !== pass2) {
    setErr('pymePass2Error', 'Las contraseñas no coinciden.');
  }

  // Términos
  if (!terminos) {
    setErr('pymeTerminosError', 'Debes aceptar los Términos y Condiciones para vendedores.');
  }

  return ok;
}

function registrarPymeConValidacion() {
  if (!validarRegistroPymeCompleto()) {
    if (typeof mostrarToast === "function") {
      mostrarToast("Revisa los campos marcados en rojo");
    }
    return;
  }

  if (typeof handleRegistroPyme === "function") {
    handleRegistroPyme();
  } else {
    console.error("handleRegistroPyme no está definido — revisa que auth.js se haya cargado.");
    if (typeof mostrarToast === "function") {
      mostrarToast("Error: La función de registro no está disponible.");
    }
  }
}

// ── Exports ──────────────────────────────────────────────────
window.registrarPymeConValidacion = registrarPymeConValidacion;