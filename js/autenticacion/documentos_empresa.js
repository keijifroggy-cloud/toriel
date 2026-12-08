(() => {
  const endpoint = "../../php/autenticacion/subir_documentos.php";
  const tokenKey = "toriel_token";
  const sessionKey = "toriel_sesion";

  function mostrarMensaje(texto) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = texto;
    toast.classList.add("show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove("show"), 4000);
  }

  function mostrarError(texto) {
    const aviso = document.getElementById("docsAvisoRechazo");
    if (aviso) {
      aviso.textContent = texto;
      aviso.classList.add("visible");
    } else {
      mostrarMensaje(texto);
    }
  }

  async function solicitar(url, opciones = {}) {
    const token = window.obtenerToken
      ? window.obtenerToken()
      : localStorage.getItem(tokenKey);
    const headers = new Headers(opciones.headers || {});
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const respuesta = await fetch(url, {
      credentials: "include",
      ...opciones,
      headers,
    });
    const datos = await respuesta.json();
    if (!respuesta.ok || !datos.ok) {
      throw new Error(datos.error || datos.mensaje || "No se pudo completar la solicitud.");
    }
    return datos;
  }

  async function cargarEstado() {
    const subtitulo = document.getElementById("docsSubtitulo");
    const formulario = document.getElementById("docsFormulario");
    const estado = document.getElementById("docsMensajeEstado");
    const aviso = document.getElementById("docsAvisoRechazo");

    try {
      const datos = await solicitar(endpoint);
      if (subtitulo && datos.nombre) {
        subtitulo.textContent = `Estado de la solicitud de ${datos.nombre}`;
      }
      if (datos.estado === "DOCS_PENDIENTES") {
        if (formulario) formulario.classList.add("auth-docs-visible");
      } else {
        if (estado) {
          estado.textContent = datos.motivo || "Tus documentos están en revisión.";
          estado.classList.add("auth-docs-visible");
        }
      }
      if (datos.motivo && aviso) {
        aviso.textContent = datos.motivo;
        aviso.classList.add("visible");
      }
    } catch (error) {
      if (subtitulo) subtitulo.textContent = "No se pudo cargar el estado de tu solicitud.";
      mostrarError(error.message);
    }
  }

  async function enviarDocumentosEmpresa() {
    const rut = document.getElementById("docRut");
    const camara = document.getElementById("docCamara");
    const rutError = document.getElementById("docRutError");
    const camaraError = document.getElementById("docCamaraError");
    if (rutError) rutError.textContent = "";
    if (camaraError) camaraError.textContent = "";

    let valido = true;
    if (!rut.files[0]) {
      rutError.textContent = "Adjunta el archivo PDF del RUT.";
      valido = false;
    }
    if (!camara.files[0]) {
      camaraError.textContent = "Adjunta el certificado PDF de Cámara de Comercio.";
      valido = false;
    }
    [rut.files[0], camara.files[0]].forEach((archivo, indice) => {
      if (!archivo) return;
      const error = indice === 0 ? rutError : camaraError;
      if (archivo.size > 5 * 1024 * 1024) {
        error.textContent = "El archivo debe pesar máximo 5 MB.";
        valido = false;
      } else if (archivo.type !== "application/pdf" && !archivo.name.toLowerCase().endsWith(".pdf")) {
        error.textContent = "Solo se permiten archivos PDF.";
        valido = false;
      }
    });
    if (!valido) return;

    const boton = document.getElementById("btnEnviarDocs");
    if (boton) boton.disabled = true;
    try {
      const formulario = new FormData();
      formulario.append("rut_pdf", rut.files[0]);
      formulario.append("camara_pdf", camara.files[0]);
      const datos = await solicitar(endpoint, { method: "POST", body: formulario });
      mostrarMensaje(datos.mensaje || "Documentos enviados. Un administrador los revisará pronto.");
      const contenedor = document.getElementById("docsFormulario");
      if (contenedor) contenedor.classList.remove("auth-docs-visible");
      const estado = document.getElementById("docsMensajeEstado");
      if (estado) {
        estado.textContent = "Documentos enviados. Un administrador los revisará pronto.";
        estado.classList.add("auth-docs-visible");
      }
    } catch (error) {
      mostrarError(error.message);
    } finally {
      if (boton) boton.disabled = false;
    }
  }

  function cerrarSesionDocs() {
    localStorage.removeItem(sessionKey);
    localStorage.removeItem(tokenKey);
    return true;
  }

  window.enviarDocumentosEmpresa = enviarDocumentosEmpresa;
  window.cerrarSesionDocs = cerrarSesionDocs;
  document.addEventListener("DOMContentLoaded", cargarEstado);
})();
