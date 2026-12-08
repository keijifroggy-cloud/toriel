// ============================================================
//  TORIEL — index.js
//  Código específico de la landing (index.html), antes vivía
//  en dos bloques <script> inline dentro del propio HTML.
//  Depende de: auth.js, favoritos.js (Favoritos), resena.js
// ============================================================

// ── Toast ─────────────────────────────────────────────────────────────
function mostrarToast(msg, duracion = 2800) {
    let t = document.getElementById('torielToast');
    if (!t) {
        t = document.createElement('div');
        t.id = 'torielToast';
        t.className = 'toriel-toast';
        document.body.appendChild(t);
    }
    t.textContent = msg;
    requestAnimationFrame(() => t.classList.add('visible'));
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('visible'), duracion);
}

// ── Carrito ────────────────────────────────────────────────────────────
// [CORRECCIÓN] Antes index.js definía aquí su propia versión local de
// agregarAlCarrito(nombre, precio, cantidad, img, color, descripcion), de
// SOLO 6 parámetros. index.html SÍ carga carrito_comun.js antes que este
// archivo (línea <script src="js/compra/carrito_comun.js">), pero como
// index.js se carga DESPUÉS, su function declaration volvía a PISAR a
// window.agregarAlCarrito con la versión vieja que ignora el 7.º parámetro
// "datosProducto" (idTela/nitPyme/idAlmacen/idColorHexa). Resultado: los
// productos agregados desde index.html quedaban guardados sin esos 4
// campos, y finalizarCompra() en carrito.js los rechazaba con "Ítems sin
// idTela/nitPyme/idAlmacen/idColorHexa" antes de llegar a crear la sesión
// de pago con Wompi. Aquí ya no se vuelve a definir: se usa la de
// carrito_comun.js.
(function () {
    const carrito = JSON.parse(localStorage.getItem('toriel_carrito') || '[]');
    const total = carrito.reduce((s, i) => s + i.cantidad, 0);
    const badge = document.getElementById('carritoBadge');
    if (badge) {
        badge.textContent = total;
        badge.hidden = total === 0;
    }
})();

// ── Botón ENTRAR según sesión activa ─────────────────────────────────
(function () {
    const sesion = localStorage.getItem('toriel_sesion');
    const btnEntrar = document.getElementById('btnEntrarTexto');
    const textoEntrar = document.getElementById('textoEntrar');
    const icono = document.getElementById('iconoUsuario');
    if (sesion && btnEntrar && textoEntrar) {
        const usuario = JSON.parse(sesion);
        textoEntrar.textContent = usuario.nombre.split(' ')[0].toUpperCase();
        if (icono) icono.className = 'fa-solid fa-user';
        btnEntrar.href = usuario.rol === 'admin'
            ? 'html/perfiles/perfiladmin.html'
            : usuario.rol === 'PYME'
            ? 'html/perfiles/perfilpyme.html'
            : 'html/perfiles/perfilusuario.html';
    }
})();

// ── Cargar telas por categorías ────────────────────────────────────
function cargarTelasPorCategoria(categoria, gridId) {
    const grid = document.getElementById(gridId);
    if (!grid) return;
    if (typeof productosListos === 'undefined') {
        grid.textContent = 'No se pudo cargar el catálogo.';
        return;
    }

    const usosHogar = new Set(['decoracion', 'manualidades', 'cojines', 'cortinas', 'sabanas', 'manteles']);
    productosListos.then((productos) => {
        const lista = Object.entries(productos).filter(([, producto]) => {
            const esHogar = (producto.uso || []).some((uso) => usosHogar.has(uso.toLowerCase()));
            return categoria.toLowerCase() === 'hogar' ? esHogar : !esHogar;
        }).slice(0, 4);
        if (!lista.length) {
            grid.textContent = 'No hay telas disponibles en esta categoría.';
            return;
        }
        grid.innerHTML = lista.map(([id, producto]) => {
            const colores = (producto.colores || [])
                .map((color) => `<span class="color-dot" data-color="${_attr(color.hex)}"></span>`)
                .join('');
            const idSeguro = _attr(id);
            const nombreSeguro = _attr(producto.nombre);
            const imagenSegura = _attr(producto.img);
            return `
                <article class="tendencia-card" data-producto-detalle="${idSeguro}">
                    <div class="tendencia-img">
                        <button type="button" class="btn-favorito" data-id="${idSeguro}" data-nombre="${nombreSeguro}" data-precio="${Number(producto.precio) || 0}" data-img="${imagenSegura}" aria-pressed="false" aria-label="Agregar a favoritos" title="Agregar a favoritos">
                            <i class="fa-regular fa-heart"></i>
                        </button>
                        <img src="${imagenSegura}" alt="${nombreSeguro}" loading="lazy">
                    </div>
                    <div class="tendencia-colores">${colores}</div>
                    <h4>${nombreSeguro}</h4>
                    <p class="tendencia-precio">$ ${Number(producto.precio).toLocaleString('es-CO')}</p>
                </article>`;
        }).join('');
        grid.querySelectorAll('[data-color]').forEach((elemento) => {
            elemento.style.backgroundColor = elemento.dataset.color;
        });
        if (window.Favoritos) Favoritos.pintarEstadoInicial(grid);
    }).catch((error) => {
        console.error('No se pudieron cargar las telas de la categoría:', error);
        grid.textContent = 'Error al cargar telas.';
    });
}

