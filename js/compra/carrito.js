/**
 * carrito.js — TORIEL
 * Complementa las funciones de carrito definidas en el <script> del index.html.
 * Añade: confirmación visual al eliminar, persistencia temporal en sessionStorage,
 * y compatibilidad con los botones "Quitar" generados dinámicamente.
 */

// ====== ESTADO GLOBAL ======
// Cargar el carrito guardado en el navegador al iniciar (o iniciar vacío)
let carrito = JSON.parse(localStorage.getItem("toriel_carrito") || "[]");

// Indica si hay un usuario con sesión activa
let usuarioLogueado = false;

// ====== BUSCADOR ======
// Configurar el campo de búsqueda para mostrar el dropdown (menú desplegable) de sugerencias
const inputBuscador = document.getElementById("inputBuscador");
const searchDropdown = document.getElementById("searchDropdown");

if (inputBuscador && searchDropdown) {
  // Mostrar el dropdown cuando el campo recibe el foco
  inputBuscador.addEventListener("focus", () =>
    searchDropdown.classList.add("visible"),
  );

  // Mantener el dropdown visible mientras el usuario escribe
  inputBuscador.addEventListener("input", () => {
    searchDropdown.classList.toggle("visible", inputBuscador.value.length >= 0);
  });

  // Ocultar el dropdown al hacer clic fuera del buscador
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".buscador-wrapper"))
      searchDropdown.classList.remove("visible");
  });
}

// ====== MODALES ======

/**
 * Abre el modal con el id dado (añade clase 'visible' y bloquea el scroll).
 * @param {string} id — Id del elemento modal en el HTML
 */
function abrirModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("visible");
  document.body.classList.add("modal-scroll-locked");
}

/**
 * Cierra el modal con el id dado (quita clase 'visible' y restaura el scroll).
 * @param {string} id — Id del elemento modal en el HTML
 */
function cerrarModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("visible");
  document.body.classList.remove("modal-scroll-locked");
}

/**
 * Cierra un modal y abre otro con una pequeña pausa de 150ms
 * para que la transición visual se vea suave.
 *
 * @param {string} cerrar — Id del modal a cerrar
 * @param {string} abrir  — Id del modal a abrir
 */
function cambiarModal(cerrar, abrir) {
  cerrarModal(cerrar);
  setTimeout(() => abrirModal(abrir), 150);
}

// Cerrar cualquier modal al hacer clic en el fondo oscuro (fuera del panel)
document.querySelectorAll(".modal-overlay").forEach((overlay) => {
  overlay.addEventListener("click", (e) => {
    // Si el clic fue directamente sobre el overlay (no sobre su contenido), cerrar
    if (e.target === overlay) cerrarModal(overlay.id);
  });
});

// ====== BOTONES DEL HEADER ======

// Botón "Entrar": abre el modal de login, o cierra la sesión si ya está logueado
const _btnEntrar = document.getElementById("btnEntrar");
if (_btnEntrar)
  _btnEntrar.addEventListener("click", (e) => {
    e.preventDefault(); // Evitar que el navegador siga el enlace
    if (usuarioLogueado) {
      simularLogout();
    } else {
      abrirModal("modalLogin");
    }
  });

// Botón del carrito: actualiza la vista y abre el modal del carrito
const _btnCarrito = document.getElementById("btnCarrito");
if (_btnCarrito)
  _btnCarrito.addEventListener("click", (e) => {
    e.preventDefault();
    actualizarVistaCarrito();
    abrirModal("modalCarrito");
  });

// ====== SISTEMA DE AUTENTICACIÓN TORIEL ======

// Objeto con los datos del usuario actualmente logueado
// (null cuando no hay sesión activa)
let sesionActual = null; // { nombre, email, proveedor, rol }

// ── Utilidades de validación de formularios ──────────────────────────────────

/**
 * Valida que un email tenga el formato correcto (algo@algo.algo).
 * @param {string} email — Email a validar
 * @returns {boolean} — true si es válido
 */
function esEmailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/**
 * Valida los requisitos de seguridad de una contraseña.
 * Debe tener mínimo 8 caracteres, una mayúscula, una minúscula y un número.
 * @param {string} pass — Contraseña a validar
 * @returns {string} — Mensaje de error, o cadena vacía si la contraseña es válida
 */
function validarContrasena(pass) {
  if (pass.length < 8) return "Debe tener al menos 8 caracteres.";
  if (!/[A-Z]/.test(pass)) return "Incluir al menos una mayúscula.";
  if (!/[a-z]/.test(pass)) return "Incluir al menos una minúscula.";
  if (!/\d/.test(pass)) return "Incluir al menos un número.";
  return ""; // Sin errores
}

/**
 * Valida que un nombre solo contenga letras, espacios y guion medio,
 * con al menos 2 caracteres.
 * @param {string} n — Nombre a validar
 * @returns {string} — Mensaje de error, o cadena vacía si es válido
 */
function validarNombre(n) {
  if (!n || n.trim().length < 2)
    return "El nombre debe tener al menos 2 caracteres.";
  if (/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s\-]/.test(n))
    return "Solo letras, espacios y guion medio.";
  return "";
}

/**
 * Muestra u oculta un mensaje de error bajo un campo del formulario.
 * @param {string} id  — Id del elemento donde mostrar el error
 * @param {string} msg — Texto del error (vacío para ocultarlo)
 */
function setError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.hidden = !msg;
}

/**
 * Limpia los mensajes de error de los ids indicados.
 * Acepta múltiples ids separados por comas (parámetros rest).
 */
function limpiarErrores(...ids) {
  ids.forEach((id) => setError(id, ""));
}

/**
 * Alterna la visibilidad de un campo de contraseña (oculto ↔ visible).
 * @param {string} id — Id del campo de contraseña
 */
function togglePass(id) {
  const el = document.getElementById(id);
  if (el) el.type = el.type === "password" ? "text" : "password";
}

// ── Toast de notificaciones ───────────────────────────────────────────────────

/**
 * Muestra un mensaje emergente (toast) flotante en la parte inferior.
 * Si el elemento del toast no existe en el HTML, lo crea dinámicamente.
 * @param {string} msg  — Texto a mostrar
 * @param {string} tipo — Tipo visual: 'success' (verde), 'error' (rojo),
 *                        'warning' (naranja) o 'info' (marrón, por defecto)
 */
function mostrarToast(msg, tipo = "info") {
  // Buscar el toast en el HTML, o crearlo si no existe
  let t = document.getElementById("torielToast");
  if (!t) {
    t = document.createElement("div");
    t.id = "torielToast";
    // Estilos en línea para que funcione sin depender del CSS externo
    t.className = "toriel-toast";
    document.body.appendChild(t);
  }

  t.textContent = msg;
  t.classList.remove("toriel-toast-success", "toriel-toast-error", "toriel-toast-warning");
  if (["success", "error", "warning"].includes(tipo)) t.classList.add(`toriel-toast-${tipo}`);
  requestAnimationFrame(() => t.classList.add("visible"));

  // Ocultar el toast después de ~3.2 segundos (animación de salida)
  clearTimeout(t._t);
  t._t = setTimeout(() => {
    t.classList.remove("visible");
  }, 3200);
}

// ── Actualizar el header según el estado de la sesión ────────────────────────

/**
 * Actualiza el botón "Entrar" del header para mostrar el nombre del usuario
 * logueado, o el texto "ENTRAR" si no hay sesión activa.
 * También cambia el ícono según el proveedor de login (Google, Apple, email).
 */
function actualizarHeaderUsuario() {
  const btnTxt = document.getElementById("btnEntrarTexto");
  const icono = document.getElementById("iconoUsuario");
  const btn = document.getElementById("btnEntrar");

  if (!sesionActual) {
    // Sin sesión: mostrar botón "ENTRAR"
    if (btnTxt) btnTxt.textContent = "ENTRAR";
    if (icono) icono.className = "fa-regular fa-user";
    if (btn)
      btn.onclick = (e) => {
        e.preventDefault();
        abrirModal("modalLogin");
      };
    usuarioLogueado = false;
    return;
  }

  // Con sesión: mostrar "Hola, [primer nombre]"
  const primerNombre = sesionActual.nombre.split(" ")[0];
  if (btnTxt) btnTxt.textContent = "Hola, " + primerNombre;

  // Ícono según el proveedor con que inició sesión
  if (icono)
    icono.className =
      sesionActual.proveedor === "google"
        ? "fa-brands fa-google"
        : sesionActual.proveedor === "apple"
          ? "fa-brands fa-apple"
          : "fa-solid fa-user-check";

  // Al hacer clic en el botón → abrir el modal de perfil
  if (btn)
    btn.onclick = (e) => {
      e.preventDefault();
      abrirModalPerfil();
    };
  usuarioLogueado = true;
}

// ── Iniciar sesión (función central) ─────────────────────────────────────────

