// ═══════════════════════════════════════════════════════════════
// PERFIL PYME - Gestión de Telas y Stock
// ═══════════════════════════════════════════════════════════════

// ── Inicialización ───────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", function () {
  verificarSesionPyme();
  cargarMisTelas();
  cargarStock();
  cargarAlmacenes();
  cargarCategoriasTela();

  const aplicarColoresData = (root = document) => {
    if (root.nodeType === Node.ELEMENT_NODE && root.matches("[data-color]")) {
      root.style.setProperty("--swatch-color", `#${root.dataset.color}`);
    }
    root.querySelectorAll("[data-color]").forEach((element) => {
      element.style.setProperty("--swatch-color", `#${element.dataset.color}`);
    });
  };
  aplicarColoresData();
  const observadorColores = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE) aplicarColoresData(node);
      });
    });
  });
  observadorColores.observe(document.body, { childList: true, subtree: true });

  document.querySelectorAll("[data-seccion]").forEach((btn) => {
    btn.addEventListener("click", () => cambiarSeccion(btn.dataset.seccion));
  });

  document.addEventListener("click", (event) => {
    const control = event.target.closest("[data-action]");
    if (!control) return;

    switch (control.dataset.action) {
      case "logout-pyme": logoutPyme(); break;
      case "agregar-color-personalizado": agregarColorPersonalizado(); break;
      case "guardar-tela": guardarTela(); break;
      case "cargar-pedidos-pyme": cargarPedidosPyme(); break;
      case "abrir-modal-nuevo-almacen": abrirModalNuevoAlmacen(); break;
      case "cerrar-modal-nuevo-almacen": cerrarModalNuevoAlmacen(); break;
      case "crear-almacen-pagina": crearAlmacenPagina(); break;
      case "cerrar-modal-editar-tela": cerrarModalEditarTela(); break;
      case "actualizar-tela": actualizarTela(); break;
      case "cerrar-modal-stock-inicial": cerrarModalStockInicial(); break;
      case "toggle-form-nuevo-proveedor": toggleFormNuevoProveedor(); break;
      case "toggle-form-nuevo-almacen": toggleFormNuevoAlmacen(); break;
      case "crear-proveedor-inline": crearProveedorInline(); break;
      case "crear-almacen-inline": crearAlmacenInline(); break;
      case "omitir-stock-inicial": omitirStockInicial(); break;
      case "guardar-stock-inicial": guardarStockInicial(); break;
      case "desactivar-tela": desactivarTela(control.dataset.id); break;
      case "restaurar-tela": restaurarTela(control.dataset.id); break;
      case "abrir-editar-tela": abrirEditarTela(control.dataset.id); break;
      case "quitar-color-personalizado": quitarColorPersonalizado(control.dataset.hex); break;
    }
  });

  document.addEventListener("change", (event) => {
    const target = event.target;
    if (target.matches("[data-preview-target]")) {
      previsualizarImagenTela(target, target.dataset.previewTarget);
    }
    if (target.matches("[data-toggle-detail]")) {
      const detail = document.getElementById(target.dataset.toggleDetail);
      if (detail) detail.classList.toggle("hidden", target.value !== "estampada");
    }
    if (target.matches("[data-departamento-target]")) {
      cargarCiudadesPorDepartamento(target.id);
    }
  });
});

// ── Verificar sesión PYME ─────────────────────────────────────────
function verificarSesionPyme() {
  const sesion = localStorage.getItem("toriel_sesion");
  if (!sesion) {
    // [CORRECCIÓN] Antes: "login.html" (ruta relativa sin "../"), que
    // resolvía dentro de la MISMA carpeta que este archivo
    // (.../html/perfiles/login.html — no existe ahí). login.html vive en
    // .../html/autenticacion/, carpeta hermana de perfiles/.
    window.location.href = "../autenticacion/login.html";
    return;
  }

  const usuario = JSON.parse(sesion);
  if (usuario.rol !== "pyme") {
    // [CORRECCIÓN] "../index.html" resolvía a .../html/index.html, que no
    // existe — index.html vive en la raíz del proyecto, dos niveles arriba
    // de perfiles/. La rama "perfiladmin.html" ya estaba bien (es hermano
    // directo de este archivo).
    window.location.href =
      usuario.rol === "admin" ? "perfiladmin.html" : "../../index.html";
    return;
  }

  // Actualizar UI con datos del usuario
  const pymeName = document.getElementById("pymeName");
  const pymeEmail = document.getElementById("pymeEmail");
  const pymeAvatar = document.getElementById("pymeAvatar");

  if (pymeName) pymeName.textContent = usuario.nombre;
  if (pymeEmail) pymeEmail.textContent = usuario.correo || "pyme@toriel.com";
  if (pymeAvatar)
    pymeAvatar.textContent = usuario.nombre.charAt(0).toUpperCase();
}

// ── Cambiar sección ────────────────────────────────────────────────
function cambiarSeccion(seccion) {
  // Ocultar todas las secciones
  document
    .querySelectorAll(".admin-seccion")
    .forEach((s) => s.classList.remove("active"));
  document
    .querySelectorAll(".admin-nav-item")
    .forEach((n) => n.classList.remove("active"));

  // Mostrar sección seleccionada
  const seccionId = seccion + "Seccion";
  const seccionEl = document.getElementById(seccionId);
  if (seccionEl) seccionEl.classList.add("active");

  // Marcar navegación activa
  const navItem = document.querySelector(`[data-seccion="${seccion}"]`);
  if (navItem) navItem.classList.add("active");

  // Cargar datos según sección
  if (seccion === "mis-telas") cargarMisTelas();
  if (seccion === "stock") cargarStock();
  if (seccion === "pedidos") cargarPedidosPyme();
  if (seccion === "agregar-tela") {
    cargarAlmacenes();
    cargarCategoriasTela();
  }
  if (seccion === "almacenes") {
    cargarMisAlmacenes();
  }
}