document.addEventListener('click', (evento) => {
    const cerrar = evento.target.closest('[data-cerrar-modal]');
    if (cerrar) {
        cerrarModal(cerrar.dataset.cerrarModal);
        return;
    }

    const tarjeta = evento.target.closest('[data-producto-detalle]');
    if (tarjeta && !evento.target.closest('.btn-favorito')) {
        abrirDetalle(tarjeta.dataset.productoDetalle);
    }
});

// ── Cargar telas al iniciar ───────────────────────────────────────────
(function () {
    cargarTelasPorCategoria('Ropa', 'telasRopaGrid');
    cargarTelasPorCategoria('Hogar', 'telasHogarGrid');
})();

// ── Reseñas persistentes del producto seleccionado ──────────────────
(function () {
    const script = document.currentScript || document.querySelector('script[src*="index.js"]');
    const endpoint = new URL('../../php/perfiles/cliente/guardar_resena.php', script.src);
    const lista = document.getElementById('detalleResenasLista');
    const resumenEstrellas = document.getElementById('detalleEstrellasResumen');
    const resumenTexto = document.getElementById('detalleResumenTexto');
    const botonMostrar = document.getElementById('btnMostrarFormResena');
    const form = document.getElementById('formResenaModal');
    const bloqueado = document.getElementById('detalleResenaBloqueado');
    let solicitudActual = 0;

    function productoActual() {
        return typeof detalleProductoActual !== 'undefined' ? detalleProductoActual : null;
    }

    function estrellasTexto(valor) {
        const llenas = Math.max(0, Math.min(5, Math.round(Number(valor) || 0)));
        return '★'.repeat(llenas) + '☆'.repeat(5 - llenas);
    }

    function mostrarBloqueado(visible) {
        if (bloqueado) bloqueado.hidden = !visible;
    }

    async function renderResenas() {
        const producto = productoActual();
        const numeroSolicitud = ++solicitudActual;
        if (!producto || !lista || !resumenEstrellas || !resumenTexto) return;
        lista.textContent = 'Cargando reseñas…';
        const url = new URL(endpoint);
        url.searchParams.set('id_tela', producto.idTela);
        url.searchParams.set('nit_pyme', producto.nitPyme);
        try {
            const respuesta = await fetch(url);
            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) throw new Error(datos.mensaje || 'No se pudieron cargar las reseñas.');
            if (numeroSolicitud !== solicitudActual) return;
            const resenas = datos.resenas || [];
            lista.replaceChildren();
            if (!resenas.length) {
                lista.textContent = 'Aún no hay reseñas. ¡Sé el primero en opinar!';
                resumenEstrellas.textContent = '☆☆☆☆☆';
                resumenTexto.textContent = 'Sin calificaciones';
                return;
            }
            const promedio = resenas.reduce((suma, resena) => suma + Number(resena.calificacion), 0) / resenas.length;
            resumenEstrellas.textContent = estrellasTexto(promedio);
            resumenTexto.textContent = `${promedio.toFixed(1)} · ${resenas.length} ${resenas.length === 1 ? 'reseña' : 'reseñas'}`;
            resenas.forEach((resena) => {
                const tarjeta = document.createElement('article');
                tarjeta.className = 'reseña-card';
                const estrellas = document.createElement('span');
                estrellas.className = 'estrellas';
                estrellas.textContent = estrellasTexto(resena.calificacion);
                const comentario = document.createElement('blockquote');
                comentario.textContent = resena.comentario || '';
                const autor = document.createElement('footer');
                const nombre = document.createElement('strong');
                nombre.textContent = resena.nombre;
                autor.appendChild(nombre);
                tarjeta.append(estrellas, comentario, autor);
                lista.appendChild(tarjeta);
            });
        } catch (error) {
            if (numeroSolicitud === solicitudActual) lista.textContent = error.message;
        }
    }

    if (botonMostrar && form) {
        botonMostrar.addEventListener('click', () => {
            if (!localStorage.getItem('toriel_token')) {
                mostrarBloqueado(true);
                form.hidden = true;
                return;
            }
            mostrarBloqueado(false);
            form.hidden = !form.hidden;
        });

        form.addEventListener('submit', async (evento) => {
            evento.preventDefault();
            const producto = productoActual();
            const seleccion = form.querySelector('input[name="calificacionModal"]:checked');
            const comentario = document.getElementById('resenaComentarioModal').value.trim();
            const token = localStorage.getItem('toriel_token');
            if (!token || !producto) {
                mostrarBloqueado(true);
                return;
            }
            if (!seleccion || !comentario) {
                if (typeof mostrarToast === 'function') mostrarToast('Selecciona una calificación y escribe un comentario.');
                return;
            }
            try {
                const respuesta = await fetch(endpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        id_tela: producto.idTela,
                        nit_pyme: producto.nitPyme,
                        calificacion: Number(seleccion.value),
                        comentario,
                    }),
                });
                const datos = await respuesta.json();
                if (!respuesta.ok || !datos.ok) throw new Error(datos.mensaje || 'No se pudo guardar la reseña.');
                form.reset();
                form.hidden = true;
                await renderResenas();
                if (typeof mostrarToast === 'function') mostrarToast(datos.mensaje);
            } catch (error) {
                if (typeof mostrarToast === 'function') mostrarToast(error.message);
            }
        });
    }

    const nombreProducto = document.getElementById('detalleNombre');
    if (nombreProducto) {
        new MutationObserver(() => {
            if (form) {
                form.reset();
                form.hidden = true;
            }
            mostrarBloqueado(false);
            renderResenas();
        }).observe(nombreProducto, { childList: true, characterData: true, subtree: true });
    }
})();