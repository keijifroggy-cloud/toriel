// ============================================================
//  TORIEL — perfiladmin.js
//  Panel de administración
// ============================================================

// ── Utilidades generales ─────────────────────────────────────

function mostrarToast(msg) {
    const t = document.getElementById('adminToast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 3000);
}

function formatearPrecio(valor) {
    return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        maximumFractionDigits: 0
    }).format(valor || 0);
}

function slugEstado(e = '') {
    return e.toLowerCase().replace(/\s+/g, '-');
}

function setEl(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
}

// ── Token y headers para API ──────────────────────────────────

function _tokenAdmin() {
    return localStorage.getItem('toriel_token') || '';
}

function _headersAdmin(extra = {}) {
    return {
        'Authorization': `Bearer ${_tokenAdmin()}`,
        'Content-Type': 'application/json',
        ...extra
    };
}

function _manejar401Admin(resp) {
    if (resp.status === 401) {
        mostrarToast('Tu sesión expiró. Inicia sesión de nuevo.');
        logoutAdmin();
        return true;
    }
    return false;
}

// ── Cerrar sesión ─────────────────────────────────────────────

function logoutAdmin() {
    console.log('Cerrando sesión...');
    localStorage.removeItem('toriel_sesion');
    localStorage.removeItem('toriel_token');
    localStorage.removeItem('toriel_usuario');
    window.location.href = '../autenticacion/login.html';
}

// ── Verificar sesión ──────────────────────────────────────────

function verificarSesionAdmin() {
    const raw = localStorage.getItem('toriel_sesion');
    if (!raw) {
        window.location.href = '../autenticacion/login.html';
        return null;
    }
    const usuario = JSON.parse(raw);
    if (usuario.rol !== 'admin') {
        window.location.href = '../../index.html';
        return null;
    }
    return usuario;
}

function cargarInfoAdmin() {
    const usuario = JSON.parse(localStorage.getItem('toriel_sesion') || 'null');
    if (!usuario) return;
    const nameEl = document.getElementById('adminName');
    const emailEl = document.getElementById('adminEmail');
    const avatarEl = document.getElementById('adminAvatar');
    if (nameEl) nameEl.textContent = usuario.nombre || 'Administrador';
    if (emailEl) emailEl.textContent = usuario.email || '';
    if (avatarEl) avatarEl.textContent = (usuario.nombre || 'A').charAt(0).toUpperCase();
}

// ── Navegación ──────────────────────────────────────────────────

function cambiarSeccion(seccion) {
    document.querySelectorAll('.admin-seccion').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.admin-nav-item').forEach(b => b.classList.remove('active'));

    const secEl = document.getElementById(seccion + 'Seccion');
    if (secEl) secEl.classList.add('active');

    const btnEl = document.querySelector(`.admin-nav-item[data-seccion="${seccion}"]`);
    if (btnEl) btnEl.classList.add('active');

    if (seccion === 'dashboard') cargarDashboard();
    if (seccion === 'solicitudesPyme') cargarTablaSolicitudesPyme();
    if (seccion === 'auditoria') cargarAuditoria();
    if (seccion === 'usuarios') cargarTablaUsuarios();
}

// ════════════════════════════════════════════════════════════════
//  DASHBOARD
// ════════════════════════════════════════════════════════════════

async function cargarDashboard() {
    try {
        // ✅ Ruta CORREGIDA: php/perfiles/
        const resp = await fetch('../../php/perfiles/admin/admin_dashboard.php', {
            headers: _headersAdmin()
        });
        
        if (_manejar401Admin(resp)) return;
        
        const data = await resp.json();
        
        if (!resp.ok || !data.ok) {
            console.warn('Fallback a datos locales:', data.error);
            cargarDashboardLocal();
            return;
        }
        
        setEl('statVentasHoy', formatearPrecio(data.ventas_hoy || 0));
        setEl('statPedidos', data.total_pedidos || 0);
        setEl('statUsuarios', data.total_clientes || 0);
        setEl('statProductos', data.total_productos || 0);
        
        const tbody = document.getElementById('ultimosPedidos');
        if (tbody && data.ultimos_pedidos) {
            if (data.ultimos_pedidos.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" class="empty-row">No hay pedidos recientes</td></tr>';
                return;
            }
            tbody.innerHTML = data.ultimos_pedidos.map(p => `
                <tr>
                    <td>#${p.id}</td>
                    <td>${p.cliente_nombre || '—'}</td>
                    <td>${formatearPrecio(p.total)}</td>
                    <td><span class="estado-badge estado-${slugEstado(p.estado)}">${p.estado || 'Pendiente'}</span></td>
                    <td>${new Date(p.fecha).toLocaleDateString('es-CO')}</td>
                </tr>
            `).join('');
        }
    } catch (error) {
        console.error('Error cargando dashboard:', error);
        cargarDashboardLocal();
    }
}

