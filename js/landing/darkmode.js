// ============================================================
//  TORIEL — darkmode.js
//  - Detecta si estamos en el panel admin o en páginas normales
//  - Inyecta el botón en el lugar correcto automáticamente
//  - Guarda la preferencia en localStorage
// ============================================================

// Esto es una función que se ejecuta inmediatamente sola.
// Se envuelve así para que las variables adentro no contaminen
// el resto del código de la página (queden "encerradas" aquí).
(function () {

    // Nombre de la clave con la que guardamos la preferencia en localStorage.
    // localStorage es como una pequeña base de datos en el navegador del usuario.
    const CLAVE = 'toriel_darkmode';

    // ── Aplicar el modo oscuro ANTES de que la página se dibuje ──
    // Si el usuario ya había elegido modo oscuro antes, lo aplicamos
    // al instante para evitar que la página aparezca blanca un momento
    // y luego se oscurezca (ese parpadeo se llama "flash").
    // localStorage.getItem(CLAVE) lee el valor guardado.
    // Si es 'dark', añadimos la clase 'dark' al <html> de la página.
    if (localStorage.getItem(CLAVE) === 'dark') {
        document.documentElement.classList.add('dark');
        // document.documentElement = el elemento <html>
        // classList.add('dark') = le agrega la clase CSS "dark"
        // El CSS de darkmode.css usa "html.dark" para cambiar los colores
    }

    // ── Esperar a que la página cargue completamente ──
    // DOMContentLoaded se dispara cuando el HTML ya está listo en memoria.
    // Necesitamos esperar esto para poder buscar elementos como el header.
    document.addEventListener('DOMContentLoaded', function () {

        // Verificamos si en este momento ya está activado el modo oscuro
        // (puede haberlo activado el bloque de arriba)
        const esDark = document.documentElement.classList.contains('dark');
        // classList.contains('dark') devuelve true si tiene la clase, false si no

        // Detectamos si estamos en el panel de administrador o en una página normal
        const esAdmin = detectarAdmin();

        // Según dónde estemos, inyectamos el botón en el lugar correcto
        if (esAdmin) {
            inyectarBtnAdmin(esDark);   // Botón flotante esquina inferior derecha
        } else {
            inyectarBtnHeader(esDark);  // Botón en el header junto al carrito
        }
    });

    // ── Función: detectar si estamos en el panel admin ──
    // Busca elementos HTML que solo existen en las páginas del admin.
    // Devuelve true si es admin, false si es página normal.
    function detectarAdmin() {
        return !!(
            // querySelector busca un elemento con ese selector CSS en la página.
            // Si lo encuentra devuelve el elemento, si no devuelve null.
            document.querySelector('.admin-sidebar') ||   // sidebar del admin
            document.querySelector('.sidebar-admin')       // otra variante del sidebar
            // NOTA: antes también se detectaba con '[class*="admin"]' (cualquier
            // clase que contuviera la palabra "admin"), pero eso generaba falsos
            // positivos en login.html/registro.html, que usan clases como
            // "link-admin-acceso" o "modal-admin-panel" para el modal de acceso
            // administrador SIN ser realmente el panel admin. Por eso se quitó
            // esa condición: ahora solo se considera panel admin si existe el
            // sidebar real del admin.
        );
        // El !! al inicio convierte el resultado a true o false puro
    }

    // ── Función: inyectar el botón en el header de páginas normales ──
    // Recibe esDark (true/false) para saber qué ícono mostrar al inicio.
    function inyectarBtnHeader(esDark) {

        // Creamos el botón llamando a la función crearBoton (está abajo)
        const btn = crearBoton('btn-darkmode', esDark);

        // Buscamos el contenedor del lado derecho del header (.right-area)
        // que es donde están el botón de login y el carrito
        const rightArea = document.querySelector('.right-area');

        if (rightArea) {
            // insertBefore(btn, rightArea.firstChild) pone el botón
            // ANTES del primer elemento que ya hay en .right-area
            // (así queda a la izquierda del botón "Entrar" y el carrito)
            rightArea.insertBefore(btn, rightArea.firstChild);
            return; // Salimos de la función, ya terminamos
        }

        // Si no encontramos .right-area (fallback para otras páginas),
        // ponemos el botón flotante en la esquina superior derecha
        const header = document.querySelector('.main-header') || document.querySelector('header');
        if (header) {
            btn.style.position = 'fixed'; // Fijo en pantalla, no se mueve al hacer scroll
            btn.style.top = '16px';       // A 16px del borde superior
            btn.style.right = '16px';     // A 16px del borde derecho
            btn.style.zIndex = '9000';    // Encima de casi todo
            document.body.appendChild(btn); // Lo agregamos al body
        }
    }

    // ── Función: inyectar el botón flotante en el panel admin ──
    // En el admin va en la esquina inferior derecha (definido en el CSS).
    function inyectarBtnAdmin(esDark) {
        const btn = crearBoton('btn-darkmode-admin', esDark);
        // appendChild agrega el botón al final del <body>
        // El CSS de #btn-darkmode-admin lo posiciona en la esquina
        document.body.appendChild(btn);
    }

    // ── Función: crear el elemento botón ──
    // Recibe el id que tendrá el botón y si el modo oscuro está activo.
    // Devuelve el botón listo para insertar en la página.
    function crearBoton(id, esDark) {

        // Creamos un elemento <button> nuevo en memoria (aún no está en la página)
        const btn = document.createElement('button');

        // Le asignamos el id que recibimos como parámetro
        btn.id = id;

        // El título aparece como tooltip al pasar el mouse encima
        // El operador ? : es un "si/sino" corto: condición ? valorSiTrue : valorSiFalse
        btn.title = esDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';

        // aria-label es para accesibilidad (lectores de pantalla para personas con discapacidad visual)
        btn.setAttribute('aria-label', btn.title);

        // El ícono: sol ☀️ si ya está en oscuro, luna 🌙 si está en claro
        btn.innerHTML = esDark ? '☀️' : '🌙';

        // ── Evento clic: qué pasa cuando el usuario presiona el botón ──
        btn.addEventListener('click', function () {

            // classList.toggle('dark') hace esto:
            // - Si <html> NO tiene la clase 'dark', se la agrega → devuelve true
            // - Si <html> SÍ tiene la clase 'dark', se la quita → devuelve false
            // La variable 'ahora' guarda si quedó en oscuro (true) o claro (false)
            const ahora = document.documentElement.classList.toggle('dark');

            // Actualizamos el ícono del botón según el nuevo estado
            btn.innerHTML = ahora ? '☀️' : '🌙';

            // Actualizamos el tooltip
            btn.title = ahora ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';

            // Guardamos la preferencia en localStorage para que se recuerde
            // la próxima vez que el usuario abra la página
            localStorage.setItem(CLAVE, ahora ? 'dark' : 'light');
            // localStorage.setItem(clave, valor) guarda un texto con esa clave
        });

        // Devolvemos el botón para que quien llamó esta función pueda usarlo
        return btn;
    }

    // El () al final ejecuta la función inmediatamente al cargar el script
})();