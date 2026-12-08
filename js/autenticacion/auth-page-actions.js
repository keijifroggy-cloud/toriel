(() => {
  const actions = {
    "login-submit": () => window.iniciarSesionConValidacion(),
    "admin-open": () => window.abrirModalAdmin(),
    "pyme-open": () => window.abrirModalPymeAcceso(),
    "modal-close": (element) => window.cerrarModal(element.dataset.modal),
    "admin-submit": () => window.iniciarSesionAdminConValidacion(),
    "pyme-submit": () => window.iniciarSesionPymeAccesoConValidacion(),
    "client-register": () => window.registrarConValidacion(),
    "pyme-register": () => window.registrarPymeConValidacion(),
    "password-reset": () => window.enviarNuevaPassword(),
    "password-recovery": () => window.enviarRecuperacion(),
    "documents-submit": () => window.enviarDocumentosEmpresa(),
    "documents-logout": () => window.cerrarSesionDocs(),
  };

  document.querySelectorAll("[data-action]").forEach((element) => {
    element.addEventListener("click", (event) => {
      const action = element.dataset.action;

      if (action === "password-toggle") {
        window.togglePass(element.dataset.target, element);
        return;
      }

      if (Object.prototype.hasOwnProperty.call(actions, action)) {
        if (actions[action](element) === false) event.preventDefault();
      }
    });
  });
})();