function cargarDashboardLocal() {
    const pedidos = JSON.parse(localStorage.getItem('toriel_pedidos') || '[]');
    const productos = JSON.parse(localStorage.getItem('toriel_productos') || '[]');
    const usuarios = JSON.parse(localStorage.getItem('toriel_usuarios') || '{}');

    const hoy = new Date().toDateString();
    const ventasHoy = pedidos
        .filter(p => new Date(p.fecha).toDateString() === hoy)
        .reduce((sum, p) => sum + (p.total || 0), 0);

    const clientes = Object.values(usuarios).filter(u => u.rol === 'cliente').length;

    setEl('statVentasHoy', formatearPrecio(ventasHoy));
    setEl('statPedidos', pedidos.length);
    setEl('statUsuarios', clientes);
    setEl('statProductos', productos.length);
}

// ════════════════════════════════════════════════════════════════
//  SOLICITUDES PYME
// ════════════════════════════════════════════════════════════════

let _nitPymeEnRevision = null;

async function cargarTablaSolicitudesPyme() {
    const tbody = document.getElementById('tablaSolicitudesPyme');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="7" class="empty-row">Cargando…</td></tr>';

    try {
        // ✅ Ruta CORREGIDA: php/perfiles/
        const resp = await fetch('../../php/perfiles/admin/admin_listar_solicitudes_pyme.php', {
            headers: _headersAdmin()
        });
        
        if (_manejar401Admin(resp)) return;

        const data = await resp.json();

        if (!resp.ok || !data.ok) {
            tbody.innerHTML = `<tr><td colspan="7" class="empty-row">${data.error || 'No se pudieron cargar las solicitudes.'}</td></tr>`;
            return;
        }

        const solicitudes = data.solicitudes || [];
        _actualizarBadgeSolicitudesPyme(solicitudes.length);

        if (solicitudes.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="empty-row">No hay solicitudes pendientes</td></tr>';
            return;
        }

        tbody.innerHTML = solicitudes.map(s => `
            <tr>
                <td>${s.nombre_pyme}</td>
                <td>${s.nit}</td>
                <td>${s.nombres_contacto} ${s.apellidos_contacto}<br><small>${s.correo}</small></td>
                <td>${s.ciudad ?? '—'}</td>
                <td>${s.categoria ?? '—'}</td>
                <td>
                    <a href="${s.ruta_pdf_rut}" target="_blank" rel="noopener" class="btn-accion btn-editar" title="Ver RUT">
                        <i class="fas fa-file-pdf"></i>
                    </a>
                </td>
                <td>
                    <button class="btn-accion btn-editar" title="Aceptar" data-action="aceptar-solicitud-pyme" data-nit="${s.nit}">
                        <i class="fas fa-check"></i>
                    </button>
                    <button class="btn-accion btn-eliminar" title="Rechazar" data-action="rechazar-solicitud-pyme" data-nit="${s.nit}">
                        <i class="fas fa-ban"></i>
                    </button>
                </td>
            </tr>
        `).join('');

    } catch (err) {
        console.error('Error cargando solicitudes PYME:', err);
        tbody.innerHTML = '<tr><td colspan="7" class="empty-row">Error de conexión con el servidor.</td></tr>';
    }
}

function _actualizarBadgeSolicitudesPyme(cantidad) {
    const badge = document.getElementById('badgeSolicitudesPyme');
    if (!badge) return;
    badge.textContent = cantidad;
    badge.classList.toggle('hidden', cantidad <= 0);
}

async function aceptarSolicitudPyme(nit) {
    try {
        // ✅ Ruta CORREGIDA: php/perfiles/
        const resp = await fetch('../../php/perfiles/admin_aceptar_pyme.php', {
            method: 'POST',
            headers: _headersAdmin({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ nit })
        });
        
        if (_manejar401Admin(resp)) return;

        const data = await resp.json();

        if (!resp.ok || !data.ok) {
            mostrarToast(data.error || 'No se pudo aceptar la solicitud.');
            return;
        }

        mostrarToast('Empresa aceptada y activada.');
        cargarTablaSolicitudesPyme();
    } catch (err) {
        console.error('Error aceptando PYME:', err);
        mostrarToast('Error de conexión con el servidor.');
    }
}

