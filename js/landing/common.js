// ========== FUNCIONES GLOBALES ==========

// Al terminar de cargar el DOM, inicializa el header, footer, estado de login y eventos globales
document.addEventListener('DOMContentLoaded', function() {
    cargarHeader();
    cargarFooter();
    actualizarEstadoLogin();
    inicializarEventosGlobales();
});

function _asegurarScriptBusqueda(callback) {
    if (window.TorielBusqueda) { callback(); return; }
    const existente = document.querySelector('script[src*="busqueda.js"]');
    if (existente) {
        existente.addEventListener('load', callback, { once: true });
        return;
    }
    const script = document.createElement('script');
    // Misma regla de rutas que usan productos.js/catalogo.js: si la URL
    // actual vive dentro de /html/<subcarpeta>/, hay que subir dos niveles.
    const dentroDeHtml = window.location.pathname.match(/\/html\/([^\/]+)\//);
    script.src = dentroDeHtml ? '../../js/landing/busqueda.js' : 'js/landing/busqueda.js';
    script.addEventListener('load', callback, { once: true });
    document.head.appendChild(script);
}

// Inyecta el HTML del header en el elemento con id 'header-placeholder'.
// Incluye el logo, buscador con dropdown de resultados, botón de login/perfil y botón del carrito.
// Al terminar llama a inicializarBuscador() para activar la búsqueda en tiempo real.
function cargarHeader() {
    const headerPlaceholder = document.getElementById('header-placeholder');
    if (headerPlaceholder) {
        headerPlaceholder.innerHTML = `
            <header class="main-header">
                <div class="header-row header-top">
                    <div class="logo-box">
                        <a href="index.html" class="logo-icon">
                            <img src="../img/LOGOTORIEL.png" alt="LOGO">
                        </a>
                        <div class="logo-texto">
                            <span class="logo-title">TORIEL</span>
                            <span class="logo-sub">Textiles Originales y Elegantes</span>
                        </div>
                    </div>
                    
                    <div class="buscador-wrapper">
                        <i class="fa-solid fa-magnifying-glass buscador-icon"></i>
                        <input type="text" class="buscador" id="buscadorGlobal" placeholder="Buscar productos...">
                        <div class="search-dropdown" id="searchDropdown" style="display:none"></div>
                    </div>
                    
                    <div class="right-area">
                        <a href="login.html" class="btn-nav" id="btnEntrar">
                            <i class="fa-regular fa-user"></i>
                            <span id="btnEntrarTexto">ENTRAR</span>
                        </a>
                        <a href="carrito.html" class="btn-nav btn-carrito">
                            <i class="fa-solid fa-bag-shopping"></i> CARRITO
                            <span class="carrito-badge" id="carritoBadge">0</span>
                        </a>
                    </div>
                </div>
                
                <div class="header-row header-nav">
                    <nav class="nav-menu">
                        <ul>
                            <li><a href="index.html#Inicio" class="nav-link">INICIO</a></li>
                            <li><a href="index.html#RopaNav" class="nav-link">ROPA</a></li>
                            <li><a href="index.html#HogarNav" class="nav-link">HOGAR</a></li>
                            <li><a href="index.html#Contacto" class="nav-link">CONTÁCTANOS</a></li>
                        </ul>
                    </nav>
                </div>
            </header>
        `;
        
        // Inicializar buscador (busqueda.js) después de cargar el header
        _asegurarScriptBusqueda(function () {
            window.TorielBusqueda.init();
        });
    }
}

// Inyecta el HTML del footer en el elemento con id 'footer-placeholder'.
// Incluye logo, copyright y enlaces a redes sociales.
function cargarFooter() {
    const footerPlaceholder = document.getElementById('footer-placeholder');
    if (footerPlaceholder) {
        footerPlaceholder.innerHTML = `
            <footer class="main-footer">
                <div class="footer-inner">
                    <div class="footer-logo">
                        <div class="logo-icon footer-logo-icon">
                            <img src="img/LOGOTORIEL.png" alt="Logo">
                        </div>
                        <div>
                            <span class="logo-title">TORIEL</span>
                            <span class="logo-sub">Textiles Originales y Elegantes</span>
                        </div>
                    </div>
                    <p class="footer-copy">© 2026 Todos los derechos reservados.</p>
                    <div class="footer-redes">
                        <a href="#"><i class="fab fa-facebook-f"></i></a>
                        <a href="#"><i class="fab fa-instagram"></i></a>
                        <a href="#"><i class="fab fa-x-twitter"></i></a>
                    </div>
                </div>
            </footer>
        `;
    }
}

// Actualiza el botón de login/perfil según si hay un usuario activo en localStorage.
// Si hay sesión: muestra el nombre del usuario y apunta el botón al perfil.
// Si no hay sesión: muestra "ENTRAR" y apunta al login.
// También actualiza el badge del carrito.
function actualizarEstadoLogin() {
    const usuario = localStorage.getItem('usuarioActual');
    const btnEntrarTexto = document.getElementById('btnEntrarTexto');
    
    if (btnEntrarTexto) {
        if (usuario) {
            const userData = JSON.parse(usuario);
            btnEntrarTexto.textContent = userData.nombre || 'MI PERFIL';
            const btnEntrar = document.getElementById('btnEntrar');
            if (btnEntrar) {
                btnEntrar.href = '../html/perfilusuario.html';
            }
        } else {
            btnEntrarTexto.textContent = 'ENTRAR';
            const btnEntrar = document.getElementById('btnEntrar');
            if (btnEntrar) {
                btnEntrar.href = '../html/login.html';
            }
        }
    }
    
    actualizarBadgeCarrito();
}

// Lee el carrito desde localStorage, suma todas las cantidades y actualiza
// el badge numérico sobre el ícono del carrito. Lo oculta si el carrito está vacío.
function actualizarBadgeCarrito() {
    const carrito = JSON.parse(localStorage.getItem('carrito') || '[]');
    const totalItems = carrito.reduce((sum, item) => sum + (item.cantidad || 1), 0);
    const badge = document.getElementById('carritoBadge');
    if (badge) {
        if (totalItems > 0) {
            badge.textContent = totalItems;
            badge.style.display = 'inline-block';
        } else {
            badge.style.display = 'none';
        }
    }
}

// [CORRECCIÓN] inicializarBuscador() y mostrarResultadosBusqueda() vivían
// aquí antes. Se eliminaron: dependían de localStorage.getItem('productos'),
// una clave que nunca se llena, y usaban dropdown.style.display en vez de
// la clase .visible que define index.css (esta última es la que de verdad
// controla la animación del panel). La búsqueda real ahora la maneja por
// completo js/landing/busqueda.js (ver cargarHeader() más arriba), que
// además cierra el panel al hacer click afuera, así que ya no hace falta
// un listener aparte para eso.
function inicializarEventosGlobales() {
    // Punto de extensión para futuros listeners globales del sitio.
}

// Funciones de utilidad

// Alterna la visibilidad de un campo de contraseña entre texto plano y oculto,
// y cambia el ícono del ojo correspondiente.
function togglePass(inputId) {
    const input = document.getElementById(inputId);
    if (input) {
        const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
        input.setAttribute('type', type);
        const icon = input.nextElementSibling?.querySelector('i');
        if (icon) {
            icon.classList.toggle('fa-eye');
            icon.classList.toggle('fa-eye-slash');
        }
    }
}

// Crea y muestra una notificación flotante con un mensaje e ícono según el tipo ('success' o error).
// Se hace visible después de 100ms y desaparece automáticamente a los 3 segundos.
function mostrarNotificacion(mensaje, tipo = 'success') {
    const notificacion = document.createElement('div');
    notificacion.className = `notificacion notificacion-${tipo}`;
    notificacion.innerHTML = `
        <i class="fas ${tipo === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}"></i>
        <span>${mensaje}</span>
    `;
    document.body.appendChild(notificacion);
    
    setTimeout(() => {
        notificacion.classList.add('mostrar');
    }, 100);
    
    setTimeout(() => {
        notificacion.classList.remove('mostrar');
        setTimeout(() => notificacion.remove(), 300);
    }, 3000);
}

// Formatea un número como precio en pesos colombianos (COP) sin decimales,
// usando la localización 'es-CO' de la API Intl del navegador.
function formatearPrecio(precio) {
    return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        minimumFractionDigits: 0
    }).format(precio);
}

// Genera un ID único combinando el timestamp actual con un número aleatorio en base 36
function generarId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}