// ── Cargar mis telas ─────────────────────────────────────────────
function cargarMisTelas() {
  const tabla = document.getElementById("tablaMisTelas");
  if (!tabla) return;

  tabla.innerHTML =
    '<tr><td colspan="7" class="empty-row">Cargando telas...</td></tr>';

  // [CORRECCIÓN] El archivo real en el servidor se llama
  // obtener_telas_pyme.php (no "obtener_telas.php" — ese nombre choca
  // además con el catálogo público de listar_telas.php/obtener_telas.php
  // si existiera uno). Con el modo desarrollo apagado esta llamada daba
  // 404 y la tabla se quedaba en "Error al cargar telas".
  fetch("../../php/perfiles/pyme/inventario/obtener_telas_pyme.php")
    .then((res) => res.json())
    .then((data) => {
      if (!data.ok) {
        tabla.innerHTML =
          '<tr><td colspan="7" class="empty-row">Error al cargar telas</td></tr>';
        return;
      }

      if (data.telas.length === 0) {
        tabla.innerHTML =
          '<tr><td colspan="7" class="empty-row">No hay telas registradas</td></tr>';
        return;
      }

      tabla.innerHTML = data.telas
        .map((tela) => {
          // ind_activa: se asume que obtener_telas.php ahora también
          // devuelve este campo (ver ALTER de IND_ACTIVA en TAB_TELAS).
          const activa = tela.ind_activa !== false; // por defecto true si no viene
          const botonAccion = activa
            ? `<button class="btn-accion btn-eliminar" data-action="desactivar-tela" data-id="${tela.id_tela}" title="Desactivar">
                           <i class="fas fa-box-archive"></i>
                       </button>`
            : `<button class="btn-accion btn-restaurar" data-action="restaurar-tela" data-id="${tela.id_tela}" title="Restaurar">
                           <i class="fas fa-rotate-left"></i>
                       </button>`;

          return `
                <tr class="${activa ? "" : "fila-inactiva"}">
                    <td><strong>${tela.id_tela}</strong><br><small>${tela.nom_tela}</small></td>
                    <td>${tela.composicion_tela}</td>
                    <td>$${parseFloat(tela.precio_unitario_tela).toLocaleString("es-CO")}</td>
                    <td>${tela.categorias.join(", ")}</td>
                    <td>${tela.colores.map((c) => `<span class="color-dot" data-color="${c.id_color_hexa}" title="${c.nom_color}"></span>`).join("")}</td>
                    <td>${activa ? '<span class="estado-activa">Activa</span>' : '<span class="estado-inactiva">Desactivada</span>'}</td>
                    <td>
                        <button class="btn-accion btn-editar" data-action="abrir-editar-tela" data-id="${tela.id_tela}" title="Editar">
                            <i class="fas fa-edit"></i>
                        </button>
                        ${botonAccion}
                    </td>
                </tr>`;
        })
        .join("");
    })
    .catch((err) => {
      console.error("Error:", err);
      tabla.innerHTML =
        '<tr><td colspan="7" class="empty-row">Error de conexión</td></tr>';
    });
}

// ── Cargar almacenes de la PYME (para el select del formulario) ───
function cargarAlmacenes() {
  const select = document.getElementById("telaAlmacen");
  if (!select) return;

  fetch("../../php/perfiles/pyme/inventario/obtener_almacenes.php")
    .then((res) => res.json())
    .then((data) => {
      if (!data.ok || !data.almacenes || data.almacenes.length === 0) {
        select.innerHTML =
          '<option value="">No tienes almacenes registrados</option>';
        return;
      }

      select.innerHTML =
        '<option value="">Selecciona…</option>' +
        data.almacenes
          .map(
            (a) =>
              `<option value="${a.id_almacen}">${a.nom_almacen} (${a.id_almacen})</option>`,
          )
          .join("");
    })
    .catch((err) => {
      console.error("Error:", err);
      select.innerHTML = '<option value="">Error al cargar almacenes</option>';
    });
}

// ── Cargar categorías de tela (para los checkboxes del paso 1) ────
function cargarCategoriasTela() {
  const cont = document.getElementById("categoriasCheckbox");
  if (!cont) return;

  fetch("../../php/perfiles/pyme/inventario/obtener_categorias_tela.php")
    .then((res) => res.json())
    .then((data) => {
      if (!data.ok || !data.categorias || data.categorias.length === 0) {
        cont.innerHTML =
          '<span class="nota-campo">No hay categorías disponibles</span>';
        return;
      }
      cont.innerHTML = data.categorias
        .map(
          (c) =>
            `<label><input type="checkbox" value="${c.id_categoria}" /> ${c.nom_categoria}</label>`,
        )
        .join("");
    })
    .catch((err) => {
      console.error("Error:", err);
      cont.innerHTML =
        '<span class="nota-campo">Error al cargar categorías</span>';
    });
}

// ── Cargar stock ─────────────────────────────────────────────────
function cargarStock() {
  const tabla = document.getElementById("tablaStock");
  if (!tabla) return;

  tabla.innerHTML =
    '<tr><td colspan="5" class="empty-row">Cargando stock...</td></tr>';

  fetch("../../php/perfiles/pyme/inventario/obtener_stock.php")
    .then((res) => res.json())
    .then((data) => {
      if (!data.ok) {
        tabla.innerHTML =
          '<tr><td colspan="5" class="empty-row">Error al cargar stock</td></tr>';
        return;
      }

      if (data.stock.length === 0) {
        tabla.innerHTML =
          '<tr><td colspan="5" class="empty-row">No hay registros de stock</td></tr>';
        return;
      }

      tabla.innerHTML = data.stock
        .map((item) => {
          const nivel =
            item.cantidad_en_stock <= item.stock_minimo ? "bajo" : "normal";
          return `
                    <tr>
                        <td>${item.id_tela}<br><small>${item.nom_tela}</small></td>
                        <td><span class="color-dot" data-color="${item.id_color_hexa}"></span> ${item.nom_color}</td>
                        <td>${item.id_almacen}</td>
                        <td>${parseFloat(item.cantidad_en_stock).toFixed(2)}</td>
                        <td><span class="stock-nivel ${nivel}">${nivel === "bajo" ? "⚠️ Bajo" : "✓ Normal"}</span></td>
                    </tr>
                `;
        })
        .join("");
    })
    .catch((err) => {
      console.error("Error:", err);
      tabla.innerHTML =
        '<tr><td colspan="5" class="empty-row">Error de conexión</td></tr>';
    });
}