function abrirModalRechazarPyme(nit) {
    _nitPymeEnRevision = nit;
    const motivoEl = document.getElementById('motivoRechazoPyme');
    if (motivoEl) motivoEl.value = '';
    document.getElementById('modalRechazarPyme')?.classList.add('active');
}

function cerrarModalRechazarPyme() {
    document.getElementById('modalRechazarPyme')?.classList.remove('active');
    _nitPymeEnRevision = null;
}

async function confirmarRechazoPyme() {
    if (!_nitPymeEnRevision) return;
    const motivo = document.getElementById('motivoRechazoPyme')?.value.trim() || '';

    try {
        // ✅ Ruta CORREGIDA: php/perfiles/
        const resp = await fetch('../../php/perfiles/admin_rechazar_pyme.php', {
            method: 'POST',
            headers: _headersAdmin({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ nit: _nitPymeEnRevision, motivo })
        });
        
        if (_manejar401Admin(resp)) return;

        const data = await resp.json();

        if (!resp.ok || !data.ok) {
            mostrarToast(data.error || 'No se pudo rechazar la solicitud.');
            return;
        }

        mostrarToast('Solicitud rechazada.');
        cerrarModalRechazarPyme();
        cargarTablaSolicitudesPyme();
    } catch (err) {
        console.error('Error rechazando PYME:', err);
        mostrarToast('Error de conexión con el servidor.');
    }
}

// ════════════════════════════════════════════════════════════════
//  AUDITORÍA
// ════════════════════════════════════════════════════════════════

async function cargarAuditoria() {
    const container = document.getElementById('auditoriaContainer');
    if (!container) return;
    
    const filtroOperacion = document.getElementById('filtroAuditoria')?.value || 'todos';
    const filtroFecha = document.getElementById('filtroFechaAuditoria')?.value || '';
    
    container.innerHTML = `
        <div class="admin-table-wrapper">
            <div class="auditoria-filtros">
                <label>Filtrar:</label>
                <select id="filtroAuditoria" class="select-estado">
                    <option value="todos">Todos</option>
                    <option value="INSERT" ${filtroOperacion === 'INSERT' ? 'selected' : ''}>Inserciones</option>
                    <option value="UPDATE" ${filtroOperacion === 'UPDATE' ? 'selected' : ''}>Actualizaciones</option>
                    <option value="DELETE" ${filtroOperacion === 'DELETE' ? 'selected' : ''}>Eliminaciones</option>
                </select>
                <input type="date" id="filtroFechaAuditoria" class="select-estado filtro-fecha"
                    value="${filtroFecha}">
                <button class="btn-accion btn-editar" data-action="filtrar-auditoria"><i class="fas fa-sync"></i></button>
            </div>
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>Fecha</th>
                        <th>Usuario</th>
                        <th>Tabla</th>
                        <th>Operación</th>
                        <th>Registro</th>
                        <th>Detalle</th>
                    </tr>
                </thead>
                <tbody id="auditoriaTabla">
                    <tr><td colspan="6" class="empty-row">Cargando auditoría…</td></tr>
                </tbody>
            </table>
        </div>
    `;
    
    try {
        // ✅ Ruta CORREGIDA: php/perfiles/
        let url = '../../php/perfiles/admin_auditoria.php';
        const params = new URLSearchParams();
        if (filtroOperacion !== 'todos') params.append('operacion', filtroOperacion);
        if (filtroFecha) params.append('fecha', filtroFecha);
        if (params.toString()) url += '?' + params.toString();
        
        const resp = await fetch(url, { headers: _headersAdmin() });
        
        if (_manejar401Admin(resp)) return;
        
        const data = await resp.json();
        
        if (!resp.ok || !data.ok) {
            document.getElementById('auditoriaTabla').innerHTML = 
                `<tr><td colspan="6" class="empty-row">${data.error || 'Error al cargar'}</td></tr>`;
            return;
        }
        
        const auditoria = data.auditoria || [];
        
        if (auditoria.length === 0) {
            document.getElementById('auditoriaTabla').innerHTML = 
                '<tr><td colspan="6" class="empty-row">No hay registros de auditoría</td></tr>';
            return;
        }
        
        document.getElementById('auditoriaTabla').innerHTML = auditoria.map(a => `
            <tr>
                <td>${a.fecha ? new Date(a.fecha).toLocaleString('es-CO') : '—'}</td>
                <td>${a.usuario || '—'}</td>
                <td><span class="rol-badge rol-tabla">${a.tabla || '—'}</span></td>
                <td>
                    <span class="estado-badge ${a.operacion === 'INSERT' ? 'estado-entregado' : a.operacion === 'UPDATE' ? 'estado-en-proceso' : 'estado-cancelado'}">
                        ${a.operacion || '—'}
                    </span>
                </td>
                <td>${a.registro || '—'}</td>
                <td>
                    ${a.antes || a.despues ? `
                        <button class="btn-accion btn-editar" data-action="ver-detalle-auditoria" data-id="${a.id}" title="Ver detalle">
                            <i class="fas fa-eye"></i>
                        </button>
                    ` : '—'}
                </td>
            </tr>
        `).join('');
        
    } catch (error) {
        console.error('Error cargando auditoría:', error);
        document.getElementById('auditoriaTabla').innerHTML = 
            '<tr><td colspan="6" class="empty-row">Error de conexión con el servidor</td></tr>';
    }
}

