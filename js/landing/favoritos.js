/* ============================================================
   TORIEL — favoritos.js
   Módulo de "Lista de Deseos" (favoritos), TOTALMENTE
   INDEPENDIENTE del carrito de compras.
   ============================================================ */

(function () {
  "use strict";

  const RUTA_LOGIN = (function () {
    const scriptActual =
      document.currentScript ||
      document.querySelector('script[src*="favoritos.js"]');
    const src = scriptActual ? scriptActual.getAttribute("src") || "" : "";
    return src.startsWith("../") ? "../autenticacion/login.html" : "html/autenticacion/login.html";
  })();

  // ── Sesión actual ──────────────────────────────────────────
  function usuarioActual() {
    try {
      const raw = localStorage.getItem("toriel_sesion");
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function claveStorage() {
    const u = usuarioActual();
    const id = u && (u.email || u.correo || u.id);
    if (!id) return null;
    return "toriel_favoritos_" + id;
  }

  function obtenerTodos() {
    const key = claveStorage();
    if (!key) return {};
    try {
      return JSON.parse(localStorage.getItem(key) || "{}");
    } catch (e) {
      return {};
    }
  }

  function guardarTodos(favs) {
    const key = claveStorage();
    if (!key) return;
    localStorage.setItem(key, JSON.stringify(favs));
  }

  function esFavorito(id) {
    return !!obtenerTodos()[id];
  }

  // ── Toast propio (no depende de que la página ya tenga uno) ──
  function toast(msg) {
    let el = document.getElementById("favoritosToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "favoritosToast";
      el.style.cssText = [
        "position:fixed",
        "left:50%",
        "bottom:28px",
        "transform:translate(-50%,12px)",
        "background:#1a1510",
        "color:#f0ebe0",
        "padding:12px 22px",
        "border-radius:30px",
        'font-family:"Jost",sans-serif',
        "font-size:13px",
        "letter-spacing:.02em",
        "box-shadow:0 12px 30px rgba(0,0,0,.25)",
        "z-index:100000",
        "opacity:0",
        "pointer-events:none",
        "transition:opacity .25s ease, transform .25s ease",
      ].join(";");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    requestAnimationFrame(() => {
      el.style.opacity = "1";
      el.style.transform = "translate(-50%,0)";
    });
    clearTimeout(el._t);
    el._t = setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translate(-50%,12px)";
    }, 2200);
  }

  // ── Toggle agregar/quitar ────────────────────────────────────
  function toggle(id, datos, btnEl) {
    if (!id) return;

    if (!usuarioActual()) {
      toast("Inicia sesión para guardar tus favoritos");
      setTimeout(() => {
        window.location.href = RUTA_LOGIN;
      }, 900);
      return;
    }

    const favs = obtenerTodos();
    let activo;
    if (favs[id]) {
      delete favs[id];
      activo = false;
      toast("Se quitó de tu lista de deseos");
    } else {
      favs[id] = {
        nombre: (datos && datos.nombre) || "",
        precio: (datos && datos.precio) || 0,
        img: (datos && datos.img) || "",
        fecha: Date.now(),
      };
      activo = true;
      toast("❤ Agregado a tu lista de deseos");
    }
    guardarTodos(favs);

    // Repinta TODOS los corazones de este mismo producto en la
    // página (por si aparece más de una vez: tarjeta + modal).
    document
      .querySelectorAll('.btn-favorito[data-id="' + cssEscape(id) + '"]')
      .forEach((b) => {
        actualizarBoton(b, activo);
      });
    if (btnEl) actualizarBoton(btnEl, activo);

    document.dispatchEvent(
      new CustomEvent("favoritos:cambio", { detail: { id, activo } }),
    );
  }

  function eliminar(id) {
    const favs = obtenerTodos();
    delete favs[id];
    guardarTodos(favs);
    document
      .querySelectorAll('.btn-favorito[data-id="' + cssEscape(id) + '"]')
      .forEach((b) => {
        actualizarBoton(b, false);
      });
    document.dispatchEvent(
      new CustomEvent("favoritos:cambio", { detail: { id, activo: false } }),
    );
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function cssEscape(str) {
    return String(str).replace(/["\\]/g, "\\$&");
  }

  // ── Pintado del estado visual del corazón ───────────────────
  function actualizarBoton(btnEl, activo) {
    btnEl.classList.toggle("activo", activo);
    btnEl.setAttribute("aria-pressed", activo ? "true" : "false");
    const icono = btnEl.querySelector("i");
    if (icono) {
      icono.classList.toggle("fa-solid", activo);
      icono.classList.toggle("fa-regular", !activo);
    }
  }

  function pintarEstadoInicial(raiz) {
    (raiz || document)
      .querySelectorAll(".btn-favorito[data-id]")
      .forEach((btn) => {
        actualizarBoton(btn, esFavorito(btn.dataset.id));
      });
  }

  // ── Render de la lista completa (usado en perfilusuario.html) ─
  function render(contenedorId, opciones) {
    opciones = opciones || {};
    const cont = document.getElementById(contenedorId);
    if (!cont) return;

    const favs = obtenerTodos();
    const ids = Object.keys(favs);

    if (!usuarioActual()) {
      return; // deja el estado vacío/estático que ya tenga el HTML
    }

    if (ids.length === 0) {
      if (opciones.vacioHtml) cont.innerHTML = opciones.vacioHtml;
      return;
    }

    cont.innerHTML = ids
      .map((id) => {
        const p = favs[id];
        const precioTxt = (p.precio || 0).toLocaleString("es-CO");
        const imgSrc = p.img && !p.img.startsWith("http") && !p.img.startsWith("data:") && !p.img.startsWith("../")
          ? "../../" + p.img
          : p.img;
        const rutaDetalle = "../landing/catalogo.html?producto=" + encodeURIComponent(id);
        return `
                <div class="deseo-card" data-id="${esc(id)}" data-ruta-detalle="${esc(rutaDetalle)}">
                    <div class="deseo-img">
                        ${imgSrc ? `<img src="${esc(imgSrc)}" alt="${esc(p.nombre)}">` : ""}
                    </div>
                    <button type="button" class="btn-remover-deseo" data-remover="${esc(id)}" title="Quitar de deseos" aria-label="Quitar de deseos">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                    <div class="deseo-info">
                        <h4>${esc(p.nombre)}</h4>
                        <p class="deseo-precio">$ ${precioTxt}</p>
                    </div>
                </div>
            `;
      })
      .join("");
  }

  // Delegación: click en la tarjeta (fuera del botón de basurero) navega
  // al catálogo a ver el detalle del producto.
  document.addEventListener("click", function (e) {
    const card = e.target.closest(".deseo-card[data-ruta-detalle]");
    if (!card) return;
    if (e.target.closest("[data-remover]")) return; // el trash tiene su propio handler
    window.location.href = card.dataset.rutaDetalle;
  });

  // Delegación: quitar desde la tarjeta de deseo en el perfil
  document.addEventListener("click", function (e) {
    const btnQuitar = e.target.closest("[data-remover]");
    if (!btnQuitar) return;
    eliminar(btnQuitar.getAttribute("data-remover"));
    document.dispatchEvent(new CustomEvent("favoritos:remover-click"));
  });

  // ── Delegación de clic en cualquier corazón (tarjetas y modal) ─
  // Se usa fase de CAPTURA + stopPropagation para que, si el
  // corazón está dentro de una tarjeta con onclick="abrirDetalle(...)",
  // el clic en el corazón NO dispare también la apertura del modal.
  document.addEventListener(
    "click",
    function (e) {
      const btn = e.target.closest(".btn-favorito");
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();

      const datos = {
        nombre: btn.dataset.nombre || "",
        precio: parseFloat(btn.dataset.precio || "0") || 0,
        img: btn.dataset.img || "",
      };
      toggle(btn.dataset.id, datos, btn);
    },
    true,
  );

  // ── Sincronizar el corazón del MODAL de detalle ─────────────
  // modal.js (que no forma parte de este cambio) es quien abre el
  // modal y llena #detalleNombre / #detallePrecio / #detalleImg.
  // Para no tener que tocar ese archivo, se "envuelve" la función
  // global abrirDetalle(id): se deja que haga su trabajo normal y,
  // justo después, se actualiza el botón de favorito del modal con
  // los datos ya pintados en el DOM.
  function sincronizarBotonModal(id) {
    const btn = document.getElementById("btnFavoritoDetalle");
    if (!btn) return;
    const nombreEl = document.getElementById("detalleNombre");
    const precioEl = document.getElementById("detallePrecio");
    const imgEl = document.getElementById("detalleImg");

    btn.dataset.id = id;
    btn.dataset.nombre = nombreEl ? nombreEl.textContent.trim() : "";
    btn.dataset.precio = precioEl
      ? precioEl.textContent.replace(/[^\d]/g, "") || "0"
      : "0";
    const srcImg = imgEl ? imgEl.getAttribute("src") || "" : "";
    btn.dataset.img = srcImg.indexOf("data:") === 0 ? "" : srcImg;

    actualizarBoton(btn, esFavorito(id));
  }

  function envolverAbrirDetalle() {
    if (
      typeof window.abrirDetalle !== "function" ||
      window.abrirDetalle.__favoritosWrapped
    ) {
      return;
    }
    const original = window.abrirDetalle;
    function envuelto(id) {
      original.apply(this, arguments);
      // pequeño margen para que modal.js ya haya llenado el DOM
      setTimeout(() => sincronizarBotonModal(id), 0);
    }
    envuelto.__favoritosWrapped = true;
    window.abrirDetalle = envuelto;
  }

  envolverAbrirDetalle();
  window.addEventListener("load", envolverAbrirDetalle);

  document.addEventListener("DOMContentLoaded", () => pintarEstadoInicial());

  let _repintar = 0;
  new MutationObserver(function (muts) {
    if (!muts.some((m) => m.addedNodes.length)) return;
    cancelAnimationFrame(_repintar);
    _repintar = requestAnimationFrame(() => pintarEstadoInicial());
  }).observe(document.documentElement, { childList: true, subtree: true });

  // ── API pública ──────────────────────────────────────────────
  window.Favoritos = {
    toggle,
    eliminar,
    esFavorito,
    obtenerTodos,
    render,
    pintarEstadoInicial,
  };
})();