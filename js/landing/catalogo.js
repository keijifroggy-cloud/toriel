/* ============================================================
   TORIEL — catalogo.js
   Catálogo único de telas: filtros (presentación, uso, color,
   tipo, orden), buscador y grid. Reemplaza a los antiguos
   módulos separados de Ropa y Hogar.

   IMPORTANTE: los filtros de "Uso" y "Tipo" dependen de que
   PRODUCTOS[id].uso y PRODUCTOS[id].tipo existan. Hoy
   listar_telas.php NO manda esos campos, así que esta página
   los detecta en tiempo real: si ningún producto trae el campo,
   esconde el dropdown correspondiente en vez de mostrar un
   filtro que siempre daría 0 resultados. En cuanto el backend
   los agregue, los dropdowns aparecen solos.
   ============================================================ */

// ── Corrige rutas de imagen de PRODUCTOS ─────────────────────
// productos.js define rutas relativas a la raíz del sitio ("img/...");
// esta página vive en /html/landing/, dos niveles por debajo de la raíz.
function _corregirRutaCatalogo(src) {
    if (!src) return src;
    if (src.startsWith('http') || src.startsWith('data:') || src.startsWith('../')) return src;
    return '../../' + src;
}

// Etiquetas legibles para los valores guardados en p.uso[] (cuando existan)
const USOS_LABEL = {
    camisetas: 'Camisetas', camisas: 'Camisas', faldas: 'Faldas', pantalones: 'Pantalones',
    sudaderas: 'Sudaderas', chaquetas: 'Chaquetas', uniformes: 'Uniformes', vestidos: 'Vestidos',
    blusas: 'Blusas', decoracion: 'Decoración', manualidades: 'Manualidades',
    cojines: 'Cojines', cortinas: 'Cortinas', sabanas: 'Sábanas', manteles: 'Manteles'
};
const TIPO_LABEL = { unicolor: 'Unicolor', estampada: 'Estampada' };

// Código de la URL (?unidad=MTR) -> texto que trae la spec "Unidad de venta"
// desde TAB_UNIDADES_MEDIDA. Ajusta estos textos si en tu BD los nombres son
// distintos (ej. "Rollos" en vez de "Rollo").
const UNIDAD_CODIGO = { MTR: 'metro', RLL: 'rollo', BLS: 'bolsa', TRA: 'tira' };
const UNIDAD_TITULO = {
    MTR: 'Telas por metro', RLL: 'Telas por rollo',
    BLS: 'Telas por bolsas', TRA: 'Telas por tiras'
};

let catalogoItems = [];   // [{id, p}] ya con rutas de imagen corregidas
let textoBusqueda = '';
let filtrosActivos = { unidad: null, uso: [], color: [], tipo: null, orden: 'relevancia' };

document.addEventListener('click', (evento) => {
    const tarjeta = evento.target.closest('[data-producto-detalle]');
    if (tarjeta && !evento.target.closest('.btn-favorito')) {
        abrirDetalle(tarjeta.dataset.productoDetalle);
    }
});

function _specValor(p, label) {
    const s = (p.specs || []).find(s => s.label === label);
    return s ? String(s.valor) : '';
}

function _prepararCatalogo() {
    catalogoItems = Object.entries(PRODUCTOS).map(([id, p]) => {
        p.img = _corregirRutaCatalogo(p.img);
        (p.colores || []).forEach(c => { c.img = _corregirRutaCatalogo(c.img); });
        return { id, p };
    });
}

// ── Tarjeta de producto (mismo look que "Tendencias" del home) ───────────────
function _tarjetaHTML(id, p) {
    const puntos = (p.colores || [])
        .map(c => `<span class="color-dot" data-color="${_attr(c.hex)}" title="${_attr(c.nombre)}"></span>`)
        .join('');
    // _estrellasHTML viene de productos.js; se degrada sola si el producto
    // todavía no trae calificacionPromedio/totalResenas.
    const estrellas = typeof _estrellasHTML === 'function' ? _estrellasHTML(p) : '';

    return `
        <article class="tendencia-card" data-producto-detalle="${_attr(id)}">
            <div class="tendencia-img">
                <button type="button" class="btn-favorito" data-id="${_attr(id)}" data-nombre="${_attr(p.nombre)}" data-precio="${Number(p.precio) || 0}" data-img="${_attr(p.img)}" aria-pressed="false" aria-label="Agregar a favoritos" title="Agregar a favoritos">
                    <i class="fa-regular fa-heart"></i>
                </button>
                ${p.tipo ? `<span class="tela-badge">${TIPO_LABEL[p.tipo] || p.tipo}</span>` : ''}
                <img src="${_attr(p.img)}" alt="${_attr(p.nombre)}">
            </div>
            <div class="tendencia-colores">${puntos}</div>
            ${estrellas}
            <h4>${_attr(p.nombre)}</h4>
            <p class="tendencia-precio">$ ${Number(p.precio).toLocaleString('es-CO')}</p>
        </article>
    `;
}