/**
 * Guarda la sesión del usuario en memoria y en localStorage,
 * actualiza el header y cierra los modales de autenticación.
 *
 * @param {string} nombre    — Nombre del usuario
 * @param {string} email     — Email del usuario
 * @param {string} proveedor — Proveedor de login: 'email', 'google' o 'apple'
 */
function iniciarSesion(nombre, email, proveedor = "email") {
  // Guardar la sesión en la variable global y en localStorage
  sesionActual = { nombre, email, proveedor, rol: "cliente" };
  localStorage.setItem("toriel_sesion", JSON.stringify(sesionActual));

  actualizarHeaderUsuario();

  // Cerrar todos los modales de autenticación si alguno estaba abierto
  [
    "modalLogin",
    "modalRegistro",
    "modalOlvide",
    "modalGoogle",
    "modalApple",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el?.classList.contains("visible")) cerrarModal(id);
  });

  mostrarToast("¡Bienvenido, " + nombre.split(" ")[0] + "! 👋", "success");
}

// ── Cerrar sesión ─────────────────────────────────────────────────────────────

/**
 * Elimina la sesión activa, actualiza el header y cierra el modal de perfil.
 */
function cerrarSesion() {
  const nombre = sesionActual?.nombre || "";
  sesionActual = null;
  localStorage.removeItem("toriel_sesion");
  actualizarHeaderUsuario();
  cerrarModal("modalPerfil");
  mostrarToast("Hasta pronto, " + nombre.split(" ")[0] + " 👋", "info");
}

// Alias para el botón "ENTRAR" cuando el usuario ya está logueado
function simularLogout() {
  cerrarSesion();
}

// ── Modal de Perfil ───────────────────────────────────────────────────────────

/**
 * Rellena el modal de perfil con los datos de la sesión actual y lo abre.
 * Si no hay sesión activa, abre el modal de login en su lugar.
 */
function abrirModalPerfil() {
  if (!sesionActual) {
    abrirModal("modalLogin");
    return;
  }

  // Rellenar el modal con los datos del usuario
  document.getElementById("perfilNombre").textContent = sesionActual.nombre;
  document.getElementById("perfilEmail").textContent = sesionActual.email;

  // Mostrar la primera letra del nombre como avatar con color según el proveedor
  const avatar = document.getElementById("perfilAvatar");
  if (avatar) {
    avatar.textContent = sesionActual.nombre.charAt(0).toUpperCase();
    avatar.classList.remove("avatar-google", "avatar-apple", "avatar-email");
    const proveedorAvatar = ["google", "apple"].includes(sesionActual.proveedor)
      ? sesionActual.proveedor
      : "email";
    avatar.classList.add(`avatar-${proveedorAvatar}`);
  }

  // Badge de rol: admin o cliente
  const badge = document.getElementById("perfilBadge");
  if (badge) {
    badge.textContent =
      sesionActual.rol === "admin" ? "⚙️ Administrador" : "✓ Cliente";
    badge.className =
      "perfil-badge " +
      (sesionActual.rol === "admin" ? "badge-admin" : "badge-cliente");
  }

  // Mostrar el proveedor de login con su ícono correspondiente
  const prov = document.getElementById("perfilProveedor");
  if (prov) {
    const iconos = {
      google: '<i class="fa-brands fa-google"></i>',
      apple: '<i class="fa-brands fa-apple"></i>',
      email: '<i class="fa-solid fa-envelope"></i>',
    };
    prov.innerHTML =
      (iconos[sesionActual.proveedor] || "") +
      " Sesión iniciada con " +
      (sesionActual.proveedor === "google"
        ? "Google"
        : sesionActual.proveedor === "apple"
          ? "Apple"
          : "correo electrónico");
  }

  abrirModal("modalPerfil");
}

// ── Login con email ───────────────────────────────────────────────────────────

// Escuchar el envío del formulario de login
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault(); // Evitar que el formulario recargue la página
    limpiarErrores("loginEmailError", "loginPassError");

    const email = (document.getElementById("loginEmail")?.value || "").trim();
    const pass = document.getElementById("loginPassword")?.value || "";

    let ok = true;
    if (!esEmailValido(email)) {
      setError("loginEmailError", "Correo inválido (ej: correo@dominio.com).");
      ok = false;
    }
    if (pass.length < 8) {
      setError("loginPassError", "Mínimo 6 caracteres.");
      ok = false;
    }

    // Si todo está correcto, iniciar sesión usando la parte antes del @ como nombre
    if (ok) iniciarSesion(email.split("@")[0], email, "email");
  });
}

// ── Registro ──────────────────────────────────────────────────────────────────

// Escuchar el clic en el botón de registrarse
const btnReg = document.getElementById("btnRegistrarse");
if (btnReg) {
  btnReg.addEventListener("click", (e) => {
    e.preventDefault();
    limpiarErrores(
      "regNombreError",
      "regEmailError",
      "regPass1Error",
      "regPass2Error",
    );

    const nombre = (document.getElementById("regNombre")?.value || "").trim();
    const email = (document.getElementById("regEmail")?.value || "").trim();
    const pass1 = document.getElementById("passReg1")?.value || "";
    const pass2 = document.getElementById("passReg2")?.value || "";
    const chkT = document.getElementById("chkTerminos"); // Checkbox de términos
    const chkP = document.getElementById("chkPriv"); // Checkbox de privacidad

    let ok = true;

    // Validar cada campo
    const errN = validarNombre(nombre);
    if (errN) {
      setError("regNombreError", errN);
      ok = false;
    }

    if (!esEmailValido(email)) {
      setError("regEmailError", "Correo inválido (ej: correo@dominio.com).");
      ok = false;
    }

    const errP = validarContrasena(pass1);
    if (errP) {
      setError("regPass1Error", "⚠️ " + errP);
      ok = false;
    }

    if (pass1 !== pass2) {
      setError("regPass2Error", "⚠️ Las contraseñas no coinciden.");
      ok = false;
    }

    if (chkT && !chkT.checked) {
      setError("regPass2Error", "Acepta los Términos y Condiciones.");
      ok = false;
    }

    if (chkP && !chkP.checked) {
      setError("regPass2Error", "Acepta la Política de Privacidad.");
      ok = false;
    }

    if (ok) iniciarSesion(nombre, email, "email");
  });
}

// ── Barra de fortaleza de contraseña ─────────────────────────────────────────

// Actualizar la barra visual de fortaleza mientras el usuario escribe la contraseña
const passReg1El = document.getElementById("passReg1");
const passStrengthEl = document.getElementById("passStrength");
if (passReg1El && passStrengthEl) {
  passReg1El.addEventListener("input", () => {
    const p = passReg1El.value;
    let s = 0; // Puntaje de fortaleza (0-70)

    // Sumar puntos según los criterios cumplidos
    if (p.length >= 8) s += 20;
    if (p.length >= 12) s += 10;
    if (/[A-Z]/.test(p)) s += 20;
    if (/[a-z]/.test(p)) s += 20;

    passStrengthEl.dataset.strength = String(s);

    setError("regPass1Error", ""); // Limpiar el error mientras escribe
  });
}

// ── Botón de Google en el modal principal ─────────────────────────────────────
const btnGoogleMain = document.getElementById("btnGoogle");
if (btnGoogleMain) {
  btnGoogleMain.addEventListener("click", () => {
    cerrarModal("modalLogin");
    // Pequeña pausa para que la transición sea suave
    setTimeout(() => {
      abrirModal("modalGoogle");
    }, 180);
  });
}

// ── Botón de Apple en el modal principal ──────────────────────────────────────
const btnAppleMain = document.getElementById("btnApple");
if (btnAppleMain) {
  btnAppleMain.addEventListener("click", () => {
    cerrarModal("modalLogin");
    setTimeout(() => {
      abrirModal("modalApple");
    }, 180);
  });
}

// ── Login social (Google o Apple) ─────────────────────────────────────────────

/**
 * Procesa el formulario de login con Google o Apple.
 * En una versión real conectaría con Firebase SDK; aquí simula la carga.
 *
 * @param {string} proveedor — 'google' o 'apple'
 */
