/* =========================================================
   TORIEL – CAPTCHA  |  captcha.js
   ---------------------------------------------------------
   • Inyecta el HTML del modal en el DOM al cargar
   • Muestra un "checkbox No soy robot" antes del formulario
   • Al hacer clic despliega un CAPTCHA de imágenes 3×3
   • 4 imágenes del tema correcto + 5 distractores
   • Se integra en handleLogin() y handleAdminLogin()
   */

// Todo el codigo va dentro de esta funcion que se ejecuta sola (IIFE).
(function () {
    // 'use strict' activa el modo estricto: ayuda a detectar errores comunes.
    'use strict';

    const TEMAS = [
        {
            nombre: 'Vestidos',
            icono: 'fa-solid fa-person-dress',
            imagenes: [
                '../../img/vestido1.jpg',
                '../../img/vestido2.jpg',
                '../../img/vestido3.webp',
                '../../img/vestido4.jpg',
            ],
        },
        {
            nombre: 'Camisas',
            icono: 'fa-solid fa-shirt',
            imagenes: [
                '../../img/camisa1.jpg',
                '../../img/camisa2.avif',
                '../../img/camisa3.webp',
                '../../img/camisa4.webp',
            ],
        },
        {
            nombre: 'Cojines',
            icono: 'fa-solid fa-couch',
            imagenes: [
                '../../img/cojin1.jpg',
                '../../img/cojin2.jpg',
                '../../img/cojin3.jpg',
                '../../img/cojin4.webp',
            ],
        },
        {
            nombre: 'Manteles',
            icono: 'fa-solid fa-utensils',
            imagenes: [
                '../../img/mantel1.webp',
                '../../img/mantel2.jpg',
                '../../img/mantel3.avif',
                '../../img/mantel4.jpg',
            ],
        },
    ];

    // DISTRACTORES: 5 imagenes incorrectas que se mezclan con las 4 correctas (4+5=9 celdas en total).
    // 5 imágenes que NO pertenecen a ningún tema correcto (distractores)
    const DISTRACTORES = [
        { src: '../../img/distractor1.jpg', icono: 'fa-solid fa-layer-group' },
        { src: '../../img/distractor2.jpg', icono: 'fa-solid fa-layer-group' },
        { src: '../../img/distractor3.jpg', icono: 'fa-solid fa-layer-group' },
        { src: '../../img/distractor4.jpg', icono: 'fa-solid fa-layer-group' },
        { src: '../../img/distractor5.jpg', icono: 'fa-solid fa-layer-group' },
    ];

    /* ══════════════════════════════════════════════════════
       2. ESTADO INTERNO
       ══════════════════════════════════════════════════════ */
    // _temaActual: indice del tema elegido esta ronda (0=Vestidos, 1=Camisas, etc.)
    let _temaActual = null;   // índice del tema elegido esta ronda
    // _celdasCorrectas: posiciones (0-8) de la cuadricula que tienen imagen correcta
    let _celdasCorrectas = [];     // índices (0-8) de celdas con imagen del tema
    // _seleccionadas: Set (lista sin duplicados) con las celdas que marco el usuario
    let _seleccionadas = new Set();
    // _intentos: cuantas veces ha fallado el usuario en esta ronda
    let _intentos = 0;
    // _maxIntentos: maximo de fallos antes de generar nueva ronda automaticamente
    let _maxIntentos = 3;
    // _resolverPromise/_rechazarPromise: guardan el resolve/reject de la Promise activa
    let _resolverPromise = null;   // resolve de la Promise pública
    let _rechazarPromise = null;   // reject de la Promise pública
    // _context: quien abrio el CAPTCHA esta vez: 'login' o 'admin'
    let _context = null;   // 'login' | 'admin'

    // Estado por contexto (si ya fue verificado)
    // Recuerda si cada contexto ya fue verificado exitosamente en esta sesion
    const _verificado = { login: false, admin: false, pyme: false, registroCliente: false, registroPyme: false };

    /* ══════════════════════════════════════════════════════
       3. INYECCIÓN DEL HTML
       ══════════════════════════════════════════════════════ */
    // Si el modal ya existe en el DOM no lo vuelve a crear (guarda por duplicados).
    function _inyectarHTML() {
        if (document.getElementById('captchaOverlay')) return; // ya existe

        const html = `
    <!-- ══ CAPTCHA OVERLAY ══ -->
    <div class="captcha-overlay" id="captchaOverlay" role="dialog" aria-modal="true" aria-label="Verificación de seguridad">
      <div class="captcha-modal" id="captchaModal">

        <!-- Cabecera -->
        <div class="captcha-header">
          <div class="captcha-header-icon">
            <i class="fa-solid fa-shield-halved"></i>
          </div>
          <div class="captcha-header-text">
            <p class="captcha-header-title">Verificación de seguridad</p>
            <p class="captcha-header-sub">TORIEL · Protección contra bots</p>
          </div>
        </div>

        <!-- Cuerpo -->
        <div class="captcha-body">
          <p class="captcha-instruccion">
            Selecciona <strong>todas</strong> las imágenes que contengan:
          </p>
          <span class="captcha-tema-label" id="captchaTemaLabel">…</span>

          <div class="captcha-grid" id="captchaGrid" role="group" aria-label="Cuadrícula de imágenes">
            <!-- 9 celdas generadas por JS -->
          </div>

          <p class="captcha-feedback" id="captchaFeedback" aria-live="polite"></p>

          <div class="captcha-footer">
            <button class="captcha-btn-refresh" id="captchaBtnRefresh" title="Nueva imagen" aria-label="Generar nuevas imágenes">
              <i class="fa-solid fa-arrows-rotate"></i>
            </button>
            <button class="captcha-btn-cancelar" id="captchaBtnCancelar">Cancelar</button>
            <button class="captcha-btn-verificar" id="captchaBtnVerificar">VERIFICAR</button>
          </div>

          <div class="captcha-brand">
            <i class="fa-solid fa-lock"></i> TORIEL Secure Check
          </div>
        </div>

      </div>
    </div>`;

        // Inserta el modal al final del <body> y conecta los botones con sus funciones.
        document.body.insertAdjacentHTML('beforeend', html);
        _bindEventosCaptcha();
    }

    /* ══════════════════════════════════════════════════════
       4. INYECCIÓN DE TRIGGERS EN FORMULARIOS
       ══════════════════════════════════════════════════════ */
    function _inyectarTriggers() {
        // Busca el boton principal del login y le pone el checkbox 'No soy un robot' encima.
        // ── Trigger login (antes del botón ENTRAR) ──
        const btnLogin = document.querySelector('#panelLogin .btn-primary');//en pocas palabras: el botón ENTRAR del formulario de login
        if (btnLogin && !document.getElementById('captchaTriggerLogin')) {// si existe el botón y el trigger no está ya inyectado 
            const wrap = document.createElement('div');// contenedor del trigger para separar con margen del botón
            wrap.style.marginBottom = '14px';// espacio entre el trigger y el botón
            wrap.innerHTML = _htmlTrigger('captchaTriggerLogin', 'login');//inyecta el HTML del trigger con id 'captchaTriggerLogin' y contexto 'login'
            btnLogin.parentNode.insertBefore(wrap, btnLogin);// inserta el trigger antes del botón ENTRAR
            _bindTrigger('captchaTriggerLogin', 'login');//al dar clcik en no soy un robot, se abre el captcha con contexto 'login'
        }

        // Lo mismo para el boton del modal admin.
        // ── Trigger admin (antes del botón ENTRAR COMO ADMINISTRADOR) ──
        // [CORRECCIÓN] Antes buscaba '.btn-admin-primary', una clase que no
        // existe en login.html — el botón del modal admin comparte la clase
        // genérica '.btn-primary' con el de cliente y el de empresa, así que
        // ese selector nunca encontraba nada y el trigger nunca se inyectaba.
        // Ahora se busca por id único (agregado en login.html).
        const btnAdmin = document.getElementById('btnAdminSubmit');
        if (btnAdmin && !document.getElementById('captchaTriggerAdmin')) {
            const wrap = document.createElement('div');
            wrap.style.marginBottom = '14px';
            wrap.innerHTML = _htmlTrigger('captchaTriggerAdmin', 'admin');
            btnAdmin.parentNode.insertBefore(wrap, btnAdmin);
            _bindTrigger('captchaTriggerAdmin', 'admin');
        }

        // ── Trigger empresa/PYME (antes del botón ENTRAR COMO EMPRESA) ──
        // [NUEVO] El modal de acceso empresa no tenía captcha en absoluto.
        const btnPyme = document.getElementById('btnPymeSubmit');
        if (btnPyme && !document.getElementById('captchaTriggerPyme')) {
            const wrap = document.createElement('div');
            wrap.style.marginBottom = '14px';
            wrap.innerHTML = _htmlTrigger('captchaTriggerPyme', 'pyme');
            btnPyme.parentNode.insertBefore(wrap, btnPyme);
            _bindTrigger('captchaTriggerPyme', 'pyme');
        }

        // ── Trigger registro cliente (antes del botón CREAR CUENTA) ──
        // [NUEVO] registro.html cargaba captcha.js/captcha.css pero nunca
        // tenía un botón con id/selector reconocido, así que el captcha
        // jamás se activaba en el registro de clientes.
        const btnRegistroCliente = document.getElementById('btnRegistroClienteSubmit');
        if (btnRegistroCliente && !document.getElementById('captchaTriggerRegistroCliente')) {
            const wrap = document.createElement('div');
            wrap.style.marginBottom = '14px';
            wrap.innerHTML = _htmlTrigger('captchaTriggerRegistroCliente', 'registroCliente');
            btnRegistroCliente.parentNode.insertBefore(wrap, btnRegistroCliente);
            _bindTrigger('captchaTriggerRegistroCliente', 'registroCliente');
        }

        // ── Trigger registro PYME (antes del botón ENVIAR SOLICITUD) ──
        // [NUEVO] Mismo caso: registro_pyme.html cargaba captcha.js/captcha.css
        // sin ningún botón reconocido, el captcha nunca se activaba.
        const btnRegistroPyme = document.getElementById('btnRegistroPymeSubmit');
        if (btnRegistroPyme && !document.getElementById('captchaTriggerRegistroPyme')) {
            const wrap = document.createElement('div');
            wrap.style.marginBottom = '14px';
            wrap.innerHTML = _htmlTrigger('captchaTriggerRegistroPyme', 'registroPyme');
            btnRegistroPyme.parentNode.insertBefore(wrap, btnRegistroPyme);
            _bindTrigger('captchaTriggerRegistroPyme', 'registroPyme');
        }
    }

    // Devuelve el HTML del checkbox 'No soy un robot'. id=identificador, ctx='login'|'admin'.
    function _htmlTrigger(id, ctx) {
        return `
      <div class="captcha-trigger-row" id="${id}" role="button" tabindex="0"
           aria-label="Verificar que no soy un robot" data-ctx="${ctx}">
        <div class="captcha-trigger-checkbox" id="${id}Check">
          <!-- icono aparece al verificar -->
        </div>
        <span class="captcha-trigger-text">No soy un robot</span>
        <span class="captcha-trigger-logo">TORIEL</span>
      </div>`;
    }

    function _bindTrigger(id, ctx) {//esta funcion conecta el trigger con el evento de abrir el captcha. id=identificador del trigger, ctx='login' o 'admin'
        const el = document.getElementById(id);// busca el elemento del trigger por su id
        if (!el) return;// si no existe el elemento, no hacer nada(seguridad)
        const handler = (e) => {
            // Solo responde a Enter o Espacio cuando se usa con teclado (accesibilidad).
            if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
            // Si este contexto ya fue verificado, ignora el clic.
            if (_verificado[ctx]) return; // ya verificado, no volver a abrir
            // El .catch() evita el "Uncaught (in promise)" cuando el usuario cancela.
            _abrirCaptcha(ctx).catch(() => { });
        };
        el.addEventListener('click', handler);
        el.addEventListener('keydown', handler);
    }

    /* ══════════════════════════════════════════════════════
       5. APERTURA / CIERRE DEL MODAL
       ══════════════════════════════════════════════════════ */
    // Guarda el contexto, reinicia intentos y selecciones, genera la cuadricula y muestra el modal.
    function _abrirCaptcha(ctx) {
        _context = ctx;
        _intentos = 0;
        _seleccionadas.clear();
        _generarRonda();

        const overlay = document.getElementById('captchaOverlay');
        // Bloquea el scroll de la pagina mientras el modal esta abierto.
        overlay.classList.add('active');// muestra el modal
        document.body.style.overflow = 'hidden';// bloquea el scroll del fondo
        document.getElementById('captchaFeedback').textContent = '';// limpia mensajes anteriores
        document.getElementById('captchaFeedback').className = 'captcha-feedback';// resetea la clase del feedback(osea, quita error o success(osea, el mensaje rojo o verde))

        // Devuelve una Promise: resolve si pasa el CAPTCHA, reject si cancela.
        return new Promise((res, rej) => {
            _resolverPromise = res;
            _rechazarPromise = rej;
        });
    }

    // Oculta el modal y restaura el scroll.
    function _cerrarCaptcha(exito) {
        const overlay = document.getElementById('captchaOverlay');
        // Si el modal ni siquiera esta abierto, no hacer nada.
        if (!overlay || !overlay.classList.contains('active')) return;

        overlay.classList.remove('active');
        document.body.style.overflow = '';

        // Si paso el CAPTCHA resuelve la Promise; si cancelo la rechaza.
        // Los && evitan errores si se llama sin una Promise activa.
        if (exito) {
            _resolverPromise && _resolverPromise(true);
        } else {
            _rechazarPromise && _rechazarPromise(new Error('captcha_cancelado'));
        }
        // Limpia las referencias para no dejar memoria colgada.
        _resolverPromise = null;
        _rechazarPromise = null;
    }

    /* ══════════════════════════════════════════════════════
       6. GENERACIÓN DE LA CUADRÍCULA
       ══════════════════════════════════════════════════════ */
    function _generarRonda() {// elige un tema al azar entre los 4 disponibles
        _temaActual = Math.floor(Math.random() * TEMAS.length);
        const tema = TEMAS[_temaActual];// el tema elegido para esta ronda (ej: 'Camisas')

        // Mezclar las 4 imágenes del tema
        const imgsTema = _shuffle([...tema.imagenes]); // siempre 4

        // Mezclar los 5 distractores
        const distractores = _shuffle([...DISTRACTORES]); // siempre 5

        const celdas = [// Combina las 4 imágenes del tema (correctas) con las 5 distractores (incorrectas).
            ...imgsTema.map(src => ({ src, correcta: true, icono: tema.icono })),// las 4 imágenes correctas del tema
            ...distractores.map(d => ({ src: d.src, correcta: false, icono: d.icono })),// las 5 imágenes incorrectas (distractores)
        ];
        // Mezcla las 9 celdas para que las correctas no esten siempre en el mismo lugar.
        const celdasMezcladas = _shuffle(celdas);

        _celdasCorrectas = celdasMezcladas 
            .map((c, i) => c.correcta ? i : -1)// obtiene los índices de las celdas correctas (0-8), las incorrectas quedan como -1
            .filter(i => i !== -1);// filtra solo los índices correctos, quedando una lista de posiciones (ej: [0, 3, 5, 7])

        // Muestra el nombre del tema en el modal (ej: 'Camisas').
        // Actualizar etiqueta
        document.getElementById('captchaTemaLabel').textContent = tema.nombre;

        const grid = document.getElementById('captchaGrid');// el contenedor de la cuadricula en el DOM
        grid.innerHTML = '';// limpia cualquier ronda anterior
        _seleccionadas.clear();// limpia las selecciones del usuario

        celdasMezcladas.forEach((celda, idx) => {// para cada una de las 9 celdas, crea un div con la imagen y el icono, y lo agrega a la cuadricula
            const cell = document.createElement('div');// crea el elemento de la celda
            cell.className = 'captcha-cell';// clase CSS para el estilo de la celda
            cell.setAttribute('role', 'checkbox');// accesibilidad: cada celda es un checkbox
            cell.setAttribute('aria-checked', 'false');// accesibilidad: inicialmente no marcada
            cell.setAttribute('tabindex', '0');// accesibilidad: se puede enfocar con teclado
            cell.dataset.idx = idx;// guarda el índice de la celda en un atributo data-idx para referencia

            const img = document.createElement('img');// crea el elemento de la imagen dentro de la celda
            img.alt = celda.correcta ? tema.nombre : 'imagen';// texto alternativo: el nombre del tema si es correcta, o 'imagen' si es distractor
            img.src = celda.src;//esto carga la imagen desde la ruta especificada en el objeto celda
            img.loading = 'lazy';// atributo para cargar la imagen de forma diferida (mejora rendimiento)
            img.onerror = function () {// si la imagen no carga, muestra un placeholder con el icono y el nombre del tema (o 'Imagen' si es distractor)
                this.style.display = 'none';// oculta la imagen rota
                const ph = document.createElement('div');// crea un elemento div para el placeholder
                ph.className = 'captcha-placeholder';// clase CSS para el estilo del placeholder
                ph.innerHTML = `<i class="${celda.icono}"></i><span>${celda.correcta ? tema.nombre : 'Imagen'}</span>`;// el placeholder muestra un icono y el nombre del tema (o 'Imagen' si es distractor)
                cell.insertBefore(ph, cell.firstChild);// inserta el placeholder dentro de la celda, antes de cualquier otro contenido
            };

            const check = document.createElement('div');// crea el elemento del check que aparece al seleccionar la celda
            check.className = 'captcha-cell-check';// clase CSS para el estilo del check (icono de verificado)
            check.innerHTML = '<i class="fa-solid fa-check"></i>';// el check muestra un icono de verificado

            cell.appendChild(img);// agrega la imagen a la celda
            cell.appendChild(check);// agrega el check a la celda
            grid.appendChild(cell);// agrega la celda a la cuadricula

            cell.addEventListener('click', () => _toggleCelda(cell, idx));// al hacer clic en la celda, se llama a la función _toggleCelda para marcar o desmarcar la selección
            cell.addEventListener('keydown', (e) => {// al presionar una tecla mientras la celda está enfocada, si es Enter o Espacio, se activa la selección (accesibilidad)
                if (e.key === 'Enter' || e.key === ' ') {// si la tecla es Enter o Espacio
                    e.preventDefault();// evita el comportamiento por defecto (scroll o submit)
                    _toggleCelda(cell, idx);// llama a la función _toggleCelda para marcar o desmarcar la selección
                }
            });
        });
    }

    function _toggleCelda(cell, idx) {// esta función marca o desmarca una celda cuando el usuario hace clic o presiona Enter/Espacio. cell=elemento de la celda, idx=índice de la celda (0-8)
        if (_seleccionadas.has(idx)) {//si la celda ya estaba seleccionada
            _seleccionadas.delete(idx);// la desmarca quitándola del Set de seleccionadas
            cell.classList.remove('selected');// quita la clase CSS que resalta la celda como seleccionada
            cell.setAttribute('aria-checked', 'false');// actualiza el atributo de accesibilidad para indicar que ya no está marcada
        } else {//lo contrario
            _seleccionadas.add(idx);//la marca
            cell.classList.add('selected');//agrega la clase CSS
            cell.setAttribute('aria-checked', 'true');//actualiza y ahora esta marcada
        }
    }

    /* ══════════════════════════════════════════════════════
       7. VERIFICACIÓN
       ══════════════════════════════════════════════════════ */
    function _verificar() {//funcion en el btn de verificar
        const correctasSet = new Set(_celdasCorrectas);// convierte la lista de índices correctos en un Set para facilitar la comparación
        const seleccionSet = _seleccionadas;// el Set de celdas que el usuario ha seleccionado

        // Verifica que TODAS las correctas esten marcadas...
        const todasCorrectas = [...correctasSet].every(i => seleccionSet.has(i));
        // ...y que NO haya ninguna incorrecta de mas marcada.
        const sinExtras = [...seleccionSet].every(i => correctasSet.has(i));
        // Solo es exito si se cumplen ambas condiciones y hay algo seleccionado.
        const exito = todasCorrectas && sinExtras && seleccionSet.size > 0;

        const fb = document.getElementById('captchaFeedback');// el elemento donde se muestran los mensajes de feedback al usuario

        // Usuario acerto: muestra mensaje verde, marca el checkbox y cierra el modal.
        if (exito) {
            fb.className = 'captcha-feedback success';
            fb.innerHTML = '<i class="fa-solid fa-circle-check"></i> Verificación correcta';

            // Marcar trigger como verificado
            // Marca el trigger 'No soy un robot' como verificado visualmente.
            _marcarTriggerVerificado(_context);
            _verificado[_context] = true;

            // Espera 900ms para que el usuario vea el mensaje de exito antes de cerrar.
            setTimeout(() => _cerrarCaptcha(true), 900);
        } else {
            // Usuario fallo: muestra mensaje rojo.
            _intentos++;
            fb.className = 'captcha-feedback error';

            // Si no selecciono nada: avisa pero no cuenta como intento fallido.
            if (seleccionSet.size === 0) {
                fb.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> Selecciona al menos una imagen.';
                return; // no contar como intento fallido
            }

            // Si llego al maximo de intentos: genera ronda nueva automaticamente.
            if (_intentos >= _maxIntentos) {
                fb.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> Demasiados intentos. Generando nuevo desafío…';
                _intentos = 0;
                setTimeout(() => {
                    _generarRonda();// genera nueva ronda
                    fb.textContent = '';// limpia el mensaje de error
                    fb.className = 'captcha-feedback';// resetea la clase del feedback para quitar el estilo de error
                    // Genera la nueva ronda despues de 1.4s para que el usuario lea el mensaje.
                }, 1400);
            } else {
                // Si aun quedan intentos: muestra cuantos lleva y sacude la cuadricula.
                fb.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> Incorrecto. Intenta de nuevo (${_intentos}/${_maxIntentos}).`;
                document.getElementById('captchaGrid').classList.add('shake');
                // Clase CSS 'shake' activa una animacion. Se quita a los 500ms.
                setTimeout(() => document.getElementById('captchaGrid').classList.remove('shake'), 500);
            }
        }
    }

    // Mapea el contexto ('login' | 'admin' | 'pyme') al id de su trigger.
    // Antes esto se resolvía con un ternario de 2 ramas (admin/login) repetido
    // en dos sitios distintos, así que al agregar 'pyme' caía siempre en la
    // rama 'login' por defecto — se centraliza aquí para que ambos lugares
    // se actualicen juntos.
    function _idTriggerPorContexto(ctx) {
        if (ctx === 'admin') return 'captchaTriggerAdmin';
        if (ctx === 'pyme') return 'captchaTriggerPyme';
        if (ctx === 'registroCliente') return 'captchaTriggerRegistroCliente';
        if (ctx === 'registroPyme') return 'captchaTriggerRegistroPyme';
        return 'captchaTriggerLogin';
    }

    function _marcarTriggerVerificado(ctx) {//esta funcion marca el trigger 'No soy un robot' como verificado, cambiando su apariencia. ctx='login' | 'admin' | 'pyme'
        const triggerId = _idTriggerPorContexto(ctx);// determina el id del trigger según el contexto
        const trigger = document.getElementById(triggerId);// busca el elemento del trigger en el DOM por su id
        if (!trigger) return;// si no encuentra el trigger, no hacer nada (seguridad)
        trigger.classList.add('verified');// agrega la clase CSS 'verified' para cambiar el estilo del trigger (ej: color verde)
        const chk = document.getElementById(triggerId + 'Check');// busca el elemento del checkbox dentro del trigger para mostrar el icono de verificado
        if (chk) chk.innerHTML = '<i class="fa-solid fa-check"></i>';// si encuentra el checkbox, inserta un icono de check para indicar que está verificado
        const txt = trigger.querySelector('.captcha-trigger-text');// busca el elemento del texto dentro del trigger para cambiarlo a 'Verificado'
        if (txt) txt.textContent = 'Verificado';// si encuentra el texto, lo cambia a 'Verificado' para indicar que el usuario ya pasó el CAPTCHA en ese contexto
    }

    /* ══════════════════════════════════════════════════════
       8. EVENTOS DEL MODAL
       ══════════════════════════════════════════════════════ */
    function _bindEventosCaptcha() {
        // Boton VERIFICAR: llama a la funcion de verificacion.
        document.getElementById('captchaBtnVerificar')
            .addEventListener('click', _verificar);

        // Boton Cancelar: cierra sin pasar el CAPTCHA.
        document.getElementById('captchaBtnCancelar')
            .addEventListener('click', () => _cerrarCaptcha(false));

        // Boton Refresh: genera nueva ronda, anima el icono girando.
        const btnRefresh = document.getElementById('captchaBtnRefresh');
        btnRefresh.addEventListener('click', () => {
            btnRefresh.classList.add('spin');// clase CSS 'spin' activa una animacion de giro del icono de refresh
            setTimeout(() => btnRefresh.classList.remove('spin'), 500);// quita la clase 'spin' después de 500ms para que el icono deje de girar
            _intentos = 0;
            _generarRonda();
            const fb = document.getElementById('captchaFeedback');// limpia el mensaje de feedback al generar una nueva ronda
            fb.textContent = '';
            fb.className = 'captcha-feedback';// resetea la clase del feedback para quitar cualquier estilo de error o éxito anterior
        });

        // Clic en el fondo oscuro fuera del modal: cierra el CAPTCHA.
        document.getElementById('captchaOverlay')
            .addEventListener('click', (e) => {
                // Solo cierra si el clic fue en el overlay, no en el modal interior.
                if (e.target === document.getElementById('captchaOverlay')) {
                    _cerrarCaptcha(false);
                }
            });

        // Tecla Escape: cierra el modal. Tecla Enter: verifica.
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const overlay = document.getElementById('captchaOverlay');
                if (overlay && overlay.classList.contains('active')) _cerrarCaptcha(false);
            }
            if (e.key === 'Enter') {
                const overlay = document.getElementById('captchaOverlay');
                if (overlay && overlay.classList.contains('active')) _verificar();
            }
        });
    }

    /* ══════════════════════════════════════════════════════
       9. UTILIDAD: FISHER-YATES SHUFFLE
       ══════════════════════════════════════════════════════ */
    // Mezcla el array aleatoriamente (algoritmo Fisher-Yates).
    function _shuffle(arr) {
        // Recorre de atras hacia adelante e intercambia cada elemento con uno aleatorio.
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    /* ══════════════════════════════════════════════════════
       10. API PÚBLICA
       ══════════════════════════════════════════════════════ */

    /**
     * torielCaptcha.abrir(ctx)
     * Devuelve una Promise que resuelve en true si el usuario pasó
     * el CAPTCHA, o rechaza si canceló.
     * ctx: 'login' | 'admin'
     */
    // Expone 3 funciones publicas al resto de la pagina via window.torielCaptcha.
    window.torielCaptcha = {
        // abrir(ctx): abre el CAPTCHA para 'login' o 'admin', devuelve Promise.
        abrir: _abrirCaptcha,
        // estaVerificado(ctx): devuelve true si ese contexto ya paso el CAPTCHA.
        estaVerificado: (ctx) => !!_verificado[ctx],
        // resetear(ctx): vuelve el checkbox al estado 'No soy un robot'.
        resetear: (ctx) => {
            _verificado[ctx] = false;//falsea el estado de verificación para ese contexto, true cuando el usuario pasa el captcha, false cuando se resetea para que vuelva a pedirlo
            const tid = _idTriggerPorContexto(ctx);// determina el id del trigger según el contexto
            const tr = document.getElementById(tid);
            if (tr) {//si encuentra el trigger
                tr.classList.remove('verified');// quita la clase CSS 'verified' para volver al estilo original del trigger (checkbox vacío)
                const chk = document.getElementById(tid + 'Check');// busca el elemento del checkbox dentro del trigger para quitar el icono de verificado
                if (chk) chk.innerHTML = '';// si encuentra el checkbox, lo limpia para quitar el icono de check
                const txt = tr.querySelector('.captcha-trigger-text');
                if (txt) txt.textContent = 'No soy un robot';// si encuentra el texto, lo cambia a 'No soy un robot' para indicar que el usuario debe pasar el CAPTCHA nuevamente en ese contexto
            }
        },
    };

    /* ══════════════════════════════════════════════════════
       11. PARCHE DE handleLogin() y handleAdminLogin()
           Se ejecuta después de que login.js ya definió esas funciones.
       ══════════════════════════════════════════════════════ */
    // Guarda la funcion original de login.js antes de reemplazarla.
    function _parchearHandlers() {
        // ── handleLogin ──
        const _handleLoginOriginal = window.handleLogin;
        // Nueva version de handleLogin: primero verifica el CAPTCHA, luego llama al original.
        window.handleLogin = async function () {
            // Si el CAPTCHA no fue pasado aun, lo abre y espera.
            if (!torielCaptcha.estaVerificado('login')) {
                // El usuario no ha completado el CAPTCHA: abrirlo primero
                try {
                    await torielCaptcha.abrir('login');
                    // Si el usuario cancelo el CAPTCHA, no hace el login.
                } catch {
                    return; // canceló
                }
            }
            // CAPTCHA pasado: ejecuta el login original de login.js.
            // Llamar al handler original de login.js
            await _handleLoginOriginal();
            // Resetea para que la proxima vez tenga que hacer el CAPTCHA de nuevo.
            // Resetear verificación para la próxima vez
            torielCaptcha.resetear('login');
        };

        // ── handleLoginAdmin ──
        // [CORRECCIÓN] Antes parcheaba window.handleAdminLogin, pero
        // login.html llama a handleLoginAdmin() (iniciarSesionAdminConValidacion
        // → handleLoginAdmin). Con el nombre viejo este parche nunca se
        // enganchaba a nada real: el botón de admin jamás pasaba por el
        // CAPTCHA aunque el trigger se mostrara.
        const _handleLoginAdminOriginal = window.handleLoginAdmin;
        window.handleLoginAdmin = async function () {
            if (!torielCaptcha.estaVerificado('admin')) {
                try {
                    await torielCaptcha.abrir('admin');
                } catch {
                    return; // canceló
                }
            }
            await _handleLoginAdminOriginal();
            torielCaptcha.resetear('admin');
        };

        // ── handleLoginPyme ──
        // [NUEVO] El modal de acceso empresa no tenía ningún parche de CAPTCHA.
        const _handleLoginPymeOriginal = window.handleLoginPyme;
        window.handleLoginPyme = async function () {
            if (!torielCaptcha.estaVerificado('pyme')) {
                try {
                    await torielCaptcha.abrir('pyme');
                } catch {
                    return; // canceló
                }
            }
            await _handleLoginPymeOriginal();
            torielCaptcha.resetear('pyme');
        };

        // ── handleRegistro (registro cliente) ──
        // [NUEVO] registro.js llama a handleRegistro() (definido en login.js)
        // solo después de que validarRegistroCompleto() pasa. Se parchea
        // igual que los handlers de login: exige captcha antes de ejecutar
        // el registro real. Chequeo defensivo por si login.js no define
        // esta función en alguna página.
        if (typeof window.handleRegistro === 'function') {
            const _handleRegistroOriginal = window.handleRegistro;
            window.handleRegistro = async function () {
                if (!torielCaptcha.estaVerificado('registroCliente')) {
                    try {
                        await torielCaptcha.abrir('registroCliente');
                    } catch {
                        return; // canceló
                    }
                }
                await _handleRegistroOriginal();
                torielCaptcha.resetear('registroCliente');
            };
        }

        // ── handleRegistroPyme (registro PYME) ──
        // [NUEVO] auth.js define handleRegistroPyme() y la llama
        // registrarPymeConValidacion() tras pasar la validación de campos.
        if (typeof window.handleRegistroPyme === 'function') {
            const _handleRegistroPymeOriginal = window.handleRegistroPyme;
            window.handleRegistroPyme = async function () {
                if (!torielCaptcha.estaVerificado('registroPyme')) {
                    try {
                        await torielCaptcha.abrir('registroPyme');
                    } catch {
                        return; // canceló
                    }
                }
                await _handleRegistroPymeOriginal();
                torielCaptcha.resetear('registroPyme');
            };
        }
    }

    /* ══════════════════════════════════════════════════════
       12. INICIALIZACIÓN
       ══════════════════════════════════════════════════════ */
    // Ejecuta los 3 pasos de inicializacion en orden.
    function _init() {
        _inyectarHTML();
        _inyectarTriggers();
        _parchearHandlers();
    }

    // Si el HTML aun no termino de cargar, espera al evento DOMContentLoaded.
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _init);
        // Si ya cargo (pagina ya lista), ejecuta _init() directamente.
    } else {
        _init();
    }

})();