function _renderGrid(items) {
    const grid = document.getElementById('catalogoGrid');
    const vacio = document.getElementById('catalogoVacio');
    if (!grid) return;
    grid.innerHTML = items.map(({ id, p }) => _tarjetaHTML(id, p)).join('');
    grid.querySelectorAll('[data-color]').forEach((elemento) => {
        elemento.style.backgroundColor = elemento.dataset.color;
    });
    if (vacio) vacio.hidden = items.length !== 0;
    if (window.Favoritos) Favoritos.pintarEstadoInicial(grid);
}

// ── Aplica todos los filtros activos + búsqueda + orden ──────────────────────
function _aplicarFiltros() {
    let items = catalogoItems;

    if (textoBusqueda) {
        // [CORRECCIÓN] Antes solo miraba p.nombre; el dropdown de busqueda.js
        // sí busca en nombre + descripción, así que un mismo término podía
        // dar resultados distintos entre el dropdown y la grilla del catálogo.
        items = items.filter(({ p }) =>
            p.nombre.toLowerCase().includes(textoBusqueda) ||
            (p.descripcion || '').toLowerCase().includes(textoBusqueda)
        );
    }

    if (filtrosActivos.unidad) {
        const texto = UNIDAD_CODIGO[filtrosActivos.unidad] || filtrosActivos.unidad.toLowerCase();
        items = items.filter(({ p }) => _specValor(p, 'Unidad de venta').toLowerCase().includes(texto));
    }

    if (filtrosActivos.uso.length > 0) {
        items = items.filter(({ p }) => (p.uso || []).some(u => filtrosActivos.uso.includes(u)));
    }

    if (filtrosActivos.color.length > 0) {
        items = items.filter(({ p }) => (p.colores || []).some(c => filtrosActivos.color.includes(c.hex)));
    }

    if (filtrosActivos.tipo) {
        items = items.filter(({ p }) => p.tipo === filtrosActivos.tipo);
    }

    if (filtrosActivos.orden === 'precio-asc') {
        items = [...items].sort((a, b) => a.p.precio - b.p.precio);
    } else if (filtrosActivos.orden === 'precio-desc') {
        items = [...items].sort((a, b) => b.p.precio - a.p.precio);
    } else if (filtrosActivos.orden === 'nombre') {
        items = [...items].sort((a, b) => a.p.nombre.localeCompare(b.p.nombre, 'es'));
    }

    _renderGrid(items);
    _actualizarBadges();
}

// ── Dropdown: Presentación (unidad) ───────────────────────────────────────────
function _construirPanelUnidad() {
    const panel = document.getElementById('panelUnidad');
    if (!panel) return;
    const opciones = [
        { codigo: '', label: 'Todas' },
        { codigo: 'MTR', label: 'Por metro' },
        { codigo: 'RLL', label: 'Por rollo' },
        { codigo: 'BLS', label: 'Por bolsa' },
        { codigo: 'TRA', label: 'Por tira' },
    ];
    panel.innerHTML = opciones.map(o => `
        <label class="filtro-opcion">
            <input type="radio" name="filtroUnidad" value="${o.codigo}" ${(filtrosActivos.unidad || '') === o.codigo ? 'checked' : ''}>
            ${o.label}
        </label>
    `).join('');
    panel.querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
        filtrosActivos.unidad = inp.value || null;
        _aplicarFiltros();
    }));
}

// ── Dropdown: Uso (se oculta solo si el backend no manda p.uso) ──────────────
function _construirPanelUso() {
    const dropdown = document.querySelector('.filtro-dropdown[data-filtro="uso"]');
    const panel = document.getElementById('panelUso');
    if (!panel || !dropdown) return;

    const valoresPresentes = new Set();
    catalogoItems.forEach(({ p }) => (p.uso || []).forEach(u => valoresPresentes.add(u)));

    if (valoresPresentes.size === 0) {
        dropdown.hidden = true;
        return;
    }
    dropdown.hidden = false;

    panel.innerHTML = [...valoresPresentes].map(u => `
        <label class="filtro-opcion">
            <input type="checkbox" value="${u}" ${filtrosActivos.uso.includes(u) ? 'checked' : ''}>
            ${USOS_LABEL[u] || u}
        </label>
    `).join('');
    panel.querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
        filtrosActivos.uso = [...panel.querySelectorAll('input:checked')].map(i => i.value);
        _aplicarFiltros();
    }));
}