function procesarLoginSocial(proveedor) {
  limpiarErrores(proveedor + "EmailError", proveedor + "PassError");

  const emailEl = document.getElementById(proveedor + "Email");
  const passEl = document.getElementById(proveedor + "Pass");
  const email = (emailEl?.value || "").trim();
  const pass = passEl?.value || "";

  let ok = true;
  if (!esEmailValido(email)) {
    setError(proveedor + "EmailError", "Ingresa un correo válido.");
    ok = false;
  }
  if (pass.length < 8) {
    setError(proveedor + "PassError", "Ingresa tu contraseña.");
    ok = false;
  }
  if (!ok) return;

  // Simulación de carga del proveedor (en producción sería Firebase SDK)
  const btn = document.querySelector(
    ".btn-social-submit." +
      (proveedor === "google" ? "google-submit" : "apple-submit"),
  );
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Verificando…";
  }

  // Simular un tiempo de respuesta de 1.4 segundos
  setTimeout(() => {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML =
        proveedor === "google"
          ? `<i class="fa-brands fa-google social-next-icon"></i>Siguiente`
          : `<i class="fa-brands fa-apple social-next-icon"></i>Siguiente`;
    }

    // Derivar el nombre del email para la demo:
    // "ana.garcia@gmail.com" → "Ana Garcia"
    const nombre = email
      .split("@")[0]
      .replace(/[._]/g, " ") // Reemplazar puntos y guiones bajos con espacios
      .replace(/\b\w/g, (l) => l.toUpperCase()); // Capitalizar cada palabra

    iniciarSesion(nombre, email, proveedor);
  }, 1400);
}

// Restaurar la sesión guardada al cargar la página
const _sesionGuardada = JSON.parse(
  localStorage.getItem("toriel_sesion") || "null",
);
if (_sesionGuardada && !sesionActual) {
  sesionActual = _sesionGuardada; // Recuperar la sesión de la memoria del navegador
}
// Actualizar el header con el estado de sesión (logueado o no)
actualizarHeaderUsuario();

// ====== CARRITO ======

/**
 * Agrega un producto al carrito. Si ya existe el mismo producto con el mismo
 * color, solo aumenta la cantidad. Si no existe, lo agrega como nuevo ítem.
 * Luego guarda el carrito y actualiza la vista.
 *
 * [CORRECCIÓN] Se agregó el parámetro "datosProducto". Sin estos 4 campos
 * no hay forma de crear un pedido real en la base de datos: TAB_TELAS vive
 * bajo (ID_TELA, NIT_PYME), TAB_INVENTARIOS bajo (ID_ALMACEN, NIT_PYME,
 * ID_TELA, ID_COLOR_HEXA), y el checkout los necesita todos para insertar
 * en TAB_DETALLE_PEDIDO_TEMPORAL. Antes el carrito solo guardaba el nombre
 * visible del color (ej. "Rojo"), no el ID_COLOR_HEXA real de 6 caracteres
 * que exige la tabla.
 *
 * ⚠️ La página que pinta el catálogo (donde están los botones
 * "Agregar al carrito") debe pasar este 7.º argumento con los datos reales
 * de cada tela, por ejemplo:
 *   agregarAlCarrito(tela.nombre, tela.precio, 1, tela.imagen, "Rojo Malboro", tela.descripcion, {
 *     idTela: tela.id_tela, nitPyme: tela.nit_pyme,
 *     idAlmacen: tela.id_almacen, idColorHexa: tela.id_color_hexa
 *   });
 * Si no se pasa, el ítem queda sin esos datos y finalizarCompra() lo
 * rechazará con un mensaje claro antes de llegar al backend.
 *
 * @param {string} nombre      — Nombre del producto
 * @param {number} precio      — Precio unitario
 * @param {number} cantidad    — Cantidad a agregar (por defecto 1)
 * @param {string} imagen      — URL de la imagen del producto
 * @param {string} color       — Color o variante seleccionada (nombre visible)
 * @param {string} descripcion — Descripción del producto
 * @param {object} datosProducto — { idTela, nitPyme, idAlmacen, idColorHexa }
 */
function agregarAlCarrito(
  nombre,
  precio,
  cantidad = 1,
  imagen = "",
  color = "",
  descripcion = "",
  datosProducto = {},
) {
  const items = JSON.parse(localStorage.getItem("toriel_carrito") || "[]");

  // Buscar si el producto ya está en el carrito (mismo nombre Y mismo color)
  const existente = items.find((i) => i.nombre === nombre && i.color === color);

  if (existente) {
    // Si ya existe, solo aumentar la cantidad
    existente.cantidad += cantidad;
  } else {
    // Si no existe, agregar como nuevo ítem
    items.push({
      nombre,
      precio,
      cantidad,
      img: imagen,
      color,
      descripcion,
      idTela: datosProducto.idTela ?? null,
      nitPyme: datosProducto.nitPyme ?? null,
      idAlmacen: datosProducto.idAlmacen ?? null,
      idColorHexa: datosProducto.idColorHexa ?? null,
    });
  }

  // Guardar el carrito actualizado
  localStorage.setItem("toriel_carrito", JSON.stringify(items));
  carrito = items; // Sincronizar la variable global

  actualizarBadge();

  // Si la función de actualizar vista existe, llamarla
  if (typeof actualizarVistaCarrito === "function") actualizarVistaCarrito();
  if (typeof mostrarToast === "function")
    mostrarToast("✓ Producto agregado al carrito", "success");
}

/**
 * Actualiza el número que aparece sobre el ícono del carrito en el header.
 * Lee el carrito desde localStorage para que sea consistente entre páginas.
 */
function actualizarBadge() {
  const items = JSON.parse(localStorage.getItem("toriel_carrito") || "[]");
  const total = items.reduce((s, i) => s + i.cantidad, 0); // Sumar todas las cantidades

  const badge = document.getElementById("carritoBadge");
  if (badge) {
    badge.textContent = total;
    badge.hidden = total === 0;
  }

  const contador = document.getElementById("carritoContador");
  if (contador) contador.textContent = total;
}

/**
 * Renderiza la lista de productos dentro del modal del carrito.
 * Si el carrito está vacío, muestra un mensaje. Si hay productos,
 * muestra cada ítem con controles de cantidad y botón de eliminar.
 */
function actualizarVistaCarrito() {
  const container = document.getElementById("carritoItems");

  if (carrito.length === 0) {
    container.innerHTML = '<p class="carrito-vacio">Tu carrito está vacío.</p>';
    document.getElementById("carritoSubtotal").textContent = "$ 0";
    return;
  }

  // Generar el HTML de cada ítem del carrito
  container.innerHTML = carrito
    .map(
      (item) => `
        <div class="carrito-item">
            <div class="carrito-item-img">${item.img ? `<img src="${_escaparCarritoHtml(item.img)}" alt="${_escaparCarritoHtml(item.nombre)}">` : ""}</div>
            <div class="carrito-item-info">
                <span class="carrito-item-nombre">${_escaparCarritoHtml(item.nombre)}</span>
                <span class="carrito-item-precio">$ ${Number(item.precio).toLocaleString("es-CO")}</span>
                <!-- Controles para aumentar o disminuir la cantidad -->
                <div class="cantidad-ctrl">
                    <button type="button" data-linea-accion="cantidad" data-nombre="${_escaparCarritoHtml(item.nombre)}" data-delta="-1" aria-label="Reducir cantidad">−</button>
                    <span>${Number(item.cantidad)}</span>
                    <button type="button" data-linea-accion="cantidad" data-nombre="${_escaparCarritoHtml(item.nombre)}" data-delta="1" aria-label="Aumentar cantidad">+</button>
                </div>
            </div>
            <!-- Botón para eliminar el ítem del carrito -->
            <button type="button" class="carrito-item-del" data-linea-accion="eliminar" data-nombre="${_escaparCarritoHtml(item.nombre)}" aria-label="Eliminar producto">
                <i class="fa-regular fa-trash-can"></i>
            </button>
        </div>
    `,
    )
    .join("");
  container.querySelectorAll("img").forEach((imagen) => {
    imagen.addEventListener("error", () => imagen.remove(), { once: true });
  });

  // Calcular y mostrar el subtotal (suma de precio × cantidad de cada ítem)
  const sub = carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);
  document.getElementById("carritoSubtotal").textContent =
    "$ " + sub.toLocaleString("es-CO");
}

/**
 * Cambia la cantidad de un producto en el carrito.
 * Si la cantidad llega a 0 o menos, el producto se elimina automáticamente.
 *
 * @param {string} nombre — Nombre del producto a modificar
 * @param {number} delta  — +1 para aumentar, -1 para disminuir
 */
function cambiarCantidad(nombre, delta) {
  const item = carrito.find((i) => i.nombre === nombre);
  if (item) {
    item.cantidad += delta;
    // Si la cantidad llega a 0 o menos, eliminar el ítem
    if (item.cantidad <= 0)
      carrito = carrito.filter((i) => i.nombre !== nombre);
  }
  actualizarBadge();
  actualizarVistaCarrito();
}

/**
 * Elimina un producto del carrito por su nombre.
 * @param {string} nombre — Nombre del producto a eliminar
 */
function eliminarItem(nombre) {
  carrito = carrito.filter((i) => i.nombre !== nombre);
  actualizarBadge();
  actualizarVistaCarrito();
}

/** Vacía completamente el carrito. */
function resetCarrito() {
  carrito = [];
  actualizarBadge();
  actualizarVistaCarrito();
}

// ====== CHECKOUT (Proceso de compra) ======

