(function () {
  "use strict";

  var ref = new URLSearchParams(location.search).get("ref");
  var estadoUrl = "compra/epayco_estado.php?id_pedido=" + encodeURIComponent(ref || "");
  var botonPagar = document.getElementById("btnPagar");
  var botonActualizar = document.getElementById("btnActualizar");
  var mensaje = document.getElementById("estado");
  var datosPedido = null;
  var refrescos = 0;

  function cop(valor) {
    return "$ " + Number(valor).toLocaleString("es-CO", { maximumFractionDigits: 2 }) + " COP";
  }

  function llamar(ruta, opciones) {
    if (typeof authFetch !== "function") {
      return Promise.reject(new Error("No se pudo cargar la autenticación."));
    }
    return authFetch(ruta, opciones || {}).then(function (respuesta) {
      return respuesta.json().then(function (datos) {
        if (!respuesta.ok || !datos.ok) {
          throw new Error(datos.mensaje || "No se pudo consultar el pedido.");
        }
        return datos;
      });
    });
  }

  function mostrarEstado(datos) {
    var pago = datos.pago || {};
    if (datos.pedido.estado_pedido === "CONFIRMADO") {
      mensaje.textContent = "Pago aprobado. Factura: " + (pago.id_factura_codigo || "en proceso") + ".";
      botonPagar.disabled = true;
      botonPagar.textContent = "Pedido confirmado";
      return;
    }
    if (pago.estado === "PENDING") {
      mensaje.textContent = "El pago está pendiente de confirmación por ePayco. Puedes actualizar el estado en unos momentos.";
      botonPagar.disabled = true;
      botonPagar.textContent = "Pago pendiente";
      botonActualizar.hidden = false;
      return;
    }
    if (pago.estado === "DECLINED" || pago.estado === "ERROR" || pago.estado === "VOIDED") {
      mensaje.textContent = "El pago no fue aprobado. Puedes intentarlo de nuevo.";
      botonPagar.disabled = false;
      botonPagar.textContent = "Reintentar con ePayco";
      return;
    }
    if (datos.pedido.estado_pedido !== "PENDIENTE_PAGO") {
      mensaje.textContent = "El pedido ya no admite pagos (estado: " + datos.pedido.estado_pedido + ").";
      botonPagar.disabled = true;
      return;
    }
    mensaje.textContent = "Tu pedido está listo para pagar.";
    botonPagar.disabled = false;
  }

  function cargarPedido() {
    return llamar(estadoUrl).then(function (datos) {
      datosPedido = datos;
      document.getElementById("vendedor").textContent = "Vendido por " + datos.pedido.nom_pyme + " · Pedido " + datos.pedido.id_pedido;
      document.getElementById("total").textContent = cop(datos.pedido.total_a_pagar);
      document.getElementById("items").replaceChildren();
      datos.items.forEach(function (item) {
        var li = document.createElement("li");
        var nombre = document.createElement("span");
        var importe = document.createElement("span");
        nombre.textContent = item.nom_tela + " · " + Number(item.cantidad_solicitada) + " × " + cop(item.precio_unitario);
        importe.textContent = cop(Number(item.cantidad_solicitada) * Number(item.precio_unitario));
        li.append(nombre, importe);
        document.getElementById("items").appendChild(li);
      });
      mostrarEstado(datos);
      return datos;
    }).catch(function (error) {
      mensaje.textContent = error.message;
      botonPagar.disabled = true;
      throw error;
    });
  }

  function actualizarTrasRetorno() {
    if (refrescos >= 12 || !datosPedido || datosPedido.pedido.estado_pedido === "CONFIRMADO") return;
    refrescos += 1;
    window.setTimeout(function () {
      cargarPedido().then(function (datos) {
        if (datos.pago.estado === "PENDING" || datos.pedido.estado_pedido === "PENDIENTE_PAGO") {
          actualizarTrasRetorno();
        }
      }).catch(function () {});
    }, 2500);
  }

  function abrirCheckout(session) {
    if (typeof ePayco === "undefined" || !ePayco.checkout) {
      throw new Error("No se cargó el checkout de ePayco. Recarga la página e intenta de nuevo.");
    }
    var checkout = ePayco.checkout.configure({
      sessionId: session.session_id,
      type: "standard",
      test: session.test_mode
    });
    checkout.open();
    if (session.test_mode) {
      var aviso = document.getElementById("avisoModo");
      aviso.hidden = false;
      aviso.textContent = session.split_applied
        ? "Modo pruebas ePayco. El pago es simulado y no mueve dinero."
        : "Modo pruebas ePayco. No se está probando el reparto de comisión: faltan las subcuentas aprobadas de las PYMES.";
    }
  }

  botonPagar.addEventListener("click", function () {
    if (!datosPedido || botonPagar.disabled) return;
    botonPagar.disabled = true;
    mensaje.textContent = "Preparando el checkout seguro de ePayco…";
    llamar("compra/epayco_sesion.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_pedido: ref })
    }).then(function (session) {
      abrirCheckout(session);
      mensaje.textContent = "Completa el pago en la ventana segura de ePayco.";
    }).catch(function (error) {
      mensaje.textContent = error.message;
      botonPagar.disabled = false;
    });
  });

  botonActualizar.addEventListener("click", function () {
    botonActualizar.disabled = true;
    cargarPedido().catch(function () {}).finally(function () {
      botonActualizar.disabled = false;
    });
  });

  if (!ref) {
    mensaje.textContent = "Falta la referencia del pedido.";
    return;
  }
  var retornoEpayco = new URLSearchParams(location.search).has("ref_payco");
  if (retornoEpayco) {
    history.replaceState(null, "", location.pathname + "?ref=" + encodeURIComponent(ref));
  }
  cargarPedido().then(function () {
    if (retornoEpayco) actualizarTrasRetorno();
  }).catch(function () {});
})();
