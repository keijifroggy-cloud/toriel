function obtenerSesionResena() {
    try {
        return JSON.parse(localStorage.getItem('toriel_sesion') || 'null');
    } catch {
        return null;
    }
}

function mostrarErrorResena(id, mensaje) {
    const elemento = document.getElementById(id);
    if (!elemento) return;
    elemento.textContent = mensaje;
    elemento.hidden = !mensaje;
}

function notificarResena(mensaje) {
    let toast = document.getElementById('resenaToast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'resenaToast';
        toast.className = 'resena-toast';
        document.body.appendChild(toast);
    }
    toast.textContent = mensaje;
    toast.classList.add('visible');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => toast.classList.remove('visible'), 3000);
}

function actualizarFormularioResenas() {
    const sesion = obtenerSesionResena();
    const esCliente = sesion && sesion.rol === 'cliente' && localStorage.getItem('toriel_token');
    const bloqueado = document.getElementById('resena-bloqueado');
    const campos = document.getElementById('resena-campos');
    if (bloqueado) bloqueado.hidden = Boolean(esCliente);
    if (campos) campos.hidden = !esCliente;
}

function crearTarjetaResena(resena) {
    const tarjeta = document.createElement('article');
    tarjeta.className = 'reseña-card';

    const estrellas = document.createElement('div');
    estrellas.className = 'estrellas';
    const calificacion = Math.max(0, Math.min(5, Number(resena.calificacion) || 0));
    estrellas.textContent = '★'.repeat(calificacion) + '☆'.repeat(5 - calificacion);

    const comentario = document.createElement('blockquote');
    comentario.textContent = resena.comentario ? `"${resena.comentario}"` : 'Sin comentario.';

    const pie = document.createElement('footer');
    const nombre = document.createElement('strong');
    nombre.textContent = resena.nombre || 'Cliente TORIEL';
    const producto = document.createElement('span');
    producto.textContent = resena.nom_tela || 'Producto';
    pie.append(nombre, producto);
    tarjeta.append(estrellas, comentario, pie);
    return tarjeta;
}

document.addEventListener('DOMContentLoaded', () => {
    const script = document.currentScript || document.querySelector('script[src*="resena.js"]');
    const endpoint = new URL('../../php/perfiles/cliente/guardar_resena.php', script.src);
    const formulario = document.getElementById('resena-campos');
    const selectorProducto = document.getElementById('productoResena');
    const comentario = document.getElementById('comentario');
    const contador = document.getElementById('resena-contador');
    const boton = document.getElementById('btnPublicarResena');
    const grid = document.querySelector('.reseñas-grid');

    actualizarFormularioResenas();

    async function cargarResenas() {
        try {
            const respuesta = await fetch(endpoint);
            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) {
                throw new Error(datos.mensaje || 'No se pudieron cargar las reseñas.');
            }
            grid.replaceChildren();
            if (!datos.resenas.length) {
                const estado = document.createElement('p');
                estado.className = 'resena-estado';
                estado.textContent = 'Aún no hay reseñas de productos.';
                grid.appendChild(estado);
                return;
            }
            datos.resenas.forEach((resena) => grid.appendChild(crearTarjetaResena(resena)));
        } catch (error) {
            const estado = document.createElement('p');
            estado.className = 'resena-estado resena-estado-error';
            estado.textContent = error.message;
            grid.replaceChildren(estado);
        }
    }

    async function cargarProductos() {
        if (typeof productosListos === 'undefined') {
            selectorProducto.disabled = true;
            notificarResena('No se pudo cargar el catálogo de productos.');
            return;
        }
        const productos = await productosListos;
        Object.values(productos).forEach((producto) => {
            if (!producto.idTela || !producto.nitPyme) return;
            const opcion = document.createElement('option');
            opcion.value = `${producto.idTela}::${producto.nitPyme}`;
            opcion.textContent = producto.nombre || 'Producto';
            selectorProducto.appendChild(opcion);
        });
        if (selectorProducto.options.length === 1) {
            selectorProducto.disabled = true;
            boton.disabled = true;
            notificarResena('No hay productos disponibles para reseñar.');
        }
    }

    comentario.addEventListener('input', () => {
        const longitud = comentario.value.length;
        contador.textContent = `${longitud}/400`;
        contador.classList.toggle('resena-contador-aviso', longitud > 370 && longitud <= 400);
        contador.classList.toggle('resena-contador-error', longitud > 400);
    });

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        ['resena-error-producto', 'resena-error-comentario', 'resena-error-calificacion']
            .forEach((id) => mostrarErrorResena(id, ''));

        const seleccion = selectorProducto.value;
        const separador = seleccion.lastIndexOf('::');
        const textoComentario = comentario.value.trim();
        const puntuacion = formulario.querySelector('input[name="puntos"]:checked');
        let valido = true;

        if (separador < 1) {
            mostrarErrorResena('resena-error-producto', 'Selecciona el producto que deseas reseñar.');
            valido = false;
        }
        if (textoComentario.length < 10 || textoComentario.length > 400) {
            mostrarErrorResena('resena-error-comentario', 'Escribe entre 10 y 400 caracteres.');
            valido = false;
        }
        if (!puntuacion) {
            mostrarErrorResena('resena-error-calificacion', 'Selecciona una calificación.');
            valido = false;
        }
        if (!valido) return;

        const token = localStorage.getItem('toriel_token');
        if (!token || obtenerSesionResena()?.rol !== 'cliente') {
            actualizarFormularioResenas();
            notificarResena('Inicia sesión con una cuenta de cliente para publicar.');
            return;
        }

        const originalTexto = boton.textContent;
        boton.disabled = true;
        boton.textContent = 'Publicando...';
        try {
            const respuesta = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    id_tela: seleccion.slice(0, separador),
                    nit_pyme: seleccion.slice(separador + 2),
                    calificacion: Number(puntuacion.value),
                    comentario: textoComentario,
                }),
            });
            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) {
                throw new Error(datos.mensaje || 'No se pudo guardar la reseña.');
            }
            formulario.reset();
            contador.textContent = '0/400';
            contador.classList.remove('resena-contador-aviso', 'resena-contador-error');
            await cargarResenas();
            notificarResena(datos.mensaje || 'Reseña publicada correctamente.');
        } catch (error) {
            notificarResena(error.message);
        } finally {
            boton.disabled = false;
            boton.textContent = originalTexto;
        }
    });

    cargarProductos();
    cargarResenas();
});