/**
 * Inicia el proceso de checkout. Si el usuario no está logueado,
 * lo redirige a la página de login. Si está logueado, pre-rellena
 * los campos de envío con sus datos guardados y abre el modal.
 *
 * (Llamada desde el botón "Proceder al pago" en carrito.html)
 */
function irACheckout() {
  // Leer la sesión desde localStorage (fuente única de verdad)
  const sesionGuardada = JSON.parse(
    localStorage.getItem("toriel_sesion") || "null",
  );

  if (!sesionGuardada) {
    // Sin sesión: ir al login
    window.location.href = "../../html/autenticacion/login.html";
    return;
  }

  // Sincronizar la variable global con la sesión guardada
  sesionActual = sesionGuardada;

  // Pre-rellenar los campos del formulario de envío con los datos del usuario
  const inputNombre = document.getElementById("envioNombre");
  const inputDireccion = document.getElementById("envioDireccion");
  const inputTelefono = document.getElementById("envioTelefono");

  if (inputNombre && sesionActual.nombre)
    inputNombre.value = sesionActual.nombre;
  if (inputDireccion && sesionActual.direccion)
    inputDireccion.value = sesionActual.direccion;
  if (inputTelefono && sesionActual.telefono)
    inputTelefono.value = sesionActual.telefono;

  actualizarResumen();
  abrirModal("modalCheckout");
}

/**
 * Versión alternativa del checkout (llamada desde el modal del carrito).
 * Verifica la sesión y abre el modal de checkout.
 */
function abrirCheckout() {
  if (!sesionActual) {
    // Sin sesión: mostrar modal de "login requerido"
    cerrarModal("modalCarrito");
    setTimeout(() => abrirModal("modalLoginRequerido"), 180);
    return;
  }

  // Pre-rellenar el nombre en el formulario de envío
  const inputNombre = document.querySelector(
    '#modalCheckout input[placeholder="Tu nombre"]',
  );
  if (inputNombre && sesionActual.nombre)
    inputNombre.value = sesionActual.nombre;

  cerrarModal("modalCarrito");
  actualizarResumen();
  setTimeout(() => abrirModal("modalCheckout"), 150);
}

/**
 * Calcula los totales del carrito (subtotal, IVA, envío y total)
 * y los muestra en todos los elementos del resumen del checkout.
 * Hay dos versiones de cada elemento (resumenItems y resumenItems2)
 * para el paso de envío y el paso de pago respectivamente.
 */
function actualizarResumen() {
  const sub = carrito.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const iva = Math.round(sub * 0.19); 
  const total = sub + iva;

  // HTML con la lista de productos del carrito para el resumen
const itemsHtml = carrito.map((i) => {
// Corregir la ruta de la imagen igual que se hizo en renderCarritoPagina
const rawImg = i.img || i.imagen || '';
const imgSrc = rawImg && !rawImg.startsWith('http') && !rawImg.startsWith('data:') && !rawImg.startsWith('../')
? '../../' + rawImg
: rawImg;
return `
    <div class="resumen-item">
        <div class="resumen-item-img">
          ${imgSrc ? `<img src="${_escaparCarritoHtml(imgSrc)}" alt="${_escaparCarritoHtml(i.nombre)}">` : ""}
        </div>
        <div><strong>${_escaparCarritoHtml(i.nombre)}</strong><br>Cant: ${Number(i.cantidad)}</div>
        <span>$ ${(Number(i.precio) * Number(i.cantidad)).toLocaleString("es-CO")}</span>
    </div>`;
}).join("");

  // Actualizar todos los contenedores de resumen (hay dos: para checkout y pago)
  ["resumenItems", "resumenItems2"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = itemsHtml;
  });
  ["resSubtotal", "resSubtotal2"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = "$ " + sub.toLocaleString("es-CO");
  });
  ["resIva", "resIva2"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = "$ " + iva.toLocaleString("es-CO");
  });
  ["resTotal", "resTotal2"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = "$ " + total.toLocaleString("es-CO");
  });

  // Actualizar también el botón de pagar con el total
  const btnPagar = document.getElementById("btnPagarTotal");
  if (btnPagar) btnPagar.textContent = "$ " + total.toLocaleString("es-CO");
}

// Lista en memoria de pedidos realizados (para el panel admin)
let registroPedidos = [];

/**
 * Finaliza la compra: valida el método de pago y los datos de la tarjeta
 * (si corresponde), genera un número de pedido, guarda el pedido en
 * localStorage y muestra el modal de confirmación de compra.
 */
async function finalizarCompra() {
  const items = JSON.parse(localStorage.getItem("toriel_carrito") || "[]");
  if (items.length === 0) {
    mostrarToast("El carrito está vacío.", "warning");
    return;
  }

  // [CORRECCIÓN] Validar que cada ítem tenga los datos que la base de datos
  // exige (idTela, nitPyme, idAlmacen, idColorHexa). Si el catálogo todavía
  // no fue actualizado para pasarlos a agregarAlCarrito(), es mejor avisar
  // aquí con un mensaje claro que dejar que el backend truene con un 500.
  const itemsIncompletos = items.filter(
    (i) => !i.idTela || !i.nitPyme || !i.idAlmacen || !i.idColorHexa,
  );
  if (itemsIncompletos.length > 0) {
    mostrarToast(
      "Algunos productos del carrito no tienen datos completos. Vuelve a agregarlos desde el catálogo.",
      "error",
    );
    console.error(
      "[TORIEL Wompi] Ítems sin idTela/nitPyme/idAlmacen/idColorHexa:",
      itemsIncompletos,
    );
    return;
  }

  // [CORRECCIÓN] Un pedido (TAB_PEDIDOS_TEMPORALES) pertenece a UNA sola
  // NIT_PYME en este modelo de datos. Si el carrito mezcla productos de
  // varias empresas, hay que avisarle al cliente en vez de intentar crear
  // un pedido inválido.
  const pymesEnCarrito = [...new Set(items.map((i) => i.nitPyme))];
  if (pymesEnCarrito.length > 1) {
    mostrarToast(
      "Tu carrito tiene productos de varias tiendas. Por ahora solo se puede pagar una tienda a la vez.",
      "warning",
    );
    return;
  }

  // Leer datos de envío guardados en el paso anterior (validarEnvioYContinuar)
  const envio = sesionActual?.direccionEnvio;
  if (!envio) {
    mostrarToast("Primero completa tus datos de envío.", "warning");
    return;
  }

  mostrarToast("Creando tu pedido...", "info");

  try {
    // El servidor crea el pedido pendiente y prepara el checkout seguro de ePayco.
    // authFetch (js/auth.js) agrega el token Bearer; sin él el servidor responde 401.
    // No se manda precio ni NIT: el servidor los lee de TAB_TELAS, nunca del navegador.
    const llamar = typeof authFetch === "function" ? authFetch : fetch;
    const res = await llamar("../../php/compra/endpoint_procesar_pedido.php", {
      method: "POST",
      body: JSON.stringify({
        items: items.map((i) => ({
          idAlmacen: i.idAlmacen,
          idTela: i.idTela,
          idColorHexa: i.idColorHexa,
          cantidad: i.cantidad,
        })),
        // Corresponde 1 a 1 con TAB_DIRECCIONES_ENVIO
        envio: {
          nombreDestinatario: envio.nombreDestinatario,
          direccion: envio.direccion,
          ciudadId: envio.ciudadId,
          telefono: envio.telefono,
        },
      }),
    });

    // El backend puede devolver HTML de error (PHP Fatal Error, etc.) en vez de JSON.
    const textoRespuesta = await res.text();
    let data;
    try {
      data = JSON.parse(textoRespuesta);
    } catch (e) {
      console.error("[TORIEL] Respuesta no-JSON (HTTP " + res.status + "):", textoRespuesta);
      mostrarToast("Error del servidor (" + res.status + "). Avísale al equipo técnico.", "error");
      return;
    }

    if (res.status === 401 || res.status === 403) {
      mostrarToast("Inicia sesión con una cuenta de cliente para pagar.", "warning");
      return;
    }
    if (!res.ok || !data.ok || !data.id_pedido) {
      mostrarToast(data.mensaje || "No se pudo crear el pedido.", "error");
      return;
    }

    localStorage.setItem("toriel_referencia", data.id_pedido);
    // Se guarda QUÉ se mandó a pagar: pasarela.html quita del carrito solo esos
    // ítems cuando el pago se aprueba (no lo que se haya agregado mientras tanto).
    localStorage.setItem(
      "toriel_pedido_pendiente",
      JSON.stringify({ items, referencia: data.id_pedido, fecha: Date.now() }),
    );
    window.location.href = "pasarela.html?ref=" + encodeURIComponent(data.id_pedido);
  } catch (err) {
    mostrarToast("Error de red. Intenta de nuevo.", "error");
    console.error(err);
  }
}

// ====== COMPROBANTE DE PAGO (retorno desde Wompi) ======