function cargarPedidosPyme() {
    const tabla = document.getElementById("tablaPedidosPyme");
    if (!tabla) return;
    tabla.innerHTML = '<tr><td colspan="6" class="empty-row">Cargando pedidos...</td></tr>';

    if (typeof authFetch !== "function") {
      tabla.innerHTML = '<tr><td colspan="6" class="empty-row">No se cargó la autenticación.</td></tr>';
      return;
    }

    authFetch("perfiles/pyme/obtener_historial_pedidos.php")
      .then(async (res) => {
        const datos = await res.json();
        if (!res.ok || !datos.ok) throw new Error(datos.mensaje || "No se pudieron cargar los pedidos.");
        return datos.pedidos;
      })
      .then((pedidos) => {
        tabla.replaceChildren();
        if (!pedidos.length) {
          tabla.innerHTML = '<tr><td colspan="6" class="empty-row">Aún no tienes pedidos pagados.</td></tr>';
          return;
        }

        pedidos.forEach((pedido) => {
          const fila = document.createElement("tr");
          const valores = [
            pedido.id_pedido,
            pedido.nombre_cliente || pedido.id_cliente,
            pedido.fecha_creacion,
            `$${Number(pedido.total_a_pagar).toLocaleString("es-CO")} COP`,
            pedido.estado_pedido.replace(/_/g, " "),
          ];
          valores.forEach((valor) => {
            const celda = document.createElement("td");
            celda.textContent = valor;
            fila.appendChild(celda);
          });

          const acciones = document.createElement("td");
          const siguiente = {
            CONFIRMADO: ["EN_PREPARACION", "Preparar"],
            EN_PREPARACION: ["ENVIADO", "Marcar enviado"],
            ENVIADO: ["ENTREGADO", "Marcar entregado"],
          }[pedido.estado_pedido];
          if (siguiente) {
            const botonEstado = document.createElement("button");
            botonEstado.type = "button";
            botonEstado.className = "btn-estado-pedido";
            botonEstado.textContent = siguiente[1];
            botonEstado.addEventListener("click", () => cambiarEstadoPedidoPyme(pedido.id_pedido, siguiente[0]));
            acciones.appendChild(botonEstado);
          }
          const botonDetalle = document.createElement("button");
          botonDetalle.type = "button";
          botonDetalle.className = "btn-estado-pedido";
          botonDetalle.textContent = "Detalle";
          botonDetalle.addEventListener("click", () => verDetallePedidoPyme(pedido.id_pedido));
          acciones.appendChild(botonDetalle);
          fila.appendChild(acciones);
          tabla.appendChild(fila);
        });
      })
      .catch((error) => {
        tabla.replaceChildren();
        const fila = document.createElement("tr");
        const celda = document.createElement("td");
        celda.colSpan = 6;
        celda.className = "empty-row";
        celda.textContent = error.message;
        fila.appendChild(celda);
        tabla.appendChild(fila);
      });
}

function cambiarEstadoPedidoPyme(idPedido, estadoNuevo) {
    if (typeof authFetch !== "function") {
      mostrarToastPyme("No se cargó la autenticación.");
      return;
    }
    authFetch("perfiles/pyme/actualizar_estado_pedido.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_pedido: idPedido, estado_nuevo: estadoNuevo }),
    })
      .then(async (res) => {
        const datos = await res.json();
        if (!res.ok || !datos.ok) throw new Error(datos.mensaje || "No se pudo actualizar el pedido.");
        mostrarToastPyme("Estado del pedido actualizado.");
        cargarPedidosPyme();
      })
      .catch((error) => mostrarToastPyme(error.message));
}

function verDetallePedidoPyme(idPedido) {
    const contenedor = document.getElementById("detallePedidoPyme");
    if (!contenedor || typeof authFetch !== "function") return;
    contenedor.hidden = false;
    contenedor.textContent = "Cargando detalle del pedido…";

    authFetch(`perfiles/pyme/obtener_historial_pedidos.php?id_pedido=${encodeURIComponent(idPedido)}`)
      .then(async (res) => {
        const datos = await res.json();
        if (!res.ok || !datos.ok) throw new Error(datos.mensaje || "No se pudo cargar el detalle.");
        return datos.pedido;
      })
      .then((pedido) => {
        contenedor.replaceChildren();
        const titulo = document.createElement("h2");
        titulo.textContent = `Detalle ${pedido.id_pedido}`;
        const envio = document.createElement("p");
        envio.textContent = pedido.envio
          ? `Enviar a ${pedido.envio.nombre_destinatario}, ${pedido.envio.direccion_envio}, ${pedido.envio.nom_ciudad || ""}`
          : "El pedido no tiene dirección de envío registrada.";
        const productos = document.createElement("ul");
        pedido.productos.forEach((item) => {
          const linea = document.createElement("li");
          linea.textContent = `${item.nom_tela} (${item.id_color_hexa}) · ${item.cantidad_solicitada}`;
          productos.appendChild(linea);
        });
        const historialTitulo = document.createElement("h3");
        historialTitulo.textContent = "Historial de estados";
        const historial = document.createElement("ol");
        pedido.historial.forEach((cambio) => {
          const evento = document.createElement("li");
          evento.textContent = `${cambio.estado_nuevo.replace(/_/g, " ")} · ${cambio.fecha_cambio}`;
          historial.appendChild(evento);
        });
        const cerrar = document.createElement("button");
        cerrar.type = "button";
        cerrar.className = "btn-cancelar";
        cerrar.textContent = "Cerrar detalle";
        cerrar.addEventListener("click", () => { contenedor.hidden = true; });
        contenedor.append(titulo, envio, productos, historialTitulo, historial, cerrar);
      })
      .catch((error) => {
        contenedor.textContent = error.message;
      });
}

// ── Colores personalizados (hex exacto que no está en la lista fija) ──
// Se guardan en memoria como {hex, nombre} y viajan aparte en el payload
// (colores_nuevos) para que crear_tela.php los agregue al catálogo
// TAB_COLORES antes de usarlos como variante de la tela.
let coloresPersonalizados = [];

function agregarColorPersonalizado() {
  const hexInput = document.getElementById("colorPersonalizadoHex");
  const nombreInput = document.getElementById("colorPersonalizadoNombre");
  const picker = document.getElementById("colorPersonalizadoPicker");

  let hex = (hexInput.value || picker.value.replace("#", "")).trim().toUpperCase();
  const nombre = nombreInput.value.trim();

  if (!/^[0-9A-F]{6}$/.test(hex)) {
    mostrarToastPyme("El código hexadecimal debe tener 6 caracteres (0-9, A-F).");
    return;
  }
  if (nombre.length < 3 || !/^[A-Za-zÁÉÍÓÚáéíóúÑñ\s]+$/.test(nombre)) {
    mostrarToastPyme("Escribe un nombre válido para el color (solo letras, mín. 3 caracteres).");
    return;
  }
  if (coloresPersonalizados.some((c) => c.hex === hex)) {
    mostrarToastPyme("Ese color ya fue agregado.");
    return;
  }

  coloresPersonalizados.push({ hex, nombre });
  hexInput.value = "";
  nombreInput.value = "";
  renderColoresPersonalizados();
}

function quitarColorPersonalizado(hex) {
  coloresPersonalizados = coloresPersonalizados.filter((c) => c.hex !== hex);
  renderColoresPersonalizados();
}
window.quitarColorPersonalizado = quitarColorPersonalizado;

function renderColoresPersonalizados() {
  const cont = document.getElementById("coloresPersonalizadosLista");
  if (!cont) return;
  cont.innerHTML = coloresPersonalizados
    .map(
      (c) => `
      <label>
        <span class="color-swatch" data-color="${c.hex}"></span>
        ${c.nombre} (#${c.hex})
        <button type="button" class="btn-link" data-action="quitar-color-personalizado" data-hex="${c.hex}">✕</button>
      </label>`,
    )
    .join("");
}