// ── Dropdown: Color (se arma con los colores que realmente existen) ─────────
function _construirPanelColor() {
    const panel = document.getElementById('panelColor');
    if (!panel) return;

    const coloresMap = new Map(); // hex -> nombre
    catalogoItems.forEach(({ p }) => (p.colores || []).forEach(c => coloresMap.set(c.hex, c.nombre)));

    panel.innerHTML = [...coloresMap.entries()].map(([hex, nombre]) => `
        <label class="filtro-opcion">
            <input type="checkbox" value="${hex}" ${filtrosActivos.color.includes(hex) ? 'checked' : ''}>
            <span class="swatch" data-color="${_attr(hex)}"></span> ${_attr(nombre)}
        </label>
    `).join('');
    panel.querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
        filtrosActivos.color = [...panel.querySelectorAll('input:checked')].map(i => i.value);
        _aplicarFiltros();
    }));
    panel.querySelectorAll('[data-color]').forEach((elemento) => {
        elemento.style.backgroundColor = elemento.dataset.color;
    });
}

// ── Dropdown: Tipo (se oculta solo si el backend no manda p.tipo) ───────────
function _construirPanelTipo() {
    const dropdown = document.querySelector('.filtro-dropdown[data-filtro="tipo"]');
    const panel = document.getElementById('panelTipo');
    if (!panel || !dropdown) return;

    const hayTipo = catalogoItems.some(({ p }) => p.tipo);
    if (!hayTipo) {
        dropdown.hidden = true;
        return;
    }
    dropdown.hidden = false;

    panel.innerHTML = `
        <label class="filtro-opcion"><input type="radio" name="filtroTipo" value="" ${!filtrosActivos.tipo ? 'checked' : ''}> Todos</label>
        <label class="filtro-opcion"><input type="radio" name="filtroTipo" value="unicolor" ${filtrosActivos.tipo === 'unicolor' ? 'checked' : ''}> Unicolor</label>
        <label class="filtro-opcion"><input type="radio" name="filtroTipo" value="estampada" ${filtrosActivos.tipo === 'estampada' ? 'checked' : ''}> Estampada</label>
    `;
    panel.querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
        filtrosActivos.tipo = inp.value || null;
        _aplicarFiltros();
    }));
}

// ── Dropdown: Ordenar ─────────────────────────────────────────────────────────
function _construirPanelOrden() {
    const panel = document.getElementById('panelOrden');
    if (!panel) return;
    const opciones = [
        { v: 'relevancia', label: 'Relevancia' },
        { v: 'precio-asc', label: 'Precio: menor a mayor' },
        { v: 'precio-desc', label: 'Precio: mayor a menor' },
        { v: 'nombre', label: 'Nombre A-Z' },
    ];
    panel.innerHTML = opciones.map(o => `
        <label class="filtro-opcion">
            <input type="radio" name="filtroOrden" value="${o.v}" ${filtrosActivos.orden === o.v ? 'checked' : ''}>
            ${o.label}
        </label>
    `).join('');
    panel.querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
        filtrosActivos.orden = inp.value;
        _aplicarFiltros();
    }));
}

function _actualizarBadges() {
    const badgeUso = document.getElementById('badgeUso');
    if (badgeUso) {
        badgeUso.textContent = filtrosActivos.uso.length || '';
        badgeUso.classList.toggle('activo', filtrosActivos.uso.length > 0);
    }
    const badgeColor = document.getElementById('badgeColor');
    if (badgeColor) {
        badgeColor.textContent = filtrosActivos.color.length || '';
        badgeColor.classList.toggle('activo', filtrosActivos.color.length > 0);
    }
}

// ── Abrir/cerrar dropdowns ────────────────────────────────────────────────────
document.querySelectorAll('.filtro-dropdown').forEach(dd => {
    const btn = dd.querySelector('.filtro-btn');
    if (!btn) return;
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const estabaAbierto = dd.classList.contains('abierto');
        document.querySelectorAll('.filtro-dropdown.abierto').forEach(o => o.classList.remove('abierto'));
        if (!estabaAbierto) dd.classList.add('abierto');
    });
});
document.addEventListener('click', () => {
    document.querySelectorAll('.filtro-dropdown.abierto').forEach(o => o.classList.remove('abierto'));
});

