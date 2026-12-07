/* ============================================================
   TORIEL — carrito-comun.js
   Versión LIGERA de las funciones de carrito, pensada para
   páginas de PRODUCTO (index.html, catalogo.html, ropa.html,
   hogar.html) donde solo se necesita poder AGREGAR productos
   y refrescar el número del badge del header.

   Por qué existe este archivo aparte de carrito.js:
   - carrito.js es el script completo de carrito.html: incluye
     además checkout, pago, login social y panel admin. Cargarlo
     entero en estas páginas traería peso muerto y, más grave,
     redefiniría abrirModal()/cerrarModal() pisando la versión
     correcta que ya viene de modal.js (rompiendo el cierre con
     tecla Escape y la clase 'active' que usa el CSS).
   - Este archivo NO define abrirModal/cerrarModal. Depende de
     que modal.js ya esté cargado en la página para eso.

   Fuente de datos:
   Ambos archivos (este y carrito.js) leen y escriben la MISMA
   llave de localStorage: "toriel_carrito". No hay dos carritos,
   es un solo carrito visto desde dos scripts distintos.

   Cuando exista backend, solo hay que reemplazar el bloque de
   localStorage de agregarAlCarrito() por el fetch() a tu API
   (ej. POST /api/carrito.php) — el resto (badge, toast) no
   debería necesitar cambios.
   ============================================================ */

(function () {
  "use strict";

  /**
   * Agrega un producto al carrito (o suma cantidad si ya existe
   * el mismo nombre + color). Persiste en localStorage bajo la
   * llave "toriel_carrito", compartida con carrito.html.
   *
   * @param {string} nombre
   * @param {number} precio
   * @param {number} cantidad
   * @param {string} imagen
   * @param {string} color
   * @param {string} descripcion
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

    const existente = items.find((i) => i.nombre === nombre && i.color === color);
    if (existente) {
      existente.cantidad += cantidad;
    } else {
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

    localStorage.setItem("toriel_carrito", JSON.stringify(items));
    actualizarBadge();
    mostrarToastCarrito("✓ Producto agregado al carrito", "success");
  }

  /**
   * Actualiza el número sobre el ícono del carrito en el header.
   * Lee siempre desde localStorage para estar sincronizado con
   * lo que haya hecho carrito.html en otra pestaña/página.
   */
  function actualizarBadge() {
    const items = JSON.parse(localStorage.getItem("toriel_carrito") || "[]");
    const total = items.reduce((s, i) => s + i.cantidad, 0);

    const badge = document.getElementById("carritoBadge");
    if (badge) {
      badge.textContent = total;
      badge.style.display = total > 0 ? "inline-block" : "none";
    }

    const contador = document.getElementById("carritoContador");
    if (contador) contador.textContent = total;
  }

  /**
   * Toast propio y sin dependencias, igual de espíritu al de
   * favoritos.js, para no depender de que carrito.js (el completo)
   * esté cargado en esta página.
   */
  function mostrarToastCarrito(msg, tipo = "success") {
    let t = document.getElementById("torielToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "torielToast";
      t.style.cssText =
        'position:fixed;bottom:30px;left:50%;transform:translateX(-50%) translateY(20px);' +
        'padding:13px 26px;border-radius:40px;font-family:"Jost",sans-serif;font-size:14px;' +
        "font-weight:500;box-shadow:0 8px 28px rgba(0,0,0,.2);z-index:9999;opacity:0;" +
        "transition:opacity .3s,transform .3s;pointer-events:none;white-space:nowrap;color:#fff;";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.background = tipo === "error" ? "#9b2335" : "#27704a";
    requestAnimationFrame(() => {
      t.style.opacity = "1";
      t.style.transform = "translateX(-50%) translateY(0)";
    });
    clearTimeout(t._timer);
    t._timer = setTimeout(() => {
      t.style.opacity = "0";
      t.style.transform = "translateX(-50%) translateY(20px)";
    }, 2200);
  }

  // Refrescar el badge apenas carga la página (por si ya había
  // productos guardados de una visita anterior o de otra pestaña).
  document.addEventListener("DOMContentLoaded", actualizarBadge);

  // Exponer como funciones globales: los botones "Agregar al
  // carrito" (btnAnadirDetalle en productos.js) las llaman
  // directamente por nombre, igual que en carrito.js.
  window.agregarAlCarrito = agregarAlCarrito;
  window.actualizarBadge = actualizarBadge;
})();