// ── Moderación de contenido (cliente) ──────────────────────────────
// Espejo liviano de torielContieneLenguajeInapropiado() en
// filtro_contenido.php. Es solo para dar feedback inmediato sin esperar
// al servidor — la validación que de verdad protege el catálogo es la del
// backend, porque este chequeo de JS se puede saltar fácilmente. NO borrar
// la validación equivalente en crear_tela.php/actualizar_tela.php aunque
// esta de aquí exista.
const PALABRAS_PROHIBIDAS = [
  "puta", "puto", "mierda", "pendejo", "pendeja", "gonorrea", "malparido",
  "malparida", "hijueputa", "hpta", "marica", "maricon", "verga", "coño",
  "cabron", "cabrona", "imbecil", "idiota", "estupido", "estupida",
  "gilipollas", "zorra", "perra", "culiado", "culiada",
];

function normalizarTextoModeracion(texto) {
  return (texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // quita acentos
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/(.)\1{2,}/g, "$1");
}

function contieneLenguajeInapropiado(texto) {
  const normalizado = normalizarTextoModeracion(texto).replace(/\s/g, "");
  return PALABRAS_PROHIBIDAS.some((p) =>
    normalizado.includes(normalizarTextoModeracion(p).replace(/\s/g, "")),
  );
}

// ── Guardar tela ─────────────────────────────────────────────────
function guardarTela() {
  const form = document.getElementById("formAgregarTela");
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const inputImagen = document.getElementById("telaImagenArchivo");
  if (!inputImagen || !inputImagen.files || !inputImagen.files[0]) {
    mostrarToastPyme("Adjunta una foto de la tela antes de guardar.");
    return;
  }

  const nombreCampo = document.getElementById("telaNombre").value;
  const descripcionCampo = document.getElementById("telaDescripcion").value;
  if (
    contieneLenguajeInapropiado(nombreCampo) ||
    contieneLenguajeInapropiado(descripcionCampo)
  ) {
    mostrarToastPyme(
      "✗ El nombre o la descripción contienen lenguaje no permitido. Corrígelo para continuar.",
    );
    return;
  }

  // Obtener categorías seleccionadas
  const categorias = [];
  document
    .querySelectorAll("#categoriasCheckbox input:checked")
    .forEach((cb) => {
      categorias.push(parseInt(cb.value));
    });

  if (categorias.length === 0) {
    mostrarToastPyme("Selecciona al menos una categoría");
    return;
  }

  // Obtener colores seleccionados
  const colores = [];
  document.querySelectorAll("#coloresCheckbox input:checked").forEach((cb) => {
    colores.push(cb.value);
  });

  // Los colores personalizados (hex exacto agregado a mano) también cuentan
  // como "al menos un color", además de los checkboxes del catálogo fijo.
  if (colores.length === 0 && coloresPersonalizados.length === 0) {
    mostrarToastPyme("Selecciona al menos un color");
    return;
  }
  colores.push(...coloresPersonalizados.map((c) => c.hex));

  // Estampado: si aplica, el detalle se agrega al nombre de la tela (no hay
  // columna aparte para esto en TAB_TELAS) y TIPO_PATRON viaja como
  // 'estampada' para que quede reflejado en el catálogo público.
  const tipoPatron = document.getElementById("telaTipoPatron").value;
  let nomTela = document.getElementById("telaNombre").value.trim();
  if (tipoPatron === "estampada") {
    const detalle = document.getElementById("telaEstampadoDetalle").value.trim();
    if (detalle) nomTela = `${nomTela} (Estampado: ${detalle})`;
  }

  const tela = {
    id_tela: document.getElementById("telaId").value,
    nom_tela: nomTela,
    id_unidad_medida: document.getElementById("telaUnidad").value,
    composicion_tela: document.getElementById("telaComposicion").value,
    ancho_util: parseFloat(document.getElementById("telaAncho").value),
    gramaje_tela: parseInt(document.getElementById("telaGramaje").value),
    precio_unitario_tela: parseFloat(
      document.getElementById("telaPrecio").value,
    ),
    ind_iva: document.getElementById("telaIva").value === "true",
    categorias: categorias,
    colores: colores,
    colores_nuevos: coloresPersonalizados, // [{hex, nombre}] pendientes de existir en TAB_COLORES
    tipo_patron: tipoPatron,
    descripcion: document.getElementById("telaDescripcion").value,
    visibilidad: document.getElementById("telaVisibilidad")?.value || "publica",
  };

  // multipart/form-data porque puede llevar el archivo de imagen; el resto
  // de los datos viaja como JSON dentro del campo "payload" (ver
  // crear_tela.php).
  const formData = new FormData();
  formData.append("payload", JSON.stringify(tela));
  formData.append("imagen", inputImagen.files[0]); // ya validado como obligatorio arriba

  fetch("../../php/perfiles/pyme/inventario/crear_tela.php", {
    method: "POST",
    body: formData,
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.ok) {
        mostrarToastPyme("✓ Tela creada. Ahora registra su stock inicial.");
        form.reset();
        document.getElementById("telaImagenPreview").classList.add("hidden");
        document.getElementById("telaEstampadoDetalleGrupo").classList.add("hidden");
        coloresPersonalizados = [];
        renderColoresPersonalizados();
        abrirModalStockInicial(data.id_tela, data.colores);
      } else {
        mostrarToastPyme(
          "✗ Error: " + (data.mensaje || "No se pudo crear la tela"),
        );
      }
    })
    .catch((err) => {
      console.error("Error:", err);
      mostrarToastPyme("✗ Error de conexión");
    });
}

// ═══════════════════════════════════════════════════════════════
// PASO 2: STOCK INICIAL (proveedor + almacén + umbrales por color)
// ═══════════════════════════════════════════════════════════════

let stockInicialTelaActual = null; // id_tela pendiente de recibir stock

// ── Abrir el modal justo después de crear la tela ─────────────────
function abrirModalStockInicial(idTela, colores) {
  stockInicialTelaActual = idTela;

  document.getElementById("stockInicialTelaInfo").textContent =
    `Tela: ${idTela} — define cuánto stock inicial tiene cada color.`;

  const tbody = document.getElementById("tablaStockInicialColores");
  tbody.innerHTML = (colores || [])
    .map(
      (color) => `
        <tr data-color="${color}">
          <td><span class="color-dot" data-color="${color}"></span> #${color}</td>
          <td><input type="number" class="form-input col-cantidad" min="0" step="0.01" placeholder="100" /></td>
          <td><input type="number" class="form-input col-precio" min="0" step="0.01" placeholder="15000" /></td>
          <td><input type="number" class="form-input col-stockmin" min="0" step="0.01" placeholder="10" /></td>
          <td><input type="number" class="form-input col-puntoreorden" min="0" step="0.01" placeholder="20" /></td>
          <td><input type="number" class="form-input col-stockmax" min="0" step="0.01" placeholder="200" /></td>
        </tr>`,
    )
    .join("");

  cargarProveedores();
  cargarAlmacenesParaStock();
  cargarDepartamentos();
  document.getElementById("formNuevoProveedor").classList.add("hidden");
  document.getElementById("formNuevoAlmacen").classList.add("hidden");
  document.getElementById("modalStockInicial").classList.add("active");
}

