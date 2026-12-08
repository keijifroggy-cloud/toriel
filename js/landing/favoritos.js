/* Lista de deseos persistente para el cliente autenticado. */
(function () {
  "use strict";

  const script = document.currentScript || document.querySelector('script[src*="favoritos.js"]');
  const endpoint = new URL("../../php/perfiles/cliente/favoritos.php", script.src).href;
  const loginUrl = window.location.pathname.includes("/html/")
    ? new URL("../autenticacion/login.html", window.location.href).href
    : new URL("html/autenticacion/login.html", document.baseURI).href;
  let favoritos = {};

  function usuarioActual() {
    try {
      return JSON.parse(localStorage.getItem("toriel_sesion") || "null");
    } catch {
      return null;
    }
  }

  function tokenActual() {
    return localStorage.getItem("toriel_token");
  }

  function toast(mensaje) {
    let elemento = document.getElementById("favoritosToast");
    if (!elemento) {
      elemento = document.createElement("div");
      elemento.id = "favoritosToast";
      elemento.className = "favoritos-toast";
      document.body.appendChild(elemento);
    }
    elemento.textContent = mensaje;
    elemento.classList.add("visible");
    clearTimeout(elemento._timer);
    elemento._timer = setTimeout(() => elemento.classList.remove("visible"), 2400);
  }

  function idPartes(id) {
    const separador = String(id).lastIndexOf("::");
    if (separador <= 0) return null;
    return {
      id_tela: id.slice(0, separador),
      nit_pyme: id.slice(separador + 2),
    };
  }

  async function solicitar(metodo, cuerpo) {
    const token = tokenActual();
    if (!token) throw new Error("Inicia sesión para guardar tus favoritos.");
    const respuesta = await fetch(endpoint, {
      method: metodo,
      credentials: "include",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(cuerpo ? { "Content-Type": "application/json" } : {}),
      },
      ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
    });
    const datos = await respuesta.json();
    if (!respuesta.ok || !datos.ok) {
      throw new Error(datos.mensaje || "No se pudo sincronizar la lista de deseos.");
    }
    return datos;
  }

  function cambiarCorazon(id, activo) {
    document.querySelectorAll(".btn-favorito[data-id]").forEach((boton) => {
      if (boton.dataset.id === id) actualizarBoton(boton, activo);
    });
  }

  async function cargarDesdeServidor() {
    if (!usuarioActual() || !tokenActual()) return;
    try {
      const usuario = usuarioActual();
      const clave = "toriel_favoritos_" + (usuario.email || usuario.correo || usuario.id);
      let antiguos = {};
      try {
        antiguos = JSON.parse(localStorage.getItem(clave) || "{}");
      } catch {
        antiguos = {};
      }
      let hayAntiguosSinPYME = false;
      for (const id of Object.keys(antiguos)) {
        const partes = idPartes(id);
        if (partes) {
          await solicitar("POST", partes);
        } else {
          hayAntiguosSinPYME = true;
        }
      }
      const datos = await solicitar("GET");
      favoritos = {};
      datos.favoritos.forEach((producto) => {
        favoritos[producto.id] = producto;
      });
      if (hayAntiguosSinPYME) {
        toast("Algunos favoritos antiguos no identifican la tienda; consérvalos mientras los verificas.");
      }
      pintarEstadoInicial();
      document.dispatchEvent(new CustomEvent("favoritos:cambio"));
    } catch (error) {
      toast(error.message);
    }
  }

  async function toggle(id, datos, boton) {
    if (!usuarioActual() || !tokenActual()) {
      toast("Inicia sesión para guardar tus favoritos.");
      setTimeout(() => { window.location.href = loginUrl; }, 800);
      return;
    }
    const partes = idPartes(id);
    if (!partes) {
      toast("No se pudo identificar la tienda de este producto.");
      return;
    }
    const activo = !favoritos[id];
    try {
      await solicitar(activo ? "POST" : "DELETE", partes);
      if (activo) {
        favoritos[id] = { id, ...partes, ...datos };
      } else {
        delete favoritos[id];
      }
      cambiarCorazon(id, activo);
      document.dispatchEvent(new CustomEvent("favoritos:cambio", { detail: { id, activo } }));
      toast(activo ? "Agregado a tu lista de deseos." : "Eliminado de tu lista de deseos.");
    } catch (error) {
      if (boton) actualizarBoton(boton, !activo);
      toast(error.message);
    }
  }

  function eliminar(id) {
    const partes = idPartes(id);
    if (!partes) {
      toast("No se pudo identificar la tienda de este producto.");
      return;
    }
    solicitar("DELETE", partes)
      .then(() => {
        delete favoritos[id];
        cambiarCorazon(id, false);
        document.dispatchEvent(new CustomEvent("favoritos:cambio", { detail: { id, activo: false } }));
      })
      .catch((error) => toast(error.message));
  }

  function escapar(valor) {
    return String(valor == null ? "" : valor)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function actualizarBoton(boton, activo) {
    boton.classList.toggle("activo", activo);
    boton.setAttribute("aria-pressed", activo ? "true" : "false");
    const icono = boton.querySelector("i");
    if (icono) {
      icono.classList.toggle("fa-solid", activo);
      icono.classList.toggle("fa-regular", !activo);
    }
  }

  function pintarEstadoInicial(raiz) {
    (raiz || document).querySelectorAll(".btn-favorito[data-id]").forEach((boton) => {
      actualizarBoton(boton, !!favoritos[boton.dataset.id]);
    });
  }

  function render(contenedorId, opciones) {
    const contenedor = document.getElementById(contenedorId);
    if (!contenedor) return;
    const productos = Object.values(favoritos);
    if (!usuarioActual()) return;
    if (!productos.length) {
      contenedor.innerHTML = (opciones && opciones.vacioHtml) || "<p>Tu lista de deseos está vacía.</p>";
      return;
    }
    contenedor.innerHTML = productos.map((producto) => {
      const ruta = "../landing/catalogo.html?producto=" + encodeURIComponent(producto.id);
      return `
        <div class="deseo-card" data-ruta-detalle="${escapar(ruta)}">
          <div class="deseo-img">${producto.img ? `<img src="${escapar(producto.img)}" alt="${escapar(producto.nombre)}">` : ""}</div>
          <button type="button" class="btn-remover-deseo" data-remover="${escapar(producto.id)}" aria-label="Quitar de deseos" title="Quitar de deseos">
            <i class="fa-solid fa-trash"></i>
          </button>
          <div class="deseo-info">
            <h4>${escapar(producto.nombre)}</h4>
            <p class="deseo-precio">$ ${Number(producto.precio || 0).toLocaleString("es-CO")}</p>
          </div>
        </div>`;
    }).join("");
  }

  document.addEventListener("click", (evento) => {
    const botonQuitar = evento.target.closest("[data-remover]");
    if (botonQuitar) {
      evento.preventDefault();
      evento.stopPropagation();
      eliminar(botonQuitar.getAttribute("data-remover"));
      return;
    }
    const tarjeta = evento.target.closest(".deseo-card[data-ruta-detalle]");
    if (tarjeta) window.location.href = tarjeta.dataset.rutaDetalle;
  });

  document.addEventListener("click", (evento) => {
    const boton = evento.target.closest(".btn-favorito[data-id]");
    if (!boton) return;
    evento.preventDefault();
    evento.stopPropagation();
    toggle(boton.dataset.id, {
      nombre: boton.dataset.nombre || "",
      precio: Number(boton.dataset.precio) || 0,
      img: boton.dataset.img || "",
    }, boton);
  }, true);

  document.addEventListener("DOMContentLoaded", () => {
    cargarDesdeServidor();
    pintarEstadoInicial();
  });
  document.addEventListener("favoritos:cambio", () => pintarEstadoInicial());

  window.Favoritos = {
    toggle,
    eliminar,
    esFavorito: (id) => !!favoritos[id],
    obtenerTodos: () => ({ ...favoritos }),
    render,
    pintarEstadoInicial,
  };
})();
