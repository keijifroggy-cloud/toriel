// ====== CATÁLOGO DE PRODUCTOS (TELAS) — TORIEL ======
let PRODUCTOS = {};

// Promesa que se resuelve cuando PRODUCTOS ya tiene los datos reales.
let productosListos;

function _rutaAPI(archivo) {
    const match = window.location.pathname.match(/\/html\/([^\/]+)\//);
    if (!match) {
        // Estamos en la raíz del sitio (index.html), hermano directo de php/
        return 'php/inventario/' + archivo;
    }
    // Estamos dentro de /html/<subcarpeta>/: subir DOS niveles hasta la raíz
    // del proyecto (donde vive php/), luego bajar a php/inventario/.
    return '../../php/inventario/' + archivo;
}

// ── Rutas de imágenes que llegan desde la BD ─────────────────────────────────
// La BD guarda la ruta tal como la grabó el PHP o el panel de la PYME: puede
// traer "../../img/..." (relativa a otra carpeta), barras invertidas de Windows,
// una ruta absoluta de disco ("C:\\xampp\\htdocs\\...") o espacios y tildes sin
// codificar. Aquí se normaliza todo a una ruta válida desde la página actual.
const _BASE_PAGINA = /\/html\/[^\/]+\//.test(window.location.pathname) ? '../../' : '';

function _imgSrc(ruta) {
    if (!ruta) return '';
    let r = String(ruta).trim().replace(/\\/g, '/');
    if (/^(https?:|data:|blob:|\/\/)/i.test(r)) return r;
    if (/^([a-z]:|\/)/i.test(r)) {
        const m = r.match(/\/((?:img|imagenes|uploads|assets)\/.+)$/i);
        if (m) r = m[1];
    }
    r = r.replace(/^(\.{1,2}\/)+/, '').replace(/^\/+/, '');
    r = r.split('/').map((seg) => {
        try { seg = decodeURIComponent(seg); } catch (e) { /* ya estaba limpio */ }
        return encodeURIComponent(seg).replace(/'/g, '%27');
    }).join('/');
    return _BASE_PAGINA + r;
}

function _normalizarImagenes(prods) {
    Object.keys(prods).forEach((id) => {
        const p = prods[id];
        if (!p) return;
        p.img = _imgSrc(p.img);
        (p.colores || []).forEach((c) => { c.img = c.img ? _imgSrc(c.img) : p.img; });
    });
}

// Escapa texto para usarlo dentro de atributos HTML (data-nombre, alt)
function _attr(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
        .replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── Cargar el catálogo real desde la BD ───────────────────────────────────────
function _cargarProductosCatalogo() {
    return fetch(_rutaAPI('listar_telas.php'))
        .then((res) => {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        })
        .then((data) => {
            if (!data.ok) throw new Error(data.mensaje || 'Respuesta sin ok');
            PRODUCTOS = data.productos || {};
            _normalizarImagenes(PRODUCTOS);
            document.dispatchEvent(new CustomEvent('toriel:productos-listos', { detail: PRODUCTOS }));
            return PRODUCTOS;
        })
        .catch((err) => {
            console.error('TORIEL: no se pudo cargar el catálogo de telas desde listar_telas.php:', err);
            PRODUCTOS = {};
            document.dispatchEvent(new CustomEvent('toriel:productos-listos', { detail: PRODUCTOS }));
            return PRODUCTOS;
        });
}

productosListos = _cargarProductosCatalogo();

// ============================================================
// RENDER DINÁMICO DE "TENDENCIAS" (solo existe en index.html)
// ============================================================

// ── Estrellas de calificación (reutilizable en cualquier tarjeta) ────────────
//
// Espera que el producto traiga p.calificacionPromedio (0–5) y
// p.totalResenas (entero) desde listar_telas.php. Si el backend todavía
// no manda esos dos campos, esta función no rompe nada: simplemente no
// pinta nada (progressive enhancement) hasta que resena.js / el backend
// los provean.
function _estrellasHTML(p) {
    const promedio = Number(p.calificacionPromedio);
    const total = Number(p.totalResenas) || 0;

    if (!promedio || total === 0) return '';

    const llenas = Math.round(promedio);
    let estrellas = '';
    for (let i = 1; i <= 5; i++) {
        estrellas += i <= llenas
            ? '★'
            : '<span class="tendencia-estrella-vacia">★</span>';
    }

    return `
        <div class="tendencia-stars" title="${promedio.toFixed(1)} de 5 · ${total} reseña${total === 1 ? '' : 's'}">
            ${estrellas}
            <span class="tendencia-estrellas-total">(${total})</span>
        </div>
    `;
}

function _renderTendencias(cantidad = 4) {
    const grid = document.getElementById('tendenciasGrid');
    if (!grid) return; // esta página no tiene sección de tendencias

    const ids = Object.keys(PRODUCTOS).slice(0, cantidad);

    if (ids.length === 0) {
        grid.innerHTML = '<p class="tendencias-vacias">Aún no hay productos en el catálogo.</p>';
        return;
    }

    grid.innerHTML = ids.map((id) => {
        const p = PRODUCTOS[id];
        const puntos = (p.colores || [])
            .map((c) => `<span class="color-dot" data-color="${_attr(c.hex)}"></span>`)
            .join('');

        return `
            <article class="tendencia-card" data-producto-detalle="${_attr(id)}">
                <div class="tendencia-img">
                    <button type="button" class="btn-favorito" data-id="${_attr(id)}" data-nombre="${_attr(p.nombre)}" data-precio="${Number(p.precio) || 0}" data-img="${_attr(p.img)}" aria-pressed="false" aria-label="Agregar a favoritos" title="Agregar a favoritos">
                        <i class="fa-regular fa-heart"></i>
                    </button>
                    <img src="${_attr(p.img)}" alt="${_attr(p.nombre)}" loading="lazy">
                </div>
                <div class="tendencia-colores">${puntos}</div>
                ${_estrellasHTML(p)}
                <h4>${_attr(p.nombre)}</h4>
                <p class="tendencia-precio">$ ${Number(p.precio).toLocaleString('es-CO')}</p>
            </article>
        `;
    }).join('');
    grid.querySelectorAll('[data-color]').forEach((elemento) => {
        elemento.style.backgroundColor = elemento.dataset.color;
    });
}

productosListos.then(() => _renderTendencias());

// ====== ESTADO DEL MODAL DE DETALLE ======
// Variables de estado que rastrean qué producto, cantidad y color están activos en el modal
let detalleProductoActual = null;
let detalleCantidadActual = 1;
let detalleColorActual = null; // color seleccionado actualmente

// ── Parsear número de stock desde el string de specs ──────────────────────────

// Extrae el número de unidades disponibles desde el array de specs del producto.
// Busca la spec con label 'Disponibilidad', parsea su valor como entero y lo retorna.
// Retorna 99 si no encuentra la spec o si el valor no es un número válido.
function _parsearStock(specs) {
    const spec = specs.find(s => s.label === 'Disponibilidad');
    if (!spec) return 99;
    const n = parseInt(spec.valor);
    return isNaN(n) ? 99 : n;
}

// ── Resolver ruta correcta hacia páginas de /html/ según dónde estemos ───────

// productos.js se carga tanto desde index.html (raíz del sitio) como desde
// páginas dentro de /html/<subcarpeta>/ (landing/, compra/, autenticacion/, etc).
// Cada página destino vive en su propia subcarpeta (carrito.html en compra/,
// login.html en autenticacion/), así que no basta con saber si estamos "dentro
// de /html/": hay que saber en cuál subcarpeta estamos y en cuál está la página
// destino, para armar la ruta relativa correcta entre carpetas hermanas.
const _PAGINA_SUBCARPETA = {
    'login.html': 'autenticacion',
    'carrito.html': 'compra',
};
function _rutaHTML(pagina) {
    const match = window.location.pathname.match(/\/html\/([^\/]+)\//);
    const subcarpetaActual = match ? match[1] : null;
    const subcarpetaDestino = _PAGINA_SUBCARPETA[pagina] || subcarpetaActual;

    if (!subcarpetaActual) {
        // Estamos en la raíz del sitio (index.html)
        return 'html/' + subcarpetaDestino + '/' + pagina;
    }
    if (subcarpetaActual === subcarpetaDestino) {
        // Ya estamos en la misma subcarpeta que la página destino
        return pagina;
    }
    // Subir a /html/ y bajar a la subcarpeta destino
    return '../' + subcarpetaDestino + '/' + pagina;
}

// ── Obtener sesión actual desde localStorage (fuente única de verdad) ────────

// Lee la sesión activa con prioridad: primero la variable en memoria 'sesionActual'
// (disponible en index.html), luego localStorage (disponible en carrito.html y otras páginas).
// Retorna el objeto de sesión o null si no hay sesión activa.
function _obtenerSesion() {
    // Primero intenta la variable en memoria (index.html), luego localStorage (carrito.html y otras páginas)
    if (typeof sesionActual !== 'undefined' && sesionActual) return sesionActual;
    const raw = localStorage.getItem('toriel_sesion');
    return raw ? JSON.parse(raw) : null;
}

// ── Comprobar si el usuario actual es admin ───────────────────────────────────

// Retorna true si el usuario activo tiene rol 'admin', false en cualquier otro caso
function _esAdmin() {
    return _obtenerSesion()?.rol === 'admin';
}

// ============================================================
// ABRIR MODAL DE DETALLE
// ============================================================

// Carga todos los datos de un producto en el modal de detalle y lo abre.
// Inicializa el estado del modal (producto, cantidad=1, primer color por defecto),
// renderiza imagen, nombre, precio, descripción, botones de color, specs y nota de stock.
// Habilita o deshabilita los botones de "agregar" y "comprar" según rol (admin) y stock disponible.
function abrirDetalle(id) {
    const prod = PRODUCTOS[id];
    if (!prod) { console.error('Producto no encontrado:', id); return; }

    detalleProductoActual = prod;
    detalleCantidadActual = 1;
    // idAlmacen/idColorHexa vienen de listar_telas.php: son obligatorios para
    // poder vender esta variante (sin ellos no se puede armar la orden en Wompi).
    detalleColorActual = prod.colores[0];

    const stock = _parsearStock(prod.specs);

    // ── Imagen ────────────────────────────────────────────────────────────────
    // Usamos la imagen del PRIMER COLOR (prod.colores[0].img), no prod.img
    // (esa es solo la portada de la tarjeta del catálogo). Así la foto que se
    // ve al abrir el modal coincide con el color que aparece marcado como
    // activo y con el texto de "Color: ..." de más abajo.
    const img = document.getElementById('detalleImg');
    if (img) { img.src = prod.colores[0].img || prod.img; img.alt = prod.nombre; }

    // ── Fondo de la columna de imagen según color base ────────────────────────
    _actualizarFondoImagen(prod.colores[0].hex);

    // ── Textos básicos ────────────────────────────────────────────────────────
    _setText('detalleNombre', prod.nombre);
    _setText('detallePrecio', '$ ' + prod.precio.toLocaleString('es-CO'));
    _setText('detalleDescripcion', prod.descripcion);
    _setText('detalleCantidad', '1');
    _setText('detalleColorActivo', prod.colores[0].nombre);

    // ── Botones de colores ────────────────────────────────────────────────────
    // Genera un botón circular por cada variante de color; el primero aparece
    // marcado como activo. IMPORTANTE: se pasan idAlmacen/idColorHexa además de
    // nombre/img/hex — sin esos dos IDs no se puede agregar la variante al
    // carrito (ver cambiarColor más abajo).
    const coloresDiv = document.getElementById('detalleColores');
    if (coloresDiv) {
        coloresDiv.innerHTML = prod.colores.map((c, i) => `
            <button
                class="color-btn ${i === 0 ? 'activo' : ''}"
                data-color="${_attr(c.hex)}"
                data-nombre="${_attr(c.nombre)}"
                data-imagen="${_attr(c.img)}"
                data-almacen="${_attr(c.idAlmacen ?? '')}"
                data-color-hexa="${_attr(c.idColorHexa ?? '')}"
                title="${_attr(c.nombre)}">
            </button>
        `).join('');
        coloresDiv.querySelectorAll('[data-color]').forEach((elemento) => {
            elemento.style.backgroundColor = elemento.dataset.color;
        });
    }

    // ── Especificaciones ──────────────────────────────────────────────────────
    // Renderiza la tabla de specs del producto (composición, tamaño, unidad de venta, stock)
    const specsDiv = document.getElementById('detalleSpecs');
    if (specsDiv) {
        specsDiv.innerHTML = prod.specs.map(s => `
            <div class="spec-row">
                <span class="spec-label">${s.label}</span>
                <span class="spec-valor">${s.valor}</span>
            </div>
        `).join('');
    }

    // ── Nota de stock ─────────────────────────────────────────────────────────
    // Muestra advertencia si quedan 15 o menos unidades, mensaje de agotado si es 0,
    // o no muestra nada si el stock es suficiente
    const stockNota = document.getElementById('detalleStockNota');
    if (stockNota) {
        if (stock <= 15 && stock > 0) {
            stockNota.hidden = false;
            stockNota.classList.remove('agotado');
            stockNota.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Solo quedan <strong>${stock}</strong> unidades`;
        } else if (stock === 0) {
            stockNota.hidden = false;
            stockNota.classList.add('agotado');
            stockNota.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> Agotado`;
        } else {
            stockNota.hidden = true;
            stockNota.classList.remove('agotado');
        }
    }

    // ── Estado de los botones según rol y stock ───────────────────────────────
    // Los admins no pueden comprar; si el producto está agotado tampoco se puede agregar
    const esAdmin = _esAdmin();
    const sinStock = stock === 0;
    const btnAnadir = document.getElementById('btnAnadirDetalle');
    const btnComprar = document.getElementById('btnComprarDetalle');

    if (btnAnadir) {
        btnAnadir.disabled = esAdmin || sinStock;
        btnAnadir.title = esAdmin ? 'Los administradores no pueden comprar'
            : sinStock ? 'Producto agotado'
                : '';
        // Asignar acción
        btnAnadir.onclick = () => _accionAgregarCarrito();
    }

    if (btnComprar) {
        btnComprar.disabled = esAdmin || sinStock;
        btnComprar.title = esAdmin ? 'Los administradores no pueden comprar'
            : sinStock ? 'Producto agotado'
                : '';
        // Asignar acción
        btnComprar.onclick = () => _accionComprarAhora();
    }

    abrirModal('modalDetalle');
}

// ── Acción: Agregar al carrito ────────────────────────────────────────────────

function _accionAgregarCarrito() {
    if (!detalleProductoActual) return;
    if (typeof agregarAlCarrito === 'function') {
        agregarAlCarrito(
            detalleProductoActual.nombre,
            detalleProductoActual.precio,
            detalleCantidadActual,
            detalleColorActual?.img || detalleProductoActual.img,
            detalleColorActual?.nombre || '',
            detalleProductoActual.descripcion,
            {
                idTela: detalleProductoActual.idTela || null,
                nitPyme: detalleProductoActual.nitPyme || null,
                idAlmacen: detalleColorActual?.idAlmacen || null,
                idColorHexa: detalleColorActual?.idColorHexa || null,
            }
        );
    }
    cerrarModal('modalDetalle');
}

// ── Acción: Comprar ahora ─────────────────────────────────────────────────────
// Agrega el producto al carrito y redirige directamente al checkout
function _accionComprarAhora() {
    if (!detalleProductoActual) return;

    // Bloqueo admin
    if (_esAdmin()) {
        if (typeof mostrarToast === 'function') mostrarToast('Los administradores no pueden realizar compras.', 'warning');
        return;
    }

    const yaEnCarrito = /\/html\/compra\/carrito\.html(?:$|[?#])/.test(window.location.pathname);

    // Requiere sesión iniciada — leer desde localStorage
    const sesion = _obtenerSesion();
    if (!sesion) {
        cerrarModal('modalDetalle');
        window.location.href = _rutaHTML('login.html');
        return;
    }

    if (typeof agregarAlCarrito === 'function') {
        agregarAlCarrito(
            detalleProductoActual.nombre,
            detalleProductoActual.precio,
            detalleCantidadActual,
            detalleColorActual?.img || detalleProductoActual.img,
            detalleColorActual?.nombre || '',
            detalleProductoActual.descripcion,
            {
                idTela: detalleProductoActual.idTela || null,
                nitPyme: detalleProductoActual.nitPyme || null,
                idAlmacen: detalleColorActual?.idAlmacen || null,
                idColorHexa: detalleColorActual?.idColorHexa || null,
            }
        );
    }

    // Cerrar modal y continuar
    cerrarModal('modalDetalle');

    // Pequeño delay para que el modal termine de cerrarse antes de navegar
    setTimeout(() => {
        if (yaEnCarrito && typeof irACheckout === 'function') {
            // Ya estamos en carrito.html: saltar directo al checkout
            irACheckout();
        } else {
            // Cualquier otra página: ir primero al carrito para que se vea
            // el producto recién agregado (como pidió el usuario)
            window.location.href = _rutaHTML('carrito.html');
        }
    }, 150);
}

// ============================================================
// CAMBIAR COLOR
// ============================================================
function cambiarColor(nombre, imgSrc, hex, idAlmacen, idColorHexa, btn) {
    detalleColorActual = { nombre, img: imgSrc, hex, idAlmacen: idAlmacen || null, idColorHexa: idColorHexa || null };

    // Actualizar etiqueta de color activo
    _setText('detalleColorActivo', nombre);

    // Animar la imagen con fade
    const img = document.getElementById('detalleImg');
    if (img) {
        img.classList.add('cambiando');
        setTimeout(() => {
            img.src = imgSrc;
            img.onload = () => img.classList.remove('cambiando');
            // Fallback por si onload no dispara (caché)
            setTimeout(() => img.classList.remove('cambiando'), 280);
        }, 150);
    }

    // Actualizar fondo de la columna imagen
    _actualizarFondoImagen(hex);

    // Marcar botón activo
    document.querySelectorAll('#detalleColores .color-btn').forEach(b => b.classList.remove('activo'));
    btn.classList.add('activo');
}

// ── Fondo suave derivado del color seleccionado ───────────────────────────────
function _actualizarFondoImagen(hex) {
    const col = document.querySelector('.detalle-imagen-col');
    if (!col) return;
    // Mezclar el color con crema para un fondo suave
    col.style.background = `color-mix(in srgb, ${hex} 12%, var(--crema, #F5F0EB) 88%)`;
    // Fallback para navegadores sin color-mix
    if (!CSS.supports('background', `color-mix(in srgb, ${hex} 12%, #F5F0EB 88%)`)) {
        col.style.background = 'var(--crema, #F5F0EB)';
    }
}

// ============================================================
// CAMBIAR CANTIDAD EN EL MODAL
// ============================================================
function cambiarCantidadDetalle(delta) {
    const stock = detalleProductoActual ? _parsearStock(detalleProductoActual.specs) : 99;
    detalleCantidadActual = Math.max(1, Math.min(stock, detalleCantidadActual + delta));
    _setText('detalleCantidad', String(detalleCantidadActual));
}

document.addEventListener('click', (evento) => {
    const color = evento.target.closest('#detalleColores .color-btn');
    if (color) {
        cambiarColor(
            color.dataset.nombre,
            color.dataset.imagen,
            color.dataset.color,
            color.dataset.almacen,
            color.dataset.colorHexa,
            color
        );
        return;
    }

    const cerrar = evento.target.closest('[data-cerrar-modal]');
    if (cerrar) {
        cerrarModal(cerrar.dataset.cerrarModal);
        return;
    }

    const cambio = evento.target.closest('[data-cambio-cantidad]');
    if (cambio) {
        cambiarCantidadDetalle(Number(cambio.dataset.cambioCantidad));
        return;
    }

    const categoria = evento.target.closest('[data-catalogo-url]');
    if (categoria) window.location.href = categoria.dataset.catalogoUrl;
});

document.addEventListener('keydown', (evento) => {
    if ((evento.key === 'Enter' || evento.key === ' ') && evento.target.matches('[data-catalogo-url]')) {
        evento.preventDefault();
        window.location.href = evento.target.dataset.catalogoUrl;
    }
});

// ============================================================
// AGREGAR AL CARRITO DESDE TARJETA (botón rápido)
// ============================================================
function agregarRapido(event, id) {
    // Detener el evento para que no abra el modal de detalle
    event.stopPropagation();

    if (_esAdmin()) {
        if (typeof mostrarToast === 'function') mostrarToast('Los administradores no pueden agregar productos.', 'warning');
        return;
    }

    const prod = PRODUCTOS[id];
    if (!prod) return;

    const colorBase = prod.colores[0];

    if (typeof agregarAlCarrito === 'function') {
        agregarAlCarrito(
            prod.nombre,
            prod.precio,
            1,
            colorBase?.img || prod.img,
            colorBase?.nombre || '',
            prod.descripcion,
            {
                idTela: prod.idTela || null,
                nitPyme: prod.nitPyme || null,
                idAlmacen: colorBase?.idAlmacen || null,
                idColorHexa: colorBase?.idColorHexa || null,
            }
        );
    }
}

// ============================================================
// UTILIDAD
// ============================================================

// Atajo para actualizar el textContent de un elemento por ID de forma segura.
// No hace nada si el elemento no existe en el DOM.
function _setText(id, txt) {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
}

// ============================================================
// ABRIR DETALLE AUTOMÁTICO DESDE OTRA PÁGINA (?producto=id)
// ============================================================
productosListos.then(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('producto');
    if (id && PRODUCTOS[id] && document.getElementById('modalDetalle')) {
        abrirDetalle(id);
    }
});