function cerrarModalStockInicial() {
  document.getElementById("modalStockInicial").classList.remove("active");
}

// ── "Omitir por ahora": la tela ya quedó creada, el stock se puede
//    registrar después desde la sección Stock. ─────────────────────
function omitirStockInicial() {
  cerrarModalStockInicial();
  cambiarSeccion("mis-telas");
}

// ── Cargar proveedores propios en el <select> del modal ───────────
function cargarProveedores() {
  const select = document.getElementById("stockProveedor");
  fetch("../../php/perfiles/pyme/inventario/obtener_proveedores.php")
    .then((res) => res.json())
    .then((data) => {
      if (!data.ok || !data.proveedores || data.proveedores.length === 0) {
        select.innerHTML =
          '<option value="">Sin proveedores — crea uno abajo</option>';
        return;
      }
      select.innerHTML =
        '<option value="">Selecciona…</option>' +
        data.proveedores
          .map(
            (p) =>
              `<option value="${p.id_proveedor}">${p.nom_proveedor} (${p.nom_ciudad})</option>`,
          )
          .join("");
    })
    .catch((err) => console.error("Error:", err));
}

// ── Cargar almacenes propios en el <select> del modal ──────────────
function cargarAlmacenesParaStock() {
  const select = document.getElementById("stockAlmacen");
  fetch("../../php/perfiles/pyme/inventario/obtener_almacenes.php")
    .then((res) => res.json())
    .then((data) => {
      if (!data.ok || !data.almacenes || data.almacenes.length === 0) {
        select.innerHTML =
          '<option value="">Sin almacenes — crea uno abajo</option>';
        return;
      }
      select.innerHTML =
        '<option value="">Selecciona…</option>' +
        data.almacenes
          .map(
            (a) => `<option value="${a.id_almacen}">${a.nom_almacen}</option>`,
          )
          .join("");
    })
    .catch((err) => console.error("Error:", err));
}

// ── Departamento → Ciudad en cascada ───────────────────────────────
// Los 3 pares de <select> (proveedor nuevo, almacén nuevo inline, almacén
// nuevo en "Mis Almacenes") comparten la misma lógica: se listan TODOS los
// departamentos de una vez, y la ciudad solo se habilita/llena cuando ya
// se eligió un departamento (evita mostrar 1000+ ciudades de Colombia en
// un único <select> plano).
const MAPA_DEPARTAMENTO_CIUDAD = {
  nuevoProvDepartamento: "nuevoProvCiudad",
  nuevoAlmDepartamento: "nuevoAlmCiudad",
  nuevoAlmDepartamentoPagina: "nuevoAlmCiudadPagina",
};

// ── Cargar el catálogo de departamentos en los 3 <select> ─────────
function cargarDepartamentos() {
  const selects = Object.keys(MAPA_DEPARTAMENTO_CIUDAD)
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  selects.forEach((s) => (s.innerHTML = '<option value="">Cargando departamentos...</option>'));

  fetch("../../php/api/departamentos.php")
    .then((res) => {
      // Si el servidor responde con error HTTP (404, 500, ruta mal
      // configurada, etc.), lo dejamos explícito en vez de que falle
      // silenciosamente al intentar leer JSON de una respuesta que no lo es.
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} al pedir departamentos.php`);
      }
      return res.text();
    })
    .then((texto) => {
      let data;
      try {
        data = JSON.parse(texto);
      } catch (e) {
        // Esto pasa casi siempre porque PHP imprimió un warning/notice
        // ANTES del json_encode (ej. display_errors activo en el server,
        // o una ruta de require_once rota) y eso corrompe la respuesta.
        // Se deja el texto crudo en consola para poder diagnosticarlo.
        console.error("departamentos.php no devolvió JSON válido:", texto);
        throw new Error("Respuesta no válida de departamentos.php");
      }
      if (!data.ok || !data.departamentos) {
        throw new Error(data.mensaje || "departamentos.php respondió ok:false");
      }
      const opciones =
        '<option value="">Selecciona…</option>' +
        data.departamentos
          .map(
            (d) =>
              `<option value="${d.id_departamento}">${d.nom_departamento}</option>`,
          )
          .join("");
      selects.forEach((s) => (s.innerHTML = opciones));
    })
    .catch((err) => {
      console.error("Error cargando departamentos:", err);
      selects.forEach(
        (s) =>
          (s.innerHTML =
            '<option value="">Error al cargar — revisa la consola</option>'),
      );
      mostrarToastPyme("✗ No se pudieron cargar los departamentos");
    });
}

// ── Cargar las ciudades del departamento elegido en un <select> puntual ──
// idSelectDepartamento: el id del <select> de departamento que disparó el
// cambio (onchange). A partir de MAPA_DEPARTAMENTO_CIUDAD se resuelve cuál
// es su <select> de ciudad hermano.
function cargarCiudadesPorDepartamento(idSelectDepartamento) {
  const idSelectCiudad = MAPA_DEPARTAMENTO_CIUDAD[idSelectDepartamento];
  const selectDepto = document.getElementById(idSelectDepartamento);
  const selectCiudad = document.getElementById(idSelectCiudad);
  if (!selectDepto || !selectCiudad) return;

  const idDepartamento = selectDepto.value;
  if (!idDepartamento) {
    selectCiudad.innerHTML =
      '<option value="">Elige un departamento primero</option>';
    selectCiudad.disabled = true;
    return;
  }

  selectCiudad.disabled = true;
  selectCiudad.innerHTML = '<option value="">Cargando ciudades...</option>';

  fetch(
    `../../php/api/ciudades.php?id_departamento=${encodeURIComponent(idDepartamento)}`,
  )
    .then((res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} al pedir ciudades.php`);
      }
      return res.text();
    })
    .then((texto) => {
      let data;
      try {
        data = JSON.parse(texto);
      } catch (e) {
        console.error("ciudades.php no devolvió JSON válido:", texto);
        throw new Error("Respuesta no válida de ciudades.php");
      }
      if (!data.ok) {
        throw new Error(data.mensaje || "ciudades.php respondió ok:false");
      }
      if (!data.ciudades || data.ciudades.length === 0) {
        selectCiudad.innerHTML =
          '<option value="">Sin ciudades para este departamento</option>';
        return;
      }
      selectCiudad.innerHTML =
        '<option value="">Selecciona…</option>' +
        data.ciudades
          .map((c) => `<option value="${c.id_ciudad}">${c.nom_ciudad}</option>`)
          .join("");
      selectCiudad.disabled = false;
    })
    .catch((err) => {
      console.error("Error cargando ciudades:", err);
      selectCiudad.innerHTML = '<option value="">Error al cargar ciudades</option>';
      mostrarToastPyme("✗ No se pudieron cargar las ciudades");
    });
}

// ═══════════════════════════════════════════════════════════════
// VALIDACIONES compartidas (almacén y proveedor usan las mismas reglas
// de dirección/teléfono, así que viven en un solo lugar).
// ═══════════════════════════════════════════════════════════════

