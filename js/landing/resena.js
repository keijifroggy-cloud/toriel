// ============================================================
//  TORIEL — resenas.js
//  Maneja el formulario de reseñas del index.
//  Requiere que sessionStorage tenga la clave 'toriel_sesion'
// ============================================================

// ── Helpers de sesión ────────────────────────────────────────

// Lee y parsea la sesión activa desde localStorage.
// Retorna el objeto del usuario o null si no hay sesión o si el JSON es inválido.
function _obtenerSesion() {
    try {
        const raw = localStorage.getItem('toriel_sesion');
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

// Retorna true si hay una sesión activa (usuario logueado), false en caso contrario
function _estaLogueado() {
    return _obtenerSesion() !== null;
}

// ── Helpers de UI ────────────────────────────────────────────

// Muestra u oculta un mensaje de error bajo un campo del formulario de reseña.
// Si msg está vacío, oculta el elemento; si tiene texto, lo muestra.
function _mostrarErrorResena(id, msg) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = msg;
    el.style.display = msg ? 'block' : 'none';
}

// Limpia todos los mensajes de error del formulario de reseña (nombre y comentario)
function _limpiarErroresResena() {
    _mostrarErrorResena('resena-error-autor', '');
    _mostrarErrorResena('resena-error-comentario', '');
}

// Muestra un mensaje toast temporal al usuario.
// Reutiliza mostrarToast() si ya está definida globalmente (por login.js);
// de lo contrario crea su propio elemento toast en el DOM y lo anima.
function _toastResena(msg) {
    // Reutiliza mostrarToast si ya existe (definido en login.js)
    if (typeof mostrarToast === 'function') {
        mostrarToast(msg);
        return;
    }
    // Fallback propio si mostrarToast no está disponible
    let t = document.getElementById('resenaToast');
    if (!t) {
        t = document.createElement('div');
        t.id = 'resenaToast';
        t.style.cssText = [
            'position:fixed', 'bottom:28px', 'left:50%',
            'transform:translateX(-50%) translateY(20px)',
            'background:var(--cafe-oscuro,#3D3028)', 'color:#fff',
            'padding:12px 24px', 'border-radius:30px',
            'font-size:14px', 'font-weight:500',
            'opacity:0', 'pointer-events:none',
            'transition:opacity .3s,transform .3s', 'z-index:9999',
            "font-family:var(--font-body,'Jost',sans-serif)"
        ].join(';');
        document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    t.style.transform = 'translateX(-50%) translateY(0)';
    clearTimeout(t._timer);
    // El toast desaparece automáticamente después de 3 segundos
    t._timer = setTimeout(() => {
        t.style.opacity = '0';
        t.style.transform = 'translateX(-50%) translateY(20px)';
    }, 3000);
}

// ── Actualizar estado visual del formulario ───────────────────
//  Llamado al cargar la página y puede llamarse de nuevo si la
//  sesión cambia dinámicamente (por ejemplo, desde un modal de login).

// Adapta el formulario de reseñas según el estado de sesión del usuario:
// - Sin sesión: muestra aviso de login y deshabilita el botón de publicar.
// - Admin: muestra el formulario pero bloquea el botón (los admins no pueden reseñar).
// - Cliente normal: muestra el formulario completo, prelellena el nombre y habilita el botón.
function actualizarFormularioResenas() {
    const sesion = _obtenerSesion();
    const logueado = sesion !== null;
    const esAdmin = sesion?.rol === 'admin';

    const bloqueado = document.getElementById('resena-bloqueado');
    const campos = document.getElementById('resena-campos');
    const btn = document.getElementById('btnPublicarResena');
    const inputAutor = document.getElementById('autor');

    if (!btn) return; // DOM no listo

    if (!logueado) {
        // ── Sin sesión: mostrar aviso con enlace a login ─────
        if (bloqueado) bloqueado.style.display = 'flex';
        if (campos) campos.style.display = 'none';
        btn.disabled = true;
        return;
    }

    // ── Con sesión: mostrar el formulario ────────────────────
    if (bloqueado) bloqueado.style.display = 'none';
    if (campos) campos.style.display = 'block';

    if (esAdmin) {
        // Admin puede ver el form pero no publicar
        btn.disabled = true;
        btn.title = 'Los administradores no pueden publicar reseñas';
        if (inputAutor) {
            inputAutor.value = sesion.nombre || '';
            inputAutor.readOnly = true;
        }
    } else {
        // Cliente normal
        btn.disabled = false;
        btn.title = '';
        // Prellenar nombre si está vacío
        if (inputAutor && !inputAutor.value) {
            inputAutor.value = sesion.nombre || '';
            inputAutor.readOnly = false;
        }
    }
}

// ── Escapar HTML para evitar XSS en la tarjeta ───────────────

// Escapa caracteres especiales HTML en un string para prevenir inyección de código
// al insertar contenido del usuario directamente en el DOM.
function _escaparHTML(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ── Construir la tarjeta de reseña ───────────────────────────

// Crea y retorna un elemento <article> con la tarjeta visual de una reseña.
// Muestra estrellas llenas/vacías según la puntuación, el comentario y el nombre del autor.
// El contenido se escapa para evitar XSS.
function _crearTarjeta(nombre, comentario, estrellas) {
    const llenas = '★'.repeat(estrellas);
    const vacias = '★'.repeat(5 - estrellas);
    const art = document.createElement('article');
    art.className = 'resena-card resena-nueva';
    // resena-card usa los mismos estilos que reseña-card (el CSS ya lo tiene)
    art.classList.add('reseña-card');
    art.innerHTML = `
        <div class="estrellas">
            ${llenas}<span style="color:var(--gris-borde,#E8E0D8)">${vacias}</span>
        </div>
        <blockquote>"${_escaparHTML(comentario)}"</blockquote>
        <footer>
            <strong>${_escaparHTML(nombre)}</strong>
            <span>Cliente TORIEL</span>
        </footer>
    `;
    return art;
}

// ── Publicar reseña ───────────────────────────────────────────

// Maneja el click en "Publicar reseña":
// 1. Valida que haya sesión activa.
// 2. Valida los campos (nombre: 2-60 chars, comentario: 10-400 chars).
// 3. Si todo es válido, inserta la tarjeta animada al principio del grid de reseñas.
// 4. Limpia el formulario, resetea las estrellas a 3 y muestra un toast de confirmación.
// 5. Hace scroll suave hacia la nueva tarjeta publicada.
function handlePublicarResena() {
    _limpiarErroresResena();

    // Guardia de sesión (no debería llegar aquí sin sesión, pero por robustez)
    if (!_estaLogueado()) {
        _toastResena('Debes iniciar sesión para publicar una reseña.');
        actualizarFormularioResenas();
        return;
    }

    const autor = (document.getElementById('autor')?.value || '').trim();
    const comentario = (document.getElementById('comentario')?.value || '').trim();
    const sel = document.querySelector('input[name="puntos"]:checked');
    const estrellas = sel ? parseInt(sel.value) : 3;

    let ok = true;

    // Validar nombre
    if (autor.length < 2) {
        _mostrarErrorResena('resena-error-autor', 'Ingresa tu nombre (mínimo 2 caracteres).');
        ok = false;
    } else if (autor.length > 60) {
        _mostrarErrorResena('resena-error-autor', 'El nombre no puede superar los 60 caracteres.');
        ok = false;
    }

    // Validar comentario
    if (comentario.length < 10) {
        _mostrarErrorResena('resena-error-comentario', 'Escribe al menos 10 caracteres en tu experiencia.');
        ok = false;
    } else if (comentario.length > 400) {
        _mostrarErrorResena('resena-error-comentario', `Máximo 400 caracteres (llevas ${comentario.length}).`);
        ok = false;
    }

    if (!ok) return;

    // Insertar tarjeta al tope del grid con animación
    const grid = document.querySelector('.reseñas-grid');
    if (grid) {
        const tarjeta = _crearTarjeta(autor, comentario, estrellas);
        tarjeta.style.opacity = '0';
        tarjeta.style.transform = 'translateY(-14px)';
        grid.insertBefore(tarjeta, grid.firstChild);
        // Forzar reflow antes de la transición
        void tarjeta.offsetHeight;
        tarjeta.style.transition = 'opacity .4s ease, transform .4s ease';
        tarjeta.style.opacity = '1';
        tarjeta.style.transform = 'translateY(0)';
    }

    // Limpiar campos tras publicar
    const txtComentario = document.getElementById('comentario');
    if (txtComentario) {
        txtComentario.value = '';
        // Actualizar contador
        const contador = document.getElementById('resena-contador');
        if (contador) contador.textContent = '0/400';
    }
    const s3 = document.getElementById('s3'); // Volver a 3 estrellas
    if (s3) s3.checked = true;

    _toastResena('¡Reseña publicada! Gracias por tu opinión.');

    // Scroll suave a la nueva tarjeta
    setTimeout(() => {
        const nueva = document.querySelector('.resena-nueva');
        if (nueva) nueva.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 300);
}

// ── Contador de caracteres del textarea ──────────────────────

// Vincula el textarea del comentario con su contador visual.
// Actualiza el texto "N/400" en tiempo real y cambia el color del contador
// según el nivel de llenado: naranja al acercarse al límite, rojo al superarlo.
function _iniciarContador() {
    const textarea = document.getElementById('comentario');
    const contador = document.getElementById('resena-contador');
    if (!textarea || !contador) return;

    textarea.addEventListener('input', () => {
        const n = textarea.value.length;
        contador.textContent = `${n}/400`;
        if (n > 400) contador.style.color = '#9b2335';
        else if (n > 370) contador.style.color = '#b36a00';
        else contador.style.color = 'var(--gris-texto,#888078)';
    });
}

// ── Inicialización ────────────────────────────────────────────

// Al cargar el DOM: actualiza el estado del formulario según sesión,
// activa el contador de caracteres y vincula el botón de publicar con su handler.
document.addEventListener('DOMContentLoaded', function () {
    actualizarFormularioResenas();
    _iniciarContador();

    const btn = document.getElementById('btnPublicarResena');
    if (btn) btn.addEventListener('click', handlePublicarResena);
});