function verDetalleAuditoria(id) {
    mostrarToast(`Detalle del registro #${id}`);
}

// ════════════════════════════════════════════════════════════════
//  USUARIOS
// ════════════════════════════════════════════════════════════════

async function cargarTablaUsuarios() {
    const tbody = document.getElementById('tablaUsuariosAdmin');
    if (!tbody) return;
    
    tbody.innerHTML = '<tr><td colspan="5" class="empty-row">Cargando usuarios…</td></tr>';
    
    try {
        // ✅ Ruta CORREGIDA: php/perfiles/
        const resp = await fetch('../../php/perfiles/admin_listar_usuarios.php', {
            headers: _headersAdmin()
        });
        
        if (_manejar401Admin(resp)) return;
        
        const data = await resp.json();
        
        if (!resp.ok || !data.ok) {
            cargarTablaUsuariosLocal();
            return;
        }
        
        const usuarios = data.usuarios || [];
        
        if (usuarios.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="empty-row">No hay usuarios registrados</td></tr>';
            return;
        }
        
        tbody.innerHTML = usuarios.map(u => {
            const estaBloqueado = u.bloqueado_hasta && new Date(u.bloqueado_hasta) > new Date();
            return `
            <tr>
                <td>${u.nombre || u.email}</td>
                <td>${u.email}</td>
                <td><span class="rol-badge rol-${u.rol.toLowerCase()}">${u.rol}</span></td>
                <td><span class="estado-badge ${estaBloqueado ? 'estado-cancelado' : 'estado-entregado'}">
                    ${estaBloqueado ? 'Bloqueado' : 'Activo'}
                </span></td>
                <td>
                    ${u.rol !== 'ADMIN' ? `
                    <button class="btn-accion ${estaBloqueado ? 'btn-editar' : 'btn-eliminar'}"
                        data-action="toggle-bloqueo-usuario" data-user-id="${u.id}">
                        <i class="fas ${estaBloqueado ? 'fa-unlock' : 'fa-ban'}"></i>
                    </button>` : '<span class="texto-muted">—</span>'}
                </td>
            </tr>
        `}).join('');
        
    } catch (error) {
        console.error('Error cargando usuarios:', error);
        cargarTablaUsuariosLocal();
    }
}

function cargarTablaUsuariosLocal() {
    const usuarios = JSON.parse(localStorage.getItem('toriel_usuarios') || '{}');
    const tbody = document.getElementById('tablaUsuariosAdmin');
    if (!tbody) return;

    const lista = Object.values(usuarios);

    if (lista.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-row">No hay usuarios registrados</td></tr>';
        return;
    }

    tbody.innerHTML = lista.map(u => `
        <tr>
            <td>${u.nombre}</td>
            <td>${u.email}</td>
            <td><span class="rol-badge rol-${u.rol}">${u.rol}</span></td>
            <td><span class="estado-badge ${u.bloqueado ? 'estado-cancelado' : 'estado-entregado'}">
                ${u.bloqueado ? 'Bloqueado' : 'Activo'}
            </span></td>
            <td>
                ${u.rol !== 'admin' ? `
                <button class="btn-accion ${u.bloqueado ? 'btn-editar' : 'btn-eliminar'}"
                    data-action="toggle-bloqueo-usuario" data-user-id="${u.id}">
                    <i class="fas ${u.bloqueado ? 'fa-unlock' : 'fa-ban'}"></i>
                </button>` : '<span class="texto-muted">—</span>'}
            </td>
        </tr>
    `).join('');
}