// Dirección: al menos 4 letras (para que sea un texto real, no solo
// números) y al menos 3 dígitos (todo punto físico en Colombia lleva
// número de calle/carrera y número de puerta, ej. "Cra 45 # 12-30").
function direccionEsValida(direccion) {
  const letras = (direccion.match(/[A-Za-zÁÉÍÓÚáéíóúÑñÜü]/g) || []).length;
  const digitos = (direccion.match(/\d/g) || []).length;
  return letras >= 4 && digitos >= 3;
}

// Teléfono celular colombiano: siempre empieza en 3 y tiene 10 dígitos.
function telefonoColombianoEsValido(telefono) {
  return /^3\d{9}$/.test(telefono);
}

function correoEsValido(correo) {
  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(correo);
}

// NIT/documento del proveedor: 6 a 10 dígitos, con guion de verificación
// opcional (mismo patrón que TAB_PROVEEDORES.ID_PROVEEDOR en la BD).
function nitProveedorEsValido(nit) {
  return /^\d{6,10}(-\d)?$/.test(nit);
}

// ── Validación completa del formulario de proveedor nuevo ─────────
function validarDatosProveedor(proveedor) {
  if (!nitProveedorEsValido(proveedor.id_proveedor)) {
    mostrarToastPyme(
      "El NIT/Documento debe tener de 6 a 10 dígitos (guion de verificación opcional).",
    );
    return false;
  }
  if (proveedor.nom_proveedor.length < 2) {
    mostrarToastPyme("Escribe el nombre del proveedor.");
    return false;
  }
  if (!proveedor.id_ciudad) {
    mostrarToastPyme("Selecciona el departamento y la ciudad del proveedor.");
    return false;
  }
  if (!direccionEsValida(proveedor.direccion_prov)) {
    mostrarToastPyme(
      "La dirección del proveedor debe incluir al menos 4 letras y 3 números (ej: Cra 45 # 12-30).",
    );
    return false;
  }
  if (!telefonoColombianoEsValido(proveedor.telefono_prov)) {
    mostrarToastPyme(
      "El teléfono debe ser un celular colombiano: empieza en 3 y tiene 10 dígitos.",
    );
    return false;
  }
  if (!correoEsValido(proveedor.correo_prov)) {
    mostrarToastPyme("Escribe un correo válido para el proveedor.");
    return false;
  }
  return true;
}

// ── Validación completa del formulario de almacén (compartida por los
//    3 formularios: inline del modal de stock, "Mis Almacenes" y, si se
//    reutiliza en el futuro, cualquier otro punto de alta). ────────
function validarDatosAlmacen(almacen) {
  if (!almacen.nom_almacen) {
    mostrarToastPyme("Escribe el nombre del almacén.");
    return false;
  }
  if (!almacen.id_ciudad) {
    mostrarToastPyme("Selecciona el departamento y la ciudad del almacén.");
    return false;
  }
  if (!direccionEsValida(almacen.direccion_almacen)) {
    mostrarToastPyme(
      "La dirección del almacén debe incluir al menos 4 letras y 3 números (ej: Cra 45 # 12-30).",
    );
    return false;
  }
  if (
    almacen.telefono_almacen !== "" &&
    !telefonoColombianoEsValido(almacen.telefono_almacen)
  ) {
    mostrarToastPyme(
      "El teléfono del almacén debe ser un celular colombiano: empieza en 3 y tiene 10 dígitos.",
    );
    return false;
  }
  return true;
}

function toggleFormNuevoProveedor() {
  const div = document.getElementById("formNuevoProveedor");
  div.classList.toggle("hidden");
}

function toggleFormNuevoAlmacen() {
  const div = document.getElementById("formNuevoAlmacen");
  div.classList.toggle("hidden");
}

// ── Crear proveedor sin salir del modal de stock inicial ───────────
function crearProveedorInline() {
  const proveedor = {
    id_proveedor: document.getElementById("nuevoProvNit").value.trim(),
    nom_proveedor: document.getElementById("nuevoProvNombre").value.trim(),
    id_ciudad: document.getElementById("nuevoProvCiudad").value,
    telefono_prov: document.getElementById("nuevoProvTelefono").value.trim(),
    direccion_prov: document.getElementById("nuevoProvDireccion").value.trim(),
    correo_prov: document.getElementById("nuevoProvCorreo").value.trim(),
  };

  if (!validarDatosProveedor(proveedor)) return;

  fetch("../../php/perfiles/pyme/inventario/registrar_proveedor.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(proveedor),
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.ok) {
        mostrarToastPyme("✓ Proveedor creado");
        toggleFormNuevoProveedor();
        [
          "nuevoProvNit",
          "nuevoProvNombre",
          "nuevoProvTelefono",
          "nuevoProvDireccion",
          "nuevoProvCorreo",
        ].forEach((id) => (document.getElementById(id).value = ""));
        document.getElementById("nuevoProvDepartamento").value = "";
        document.getElementById("nuevoProvCiudad").innerHTML =
          '<option value="">Elige un departamento primero</option>';
        document.getElementById("nuevoProvCiudad").disabled = true;
        cargarProveedores();
        setTimeout(() => {
          document.getElementById("stockProveedor").value =
            data.id_proveedor;
        }, 300);
      } else {
        mostrarToastPyme(
          "✗ Error: " + (data.mensaje || "No se pudo crear el proveedor"),
        );
      }
    })
    .catch((err) => {
      console.error("Error:", err);
      mostrarToastPyme("✗ Error de conexión");
    });
}

// ── Crear almacén sin salir del modal de stock inicial ─────────────
function crearAlmacenInline() {
  const almacen = {
    nom_almacen: document.getElementById("nuevoAlmNombre").value.trim(),
    tipo_almacen: document.getElementById("nuevoAlmTipo").value,
    id_ciudad: document.getElementById("nuevoAlmCiudad").value,
    direccion_almacen: document.getElementById("nuevoAlmDireccion").value.trim(),
    telefono_almacen: document.getElementById("nuevoAlmTelefono").value.trim(),
  };

  if (!validarDatosAlmacen(almacen)) return;

  fetch("../../php/perfiles/pyme/inventario/registrar_almacenes.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(almacen),
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.ok) {
        mostrarToastPyme("✓ Almacén creado");
        toggleFormNuevoAlmacen();
        cargarAlmacenesParaStock();
        cargarAlmacenes(); // refresca también el catálogo global de almacenes de la PYME
        setTimeout(() => {
          document.getElementById("stockAlmacen").value = data.id_almacen;
        }, 300);
      } else {
        mostrarToastPyme(
          "✗ Error: " + (data.mensaje || "No se pudo crear el almacén"),
        );
      }
    })
    .catch((err) => {
      console.error("Error:", err);
      mostrarToastPyme("✗ Error de conexión");
    });
}