// Etiquetas legibles para los métodos de pago que devuelve la API de Wompi
const WOMPI_METODOS_LABEL = {
  CARD: "Tarjeta",
  NEQUI: "Nequi",
  PSE: "PSE",
  BANCOLOMBIA_TRANSFER: "Transferencia Bancolombia",
  BANCOLOMBIA_COLLECT: "Corresponsal Bancolombia",
  DAVIPLATA: "Daviplata",
  BANCOLOMBIA_BNPL: "Bancolombia a plazos",
};

// Etiquetas legibles para los estados de transacción de Wompi
const WOMPI_ESTADOS_LABEL = {
  DECLINED: "rechazado",
  VOIDED: "anulado",
  ERROR: "con error",
  PENDING: "pendiente",
};

/**
 * Se ejecuta al cargar carrito.html. Si confirmacion.php dejó un
 * comprobante en localStorage (porque el cliente acaba de volver de
 * pagar en Wompi), lo procesa:
 *  - Si el pago fue APROBADO: quita del carrito solo los productos que
 *    se acaban de pagar (según el snapshot guardado en finalizarCompra)
 *    y muestra el modal de "Gracias por tu compra" con los datos reales
 *    de la transacción.
 *  - Si no fue aprobado: no toca el carrito y avisa con un toast.
 */
function procesarComprobantePendiente() {
  const raw = localStorage.getItem("toriel_comprobante");
  if (!raw) return; // No venimos de un retorno de pago, no hay nada que hacer

  localStorage.removeItem("toriel_comprobante");

  let comprobante;
  try {
    comprobante = JSON.parse(raw);
  } catch (e) {
    console.error("Comprobante inválido:", e);
    return;
  }

  const pendienteRaw = localStorage.getItem("toriel_pedido_pendiente");
  const pendiente = pendienteRaw ? JSON.parse(pendienteRaw) : null;

  if (!comprobante.ok) {
    mostrarToast(
      "No pudimos confirmar tu pago: " + (comprobante.error || "intenta de nuevo."),
      "error",
    );
    return;
  }

  if (comprobante.estado === "APPROVED") {
    // Quitar del carrito SOLO lo que se acaba de pagar, conservando
    // cualquier otro producto que el cliente tenga en el carrito.
    if (pendiente?.items?.length) {
      let actual = JSON.parse(localStorage.getItem("toriel_carrito") || "[]");
      pendiente.items.forEach((comprado) => {
        const idx = actual.findIndex(
          (i) => i.nombre === comprado.nombre && i.color === comprado.color,
        );
        if (idx >= 0) {
          actual[idx].cantidad -= comprado.cantidad;
          if (actual[idx].cantidad <= 0) actual.splice(idx, 1);
        }
      });
      localStorage.setItem("toriel_carrito", JSON.stringify(actual));
      carrito = actual;
    }
    localStorage.removeItem("toriel_pedido_pendiente");

    mostrarComprobante(comprobante, pendiente);
  } else if (comprobante.estado === "PENDING") {
    // Sigue procesándose (ej. PSE): no tocar el carrito ni el snapshot
    // todavía, por si el cliente vuelve a verificar más tarde.
    mostrarToast(
      "Tu pago sigue en proceso. Te avisaremos cuando se confirme.",
      "info",
    );
  } else {
    // DECLINED, VOIDED, ERROR u otro estado no exitoso
    localStorage.removeItem("toriel_pedido_pendiente");
    const legible = WOMPI_ESTADOS_LABEL[comprobante.estado] || comprobante.estado.toLowerCase();
    mostrarToast(
      "El pago quedó " + legible + ". Tus productos siguen en el carrito.",
      "warning",
    );
  }

  actualizarBadge();
  if (typeof renderCarritoPagina === "function") renderCarritoPagina();
  actualizarResumen();
}

/**
 * Rellena y abre el modal "Gracias por tu compra" (modalGracias) con los
 * datos reales devueltos por la API de Wompi y los productos pagados.
 * @param {object} comprobante — Resultado de GET /v1/transactions/{id}, ya normalizado
 * @param {object|null} pendiente — Snapshot { items, referencia } guardado antes de pagar
 */
function mostrarComprobante(comprobante, pendiente) {
  const numPedido = document.getElementById("graciasNumPedido");
  if (numPedido)
    numPedido.textContent = "#" + (pendiente?.referencia || comprobante.referencia || comprobante.id);

  const metodoEl = document.getElementById("graciasMetodo");
  if (metodoEl)
    metodoEl.textContent = WOMPI_METODOS_LABEL[comprobante.metodoPago] || comprobante.metodoPago || "Wompi";

  const clienteEl = document.getElementById("graciasCliente");
  if (clienteEl && sesionActual) clienteEl.textContent = sesionActual.nombre;

  const itemsEl = document.getElementById("graciasItems");
  if (itemsEl && pendiente?.items?.length) {
    itemsEl.innerHTML = pendiente.items
      .map((i) => {
        const rawImg = i.img || i.imagen || "";
        const imgSrc =
          rawImg && !rawImg.startsWith("http") && !rawImg.startsWith("data:") && !rawImg.startsWith("../")
            ? "../../" + rawImg
            : rawImg;
        return `
        <div class="resumen-item">
            <div class="resumen-item-img">
              ${imgSrc ? `<img src="${_escaparCarritoHtml(imgSrc)}" alt="${_escaparCarritoHtml(i.nombre)}">` : ""}
            </div>
            <div><strong>${_escaparCarritoHtml(i.nombre)}</strong><br>Cant: ${Number(i.cantidad)}</div>
            <span>$ ${(Number(i.precio) * Number(i.cantidad)).toLocaleString("es-CO")}</span>
        </div>`;
      })
      .join("");
  }

  const totalEl = document.getElementById("graciasTotal");
  if (totalEl) {
    // montoCentavos viene de Wompi (fuente de verdad de lo realmente cobrado)
    const totalPagado = Math.round((comprobante.montoCentavos || 0) / 100);
    totalEl.textContent = "$ " + totalPagado.toLocaleString("es-CO");
  }

  abrirModal("modalGracias");
}

// ====== MÉTODO DE PAGO ======

/**
 * Marca el método de pago seleccionado como activo y muestra
 * el formulario de tarjeta solo si se eligió ese método.
 *
 * @param {string} metodo — 'tarjeta', 'paypal' o 'transferencia'
 */
function seleccionarMetodo(metodo) {
  // Desactivar todos los métodos
  ["Tarjeta", "Paypal", "Transferencia"].forEach((m) => {
    document.getElementById("metodo" + m).classList.remove("activo");
  });

  // Activar el método seleccionado (el mapa convierte el valor a la forma del id en HTML)
  const mapa = {
    tarjeta: "Tarjeta",
    paypal: "Paypal",
    transferencia: "Transferencia",
    wompi: "Wompi",
  };
  const idMetodo = "metodo" + mapa[metodo];
  if (document.getElementById(idMetodo)) {
    document.getElementById(idMetodo).classList.add("activo");
  }

  // Mostrar u ocultar el formulario de tarjeta según el método elegido
  const detalleTarjeta = document.getElementById("detalleTarjeta");
  if (detalleTarjeta) {
    detalleTarjeta.hidden = metodo !== "tarjeta";
  }
  const detallePaypal = document.getElementById("detallePaypal");
  if (detallePaypal) {
    detallePaypal.hidden = metodo !== "paypal";
  }
  const detalleTransferencia = document.getElementById("detalleTransferencia");
  if (detalleTransferencia) {
    detalleTransferencia.hidden = metodo !== "transferencia";
  }
}

// ============================================================
// SISTEMA DE ADMINISTRADOR — TORIEL
// ============================================================

// Lista de administradores autorizados (hardcoded para desarrollo)
// IMPORTANTE: En producción esto debe verificarse contra una base de datos
// usando contraseñas con hash seguro (bcrypt, etc.), nunca en texto plano.
const ADMINS_AUTORIZADOS = [
  {
    email: "admin@toriel.com",
    pass: "Admin@2026",
    nombre: "Administrador TORIEL",
  },
  {
    email: "gerente@toriel.com",
    pass: "Gerente@2026",
    nombre: "Gerente General",
  },
];

