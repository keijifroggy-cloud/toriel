/* ══════════ VALIDACIÓN según restricciones reales de la base de datos ══════════
   (TAB_USUARIOS + TAB_PERFILES). No reemplaza handleRegistro() de login.js,
   solo lo antecede: si algo no cumple, no se llega a llamar registrarUsuario(). */

function _limpiarErroresRegistro() {
  [
    "regNombresError",
    "regApellidosError",
    "regDocumentoError",
    "regFechaNacError",
    "regTelefonoError",
    "regCiudadError",
    "regDireccionError",
    "regEmailError",
    "regPass1Error",
    "regPass2Error",
    "regTerminosError",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = "";
  });
}

function validarRegistroCompleto() {
  _limpiarErroresRegistro();
  let ok = true;
  const setErr = (id, msg) => {
    const el = document.getElementById(id);
    if (el) el.textContent = msg;
    ok = false;
  };

  const nombres = document.getElementById("regNombres").value.trim();
  const apellidos = document.getElementById("regApellidos").value.trim();
  const tipoDoc = document.getElementById("regTipoDoc").value;
  const documento = document.getElementById("regDocumento").value.trim();
  const fechaNac = document.getElementById("regFechaNac").value;
  const telefono = document.getElementById("regTelefono").value.trim();
  const ciudad = document.getElementById("regCiudad").value;
  const direccion = document.getElementById("regDireccion").value.trim();
  const email = document.getElementById("regEmail").value.trim();
  const pass1 = document.getElementById("regPass1").value;
  const pass2 = document.getElementById("regPass2").value;
  const terminos = document.getElementById("chkTerminos").checked;

  // NOMBRES / APELLIDOS — TAB_PERFILES: LENGTH(TRIM(...)) >= 2, VARCHAR(80)
  if (nombres.length < 2)
    setErr("regNombresError", "Debe tener al menos 2 caracteres.");
  else if (nombres.length > 80)
    setErr("regNombresError", "Máximo 80 caracteres.");

  if (apellidos.length < 2)
    setErr("regApellidosError", "Debe tener al menos 2 caracteres.");
  else if (apellidos.length > 80)
    setErr("regApellidosError", "Máximo 80 caracteres.");

  // IND_TIPO_DOC — CHECK IN (1, 2)
  if (!["1", "2"].includes(tipoDoc))
    setErr("regDocumentoError", "Selecciona un tipo de documento válido.");

  // ID_USUARIO (documento) — TAB_USUARIOS: CHECK '^\d{6,10}(-\d)?$'
  if (!/^\d{6,10}(-\d)?$/.test(documento)) {
    setErr(
      "regDocumentoError",
      "El documento debe tener entre 6 y 10 dígitos (ej: 1010101010).",
    );
  }

  // FECHA_NACIMIENTO — CHECK edad >= 18 años
  if (!fechaNac) {
    setErr("regFechaNacError", "Ingresa tu fecha de nacimiento.");
  } else {
    const hoy = new Date();
    const nacimiento = new Date(fechaNac + "T00:00:00");
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const aunNoCumple =
      hoy.getMonth() < nacimiento.getMonth() ||
      (hoy.getMonth() === nacimiento.getMonth() &&
        hoy.getDate() < nacimiento.getDate());
    if (aunNoCumple) edad--;
    if (isNaN(nacimiento.getTime()) || edad < 18) {
      setErr(
        "regFechaNacError",
        "Debes ser mayor de 18 años para registrarte.",
      );
    }
  }

  // NUM_TELEF_CEL — CHECK '^3\d{9}$'
  if (!/^3\d{9}$/.test(telefono)) {
    setErr(
      "regTelefonoError",
      "Celular colombiano válido: 10 dígitos, empieza en 3 (ej: 3001234567).",
    );
  }

  // ID_CIUDAD — debe existir en TAB_CIUDADES
  if (!ciudad) {
    setErr("regCiudadError", "Selecciona una ciudad.");
  }

  // DIRECCION — NOT NULL, VARCHAR(150)
  if (!direccion) {
    setErr("regDireccionError", "Ingresa tu dirección.");
  } else if (direccion.length > 150) {
    setErr("regDireccionError", "Máximo 150 caracteres.");
  }

  // CORREO_USUARIO — CHECK regex email, VARCHAR(120)
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
    setErr("regEmailError", "Ingresa un correo electrónico válido.");
  } else if (email.length > 120) {
    setErr("regEmailError", "Máximo 120 caracteres.");
  }

  // CONTRASEÑA — la BD solo guarda el hash (sin formato propio); esto es
  // una recomendación de seguridad razonable, no una restricción de la BD.
  if (pass1.length < 8) {
    setErr("regPass1Error", "Usa al menos 8 caracteres.");
  }
  if (pass1 !== pass2) {
    setErr("regPass2Error", "Las contraseñas no coinciden.");
  }

  // IND_ACEPTO_TERMINOS — debe quedar en TRUE con fecha de aceptación
  if (!terminos) {
    setErr("regTerminosError", "Debes aceptar los Términos y Condiciones.");
  }

  return ok;
}

function registrarConValidacion() {
  if (!validarRegistroCompleto()) {
    if (typeof mostrarToast === "function")
      mostrarToast("Revisa los campos marcados en rojo");
    return;
  }
  if (typeof handleRegistro === "function") {
    handleRegistro();
  } else {
    console.error(
      "handleRegistro no está definido — revisa que js/login.js se haya cargado.",
    );
  }
}

// Limita visualmente el selector de fecha a "hace 18 años o más"
document.addEventListener("DOMContentLoaded", () => {
  const fechaInput = document.getElementById("regFechaNac");
  if (fechaInput) {
    const hoy = new Date();
    const maxFecha = new Date(
      hoy.getFullYear() - 18,
      hoy.getMonth(),
      hoy.getDate(),
    );
    fechaInput.max = maxFecha.toISOString().split("T")[0];
  }
});
