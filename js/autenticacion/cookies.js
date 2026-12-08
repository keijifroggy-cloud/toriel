(function () {

    // Claves de almacenamiento
    // STORAGE_KEY (la decisión real del usuario) va en localStorage porque debe
    // persistir entre sesiones/pestañas — antes estaba en sessionStorage, que se
    // borra al cerrar el navegador, y por eso el banner "olvidaba" la elección
    // y volvía a aparecer en cada visita nueva.
    var STORAGE_KEY = 'toriel_cookie_consent';
    var CONSENT_MAX_AGE_DIAS = 180; // vigencia del consentimiento antes de volver a preguntar

    /* ══════════════════════════════════════════════════════
       Construye e inyecta el HTML del banner en el <body>
       ══════════════════════════════════════════════════════ */
    function injectBannerHTML() {
        var html = `
        <!-- Overlay semitransparente que bloquea la página mientras el banner está abierto -->
        <div id="cookie-overlay" class="ck-overlay" aria-hidden="true"></div>

        <!-- Banner de cookies TORIEL — role="dialog" para accesibilidad -->
        <div id="cookie-banner" class="ck-banner" role="dialog" aria-modal="true" aria-label="Aviso de cookies">
            <div class="ck-topbar"></div>
            <div class="ck-inner">

                <!-- ══════ PASO 1: Presentación compacta ══════ -->
                <div class="ck-step active" id="ck-step-1">
                    <div class="ck-icon-big">
                        <!-- Ícono de hoja / tela decorativa, acorde al estilo textil de TORIEL -->
                        <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                            <path d="M12 2C8 2 4 5 4 9c0 5 8 13 8 13s8-8 8-13c0-4-4-7-8-7z"
                                  stroke="#6D5B50" stroke-width="1.6" stroke-linejoin="round"/>
                            <path d="M12 2v20M8 7c1.5 1 2.5 3 4 5M16 7c-1.5 1-2.5 3-4 5"
                                  stroke="#94705D" stroke-width="1.2" stroke-linecap="round"/>
                        </svg>
                    </div>
                    <div class="ck-text-block">
                        <p class="ck-step-label">Tus datos, tu decisión</p>
                        <p class="ck-title">Cookies en TORIEL</p>
                        <p class="ck-desc">
                            Usamos cookies para que tu experiencia comprando textiles sea fluida y personalizada.
                            Elige qué nos permites o acepta todo para continuar.
                        </p>
                    </div>
                    <div class="ck-actions">
                        <!-- Lleva al paso de configuración detallada -->
                        <button type="button" class="ck-btn ck-btn-outline" data-cookie-step="2">Personalizar</button>
                        <!-- Acepta todo y cierra directamente -->
                        <button type="button" class="ck-btn ck-btn-main" data-cookie-action="accept">Aceptar todo</button>
                    </div>
                </div>

                <!-- ══════ PASO 2: Configuración de preferencias ══════ -->
                <div class="ck-step" id="ck-step-2">
                    <div class="ck-text-col">
                        <p class="ck-step-label">Configura tus preferencias</p>
                        <p class="ck-title">¿Qué cookies activamos?</p>
                        <p class="ck-desc">Las esenciales siempre están activas para que el catálogo y el carrito funcionen correctamente.</p>
                    </div>
                    <div class="ck-controls-col">

                        <!-- Esenciales: siempre activas, no editables -->
                        <div class="ck-toggle-row">
                            <div class="ck-toggle-info">
                                <p class="ck-toggle-name">Esenciales</p>
                                <p class="ck-toggle-desc">Sesión, carrito y pagos seguros</p>
                            </div>
                            <span class="ck-badge">Siempre activas</span>
                        </div>

                        <!-- Análisis: activadas por defecto -->
                        <div class="ck-toggle-row">
                            <div class="ck-toggle-info">
                                <p class="ck-toggle-name">Análisis</p>
                                <p class="ck-toggle-desc">Entendemos qué productos te interesan más</p>
                            </div>
                            <label class="ck-switch" aria-label="Activar cookies de análisis">
                                <input type="checkbox" id="ck-analytics" checked>
                                <span class="ck-track"></span>
                                <span class="ck-knob"></span>
                            </label>
                        </div>

                        <!-- Marketing: desactivadas por defecto -->
                        <div class="ck-toggle-row">
                            <div class="ck-toggle-info">
                                <p class="ck-toggle-name">Personalización</p>
                                <p class="ck-toggle-desc">Recomendaciones de telas y tendencias para ti</p>
                            </div>
                            <label class="ck-switch" aria-label="Activar cookies de personalización">
                                <input type="checkbox" id="ck-marketing">
                                <span class="ck-track"></span>
                                <span class="ck-knob"></span>
                            </label>
                        </div>

                        <div class="ck-actions">
                            <button type="button" class="ck-btn ck-btn-outline" data-cookie-step="1">← Volver</button>
                            <!-- Guarda solo lo que el usuario activó -->
                            <button type="button" class="ck-btn ck-btn-main" data-cookie-action="save">Guardar y continuar</button>
                        </div>
                    </div>
                </div>

                <!-- Pie legal -->
                <p class="ck-legal">
                    <a href="#" data-cookie-info="privacidad">Política de Privacidad</a> ·
                    <a href="#" data-cookie-info="cookies">Política de Cookies</a> ·
                    Ley 1581 de 2012
                </p>

            </div>
        </div>

        <!-- Modal secundario: texto completo de las políticas -->
        <div id="ck-info-modal" class="ck-info-modal" aria-hidden="true">
            <div class="ck-info-box">
                <div class="ck-info-topbar"></div>
                <div class="ck-info-header">
                    <h2 class="ck-info-title" id="ck-info-title">Política</h2>
                    <button type="button" class="ck-info-close" data-cookie-action="close-info" aria-label="Cerrar">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
                <!-- El texto de la política se inyecta aquí dinámicamente -->
                <div class="ck-info-body" id="ck-info-body"></div>
                <div class="ck-info-footer">
                    <button type="button" class="ck-btn ck-btn-outline" data-cookie-action="close-info">← Cerrar</button>
                </div>
            </div>
        </div>
        `;
        document.body.insertAdjacentHTML('beforeend', html);
    }

    /* ══════════════════════════════════════════════════════
       Al cargar el DOM: inyecta el HTML y decide si mostrar
       ══════════════════════════════════════════════════════ */
    document.addEventListener('DOMContentLoaded', function () {
        injectBannerHTML();

        document.addEventListener('click', function (event) {
            var control = event.target.closest('[data-cookie-step], [data-cookie-action], [data-cookie-info]');
            if (!control) return;
            if (control.dataset.cookieStep) {
                window.ckGoStep(Number(control.dataset.cookieStep));
            } else if (control.dataset.cookieInfo) {
                event.preventDefault();
                window.ckOpenInfo(control.dataset.cookieInfo);
            } else if (control.dataset.cookieAction === 'accept') {
                window.ckAcceptAll();
            } else if (control.dataset.cookieAction === 'save') {
                window.ckSaveCustom();
            } else if (control.dataset.cookieAction === 'close-info') {
                window.ckCloseInfo();
            }
        });

        var saved = localStorage.getItem(STORAGE_KEY);
        var consent = null;
        if (saved) {
            try { consent = JSON.parse(saved); } catch (e) { consent = null; }
        }

        var vigente = consent && consent.date && (
            (Date.now() - new Date(consent.date).getTime()) < (CONSENT_MAX_AGE_DIAS * 24 * 60 * 60 * 1000)
        );

        if (!consent || !vigente) {
            // Sin consentimiento guardado, o venció → mostramos el banner
            showBanner();
        } else {
            // Ya hay una decisión guardada y vigente → la aplicamos sin mostrar el banner
            applyConsent(consent);
        }
    });

    /* ── Hace visible el banner y el overlay ── */
    function showBanner() {
        var banner = document.getElementById('cookie-banner');
        var overlay = document.getElementById('cookie-overlay');
        if (!banner) return;
        banner.classList.add('visible');
        if (overlay) overlay.classList.add('visible');
        banner.removeAttribute('aria-hidden');
        ckGoStep(1);
    }

    /* ── Oculta el banner y el overlay ── */
    function hideBanner() {
        var banner = document.getElementById('cookie-banner');
        var overlay = document.getElementById('cookie-overlay');
        if (!banner) return;
        banner.classList.remove('visible');
        banner.classList.remove('closing');
        if (overlay) overlay.classList.remove('visible');
        banner.setAttribute('aria-hidden', 'true');
    }

    /* ── Navega entre los 2 pasos del banner ── */
    window.ckGoStep = function (n) {
        [1, 2].forEach(function (i) {
            var step = document.getElementById('ck-step-' + i);
            if (step) step.classList.remove('active');
        });
        var activeStep = document.getElementById('ck-step-' + n);
        if (activeStep) activeStep.classList.add('active');
    };

    /* ── Acepta todas las cookies y cierra con un pequeño retardo ── */
    window.ckAcceptAll = function () {
        saveConsent({ essential: true, analytics: true, marketing: true });
        // Cierra el banner inmediatamente con una animación de salida suave
        var banner = document.getElementById('cookie-banner');
        if (banner) banner.classList.add('closing');
        setTimeout(hideBanner, 380);
    };

    /* ── Solo esenciales (rechaza todo lo opcional) ── */
    window.ckRejectAll = function () {
        saveConsent({ essential: true, analytics: false, marketing: false });
        setTimeout(hideBanner, 380);
    };

    /* ── Guarda exactamente lo que el usuario eligió en los toggles ── */
    window.ckSaveCustom = function () {
        var analytics = document.getElementById('ck-analytics');
        var marketing = document.getElementById('ck-marketing');
        saveConsent({
            essential: true,
            analytics: analytics ? analytics.checked : false,
            marketing: marketing ? marketing.checked : false
        });
        setTimeout(hideBanner, 380);
    };

    /* ── Guarda el consentimiento en localStorage y lo aplica ── */
    function saveConsent(consent) {
        consent.date = new Date().toISOString();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
        applyConsent(consent);
    }

    /* ── Expone el consentimiento globalmente y dispara un evento ──
       Otros scripts del sitio pueden leer window.cookieConsent */
    function applyConsent(consent) {
        window.cookieConsent = consent;
        document.dispatchEvent(new CustomEvent('cookieConsentUpdated', { detail: consent }));
    }

    /* ══════════════════════════════════════════════════════
       Textos de las políticas — contenido de TORIEL
       ══════════════════════════════════════════════════════ */
    var ckInfoContent = {
        privacidad: {
            title: 'Política de Privacidad',
            html:
                '<p class="ck-info-fecha">Vigente desde mayo de 2026 · Ley 1581 de 2012</p>' +

                '<h3>1. Responsable del tratamiento</h3>' +
                '<p>TORIEL — Textiles Originales y Elegantes, empresa con operación en Colombia, es responsable del tratamiento de los datos personales recopilados a través de este sitio.</p>' +

                '<h3>2. Datos que recopilamos</h3>' +
                '<p>Recopilamos la información que tú nos proporcionas: nombre, correo electrónico, dirección de envío y preferencias de compra. También recopilamos datos de navegación de forma automática mediante cookies para mejorar tu experiencia en el catálogo.</p>' +

                '<h3>3. Finalidad del tratamiento</h3>' +
                '<p>Usamos tus datos para gestionar tu cuenta, procesar pedidos y envíos, mostrarte recomendaciones de productos y mejorar nuestra plataforma. No vendemos ni cedemos tus datos a terceros con fines comerciales.</p>' +

                '<h3>4. Derechos del titular</h3>' +
                '<p>Conforme a la Ley 1581 de 2012 y el Decreto 1377 de 2013, tienes derecho a conocer, actualizar, rectificar y suprimir tus datos, así como a revocar la autorización en cualquier momento.</p>' +

                '<h3>5. Contacto</h3>' +
                '<p>Para ejercer tus derechos o resolver dudas escríbenos a <strong>privacidad@toriel.com.co</strong>.</p>'
        },
        cookies: {
            title: 'Política de Cookies',
            html:
                '<p class="ck-info-fecha">Vigente desde mayo de 2026 · Ley 1581 de 2012</p>' +

                '<h3>1. ¿Qué son las cookies?</h3>' +
                '<p>Las cookies son pequeños archivos que se almacenan en tu dispositivo al visitar TORIEL. Nos permiten recordar tu sesión, tu carrito y tus preferencias de navegación.</p>' +

                '<h3>2. Tipos de cookies que usamos</h3>' +
                '<p><strong>Esenciales:</strong> imprescindibles para que el catálogo, el carrito de compra y los pagos funcionen. No pueden desactivarse.</p>' +
                '<p><strong>Análisis:</strong> nos ayudan a entender qué categorías y productos visitas más para mejorar el sitio. Puedes desactivarlas desde el banner.</p>' +
                '<p><strong>Personalización:</strong> nos permiten recomendarte telas y tendencias según tu historial de navegación. Puedes desactivarlas en cualquier momento.</p>' +

                '<h3>3. Control de cookies</h3>' +
                '<p>Puedes cambiar tus preferencias cuando quieras desde el pie de página. También puedes configurarlas directamente en tu navegador, aunque esto puede afectar el funcionamiento de algunas secciones.</p>' +

                '<h3>4. Contacto</h3>' +
                '<p>Para más información escríbenos a <strong>privacidad@toriel.com.co</strong>.</p>'
        }
    };

    /* ── Abre el modal con el texto de una política ──
       tipo: 'privacidad' | 'cookies' */
    window.ckOpenInfo = function (tipo) {
        var modal = document.getElementById('ck-info-modal');
        var title = document.getElementById('ck-info-title');
        var body = document.getElementById('ck-info-body');
        if (!modal) return;
        var content = ckInfoContent[tipo];
        if (!content) return;
        title.textContent = content.title;
        body.innerHTML = content.html;
        modal.classList.add('visible');
        modal.removeAttribute('aria-hidden');
    };

    /* ── Cierra el modal de políticas ── */
    window.ckCloseInfo = function () {
        var modal = document.getElementById('ck-info-modal');
        if (!modal) return;
        modal.classList.remove('visible');
        modal.setAttribute('aria-hidden', 'true');
    };

})();