// ── Formulario de login de admin ──────────────────────────────────────────────
const adminLoginForm = document.getElementById("adminLoginForm");
if (adminLoginForm) {
  adminLoginForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const email = (document.getElementById("adminEmail")?.value || "")
      .trim()
      .toLowerCase();
    const pass = document.getElementById("adminPass")?.value || "";

    // Limpiar errores anteriores
    ["adminEmailError", "adminPassError"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = "";
        el.hidden = true;
      }
    });

    // Validación básica de formato
    let ok = true;
    if (!esEmailValido(email)) {
      mostrarErrorAdmin(
        "adminEmailError",
        "Ingresa un correo institucional válido.",
      );
      ok = false;
    }
    if (pass.length < 8) {
      mostrarErrorAdmin(
        "adminPassError",
        "Ingresa tu contraseña de administrador.",
      );
      ok = false;
    }
    if (!ok) return;

    // Verificar si el email y contraseña coinciden con algún admin autorizado
    const adminEncontrado = ADMINS_AUTORIZADOS.find(
      (a) => a.email === email && a.pass === pass,
    );

    if (!adminEncontrado) {
      mostrarErrorAdmin(
        "adminPassError",
        "⚠️ Credenciales incorrectas. Verifica tu correo y contraseña.",
      );
      document.getElementById("adminPass").value = ""; // Limpiar contraseña por seguridad
      return;
    }

    // Credenciales correctas: iniciar sesión como admin
    sesionActual = {
      nombre: adminEncontrado.nombre,
      email: adminEncontrado.email,
      proveedor: "email",
      rol: "admin",
    };
    actualizarHeaderUsuario();
    usuarioLogueado = true;

    // Actualizar la info del admin en la barra del panel
    const avatarSm = document.getElementById("adminAvatarSm");
    if (avatarSm) avatarSm.textContent = adminEncontrado.nombre.charAt(0);
    const nombreSm = document.getElementById("adminNombreSm");
    if (nombreSm) nombreSm.textContent = adminEncontrado.nombre.split(" ")[0];

    // Cerrar el modal de login y abrir el panel de administración
    cerrarModal("modalAdminLogin");
    setTimeout(() => {
      refrescarPanelAdmin();
      abrirModal("panelAdmin");
      mostrarToast(
        "Panel Admin abierto. Bienvenido, " +
          adminEncontrado.nombre.split(" ")[0] +
          " ⚙️",
        "success",
      );
    }, 200);
  });
}

/**
 * Muestra un mensaje de error bajo un campo del formulario de admin.
 * @param {string} id  — Id del elemento donde mostrar el error
 * @param {string} msg — Texto del error
 */
function mostrarErrorAdmin(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
}

/**
 * Cierra la sesión del administrador: cierra el panel y llama a cerrarSesion().
 */
function cerrarSesionAdmin() {
  cerrarModal("panelAdmin");
  cerrarSesion();
  mostrarToast("Sesión de administrador cerrada.", "info");
}

// ── Navegación entre secciones del panel admin ────────────────────────────────

/**
 * Muestra la sección indicada del panel de administración.
 * @param {string}      nombre — Nombre de la sección ('dashboard', 'productos', etc.)
 * @param {HTMLElement} btn    — Botón de navegación que activó este cambio
 */
function cambiarSeccionAdmin(nombre, btn) {
  // Ocultar todas las secciones del panel
  document
    .querySelectorAll(".admin-seccion")
    .forEach((s) => s.classList.remove("active"));

  // Desactivar todos los botones de navegación
  document
    .querySelectorAll(".admin-nav-item")
    .forEach((b) => b.classList.remove("active"));

  // Mostrar la sección elegida (su id en HTML es, ej: "admin-productos")
  const sec = document.getElementById("admin-" + nombre);
  if (sec) sec.classList.add("active");

  // Marcar el botón pulsado como activo
  if (btn) btn.classList.add("active");
}

// ── Refrescar todos los datos del panel admin ─────────────────────────────────

/**
 * Actualiza todas las tablas y el dashboard del panel con los datos actuales.
 * Se llama al abrir el panel y después de cada cambio.
 */
function refrescarPanelAdmin() {
  renderTablaProductos();
  renderTablaPedidos();
  renderTablaInventario();

  // Actualizar el contador de pedidos en la tarjeta del dashboard
  const cardPedidos = document.getElementById("cardTotalPedidos");
  if (cardPedidos) cardPedidos.textContent = registroPedidos.length;

  // Actualizar la tabla de "últimos pedidos" en el dashboard
  const tablaUlt = document.getElementById("tablaUltimosPedidos");
  if (tablaUlt) {
    if (registroPedidos.length === 0) {
      tablaUlt.innerHTML =
        '<tr><td colspan="5" class="tabla-vacia">Aún no hay pedidos registrados.</td></tr>';
    } else {
      // Mostrar solo los 5 más recientes
      tablaUlt.innerHTML = registroPedidos
        .slice(0, 5)
        .map(
          (p) => `
                <tr>
                    <td><code>${p.num}</code></td>
                    <td>${p.cliente}</td>
                    <td>${p.items.map((i) => i.nombre.split(" ")[0]).join(", ")}</td>
                    <td>$ ${p.total.toLocaleString("es-CO")}</td>
                    <td><span class="estado-badge estado-${p.estado.toLowerCase().replace(" ", "-")}">${p.estado}</span></td>
                </tr>`,
        )
        .join("");
    }
  }
}

// ── Tabla de productos (panel admin en memoria) ───────────────────────────────

/**
 * Renderiza la tabla de productos en el panel admin usando
 * el objeto global PRODUCTOS definido en index.html.
 */
function renderTablaProductos() {
  const tbody = document.getElementById("tablaProductos");
  if (!tbody) return;

  const prods = Object.values(PRODUCTOS); // Convertir objeto a array
  tbody.innerHTML = prods
    .map(
      (p, i) => `
        <tr>
            <td><strong>${p.nombre}</strong></td>
            <td>$ ${p.precio.toLocaleString("es-CO")}</td>
            <!-- Buscar la disponibilidad en el array de specs del producto -->
            <td>${p.specs.find((s) => s.label === "Disponibilidad")?.valor || "—"}</td>
            <td><span class="cat-badge">Textiles</span></td>
            <td>
                <!-- Estos botones son placeholders: la funcionalidad real requiere backend -->
                <button class="btn-tabla-accion editar" data-admin-accion="producto-editar">
                    <i class="fa-solid fa-pen"></i>
                </button>
                <button class="btn-tabla-accion eliminar" data-admin-accion="producto-eliminar">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        </tr>`,
    )
    .join("");
}

// ── Tabla de pedidos (panel admin en memoria) ─────────────────────────────────

/**
 * Renderiza la tabla de pedidos en el panel admin con los pedidos
 * en memoria (registroPedidos) e incluye selector de estado.
 */
function renderTablaPedidos() {
  const tbody = document.getElementById("tablaPedidos");
  if (!tbody) return;

  if (registroPedidos.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="6" class="tabla-vacia">No hay pedidos aún.</td></tr>';
    return;
  }

  tbody.innerHTML = registroPedidos
    .map(
      (p) => `
        <tr>
            <td><code>${_escaparCarritoHtml(p.num)}</code><br><small class="tabla-meta">${_escaparCarritoHtml(p.fecha)}</small></td>
            <td>${_escaparCarritoHtml(p.cliente)}<br><small class="tabla-meta">${_escaparCarritoHtml(p.email)}</small></td>
            <td>${p.items.length} ítem(s)</td>
            <td>$ ${p.total.toLocaleString("es-CO")}</td>
            <td><span class="estado-badge estado-procesando">${_escaparCarritoHtml(p.estado)}</span></td>
            <td>
                <!-- Selector para cambiar el estado del pedido -->
                <select class="select-estado" data-pedido-num="${_escaparCarritoHtml(p.num)}">
                    <option value="Procesando"  ${p.estado === "Procesando" ? "selected" : ""}>Procesando</option>
                    <option value="Enviado"     ${p.estado === "Enviado" ? "selected" : ""}>Enviado</option>
                    <option value="Entregado"   ${p.estado === "Entregado" ? "selected" : ""}>Entregado</option>
                    <option value="Cancelado"   ${p.estado === "Cancelado" ? "selected" : ""}>Cancelado</option>
                </select>
            </td>
        </tr>`,
    )
    .join("");
}

/**
 * Cambia el estado de un pedido en la lista en memoria y refresca el panel.
 * @param {string} num         — Número de pedido
 * @param {string} nuevoEstado — Nuevo estado a asignar
 */
function cambiarEstadoPedido(num, nuevoEstado) {
  const pedido = registroPedidos.find((p) => p.num === num);
  if (pedido) {
    pedido.estado = nuevoEstado;
    refrescarPanelAdmin(); // Actualizar el panel visualmente
  }
  mostrarToast("Estado actualizado: " + nuevoEstado, "success");
}

// ── Tabla de inventario (panel admin en memoria) ──────────────────────────────

/**
 * Renderiza la tabla de inventario en el panel admin usando PRODUCTOS.
 * Indica visualmente el nivel de stock de cada producto.
 */
