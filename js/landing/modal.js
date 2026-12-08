// ============================================================
//  TORIEL — modal.js (Versión de Compatibilidad Dual)
//  Sistema global de modales estandarizado.
// ============================================================

/**
 * Abre el modal (ventana emergente) que tenga el id indicado.
 * Añade las clases CSS 'visible' y 'active' para asegurar compatibilidad.
 * @param {string} id  — El id del elemento HTML que actúa como fondo oscuro del modal
 * @returns {boolean}  — true si el modal se encontró y se abrió, false si no existe en el HTML
 */
function abrirModal(id) {
    // Buscar el elemento en la página por su id
    const overlay = document.getElementById(id);

    // Si no existe ese elemento, salir sin hacer nada
    if (!overlay) return false;

    // Agregar ambas clases para activar el diseño visual en el CSS
    overlay.classList.add('visible');
    overlay.classList.add('active');

    // Bloquear el scroll de la página principal mientras el modal está abierto
    document.body.classList.add('modal-scroll-locked');

    // Guardar una función en el propio elemento para cerrar el modal al presionar Escape
    overlay._escHandler = function (e) {
        if (e.key === 'Escape') cerrarModal(id);
    };
    document.addEventListener('keydown', overlay._escHandler);

    // Si el usuario hace clic en el fondo oscuro (overlay), cerramos la ventana
    overlay._bgHandler = function (e) {
        if (e.target === overlay) cerrarModal(id);
    };
    overlay.addEventListener('click', overlay._bgHandler);

    return true;
}

/**
 * Cierra el modal que tenga el id indicado.
 * Quita las clases CSS 'visible' y 'active'.
 * @param {string} id  — El id del elemento HTML que actúa como fondo oscuro del modal
 */
function cerrarModal(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;

    // Quitar las clases para que el CSS oculte el modal con su animación
    overlay.classList.remove('visible');
    overlay.classList.remove('active');

    // Revisar si todavía queda algún otro modal abierto en la página
    const algunAbierto = document.querySelector('.modal-overlay.visible, .modal-overlay.active, .modal.active');

    // Solo restaurar el scroll si ya no hay ningún otro modal activo
    if (!algunAbierto) {
        document.body.classList.remove('modal-scroll-locked');
    }

    // Limpiar los listeners de eventos para optimizar la memoria
    if (overlay._escHandler) {
        document.removeEventListener('keydown', overlay._escHandler);
        overlay._escHandler = null;
    }

    if (overlay._bgHandler) {
        overlay.removeEventListener('click', overlay._bgHandler);
        overlay._bgHandler = null;
    }
}