async function toggleBloqueoUsuario(userId) {
    try {
        const resp = await fetch('../../php/perfiles/admin_bloquear_usuario.php', {
            method: 'POST',
            headers: _headersAdmin({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ id: userId })
        });
        
        if (_manejar401Admin(resp)) return;
        
        const data = await resp.json();
        
        if (!resp.ok || !data.ok) {
            toggleBloqueoUsuarioLocal(userId);
            return;
        }
        
        mostrarToast(data.mensaje || 'Usuario actualizado');
        cargarTablaUsuarios();
        
    } catch (error) {
        console.error('Error bloqueando usuario:', error);
        toggleBloqueoUsuarioLocal(userId);
    }
}

function toggleBloqueoUsuarioLocal(userId) {
    const usuarios = JSON.parse(localStorage.getItem('toriel_usuarios') || '{}');
    if (!usuarios[userId]) return;

    usuarios[userId].bloqueado = !usuarios[userId].bloqueado;
    localStorage.setItem('toriel_usuarios', JSON.stringify(usuarios));

    const accion = usuarios[userId].bloqueado ? 'bloqueado' : 'desbloqueado';
    mostrarToast(`Usuario ${accion} correctamente.`);
    cargarTablaUsuarios();
}

// ── MODALES ──────────────────────────────────────────────────

function cerrarModalProducto() {
    document.getElementById('modalProducto')?.classList.remove('active');
}

function cerrarModalDetalle() {
    document.getElementById('modalDetalle')?.classList.remove('active');
}

function cerrarModalConfirmar() {
    document.getElementById('modalConfirmar')?.classList.remove('active');
}

function verDetallePedidoAdmin(id) {
    mostrarToast(`Ver detalle del pedido #${id}`);
}

// ── EXPORTS GLOBALES ──────────────────────────────────────────

window.logoutAdmin = logoutAdmin;
window.cambiarSeccion = cambiarSeccion;
window.cerrarModalProducto = cerrarModalProducto;
window.cerrarModalDetalle = cerrarModalDetalle;
window.cerrarModalRechazarPyme = cerrarModalRechazarPyme;
window.cerrarModalConfirmar = cerrarModalConfirmar;
window.abrirModalRechazarPyme = abrirModalRechazarPyme;
window.aceptarSolicitudPyme = aceptarSolicitudPyme;
window.confirmarRechazoPyme = confirmarRechazoPyme;
window.verDetallePedidoAdmin = verDetallePedidoAdmin;
window.toggleBloqueoUsuario = toggleBloqueoUsuario;

// ── INICIALIZACIÓN ────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', function () {
    const usuario = verificarSesionAdmin();
    if (!usuario) return;
    
    cargarInfoAdmin();
    cargarDashboard();

    document.querySelectorAll('.admin-nav-item[data-seccion]').forEach(btn => {
        btn.addEventListener('click', () => cambiarSeccion(btn.dataset.seccion));
    });

    document.addEventListener('click', (event) => {
        const control = event.target.closest('[data-action]');
        if (!control) return;

        switch (control.dataset.action) {
            case 'logout-admin': logoutAdmin(); break;
            case 'cerrar-modal-detalle': cerrarModalDetalle(); break;
            case 'cerrar-modal-rechazar-pyme': cerrarModalRechazarPyme(); break;
            case 'cerrar-modal-confirmar': cerrarModalConfirmar(); break;
            case 'aceptar-solicitud-pyme': aceptarSolicitudPyme(control.dataset.nit); break;
            case 'rechazar-solicitud-pyme': abrirModalRechazarPyme(control.dataset.nit); break;
            case 'filtrar-auditoria': cargarAuditoria(); break;
            case 'ver-detalle-auditoria': verDetalleAuditoria(Number(control.dataset.id)); break;
            case 'toggle-bloqueo-usuario': toggleBloqueoUsuario(control.dataset.userId); break;
        }
    });

    document.addEventListener('change', (event) => {
        if (event.target.id === 'filtroAuditoria' || event.target.id === 'filtroFechaAuditoria') {
            cargarAuditoria();
        }
    });
    
    // ✅ Ruta CORREGIDA: php/perfiles/
    fetch('../../php/perfiles/admin/admin_listar_solicitudes_pyme.php', { headers: _headersAdmin() })
        .then(r => r.ok ? r.json() : null)
        .then(d => {
            if (d && d.ok) {
                const badge = document.getElementById('badgeSolicitudesPyme');
                if (badge) {
                    badge.textContent = (d.solicitudes || []).length;
                    badge.classList.toggle('hidden', (d.solicitudes || []).length <= 0);
                }
            }
        })
        .catch(() => {});
});