function renderTablaInventario() {
  const tbody = document.getElementById("tablaInventario");
  if (!tbody) return;

  const prods = Object.values(PRODUCTOS);
  tbody.innerHTML = prods
    .map((p) => {
      // Buscar el stock en las specs del producto
      const stockSpec = p.specs.find((s) => s.label === "Disponibilidad");
      const stockNum = stockSpec ? parseInt(stockSpec.valor) : 0;

      // Determinar el nivel y etiqueta de stock
      const estado = stockNum > 20 ? "ok" : stockNum > 5 ? "bajo" : "critico";
      const label =
        stockNum > 20 ? "✓ Normal" : stockNum > 5 ? "⚠️ Bajo" : "🔴 Crítico";

      return `<tr>
            <td><strong>${p.nombre}</strong></td>
            <td>${stockSpec?.valor || "—"}</td>
            <td><span class="estado-badge estado-inv-${estado}">${label}</span></td>
            <td>
                <!-- Placeholder: ajuste de inventario requiere backend -->
                <button class="btn-tabla-accion editar" data-admin-accion="inventario-ajuste">
                    <i class="fa-solid fa-plus-minus"></i> Ajustar
                </button>
            </td>
        </tr>`;
    })
    .join("");
}

// ── Mostrar botón de panel admin en el modal de perfil ───────────────────────

// "Parchear" la función abrirModalPerfil para que también muestre el botón
// de acceso al panel admin cuando el usuario logueado es administrador.
// (Guardamos la versión original para no perder su comportamiento)
const _abrirModalPerfilOriginal = window.abrirModalPerfil || function () {};
window.abrirModalPerfil = function () {
  _abrirModalPerfilOriginal(); // Ejecutar el comportamiento original primero

  // Mostrar u ocultar el botón de admin según el rol del usuario
  const btnAdminPerfil = document.getElementById("perfilBtnAdmin");
  if (btnAdminPerfil) {
    btnAdminPerfil.hidden = sesionActual?.rol !== "admin";
  }

  // Mostrar el nombre del cliente en la pantalla de confirmación de compra
  const graciasCliente = document.getElementById("graciasCliente");
  if (graciasCliente && sesionActual)
    graciasCliente.textContent = sesionActual.nombre;
};

// ── Parchear finalizarCompra para incluir el nombre en la pantalla de gracias ─

// Guardar la versión original de finalizarCompra (si existe)
const _finalizarCompraOriginal = window.finalizarCompra;
if (typeof _finalizarCompraOriginal === "function") {
  const _orig = _finalizarCompraOriginal;
  window.finalizarCompra = function () {
    _orig(); // Ejecutar la función original
    // Agregar el nombre del cliente en la pantalla de gracias
    const gc = document.getElementById("graciasCliente");
    if (gc && sesionActual) gc.textContent = sesionActual.nombre;
  };
}

// ====== VALIDAR DATOS DE ENVÍO ======

/**
 * Valida el formulario de datos de envío antes de proceder al pago.
 * Si hay errores, los muestra bajo cada campo. Si todo es correcto,
 * guarda la dirección en la sesión y abre el modal de pago.
 */
function validarEnvioYContinuar() {
  // Limpiar errores anteriores.
  // OJO: solo se limpian/usan los ids que realmente existen en el HTML de
  // #modalCheckout. Antes esta función también validaba errorApellidos,
  // errorCedula, errorFechaNacimiento y errorEmail, campos que no están en
  // este formulario (ese es el motivo por el que "Continuar al Pago" nunca
  // avanzaba: ok siempre quedaba en false y, como esos <span> tampoco
  // existen, el error no se mostraba en pantalla).
  ["errorNombre", "errorDireccion", "errorCiudad", "errorTelefono"].forEach(
    (id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = "";
    },
  );

  // Leer los valores de cada campo — corresponden 1 a 1 con las columnas
  // de TAB_DIRECCIONES_ENVIO en la base de datos:
  //   NOMBRE_DESTINATARIO, DIRECCION_ENVIO, ID_CIUDAD,
  //   COD_POSTAL_ENVIO (autocompletado), TELEFONO_CONTACTO_ENVIO (opcional)
  const nombre        = (document.getElementById("envioNombre")?.value || "").trim();
  const direccion     = (document.getElementById("envioDireccion")?.value || "").trim();
  const ciudadSelect  = document.getElementById("envioCiudad");
  const ciudadId      = ciudadSelect?.value || "";
  const ciudadTexto   = ciudadSelect?.selectedOptions?.[0]?.textContent?.trim() || "";
  const postal        = (document.getElementById("envioPostal")?.value || "").trim();
  const telefono      = (document.getElementById("envioTelefono")?.value || "").trim();

  let ok = true;

  // NOMBRE_DESTINATARIO VARCHAR(80) CHECK(LENGTH(TRIM(...)) >= 3)
  if (nombre.length < 3) {
    setError("errorNombre", "Ingresa el nombre completo del destinatario (mínimo 3 caracteres).");
    ok = false;
  } else if (nombre.length > 80) {
    setError("errorNombre", "El nombre no puede superar los 80 caracteres.");
    ok = false;
  }

  // DIRECCION_ENVIO VARCHAR(120) CHECK(LENGTH(TRIM(...)) >= 5)
  if (direccion.length < 5) {
    setError("errorDireccion", "Ingresa una dirección válida (mínimo 5 caracteres).");
    ok = false;
  } else if (direccion.length > 120) {
    setError("errorDireccion", "La dirección no puede superar los 120 caracteres.");
    ok = false;
  }

  // ID_CIUDAD → FOREIGN KEY a TAB_CIUDADES
  // COD_POSTAL_ENVIO CHAR(6) CHECK(~ '^\d{6}$'), se autocompleta al elegir
  // la ciudad (ver checkout_ciudades.js). Si no llegó bien formado no se
  // deja avanzar, para no mandar al backend un ZIP inválido.
  if (!ciudadId) {
    setError("errorCiudad", "Selecciona tu ciudad.");
    ok = false;
  } else if (!postal || !/^\d{6}$/.test(postal)) {
    // [CORRECCIÓN] Antes solo se validaba el formato "si postal venía con
    // algo" (postal && ...). Si ciudades_cascada.js no llegaba a autocompletar
    // el campo oculto (ciudad sin código postal en su catálogo, fallo de
    // carga del script, etc.), postal quedaba "" y esta condición nunca se
    // evaluaba: el formulario avanzaba igual con un código postal vacío,
    // que terminaba rompiendo el INSERT en el backend (COD_POSTAL_ENVIO es
    // CHAR(6) con CHECK ~ '^\d{6}$'). Ahora se exige explícitamente que
    // postal exista y tenga el formato correcto antes de continuar.
    setError("errorCiudad", "No se pudo determinar el código postal para esta ciudad. Intenta seleccionarla de nuevo.");
    ok = false;
  }

  // TELEFONO_CONTACTO_ENVIO CHAR(10) — es opcional (NULL permitido), pero
  // si el cliente escribe algo debe cumplir CHECK(~ '^3\d{9}$') igual que en la BD.
  if (telefono && !/^3\d{9}$/.test(telefono)) {
    setError("errorTelefono", "Celular inválido (10 dígitos, debe empezar en 3).");
    ok = false;
  }

  if (!ok) return; // Detener si hay algún error

  // Guardar los datos de envío en la sesión actual, con las mismas claves
  // que espera TAB_DIRECCIONES_ENVIO
  if (sesionActual)
    sesionActual.direccionEnvio = {
      nombreDestinatario: nombre,
      direccion,
      ciudadId,
      ciudadTexto,
      postal,
      telefono: telefono || null,
    };

  actualizarResumen();
  cambiarModal("modalCheckout", "modalPago"); // Pasar al modal de pago
}

/**
 * Calcula la edad en años a partir de una fecha de nacimiento (YYYY-MM-DD).
 * @param {string} fechaISO — Fecha en formato ISO (como la da <input type="date">)
 * @returns {number} — Edad en años cumplidos
 */
function calcularEdad(fechaISO) {
  const nacimiento = new Date(fechaISO);
  if (isNaN(nacimiento)) return 0;
  const hoy = new Date();
  let edad = hoy.getFullYear() - nacimiento.getFullYear();
  const noHaCumplidoAun =
    hoy.getMonth() < nacimiento.getMonth() ||
    (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() < nacimiento.getDate());
  if (noHaCumplidoAun) edad--;
  return edad;
}

/**
 * Limita el campo del código postal a solo dígitos y máximo 6 caracteres.
 * Se llama con el atributo oninput del campo en el HTML.
 *
 * @param {HTMLInputElement} input — El campo de código postal
 */
function soloDigitosPostal(input) {
  // Quitar cualquier carácter que no sea dígito y limitar a 6 caracteres
  input.value = input.value.replace(/\D/g, "").slice(0, 6);
}

// ====== UTILIDADES DEL FORMULARIO DE TARJETA ======

/**
 * Formatea el número de tarjeta en grupos de 4 dígitos (ej: 1234 5678 9012 3456)
 * y detecta automáticamente la red (VISA, MASTERCARD o AMEX) según el prefijo.
 *
 * @param {HTMLInputElement} input — El campo del número de tarjeta
 */
