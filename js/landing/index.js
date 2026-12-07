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
        t.style.cssText = 'position:fixed;bottom:30px;left:50%;transform:translateX(-50%) translateY(20px);padding:13px 26px;border-radius:40px;font-family:"Jost",sans-serif;font-size:14px;font-weight:500;background:#3D3028;color:#fff;box-shadow:0 8px 28px rgba(0,0,0,.2);z-index:9999;opacity:0;transition:opacity .3s,transform .3s;pointer-events:none;white-space:nowrap;';
        document.body.appendChild(t);
    }
    t.textContent = msg;
    requestAnimationFrame(() => { t.style.opacity = '1'; t.style.transform = 'translateX(-50%) translateY(0)'; });
    clearTimeout(t._timer);
    t._timer = setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(-50%) translateY(20px)'; }, duracion);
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
    if (badge && total > 0) { badge.textContent = total; badge.style.display = 'inline-block'; }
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

    fetch(`php/telas_por_categoria.php?categoria=${encodeURIComponent(categoria)}`)
        .then(res => res.json())
        .then(data => {
            if (!data.ok || data.telas.length === 0) {
                grid.innerHTML = '<div class="loading-message">No hay telas disponibles</div>';
                return;
            }

            grid.innerHTML = data.telas.map(tela => `
                <article class="tendencia-card" onclick="abrirDetalle('${tela.id_tela}')">
                    <div class="tendencia-img">
                        <button type="button" class="btn-favorito" data-id="${tela.id_tela}" data-nombre="${tela.nom_tela}" data-precio="${tela.precio_unitario_tela}" data-img="img/tela-placeholder.jpg" aria-pressed="false" aria-label="Agregar a favoritos" title="Agregar a favoritos">
                            <i class="fa-regular fa-heart"></i>
                        </button>
                        <img src="img/tela-placeholder.jpg" alt="${tela.nom_tela}">
                    </div>
                    <div class="tendencia-colores">
                        ${tela.colores.map(color => `<span class="color-dot" style="background:#${color}"></span>`).join('')}
                    </div>
                    <h4>${tela.nom_tela}</h4>
                    <div class="tendencia-stars">★★★★☆</div>
                    <p class="tendencia-precio">$ ${parseFloat(tela.precio_unitario_tela).toLocaleString('es-CO')}</p>
                </article>
            `).join('');
            if (window.Favoritos) Favoritos.pintarEstadoInicial(grid);
        })
        .catch(err => {
            console.error('Error cargando telas:', err);
            grid.innerHTML = '<div class="loading-message">Error al cargar telas</div>';
        });
}

// ── Cargar telas al iniciar ───────────────────────────────────────────
(function () {
    cargarTelasPorCategoria('Ropa', 'telasRopaGrid');
    cargarTelasPorCategoria('Hogar', 'telasHogarGrid');
})();

// ── Reseñas del modal de detalle de producto ────────────────────────
(function () {
    const STORAGE_KEY = 'toriel_resenas';

    function getResenas() {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    }
    function guardarResenas(data) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }
    function estrellasTexto(valor) {
        const llenas = Math.round(valor);
        return '★'.repeat(llenas) + '☆'.repeat(5 - llenas);
    }
    function productoActual() {
        const nombre = document.getElementById('detalleNombre');
        return nombre ? nombre.textContent.trim() : '';
    }
    function escaparHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }
    function renderResenas() {
        const producto = productoActual();
        const lista = document.getElementById('detalleResenasLista');
        const resumenEstrellas = document.getElementById('detalleEstrellasResumen');
        const resumenTexto = document.getElementById('detalleResumenTexto');
        if (!lista || !resumenEstrellas || !resumenTexto || !producto) return;

        const data = getResenas();
        const resenas = data[producto] || [];
        lista.innerHTML = '';

        if (resenas.length === 0) {
            lista.innerHTML = '<p class="detalle-resenas-vacio">Aún no hay reseñas. ¡Sé el primero en opinar!</p>';
            resumenEstrellas.textContent = '☆☆☆☆☆';
            resumenTexto.textContent = 'Sin calificaciones';
            return;
        }

        const promedio = resenas.reduce((s, r) => s + r.calificacion, 0) / resenas.length;
        resumenEstrellas.textContent = estrellasTexto(promedio);
        resumenTexto.textContent = promedio.toFixed(1) + ' · ' + resenas.length + (resenas.length === 1 ? ' reseña' : ' reseñas');

        resenas.slice().reverse().forEach(r => {
            const card = document.createElement('div');
            card.className = 'reseña-card';
            card.innerHTML =
                '<span class="estrellas">' + estrellasTexto(r.calificacion) + '</span>' +
                '<blockquote>"' + escaparHTML(r.comentario) + '"</blockquote>' +
                '<footer><strong>' + escaparHTML(r.nombre) + '</strong></footer>';
            lista.appendChild(card);
        });
    }

    function haySesionActiva() {
        return !!localStorage.getItem('toriel_sesion');
    }

    const btnMostrar = document.getElementById('btnMostrarFormResena');
    const form = document.getElementById('formResenaModal');
    const bloqueado = document.getElementById('detalleResenaBloqueado');

    if (btnMostrar && form) {
        btnMostrar.addEventListener('click', function () {
            if (!haySesionActiva()) {
                // Sin sesión: mostrar aviso de login en vez del formulario
                form.style.display = 'none';
                if (bloqueado) bloqueado.style.display = 'flex';
                return;
            }
            if (bloqueado) bloqueado.style.display = 'none';
            form.style.display = (form.style.display === 'none' || !form.style.display) ? 'flex' : 'none';
        });

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            if (!haySesionActiva()) {
                form.style.display = 'none';
                if (bloqueado) bloqueado.style.display = 'flex';
                if (typeof mostrarToast === 'function') mostrarToast('Inicia sesión para publicar una reseña');
                return;
            }
            const producto = productoActual();
            if (!producto) return;

            const calificacionInput = form.querySelector('input[name="calificacionModal"]:checked');
            const nombre = document.getElementById('resenaNombreModal').value.trim();
            const comentario = document.getElementById('resenaComentarioModal').value.trim();

            if (!calificacionInput) {
                if (typeof mostrarToast === 'function') mostrarToast('Selecciona una calificación con estrellas');
                return;
            }
            if (!nombre || !comentario) return;

            const data = getResenas();
            if (!data[producto]) data[producto] = [];
            data[producto].push({
                calificacion: parseInt(calificacionInput.value, 10),
                nombre: nombre,
                comentario: comentario
            });
            guardarResenas(data);

            form.reset();
            form.style.display = 'none';
            renderResenas();
            if (typeof mostrarToast === 'function') mostrarToast('✓ Gracias por tu reseña');
        });
    }

    // Vuelve a renderizar las reseñas cada vez que el modal cambia de producto
    const nombreEl = document.getElementById('detalleNombre');
    if (nombreEl) {
        const observer = new MutationObserver(function () {
            if (form) { form.reset(); form.style.display = 'none'; }
            if (bloqueado) bloqueado.style.display = 'none';
            renderResenas();
        });
        observer.observe(nombreEl, { childList: true, characterData: true, subtree: true });
    }
})();