// ── Mis Almacenes: listar (sección propia, independiente del flujo de
//    "crear tela") ──────────────────────────────────────────────────
function cargarMisAlmacenes() {
  const tabla = document.getElementById("tablaMisAlmacenes");
  if (!tabla) return;

  tabla.innerHTML =
    '<tr><td colspan="6" class="empty-row">Cargando almacenes...</td></tr>';

  fetch("../../php/perfiles/pyme/inventario/obtener_almacenes.php")
    .then((res) => res.json())
    .then((data) => {
      if (!data.ok) {
        tabla.innerHTML =
          '<tr><td colspan="6" class="empty-row">Error al cargar almacenes</td></tr>';
        return;
      }

      if (!data.almacenes || data.almacenes.length === 0) {
        tabla.innerHTML =
          '<tr><td colspan="6" class="empty-row">Todavía no tienes almacenes registrados</td></tr>';
        return;
      }

      const tipoLabel = { PT: "Producto Terminado", TR: "Tránsito / Materia Prima" };

      tabla.innerHTML = data.almacenes
        .map(
          (a) => `
                <tr>
                    <td><strong>${a.id_almacen}</strong></td>
                    <td>${a.nom_almacen}</td>
                    <td>${tipoLabel[a.tipo_almacen] || a.tipo_almacen}</td>
                    <td>${a.nom_ciudad || "—"}</td>
                    <td>${a.direccion_almacen || "—"}</td>
                    <td>${a.telefono_almacen || "—"}</td>
                </tr>`,
        )
        .join("");
    })
    .catch((err) => {
      console.error("Error:", err);
      tabla.innerHTML =
        '<tr><td colspan="6" class="empty-row">Error de conexión</td></tr>';
    });
}

// ── Modal "Nuevo Almacén" (sección Mis Almacenes) ──────────────────
function abrirModalNuevoAlmacen() {
  document.getElementById("modalNuevoAlmacen").classList.add("active");
  // Se recarga cada vez que se abre (en vez de confiar en que ya haya
  // cargado antes) para que, si el primer intento falló por lo que sea,
  // el usuario no quede con un <select> vacío sin poder reintentar.
  cargarDepartamentos();
}

function cerrarModalNuevoAlmacen() {
  document.getElementById("modalNuevoAlmacen").classList.remove("active");
}

// ── Mis Almacenes: crear ────────────────────────────────────────────
function crearAlmacenPagina() {
  const almacen = {
    nom_almacen: document.getElementById("nuevoAlmNombrePagina").value.trim(),
    tipo_almacen: document.getElementById("nuevoAlmTipoPagina").value,
    id_ciudad: document.getElementById("nuevoAlmCiudadPagina").value,
    direccion_almacen: document
      .getElementById("nuevoAlmDireccionPagina")
      .value.trim(),
    telefono_almacen: document
      .getElementById("nuevoAlmTelefonoPagina")
      .value.trim(),
  };

  if (!validarDatosAlmacen(almacen)) return;

  fetch("../../php/perfiles/pyme/inventario/registrar_almacenes.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(almacen),
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.ok) {
        mostrarToastPyme(`✓ Almacén "${data.nom_almacen}" creado`);
        document.getElementById("nuevoAlmNombrePagina").value = "";
        document.getElementById("nuevoAlmDireccionPagina").value = "";
        document.getElementById("nuevoAlmTelefonoPagina").value = "";
        document.getElementById("nuevoAlmDepartamentoPagina").value = "";
        document.getElementById("nuevoAlmCiudadPagina").innerHTML =
          '<option value="">Elige un departamento primero</option>';
        document.getElementById("nuevoAlmCiudadPagina").disabled = true;
        cerrarModalNuevoAlmacen();
        cargarMisAlmacenes();
        // Refresca también los selects de almacén de los otros flujos
        // (Agregar Tela, Stock Inicial) para que el almacén recién creado
        // esté disponible de inmediato sin recargar la página.
        cargarAlmacenes();
        cargarAlmacenesParaStock();
      } else {
        mostrarToastPyme(
          "✗ Error: " + (data.mensaje || "No se pudo crear el almacén"),
        );
      }
    })
    .catch((err) => {
      console.error("Error:", err);
      mostrarToastPyme("✗ Error de conexión");
    });
}

// ── Enviar el ingreso de stock inicial (ingreso_stock.php) ─────────
function guardarStockInicial() {
  const idProveedor = document.getElementById("stockProveedor").value;
  const idAlmacen = document.getElementById("stockAlmacen").value;

  if (!idProveedor || !idAlmacen) {
    mostrarToastPyme("Selecciona proveedor y almacén");
    return;
  }

  const filas = document.querySelectorAll(
    "#tablaStockInicialColores tr[data-color]",
  );
  const detalles = [];
  for (const fila of filas) {
    const color = fila.dataset.color;
    const cantidad = fila.querySelector(".col-cantidad").value;
    const precio = fila.querySelector(".col-precio").value;
    const stockMin = fila.querySelector(".col-stockmin").value;
    const puntoReorden = fila.querySelector(".col-puntoreorden").value;
    const stockMax = fila.querySelector(".col-stockmax").value;

    if (!cantidad || !precio || !stockMin || !puntoReorden || !stockMax) {
      mostrarToastPyme(`Completa todos los campos del color #${color}`);
      return;
    }
    // Regla de negocio de TAB_INVENTARIOS (CHK_LOGICA_ALERTAS): validarla
    // aquí también da feedback inmediato, aunque la BD la vuelve a exigir.
    if (
      !(
        parseFloat(stockMin) < parseFloat(puntoReorden) &&
        parseFloat(puntoReorden) < parseFloat(stockMax)
      )
    ) {
      mostrarToastPyme(
        `Color #${color}: debe cumplirse Stock mínimo < Punto reorden < Stock máximo`,
      );
      return;
    }

    detalles.push({
      id_tela: stockInicialTelaActual,
      id_color_hexa: color,
      cantidad_ingresada: parseFloat(cantidad),
      precio_compra: parseFloat(precio),
      stock_minimo: parseFloat(stockMin),
      punto_reorden: parseFloat(puntoReorden),
      stock_maximo: parseFloat(stockMax),
    });
  }

  if (detalles.length === 0) {
    mostrarToastPyme("No hay colores para registrar stock");
    return;
  }

  fetch("../../php/perfiles/pyme/inventario/ingreso_stock.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id_proveedor: idProveedor,
      id_almacen: idAlmacen,
      detalles: detalles,
    }),
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.ok) {
        mostrarToastPyme("✓ Stock inicial registrado");
        cerrarModalStockInicial();
        cambiarSeccion("mis-telas");
        cargarStock();
      } else {
        mostrarToastPyme(
          "✗ Error: " + (data.mensaje || "No se pudo registrar el stock"),
        );
      }
    })
    .catch((err) => {
      console.error("Error:", err);
      mostrarToastPyme("✗ Error de conexión");
    });
}

