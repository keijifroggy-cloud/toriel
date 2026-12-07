/* ============================================================
   TORIEL — notificaciones.js   (va en js/notificaciones.js)

   Campana de notificaciones para los dashboards. Sirve a los tres roles
   porque obtener_notificaciones.php devuelve solo lo del usuario logueado:
     · PYME  → "Nueva venta recibida" (cada pago aprobado de un cliente suyo)
     · ADMIN → "Nueva solicitud de empresa" (lo crea el trigger de la BD)
     · CLIEN → "Compra confirmada"

   Uso: en el HTML del dashboard, DESPUÉS de auth.js:
       <script src="../../js/notificaciones.js"></script>
   Si existe un elemento con id="notifContenedor" la campana se pinta ahí;
   si no, aparece flotando arriba a la derecha. Solo hay que ajustar RUTA_API
   si el dashboard no está en html/<carpeta>/.
   ============================================================ */
(function () {
  "use strict";

  var RUTA_API = "../../php/compra/obtener_notificaciones.php";
  var CADA_MS = 15000;           // sondeo; más simple y fiable que WebSockets para un MVP
  var ICONOS = { NUEVA_VENTA: "💰", SOLICITUD_EMPRESA: "🏢", COMPRA_CONFIRMADA: "✅", PAGO_RECHAZADO: "⚠️" };
  var ultimoIdVisto = null;

  var esc = function (s) { var d = document.createElement("div"); d.textContent = s == null ? "" : s; return d.innerHTML; };
  var cop = function (n) { return "$ " + Number(n).toLocaleString("es-CO", { maximumFractionDigits: 0 }); };

  function llamar(opts) {
    if (typeof authFetch !== "function") return Promise.reject(new Error("auth.js no está cargado"));
    return authFetch(RUTA_API, opts).then(function (r) { return r.json(); });
  }

  function inyectarEstilos() {
    if (document.getElementById("torielNotifCss")) return;
    var s = document.createElement("style");
    s.id = "torielNotifCss";
    s.textContent =
      ".tn-wrap{position:relative;display:inline-block;font-family:'Jost',system-ui,sans-serif}" +
      ".tn-flotante{position:fixed;top:14px;right:18px;z-index:9998}" +
      ".tn-btn{position:relative;border:1px solid #d9d2c7;background:#fff;border-radius:50%;width:42px;height:42px;font-size:19px;cursor:pointer}" +
      ".tn-badge{position:absolute;top:-5px;right:-5px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:#9b2335;color:#fff;font-size:11px;line-height:19px;text-align:center;display:none}" +
      ".tn-panel{display:none;position:absolute;right:0;top:50px;width:min(360px,92vw);max-height:70vh;overflow:auto;background:#fff;color:#1f2328;border:1px solid #e4ddd2;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.18)}" +
      ".tn-panel.abierto{display:block}" +
      ".tn-head{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid #eee;font-weight:600;font-size:14px}" +
      ".tn-head button{border:0;background:none;color:#1d3557;cursor:pointer;font-size:12px}" +
      ".tn-item{display:flex;gap:10px;padding:11px 14px;border-bottom:1px solid #f1ede6;cursor:pointer;font-size:13px}" +
      ".tn-item.nueva{background:#f1f6ff}" +
      ".tn-item b{display:block;font-size:13.5px}.tn-item small{color:#6b7280}" +
      ".tn-vacio{padding:22px;text-align:center;color:#6b7280;font-size:13px}" +
      ".tn-toast{position:fixed;bottom:26px;right:20px;z-index:9999;background:#27704a;color:#fff;padding:12px 18px;border-radius:12px;font:500 14px 'Jost',system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.25)}" +
      "@media (prefers-color-scheme:dark){.tn-btn,.tn-panel{background:#232528;color:#e8e6e3;border-color:#3a3d42}.tn-item{border-color:#33363a}.tn-item.nueva{background:#1f2a3a}.tn-head{border-color:#33363a}.tn-head button{color:#8db4ff}}";
    document.head.appendChild(s);
  }

  function crearUI() {
    var wrap = document.createElement("div");
    wrap.className = "tn-wrap";
    wrap.innerHTML =
      '<button class="tn-btn" id="tnBtn" aria-label="Notificaciones" aria-haspopup="true">🔔<span class="tn-badge" id="tnBadge">0</span></button>' +
      '<div class="tn-panel" id="tnPanel" role="region" aria-label="Notificaciones">' +
      '<div class="tn-head"><span>Notificaciones</span><button id="tnTodas" type="button">Marcar todas como leídas</button></div>' +
      '<div id="tnLista"></div></div>';
    var host = document.getElementById("notifContenedor");
    if (host) host.appendChild(wrap);
    else { wrap.classList.add("tn-flotante"); document.body.appendChild(wrap); }

    document.getElementById("tnBtn").addEventListener("click", function (e) {
      e.stopPropagation();
      document.getElementById("tnPanel").classList.toggle("abierto");
    });
    document.addEventListener("click", function (e) {
      if (!wrap.contains(e.target)) document.getElementById("tnPanel").classList.remove("abierto");
    });
    document.getElementById("tnTodas").addEventListener("click", function () {
      llamar({ method: "POST", body: JSON.stringify({ todas: true }) }).then(cargar);
    });
    document.getElementById("tnLista").addEventListener("click", function (e) {
      var it = e.target.closest("[data-id]");
      if (!it) return;
      llamar({ method: "POST", body: JSON.stringify({ id: Number(it.dataset.id) }) }).then(cargar);
    });
  }

  function toast(msg) {
    var t = document.createElement("div");
    t.className = "tn-toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 4500);
  }

  function pintar(d) {
    var badge = document.getElementById("tnBadge");
    badge.textContent = d.no_leidas > 99 ? "99+" : d.no_leidas;
    badge.style.display = d.no_leidas > 0 ? "block" : "none";

    var lista = document.getElementById("tnLista");
    if (!d.notificaciones.length) { lista.innerHTML = '<div class="tn-vacio">Aún no tienes notificaciones.</div>'; return; }
    lista.innerHTML = d.notificaciones.map(function (n) {
      var total = n.total_factura ? " · " + cop(n.total_factura) : "";
      return '<div class="tn-item ' + (n.ind_leida ? "" : "nueva") + '" data-id="' + n.id_notificacion + '">' +
             "<span>" + (ICONOS[n.tipo_notificacion] || "🔔") + "</span><span><b>" + esc(n.titulo) + "</b>" +
             esc(n.mensaje) + "<small>" + esc(String(n.fecha_creacion).slice(0, 16)) + esc(total) + "</small></span></div>";
    }).join("");

    // Aviso emergente cuando llega algo nuevo después de la primera carga
    var maxId = d.notificaciones.reduce(function (m, n) { return Math.max(m, n.id_notificacion); }, 0);
    if (ultimoIdVisto !== null && maxId > ultimoIdVisto) {
      var nueva = d.notificaciones.filter(function (n) { return n.id_notificacion > ultimoIdVisto && !n.ind_leida; })[0];
      if (nueva) toast((ICONOS[nueva.tipo_notificacion] || "🔔") + " " + nueva.titulo);
    }
    ultimoIdVisto = maxId;
  }

  function cargar() {
    return llamar().then(function (d) { if (d && d.ok) pintar(d); }).catch(function () { /* sin sesión o sin red: se reintenta */ });
  }

  document.addEventListener("DOMContentLoaded", function () {
    inyectarEstilos();
    crearUI();
    cargar();
    setInterval(function () { if (!document.hidden) cargar(); }, CADA_MS);
  });
})();