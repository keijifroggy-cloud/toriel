/* ============================================================
   TORIEL — busqueda.js
   Módulo ÚNICO de búsqueda predictiva, reutilizable en cualquier
   página del sitio (index.html, catalogo.html, y cualquier página
   que use el header inyectado por common.js -> cargarHeader()).

   Antes existían DOS implementaciones de búsqueda que no
   funcionaban:
     1) index.html/catalogo.html tenían id="inputBuscador" pero
        ningún script lo conectaba a resultados en tiempo real
        (el dropdown de index.html traía HTML de ejemplo fijo,
        catalogo.html no tenía ni dropdown).
     2) common.js sí conectaba id="buscadorGlobal", pero leía
        productos desde localStorage.getItem('productos'), una
        clave que NUNCA se llena en ningún punto del código: los
        productos reales viven en la variable global PRODUCTOS,
        cargada de forma asíncrona desde listar_telas.php
        (productos.js). Resultado: 0 resultados, siempre.

   Este archivo reemplaza ambas por una sola fuente de verdad.
   ============================================================ */

(function () {
    "use strict";

    const CLAVE_HISTORIAL = "toriel_busquedas_recientes";
    const MAX_HISTORIAL = 5;
    const MAX_RESULTADOS = 6;
    const MIN_CARACTERES = 2;
    const MAX_CARACTERES = 60; // Requerimiento BÚSQUEDA #12: limitar longitud

    // ── Resolver rutas según en qué carpeta estemos ──────────────────────────
    // (mismo criterio que usan productos.js/catalogo.js: la única pista
    // fiable es si la URL actual contiene "/html/<subcarpeta>/").
    function _subcarpetaActual() {
        const match = window.location.pathname.match(/\/html\/([^\/]+)\//);
        return match ? match[1] : null;
    }

    function _rutaAPIProductos() {
        return _subcarpetaActual()
            ? "../../php/inventario/listar_telas.php"
            : "php/inventario/listar_telas.php";
    }

    function _rutaCatalogo(queryString) {
        const sub = _subcarpetaActual();
        let ruta;
        if (!sub) ruta = "html/landing/catalogo.html";
        else if (sub === "landing") ruta = "catalogo.html";
        else ruta = "../landing/catalogo.html";
        return queryString ? ruta + "?" + queryString : ruta;
    }

    function _corregirImg(src) {
        if (!src) return src;
        if (src.startsWith("http") || src.startsWith("data:") || src.startsWith("../")) return src;
        return _subcarpetaActual() ? "../../" + src : src;
    }

    // ── Obtener el catálogo de productos ──────────────────────────────────────
    // Reutiliza window.PRODUCTOS / window.productosListos si productos.js ya
    // los definió en esta página (caso normal). Si no existen (por ejemplo,
    // una página que solo usa el header de common.js sin cargar productos.js),
    // el buscador se autoabastece con su propio fetch, para no depender de
    // que cada página recuerde incluir el script correcto.
    function _obtenerCatalogo() {
        if (window.productosListos && typeof window.productosListos.then === "function") {
            return window.productosListos.then(() => window.PRODUCTOS || {});
        }
        return fetch(_rutaAPIProductos())
            .then((res) => {
                if (!res.ok) throw new Error("HTTP " + res.status);
                return res.json();
            })
            .then((data) => {
                if (!data.ok) throw new Error(data.mensaje || "Respuesta sin ok");
                return data.productos || {};
            });
    }

    // ── Historial de búsquedas recientes (Requerimientos #8 y #16) ───────────
    function _leerHistorial() {
        try {
            return JSON.parse(localStorage.getItem(CLAVE_HISTORIAL) || "[]");
        } catch (e) {
            return [];
        }
    }

    function _guardarEnHistorial(termino) {
        const t = termino.trim();
        if (!t) return;
        let historial = _leerHistorial().filter((h) => h.toLowerCase() !== t.toLowerCase());
        historial.unshift(t);
        historial = historial.slice(0, MAX_HISTORIAL);
        try {
            localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(historial));
        } catch (e) {
            /* almacenamiento no disponible: no es crítico, se ignora */
        }
    }

    function _limpiarHistorial() {
        localStorage.removeItem(CLAVE_HISTORIAL);
    }

    // ── Relevancia simple: nombre-empieza-con > nombre-contiene > descripción ──
    function _puntaje(p, termino) {
        const nombre = (p.nombre || "").toLowerCase();
        const desc = (p.descripcion || "").toLowerCase();
        if (nombre.startsWith(termino)) return 3;
        if (nombre.includes(termino)) return 2;
        if (desc.includes(termino)) return 1;
        return 0;
    }

    function _buscar(productos, terminoOriginal) {
        const termino = terminoOriginal.trim().toLowerCase();
        return Object.entries(productos)
            .map(([id, p]) => ({ id, p, score: _puntaje(p, termino) }))
            .filter((r) => r.score > 0)
            .sort((a, b) => b.score - a.score || a.p.nombre.localeCompare(b.p.nombre, "es"));
    }

    // ── Etiqueta de categoría a partir de p.uso[] (si el backend ya la manda) ──
    const USOS_LABEL = {
        camisetas: "Ropa", camisas: "Ropa", faldas: "Ropa", pantalones: "Ropa",
        sudaderas: "Ropa", chaquetas: "Ropa", uniformes: "Ropa", vestidos: "Ropa",
        blusas: "Ropa", decoracion: "Hogar", manualidades: "Hogar",
        cojines: "Hogar", cortinas: "Hogar", sabanas: "Hogar", manteles: "Hogar",
    };
    function _etiquetaCategoria(p) {
        const uso = (p.uso || [])[0];
        return (uso && USOS_LABEL[uso]) || "Producto";
    }

    // ── Ir al detalle de un producto ───────────────────────────────────────────
    // Si esta misma página ya tiene el modal de detalle (index.html y
    // catalogo.html lo tienen), lo abrimos directo sin recargar nada. Si no
    // (páginas con el header inyectado por common.js, sin catálogo propio),
    // navegamos a catalogo.html?producto=id, el mismo patrón que ya usa
    // favoritos.js para el mismo caso.
    function _irADetalle(id) {
        if (typeof window.abrirDetalle === "function" && document.getElementById("modalDetalle")) {
            window.abrirDetalle(id);
        } else {
            window.location.href = _rutaCatalogo("producto=" + encodeURIComponent(id));
        }
    }

    // ── "Ver todos los resultados" / Enter / botón de búsqueda ───────────────
    function _buscarTodo(termino) {
        const t = termino.trim();
        if (!t) return;
        _guardarEnHistorial(t);

        const enCatalogo = /\/html\/landing\/catalogo\.html(?:$|[?#])/.test(window.location.pathname);
        if (enCatalogo && typeof window.aplicarBusquedaDesdeBarra === "function") {
            // Ya estamos en el catálogo: solo aplicamos el filtro ahí mismo.
            window.aplicarBusquedaDesdeBarra(t);
        } else {
            window.location.href = _rutaCatalogo("buscar=" + encodeURIComponent(t));
        }
    }

    // ── Render del dropdown ───────────────────────────────────────────────────
    function _iconoReciente() {
        return '<div class="search-item-icon"><i class="fa-regular fa-clock"></i></div>';
    }

    function _filaProducto(id, p) {
        const img = _corregirImg((p.colores && p.colores[0] && p.colores[0].img) || p.img);
        return `
            <div class="search-item" data-id="${id}" role="button" tabindex="0">
                <div class="search-item-img">${img ? `<img src="${img}" alt="" style="width:100%;height:100%;object-fit:cover">` : ""}</div>
                <div class="search-item-info">
                    <span class="search-item-nombre">${p.nombre}</span>
                    <span class="search-item-desc">${(p.descripcion || "").slice(0, 60)}</span>
                </div>
                <span class="search-item-tipo">${_etiquetaCategoria(p)}</span>
            </div>
        `;
    }

    function _filaReciente(termino) {
        return `
            <div class="search-item search-item-reciente" data-termino="${termino}" role="button" tabindex="0">
                ${_iconoReciente()}
                <span class="search-item-nombre">${termino}</span>
                <span class="search-item-tipo">Reciente</span>
            </div>
        `;
    }

    function _filaMensaje(texto, icono) {
        return `
            <div class="search-item search-item-mensaje">
                ${icono ? `<div class="search-item-icon"><i class="fa-solid ${icono}"></i></div>` : ""}
                <div class="search-item-info"><span class="search-item-nombre">${texto}</span></div>
            </div>
        `;
    }

    function _piePanel(termino, mostrarVerTodo, mostrarLimpiar) {
        if (!mostrarVerTodo && !mostrarLimpiar) return "";
        let html = '<div class="search-dropdown-footer">';
        if (mostrarVerTodo) {
            html += `<button type="button" class="search-ver-todo" data-termino="${termino}">Ver todos los resultados para “${termino}”</button>`;
        }
        if (mostrarLimpiar) {
            html += '<button type="button" class="search-limpiar-historial">Limpiar historial</button>';
        }
        html += "</div>";
        return html;
    }

    // ── Inicialización de una pareja input+dropdown ───────────────────────────
    function _inicializarPareja(input, dropdown) {
        if (!input || !dropdown || input.dataset.busquedaInit) return;
        input.dataset.busquedaInit = "1";
        input.setAttribute("maxlength", String(MAX_CARACTERES));
        input.setAttribute("autocomplete", "off");

        let productosCache = null;
        let cargando = _obtenerCatalogo()
            .then((productos) => { productosCache = productos; })
            .catch((err) => {
                console.error("TORIEL: no se pudo cargar el catálogo para el buscador:", err);
                productosCache = null; // se maneja como error al momento de buscar
            });

        function abrir() { dropdown.classList.add("visible"); }
        function cerrar() { dropdown.classList.remove("visible"); }

        function mostrarRecientes() {
            const historial = _leerHistorial();
            if (historial.length === 0) { cerrar(); return; }
            dropdown.innerHTML = historial.map(_filaReciente).join("") + _piePanel("", false, true);
            abrir();
        }

        function ejecutarBusqueda(valorCrudo) {
            const valor = valorCrudo.slice(0, MAX_CARACTERES);

            if (valor.trim().length === 0) {
                mostrarRecientes();
                return;
            }
            if (valor.trim().length < MIN_CARACTERES) {
                dropdown.innerHTML = _filaMensaje("Escribe al menos 2 caracteres para buscar.", "fa-circle-info");
                abrir();
                return;
            }

            try {
                if (!productosCache) {
                    dropdown.innerHTML = _filaMensaje("No se pudo completar la búsqueda. Verifica tu conexión e intenta de nuevo.", "fa-triangle-exclamation");
                    abrir();
                    return;
                }
                const resultados = _buscar(productosCache, valor).slice(0, MAX_RESULTADOS);
                if (resultados.length === 0) {
                    dropdown.innerHTML = _filaMensaje(`No se encontraron resultados para “${valor.trim()}”.`, "fa-magnifying-glass");
                } else {
                    dropdown.innerHTML = resultados.map((r) => _filaProducto(r.id, r.p)).join("")
                        + _piePanel(valor.trim(), true, false);
                }
                abrir();
            } catch (err) {
                console.error("TORIEL: error al ejecutar la búsqueda:", err);
                dropdown.innerHTML = _filaMensaje("Ocurrió un error al buscar. Intenta de nuevo.", "fa-triangle-exclamation");
                abrir();
            }
        }

        input.addEventListener("input", (e) => {
            cargando.then(() => ejecutarBusqueda(e.target.value));
        });

        input.addEventListener("focus", () => {
            if (input.value.trim().length === 0) mostrarRecientes();
        });

        input.addEventListener("keydown", (e) => {
            if (e.key === "Escape") { cerrar(); input.blur(); return; }
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (input.value.trim().length === 0) {
                dropdown.innerHTML = _filaMensaje("Ingrese un término para buscar.", "fa-circle-info");
                abrir();
                return;
            }
            cerrar();
            _buscarTodo(input.value);
        });

        // Lupa del propio buscador: mismo comportamiento que presionar Enter.
        const wrapper = input.closest(".buscador-wrapper");
        const icono = wrapper ? wrapper.querySelector(".buscador-icon") : null;
        if (icono) {
            icono.style.cursor = "pointer";
            icono.addEventListener("click", () => {
                if (input.value.trim().length === 0) { input.focus(); return; }
                cerrar();
                _buscarTodo(input.value);
            });
        }

        // Delegación de clics dentro del panel de resultados.
        dropdown.addEventListener("click", (e) => {
            const filaProducto = e.target.closest(".search-item[data-id]");
            if (filaProducto) {
                _guardarEnHistorial(input.value.trim() || filaProducto.querySelector(".search-item-nombre")?.textContent || "");
                cerrar();
                _irADetalle(filaProducto.dataset.id);
                return;
            }
            const filaReciente = e.target.closest(".search-item-reciente[data-termino]");
            if (filaReciente) {
                input.value = filaReciente.dataset.termino;
                ejecutarBusqueda(input.value);
                return;
            }
            const btnVerTodo = e.target.closest(".search-ver-todo");
            if (btnVerTodo) {
                cerrar();
                _buscarTodo(btnVerTodo.dataset.termino || input.value);
                return;
            }
            const btnLimpiar = e.target.closest(".search-limpiar-historial");
            if (btnLimpiar) {
                _limpiarHistorial();
                mostrarRecientes();
                return;
            }
        });

        // Cerrar al hacer click fuera del buscador (Requerimiento #7).
        document.addEventListener("click", (e) => {
            if (!input.contains(e.target) && !dropdown.contains(e.target) && (!wrapper || !wrapper.contains(e.target))) {
                cerrar();
            }
        });
    }

    // ── Autodetección de la(s) pareja(s) input+dropdown presentes en la página ──
    function init() {
        // index.html y catalogo.html usan id="inputBuscador"; las páginas cuyo
        // header inyecta common.js usan id="buscadorGlobal". Ambas comparten
        // siempre id="searchDropdown" junto al input.
        const candidatos = ["#buscadorGlobal", "#inputBuscador"];
        candidatos.forEach((sel) => {
            const input = document.querySelector(sel);
            if (!input) return;
            const dropdown = input.closest(".buscador-wrapper")?.querySelector("#searchDropdown")
                || document.getElementById("searchDropdown");
            _inicializarPareja(input, dropdown);
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

    // API pública: permite a common.js volver a inicializar el buscador
    // después de inyectar el header dinámicamente.
    window.TorielBusqueda = { init };
})();