// ── Limpiar filtros ────────────────────────────────────────────────────────────
document.getElementById('btnLimpiarFiltros')?.addEventListener('click', () => {
    filtrosActivos = { unidad: null, uso: [], color: [], tipo: null, orden: 'relevancia' };
    textoBusqueda = '';
    const buscador = document.getElementById('inputBuscador');
    if (buscador) buscador.value = '';
    const titulo = document.getElementById('tituloCatalogo');
    if (titulo) titulo.textContent = 'Telas';
    _construirPanelUnidad();
    _construirPanelUso();
    _construirPanelColor();
    _construirPanelTipo();
    _construirPanelOrden();
    _aplicarFiltros();
});

// ── Buscador ───────────────────────────────────────────────────────────────────
document.getElementById('inputBuscador')?.addEventListener('input', (e) => {
    textoBusqueda = e.target.value.trim().toLowerCase();
    _aplicarFiltros();
});

// ── Filtros iniciales desde la URL (?unidad=MTR o ?uso=camisetas,cojines) ───
function _leerFiltrosDesdeURL() {
    const params = new URLSearchParams(window.location.search);

    const unidad = params.get('unidad');
    if (unidad) filtrosActivos.unidad = unidad;

    const usoParam = params.get('uso');
    if (usoParam) filtrosActivos.uso = usoParam.split(',').map(s => s.trim()).filter(Boolean);

    // [NUEVO] Soporta llegar aquí desde la barra de búsqueda de otra página
    // (index.html u otra que use el header de common.js): busqueda.js navega
    // a catalogo.html?buscar=<término> cuando el usuario presiona Enter.
    const buscar = params.get('buscar');
    if (buscar) {
        textoBusqueda = buscar.trim().toLowerCase();
        const inputBuscador = document.getElementById('inputBuscador');
        if (inputBuscador) inputBuscador.value = buscar;
    }

    const titulo = document.getElementById('tituloCatalogo');
    if (titulo) titulo.textContent = (unidad && UNIDAD_TITULO[unidad]) || 'Telas';
}

// ── Puente con busqueda.js: cuando el usuario ya está en el catálogo y
// presiona Enter o hace click en "Ver todos los resultados", solo hace
// falta aplicar el filtro aquí mismo (sin recargar la página). ──────────────
window.aplicarBusquedaDesdeBarra = function (termino) {
    textoBusqueda = (termino || '').trim().toLowerCase();
    const inputBuscador = document.getElementById('inputBuscador');
    if (inputBuscador) inputBuscador.value = termino || '';
    _aplicarFiltros();
    document.getElementById('catalogoGrid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

// ── Toast (usado por favoritos.js / carrito-comun.js en esta página) ─────────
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
    t._timer = setTimeout(() => {
        t.classList.remove('visible');
    }, duracion);
}

// ── Badge del carrito ──────────────────────────────────────────────────────────
(function () {
    const carrito = JSON.parse(localStorage.getItem('toriel_carrito') || '[]');
    const total = carrito.reduce((s, i) => s + i.cantidad, 0);
    const badge = document.getElementById('carritoBadge');
    if (badge) {
        badge.textContent = total;
        badge.hidden = total === 0;
    }
})();

// ── Sesión ───────────────────────────────────────────────────────────────────
(function () {
    const sesion = localStorage.getItem('toriel_sesion');
    const btnEntrar = document.getElementById('btnEntrarTexto');
    const textoEntrar = document.getElementById('textoEntrar');
    const icono = document.getElementById('iconoUsuario');
    if (sesion && btnEntrar && textoEntrar) {
        const usuario = JSON.parse(sesion);
        textoEntrar.textContent = usuario.nombre.split(' ')[0].toUpperCase();
        if (icono) icono.className = 'fa-solid fa-user';
        btnEntrar.href = usuario.rol === 'admin' ? 'perfiladmin.html' : 'perfilusuario.html';
    }
})();

// ── Init: esperar a que PRODUCTOS esté cargado desde la BD ──────────────────
productosListos.then(() => {
    _prepararCatalogo();
    _leerFiltrosDesdeURL();
    _construirPanelUnidad();
    _construirPanelUso();
    _construirPanelColor();
    _construirPanelTipo();
    _construirPanelOrden();
    _aplicarFiltros();
});