// ── Abrir modal editar tela ───────────────────────────────────────
function abrirEditarTela(idTela) {
  fetch(`../../php/perfiles/pyme/inventario/obtener_tela.php?id=${encodeURIComponent(idTela)}`)
    .then((res) => res.json())
    .then((data) => {
      if (!data.ok) {
        mostrarToastPyme("✗ Error al cargar tela");
        return;
      }

      const tela = data.tela;
      document.getElementById("editarTelaId").value = tela.id_tela;
      document.getElementById("editarTelaNombre").value = tela.nom_tela;
      document.getElementById("editarTelaPrecio").value =
        tela.precio_unitario_tela;
      document.getElementById("editarTelaIva").value = tela.ind_iva
        ? "true"
        : "false";
      document.getElementById("editarTelaDescripcion").value =
        tela.descripcion_tela || "";
      const selectVisibilidad = document.getElementById("editarTelaVisibilidad");
      if (selectVisibilidad) {
        selectVisibilidad.value = tela.ind_activa === false ? "privada" : "publica";
      }

      document.getElementById("modalEditarTela").classList.add("active");
    })
    .catch((err) => {
      console.error("Error:", err);
      mostrarToastPyme("✗ Error de conexión");
    });
}

// ── Cerrar modal editar tela ───────────────────────────────────────
function cerrarModalEditarTela() {
  document.getElementById("modalEditarTela").classList.remove("active");
}

// ── Actualizar tela ───────────────────────────────────────────────
function actualizarTela() {
  const idTela = document.getElementById("editarTelaId").value;
  const nombre = document.getElementById("editarTelaNombre").value;
  const precio = parseFloat(document.getElementById("editarTelaPrecio").value);
  const iva = document.getElementById("editarTelaIva").value === "true";
  const descripcion = document.getElementById("editarTelaDescripcion").value;
  const visibilidad =
    document.getElementById("editarTelaVisibilidad")?.value || "publica";

  if (
    contieneLenguajeInapropiado(nombre) ||
    contieneLenguajeInapropiado(descripcion)
  ) {
    mostrarToastPyme(
      "✗ El nombre o la descripción contienen lenguaje no permitido. Corrígelo para continuar.",
    );
    return;
  }

  // FormData (no JSON puro) para poder mandar también la foto nueva, igual
  // que guardarTela(). El campo "imagen" solo se agrega si el usuario
  // seleccionó un archivo; si lo deja vacío, actualizar_tela.php conserva
  // la foto actual (no la borra).
  const formData = new FormData();
  formData.append(
    "payload",
    JSON.stringify({
      id_tela: idTela,
      nom_tela: nombre,
      precio_unitario_tela: precio,
      ind_iva: iva,
      descripcion_tela: descripcion,
      visibilidad: visibilidad,
    }),
  );
  const inputImagenEditar = document.getElementById("editarTelaImagenArchivo");
  if (inputImagenEditar && inputImagenEditar.files && inputImagenEditar.files[0]) {
    formData.append("imagen", inputImagenEditar.files[0]);
  }

  fetch("../../php/perfiles/pyme/inventario/actualizar_tela.php", {
    method: "POST",
    body: formData,
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.ok) {
        mostrarToastPyme("✓ Tela actualizada");
        cerrarModalEditarTela();
        cargarMisTelas();
      } else {
        mostrarToastPyme(
          "✗ Error: " + (data.mensaje || "No se pudo actualizar"),
        );
      }
    })
    .catch((err) => {
      console.error("Error:", err);
      mostrarToastPyme("✗ Error de conexión");
    });
}

// ── Desactivar tela (antes eliminaba de verdad; ahora es reversible) ──
function desactivarTela(idTela) {
  if (
    !confirm(
      `¿Desactivar la tela ${idTela}? Dejará de mostrarse en el catálogo, pero podrás restaurarla luego.`,
    )
  ) {
    return;
  }

  fetch("../../php/perfiles/pyme/inventario/desactivar_tela.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_tela: idTela }),
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.ok) {
        mostrarToastPyme("✓ Tela desactivada");
        cargarMisTelas();
        cargarStock();
      } else {
        mostrarToastPyme(
          "✗ Error: " + (data.mensaje || "No se pudo desactivar"),
        );
      }
    })
    .catch((err) => {
      console.error("Error:", err);
      mostrarToastPyme("✗ Error de conexión");
    });
}

// ── Restaurar una tela previamente desactivada ────────────────────
function restaurarTela(idTela) {
  fetch("../../php/perfiles/pyme/inventario/restaurar_tela.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_tela: idTela }),
  })
    .then((res) => res.json())
    .then((data) => {
      if (data.ok) {
        mostrarToastPyme("✓ Tela restaurada");
        cargarMisTelas();
        cargarStock();
      } else {
        mostrarToastPyme(
          "✗ Error: " + (data.mensaje || "No se pudo restaurar"),
        );
      }
    })
    .catch((err) => {
      console.error("Error:", err);
      mostrarToastPyme("✗ Error de conexión");
    });
}

// ── Logout PYME ───────────────────────────────────────────────────
function logoutPyme() {
  localStorage.removeItem("toriel_sesion");
  // [CORRECCIÓN] "../index.html" resolvía a .../html/index.html (no
  // existe) — index.html está en la raíz del proyecto, dos niveles arriba
  // de .../html/perfiles/.
  window.location.href = "../../index.html";
}

// ── Toast ─────────────────────────────────────────────────────────
function mostrarToastPyme(msg, duracion = 3000) {
  const toast = document.getElementById("pymeToast");
  if (!toast) return;

  toast.textContent = msg;
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, duracion);
}

// ── Preview de imagen de tela (antes vivía inline en perfilpyme.html) ──
// Vista previa inmediata en el navegador (no sube el archivo todavía).
// La subida real del archivo (a un endpoint tipo POST /api/telas/imagen o a
// un bucket de almacenamiento) y el guardado de la URL resultante en
// TAB_TELAS.URL_IMAGEN debe hacerse en guardarTela() / actualizarTela(),
// enviando el archivo como FormData (multipart), ya que un
// <input type="file"> no puede convertirse directamente en un VARCHAR.
function previsualizarImagenTela(input, idPreview) {
  const preview = document.getElementById(idPreview);
  if (!input.files || !input.files[0]) {
    preview.classList.add("hidden");
    preview.src = "";
    return;
  }
  const archivo = input.files[0];
  if (archivo.size > 5 * 1024 * 1024) {
    alert("La imagen supera los 5MB permitidos.");
    input.value = "";
    preview.classList.add("hidden");
    return;
  }
  const lector = new FileReader();
  lector.onload = (e) => {
    preview.src = e.target.result;
    preview.classList.remove("hidden");
  };
  lector.readAsDataURL(archivo);
}
window.previsualizarImagenTela = previsualizarImagenTela;