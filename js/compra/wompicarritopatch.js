/**
 * wompi-carrito-patch.js — TORIEL
 *
 * Parchea finalizarCompra() para que, cuando el método activo sea "Wompi",
 * valide stock en el backend y luego redirija al link de pago de Wompi.
 *
 * Orden de carga en HTML:
 *   <script src="../js/carrito.js"></script>
 *   <script src="../js/wompi-carrito-patch.js"></script>   ← al final, sin wompi.js
 */

(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    // ── 1. Agregar opción "Wompi" al modal de pago ───────────────────────────
    const primerMetodo = document.getElementById("metodoTarjeta");
    if (primerMetodo) {
      const wompiOption = document.createElement("div");
      wompiOption.className = "metodo-pago activo";
      wompiOption.id = "metodoWompi";
      wompiOption.innerHTML = `
        <img src="https://wompi.co/assets/img/brand/logo-wompi.svg"
             onerror="this.style.display='none'"
             style="height:20px;vertical-align:middle;margin-right:8px;"
             alt="Wompi">
        Pagar con Wompi
        <span style="font-size:11px;color:#27704a;margin-left:8px;font-weight:600;">
          Tarjeta · Nequi · PSE · Bancolombia
        </span>`;
      wompiOption.onclick = function () {
        window.seleccionarMetodo("wompi");
      };

      const wompiDetalle = document.createElement("div");
      wompiDetalle.className = "metodo-detalle";
      wompiDetalle.id = "detalleWompi";
      wompiDetalle.style.cssText = "display:block;";
      wompiDetalle.innerHTML = `
        <div style="background:#f0faf4;border:1px solid #c3e6d4;border-radius:10px;
                    padding:14px 16px;font-size:13px;color:#1e5c39;font-family:'Jost',sans-serif;">
          <i class="fa-solid fa-lock" style="margin-right:6px;"></i>
          Al hacer clic en <strong>Pagar</strong>, serás redirigido al checkout
          seguro de Wompi. Tus datos están protegidos con cifrado TLS 1.3.
        </div>`;

      primerMetodo.parentNode.insertBefore(wompiOption, primerMetodo);
      primerMetodo.parentNode.insertBefore(wompiDetalle, primerMetodo);
      primerMetodo.classList.remove("activo");
      const detalleTarjeta = document.getElementById("detalleTarjeta");
      if (detalleTarjeta) detalleTarjeta.style.display = "none";
    }

    // ── 2. Parchear seleccionarMetodo() para incluir 'wompi' ─────────────────
    const _seleccionarMetodoOriginal = window.seleccionarMetodo;
    window.seleccionarMetodo = function (metodo) {
      const wompiBtn = document.getElementById("metodoWompi");
      const wompiDet = document.getElementById("detalleWompi");

      if (metodo === "wompi") {
        document
          .querySelectorAll(".metodo-pago")
          .forEach((el) => el.classList.remove("activo"));
        document
          .querySelectorAll(".metodo-detalle")
          .forEach((el) => (el.style.display = "none"));
        if (wompiBtn) wompiBtn.classList.add("activo");
        if (wompiDet) wompiDet.style.display = "block";
      } else {
        if (typeof _seleccionarMetodoOriginal === "function") {
          _seleccionarMetodoOriginal(metodo);
        }
        if (wompiBtn) wompiBtn.classList.remove("activo");
        if (wompiDet) wompiDet.style.display = "none";
      }
    };

    // Wompi activo por defecto
    window.seleccionarMetodo("wompi");

    // ── 3. Parchear finalizarCompra() ────────────────────────────────────────
    const _finalizarCompraOriginal = window.finalizarCompra;

    window.finalizarCompra = async function () {
      const wompiActivo = document
        .getElementById("metodoWompi")
        ?.classList.contains("activo");

      // Si no es Wompi, usar el flujo original
      if (!wompiActivo) {
        if (typeof _finalizarCompraOriginal === "function")
          _finalizarCompraOriginal();
        return;
      }

      const items = JSON.parse(localStorage.getItem("toriel_carrito") || "[]");
      if (items.length === 0) {
        mostrarToast("El carrito está vacío.", "warning");
        return;
      }

      // Bloquear el botón para evitar doble clic
      const btnPagar = document.getElementById("btnPagar"); // ajusta el id si difiere
      const textoOriginalBtn = btnPagar ? btnPagar.innerHTML : "";
      if (btnPagar) {
        btnPagar.disabled = true;
        btnPagar.innerHTML =
          '<i class="fa-solid fa-spinner fa-spin"></i> Procesando…';
      }

      try {
        // ── Paso 1: Validar stock en el backend ──────────────────────────────
        // IMPORTANTE: cambia "validar_stock.php" por tu endpoint real
        const resStock = await fetch("validar_stock.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idUsuario:
              JSON.parse(localStorage.getItem("toriel_sesion") || "{}").id ||
              null,
            items,
          }),
        });

        const resultadoStock = await resStock.json();

        if (!resultadoStock.ok) {
          mostrarToast(
            resultadoStock.mensaje || "Producto sin stock disponible.",
            "error",
          );
          if (btnPagar) {
            btnPagar.disabled = false;
            btnPagar.innerHTML = textoOriginalBtn;
          }
          return;
        }

        // ── Paso 2: Crear link de pago en Wompi ──────────────────────────────
        const resWompi = await fetch("crear_sesion_wompi.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
        });

        const dataWompi = await resWompi.json();

        if (dataWompi.ok && dataWompi.url_pago) {
          // Guardar referencia antes de salir de la página
          localStorage.setItem("toriel_referencia", dataWompi.referencia);
          // Redirigir al checkout de Wompi
          window.location.href = dataWompi.url_pago;
          // (No hay código después de esto — la página cambia)
        } else {
          mostrarToast(
            "Error al conectar con Wompi: " +
              (dataWompi.error || "intenta de nuevo"),
            "error",
          );
          if (btnPagar) {
            btnPagar.disabled = false;
            btnPagar.innerHTML = textoOriginalBtn;
          }
        }
      } catch (error) {
        console.error("[TORIEL Wompi]", error);
        mostrarToast("Error de conexión con el servidor.", "error");
        if (btnPagar) {
          btnPagar.disabled = false;
          btnPagar.innerHTML = textoOriginalBtn;
        }
      }
    };
  }); // fin DOMContentLoaded
})();