function formatearNumeroTarjeta(input) {
  // Quitar todo lo que no sea dígito y limitar a 16 caracteres
  let val = input.value.replace(/\D/g, "").slice(0, 16);

  // Agrupar en bloques de 4 dígitos separados por espacio
  input.value = val.replace(/(.{4})/g, "$1 ").trim();

  // Detectar la red de la tarjeta por su prefijo
  const badge = document.getElementById("redTarjeta");
  if (badge) {
    if (/^4/.test(val)) badge.textContent = "VISA";
    else if (/^5[1-5]/.test(val)) badge.textContent = "MASTERCARD";
    else if (/^3[47]/.test(val)) badge.textContent = "AMEX";
    else badge.textContent = "";
  }
}

/**
 * Formatea el campo de vencimiento de tarjeta en formato MM/AA
 * mientras el usuario escribe.
 *
 * @param {HTMLInputElement} input — El campo de vencimiento
 */
function formatearVencimiento(input) {
  // Quitar no-dígitos y limitar a 4 caracteres (MMAA)
  let val = input.value.replace(/\D/g, "").slice(0, 4);

  // Insertar la barra "/" después de los 2 primeros dígitos (el mes)
  if (val.length >= 3) val = val.slice(0, 2) + "/" + val.slice(2);
  input.value = val;
}

/**
 * Limita el campo CVV a solo dígitos y máximo 4 caracteres.
 * @param {HTMLInputElement} input — El campo CVV
 */
function soloDigitosCVV(input) {
  input.value = input.value.replace(/\D/g, "").slice(0, 4);
}

/* ============================================================
   Lógica propia de la vista carrito.html (antes vivía en un
   <script> inline dentro del HTML). 
   ============================================================ */

// ── Renderizar carrito en la página ──────────────────────────
function renderCarritoPagina() {
  const contenedor = document.getElementById('carritoItemsPage');
  const footer = document.getElementById('carritoFooter');
  const subtotalEl = document.getElementById('carritoSubtotal');
  if (!contenedor) return;

  const items = JSON.parse(localStorage.getItem('toriel_carrito') || '[]');

  if (items.length === 0) {
    contenedor.innerHTML = '<p class="carrito-vacio">Tu carrito está vacío.</p>';
    if (footer) footer.hidden = true;
    return;
  }

  if (footer) footer.hidden = false;

  contenedor.innerHTML = items.map((item, idx) => {
    // carrito.html está en /html/, las imágenes en /img/
    // Si la ruta guardada es relativa (img/...) hay que agregar ../
    const rawImg = item.img || item.imagen || '';
    const imgSrc = rawImg && !rawImg.startsWith('http') && !rawImg.startsWith('data:') && !rawImg.startsWith('../')
      ? '../../' + rawImg
      : rawImg;
    return `
        <div class="carrito-item">
            <div class="carrito-item-img">
                ${imgSrc
          ? `<img src="${_escaparCarritoHtml(imgSrc)}" alt="${_escaparCarritoHtml(item.nombre)}">`
          : `<div class="carrito-item-placeholder"><i class="fas fa-tshirt"></i></div>`
      }
            </div>
            <div class="carrito-item-info">
                  <span class="carrito-item-nombre">${_escaparCarritoHtml(item.nombre)}</span>
                  ${item.color ? `<span class="carrito-item-atributo carrito-item-color"><i class="fas fa-circle carrito-item-color-icon"></i>${_escaparCarritoHtml(item.color)}</span>` : ''}
                  ${item.descripcion ? `<span class="carrito-item-atributo carrito-item-descripcion">${_escaparCarritoHtml(item.descripcion)}</span>` : ''}
                  <span class="carrito-item-precio">$ ${Number(item.precio).toLocaleString('es-CO')} <span class="carrito-item-unitario">c/u</span></span>
                  <div class="carrito-item-acciones">
                      <button type="button" class="carrito-item-cantidad-btn" data-page-action="quantity" data-index="${idx}" data-delta="-1" aria-label="Reducir cantidad">−</button>
                      <span class="carrito-item-cantidad">${Number(item.cantidad)}</span>
                      <button type="button" class="carrito-item-cantidad-btn" data-page-action="quantity" data-index="${idx}" data-delta="1" aria-label="Aumentar cantidad">+</button>
                </div>
                  <span class="carrito-item-subtotal">
                      Subtotal: $ ${(Number(item.precio) * Number(item.cantidad)).toLocaleString('es-CO')}
                </span>
            </div>
              <button type="button" class="carrito-item-eliminar" data-page-action="remove" data-index="${idx}" title="Eliminar" aria-label="Eliminar producto">
                <i class="fa-regular fa-trash-can"></i>
            </button>
        </div>
    `}).join('');

  contenedor.querySelectorAll('img').forEach((imagen) => {
    imagen.addEventListener('error', () => imagen.remove(), { once: true });
  });

  const total = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  if (subtotalEl) subtotalEl.textContent = '$ ' + total.toLocaleString('es-CO');
}

function _escaparCarritoHtml(valor) {
  return String(valor == null ? '' : valor)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/'/g, '&#39;');
}

function paginaCambiarCantidad(idx, delta) {
  const items = JSON.parse(localStorage.getItem('toriel_carrito') || '[]');
  if (!items[idx]) return;
  items[idx].cantidad = Math.max(1, items[idx].cantidad + delta);
  localStorage.setItem('toriel_carrito', JSON.stringify(items));
  carrito = items;
  actualizarBadge();
  renderCarritoPagina();
  actualizarResumen();
}

function paginaEliminarItem(idx) {
  const items = JSON.parse(localStorage.getItem('toriel_carrito') || '[]');
  items.splice(idx, 1);
  localStorage.setItem('toriel_carrito', JSON.stringify(items));
  carrito = items;
  actualizarBadge();
  renderCarritoPagina();
  actualizarResumen();
}

// ── Actualizar header según sesión activa ─────────────────────
(function () {
  const raw = localStorage.getItem('toriel_sesion');  // ← localStorage, no sessionStorage
  const btn = document.getElementById('btnEntrarTexto');
  if (raw && btn) {
    const u = JSON.parse(raw);
    btn.innerHTML = `<i class="fa-solid fa-user"></i>${u.nombre.split(' ')[0].toUpperCase()}`;
    btn.href = u.rol === 'admin' ? '../perfiles/perfiladmin.html' : '../perfiles/perfilusuario.html';
    btn.onclick = null;
  }
})();

// ── Inicializar ───────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {
  document.addEventListener('click', function (evento) {
    const control = evento.target.closest('[data-close-modal], [data-carrito-action], [data-page-action]');
    if (!control) return;

    if (control.dataset.closeModal) {
      evento.preventDefault();
      if (control.dataset.openModal) {
        cambiarModal(control.dataset.closeModal, control.dataset.openModal);
      } else {
        cerrarModal(control.dataset.closeModal);
      }
      return;
    }

    if (control.dataset.carritoAction === 'checkout') irACheckout();
    if (control.dataset.carritoAction === 'validate-shipping') validarEnvioYContinuar();
    if (control.dataset.carritoAction === 'pay') finalizarCompra();
    if (control.dataset.pageAction === 'quantity') {
      paginaCambiarCantidad(Number(control.dataset.index), Number(control.dataset.delta));
    }
    if (control.dataset.pageAction === 'remove') {
      paginaEliminarItem(Number(control.dataset.index));
    }
    if (control.dataset.lineaAccion === 'cantidad') {
      cambiarCantidad(control.dataset.nombre, Number(control.dataset.delta));
    }
    if (control.dataset.lineaAccion === 'eliminar') {
      eliminarItem(control.dataset.nombre);
    }
    if (control.dataset.adminAccion === 'producto-editar') {
      mostrarToast('Editor de producto próximamente.', 'info');
    }
    if (control.dataset.adminAccion === 'producto-eliminar') {
      mostrarToast('Eliminar: funcionalidad con backend.', 'warning');
    }
    if (control.dataset.adminAccion === 'inventario-ajuste') {
      mostrarToast('Ajuste de inventario con backend.', 'info');
    }
  });
  document.addEventListener('change', function (evento) {
    const selectorEstado = evento.target.closest('[data-pedido-num]');
    if (selectorEstado) cambiarEstadoPedido(selectorEstado.dataset.pedidoNum, selectorEstado.value);
  });

  // Sincronizar variable carrito con localStorage antes de renderizar
  carrito = JSON.parse(localStorage.getItem('toriel_carrito') || '[]');
  actualizarBadge();
  renderCarritoPagina();
  actualizarResumen();

  // Si el cliente acaba de volver de pagar en Wompi, confirmacion.php
  // dejó el comprobante en localStorage. Lo procesamos aquí: si el pago
  // fue aprobado, esto quita del carrito solo lo que se pagó y muestra
  // el modal de confirmación (vuelve a renderizar por sí solo).
  if (typeof procesarComprobantePendiente === 'function') {
    procesarComprobantePendiente();
  }
});