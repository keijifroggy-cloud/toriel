function _limpiarErroresLogin() {
  ["loginUsuarioError", "loginPassError", "loginError"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = "";
  });
}

function validarLoginCompleto() {
  _limpiarErroresLogin();
  let ok = true;
  const setErr = (id, msg) => {
    const el = document.getElementById(id);
    if (el) el.textContent = msg;
    ok = false;
  };

  const usuario = document.getElementById("loginUsuario").value.trim();
  const pass = document.getElementById("loginPass").value;

  if (!usuario) setErr("loginUsuarioError", "Ingresa tu correo o usuario.");
  if (pass.length < 8) {
    setErr("loginPassError", "La contraseña debe tener al menos 8 caracteres.");
  }
  return ok;
}

function iniciarSesionConValidacion() {
  if (!validarLoginCompleto()) {
    if (typeof mostrarToast === "function") {
      mostrarToast("Revisa los campos marcados en rojo");
    }
    return;
  }
  if (typeof handleLogin === "function") {
    handleLogin();
  } else {
    console.error(
      "handleLogin no está definido — revisa que js/login.js se haya cargado y exponga handleLogin().",
    );
  }
}

function abrirModalAdmin() {
  const modal = document.getElementById("modalAdmin");
  if (modal) modal.classList.add("visible");
}

function cerrarModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove("visible");
}

["modalAdmin", "modalPymeAcceso"].forEach((id) => {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.addEventListener("click", (event) => {
    if (event.target.id === id) cerrarModal(id);
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    cerrarModal("modalAdmin");
    cerrarModal("modalPymeAcceso");
  }
});

function _limpiarErroresAdmin() {
  ["adminEmailError", "adminPassError", "adminError"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = "";
  });
}

function validarAdminCompleto() {
  _limpiarErroresAdmin();
  let ok = true;
  const setErr = (id, msg) => {
    const el = document.getElementById(id);
    if (el) el.textContent = msg;
    ok = false;
  };
  const email = document.getElementById("adminEmail").value.trim();
  const pass = document.getElementById("adminPass").value;

  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
    setErr("adminEmailError", "Ingresa un correo corporativo válido.");
  }
  if (pass.length < 8) {
    setErr("adminPassError", "La contraseña debe tener al menos 8 caracteres.");
  }
  return ok;
}

function iniciarSesionAdminConValidacion() {
  if (!validarAdminCompleto()) return;
  if (typeof handleLoginAdmin === "function") {
    handleLoginAdmin();
  } else {
    console.error(
      "handleLoginAdmin no está definido — revisa que js/login.js/auth.js validen contra ADMINS_AUTORIZADOS y expongan handleLoginAdmin().",
    );
    document.getElementById("adminError").textContent =
      "No se pudo validar el acceso de administrador. Intenta más tarde.";
  }
}

function abrirModalPymeAcceso() {
  const modal = document.getElementById("modalPymeAcceso");
  if (modal) modal.classList.add("visible");
}

function _limpiarErroresPymeAcceso() {
  ["pymeAccesoEmailError", "pymeAccesoPassError", "pymeAccesoError"].forEach(
    (id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = "";
    },
  );
}

function validarPymeAccesoCompleto() {
  _limpiarErroresPymeAcceso();
  let ok = true;
  const setErr = (id, msg) => {
    const el = document.getElementById(id);
    if (el) el.textContent = msg;
    ok = false;
  };
  const email = document.getElementById("pymeAccesoEmail").value.trim();
  const pass = document.getElementById("pymeAccesoPass").value;

  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
    setErr("pymeAccesoEmailError", "Ingresa un correo válido.");
  }
  if (pass.length < 8) {
    setErr(
      "pymeAccesoPassError",
      "La contraseña debe tener al menos 8 caracteres.",
    );
  }
  return ok;
}

function iniciarSesionPymeAccesoConValidacion() {
  if (!validarPymeAccesoCompleto()) return;
  if (typeof handleLoginPyme === "function") {
    handleLoginPyme();
  } else {
    console.error(
      "handleLoginPyme no está definido — revisa que js/login.js exponga handleLoginPyme().",
    );
    document.getElementById("pymeAccesoError").textContent =
      "No se pudo validar el acceso de empresa. Intenta más tarde.";
  }
}
