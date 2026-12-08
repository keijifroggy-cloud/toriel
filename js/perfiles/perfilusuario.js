// ========== PERFIL USUARIO (cliente) — TORIEL ==========
// Depende de auth.js (obtenerSesion, logout, togglePass, authFetch).
// Requiere que login.php devuelva también telefono/direccion/miembroDesde
// en el objeto usuario (ver el login.php actualizado).

// ── Guard: si no hay sesión de cliente, fuera de aquí ──────────
function _requerirSesionCliente() {
  const sesion = typeof obtenerSesion === 'function' ? obtenerSesion() : null;
  if (!sesion || sesion.rol !== 'cliente') {
    window.location.href = 'login.html';
    return null;
  }
  return sesion;
}

function _formatearMiembroDesde(fechaISO) {
  if (!fechaISO) return '';
  const fecha = new Date(fechaISO);
  if (isNaN(fecha.getTime())) return '';
  const meses = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ];
  return `Miembro desde ${meses[fecha.getMonth()]} de ${fecha.getFullYear()}`;
}

// ── Pintar todo con los datos de la sesión ─────────────────────
function pintarPerfil() {
  const sesion = _requerirSesionCliente();
  if (!sesion) return;

  const nombre = sesion.nombre || sesion.email;

  const set = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  const setVal = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.value = value || '';
  };

  set('perfilAvatar', (nombre.trim().charAt(0) || 'U').toUpperCase());
  set('perfilNombre', nombre);
  set('perfilEmail', sesion.email);
  set('perfilBadge', 'Cliente');
  set('miembroDesde', _formatearMiembroDesde(sesion.miembroDesde));

  setVal('perfilNombreInput', nombre);
  setVal('perfilApellidosInput', '');
  setVal('perfilEmailInput', sesion.email);
  setVal('perfilTelefono', sesion.telefono);
  setVal('perfilDireccion', sesion.direccion);

  // Header: cambia "ENTRAR" por el nombre y lleva al perfil, no al login
  const textoEntrar = document.getElementById('textoEntrar');
  const btnEntrarTexto = document.getElementById('btnEntrarTexto');
  if (textoEntrar) textoEntrar.textContent = nombre.split(' ')[0];
  if (btnEntrarTexto) btnEntrarTexto.setAttribute('href', 'perfilusuario.html');
}

function cargarPerfilCliente() {
  authFetch('perfiles/cliente/perfil.php')
    .then(async (respuesta) => {
      const datos = await respuesta.json();
      if (!respuesta.ok || !datos.ok) {
        throw new Error(datos.mensaje || 'No se pudo cargar el perfil.');
      }
      return datos.perfil;
    })
    .then((perfil) => {
      document.getElementById('perfilNombreInput').value = perfil.nombres;
      document.getElementById('perfilApellidosInput').value = perfil.apellidos;
      document.getElementById('perfilEmailInput').value = perfil.correo_usuario;
      document.getElementById('perfilTelefono').value = perfil.num_telef_cel;
      document.getElementById('perfilDireccion').value = perfil.direccion;
    })
    .catch((error) => mostrarToastPerfil(error.message));
}

// ── Navegación entre secciones del sidebar ─────────────────────
function mostrarSeccion(seccion) {
  document.querySelectorAll('.perfil-nav .nav-item').forEach((a) => a.classList.remove('active'));
  document.querySelectorAll('.perfil-seccion').forEach((s) => s.classList.remove('active'));

  const link = document.querySelector(`.perfil-nav .nav-item[data-seccion="${seccion}"]`);
  const panel = document.getElementById(`${seccion}Seccion`);
  if (link) link.classList.add('active');
  if (panel) panel.classList.add('active');
}

// ── Mostrar/ocultar contraseña (reutiliza togglePass de auth/login) ──
function togglePassVer(inputId, btn) {
  if (typeof togglePass === 'function') togglePass(inputId, btn);
}

// ── Cerrar sesión ───────────────────────────────────────────────
function cerrarSesionUsuario() {
  if (typeof logout === 'function') logout();
}

// ── Toast propio de esta página ─────────────────────────────────
function mostrarToastPerfil(msg) {
  const t = document.getElementById('perfilToast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3000);
}

// ── Modales (detalle de pedido / eliminar cuenta) ────────────────
function cerrarModalDetalle() {
  const modal = document.getElementById('modalDetallePedido');
  if (modal) modal.classList.remove('active');
}
function confirmarEliminarCuenta() {
  const modal = document.getElementById('modalEliminarCuenta');
  if (modal) modal.classList.add('active');
}
function cerrarModalEliminar() {
  const modal = document.getElementById('modalEliminarCuenta');
  if (modal) modal.classList.remove('active');
  // Limpia el campo de contraseña al cerrar, para no dejarlo pegado
  // si el usuario reabre el modal más tarde.
  const passEl = document.getElementById('confirmDeletePass');
  if (passEl) passEl.value = '';
  const errEl = document.getElementById('errDeletePass');
  if (errEl) errEl.textContent = '';
}

function guardarCambiosPerfil() {
  const nombres = document.getElementById('perfilNombreInput').value.trim();
  const apellidos = document.getElementById('perfilApellidosInput').value.trim();
  const telefono = document.getElementById('perfilTelefono').value.trim();
  const direccion = document.getElementById('perfilDireccion').value.trim();
  const error = document.getElementById('errNombre');
  if (error) error.textContent = '';
  if (nombres.length < 2 || apellidos.length < 2) {
    if (error) error.textContent = 'Ingresa nombres y apellidos de al menos 2 caracteres.';
    return;
  }
  if (direccion.length < 5) {
    mostrarToastPerfil('La dirección debe tener al menos 5 caracteres.');
    return;
  }

  authFetch('perfiles/cliente/perfil.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombres, apellidos, telefono, direccion }),
  })
    .then(async (respuesta) => {
      const datos = await respuesta.json();
      if (!respuesta.ok || !datos.ok) {
        throw new Error(datos.mensaje || 'No se pudo actualizar el perfil.');
      }
      return datos.perfil;
    })
    .then((perfil) => {
      const usuario = obtenerSesion();
      if (usuario) {
        usuario.nombre = `${perfil.nombres} ${perfil.apellidos}`;
        usuario.telefono = perfil.telefono;
        usuario.direccion = perfil.direccion;
        localStorage.setItem('toriel_sesion', JSON.stringify(usuario));
      }
      pintarPerfil();
      document.getElementById('perfilNombreInput').value = perfil.nombres;
      document.getElementById('perfilApellidosInput').value = perfil.apellidos;
      mostrarToastPerfil('Perfil actualizado correctamente.');
    })
    .catch((err) => mostrarToastPerfil(err.message));
}
function guardarConfiguracion() {
  mostrarToastPerfil('Falta conectar el endpoint de preferencias');
}

// ── Cambiar contraseña ────────────────────────────────────────
function limpiarErroresPassword() {
  ['errPassActual', 'errPassNueva', 'errPassConfirm'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = '';
  });
}

function cambiarPasswordCliente() {
  const passActual = document.getElementById('passActual').value;
  const passNueva = document.getElementById('passNueva').value;
  const passConfirm = document.getElementById('passConfirm').value;

  limpiarErroresPassword();

  if (!passActual) {
    document.getElementById('errPassActual').textContent = 'Ingresa tu contraseña actual.';
    return;
  }
  if (!passNueva || passNueva.length < 8) {
    document.getElementById('errPassNueva').textContent = 'Debe tener al menos 8 caracteres.';
    return;
  }
  if (passNueva !== passConfirm) {
    document.getElementById('errPassConfirm').textContent = 'Las contraseñas no coinciden.';
    return;
  }

  authFetch('perfil/cambiar_password.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      password_actual: passActual,
      password_nueva: passNueva,
      password_nueva2: passConfirm,
    }),
  })
    .then(async (resp) => {
      const data = await resp.json();
      if (!data.ok) throw new Error(data.error || 'No se pudo actualizar la contraseña.');
      mostrarToastPerfil(data.mensaje || 'Contraseña actualizada.');
      document.getElementById('passActual').value = '';
      document.getElementById('passNueva').value = '';
      document.getElementById('passConfirm').value = '';
    })
    .catch((err) => {
      document.getElementById('errPassActual').textContent = err.message;
    });
}

// ── Eliminar cuenta ───────────────────────────────────────────
function eliminarCuenta() {
  const password = document.getElementById('confirmDeletePass').value;
  const errEl = document.getElementById('errDeletePass');
  if (errEl) errEl.textContent = '';

  if (!password) {
    if (errEl) errEl.textContent = 'Ingresa tu contraseña para confirmar.';
    return;
  }

  authFetch('perfil/eliminar_cuenta.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  })
    .then(async (resp) => {
      const data = await resp.json();
      if (!data.ok) throw new Error(data.error || 'No se pudo eliminar la cuenta.');
      cerrarModalEliminar();
      mostrarToastPerfil(data.mensaje || 'Cuenta eliminada.');
      // El backend ya revocó todas las sesiones; limpiamos el frontend también.
      setTimeout(() => { if (typeof logout === 'function') logout(); }, 1200);
    })
    .catch((err) => {
      if (errEl) errEl.textContent = err.message;
    });
}

document.addEventListener('DOMContentLoaded', () => {
  pintarPerfil();
  cargarPerfilCliente();
  cargarPedidosCliente();
  conectarEventosPerfil();
});

function conectarEventosPerfil() {
  document.querySelectorAll('.perfil-nav [data-seccion]').forEach((link) => {
    link.addEventListener('click', (evento) => {
      evento.preventDefault();
      mostrarSeccion(link.dataset.seccion);
    });
  });
  document.getElementById('btnCerrarSesion').addEventListener('click', cerrarSesionUsuario);
  document.getElementById('btnGuardarPerfil').addEventListener('click', guardarCambiosPerfil);
  document.getElementById('btnCambiarPassword').addEventListener('click', cambiarPasswordCliente);
  document.getElementById('btnGuardarConfiguracion').addEventListener('click', guardarConfiguracion);
  document.getElementById('btnAbrirEliminarCuenta').addEventListener('click', confirmarEliminarCuenta);
  document.getElementById('btnEliminarCuenta').addEventListener('click', eliminarCuenta);
  document.querySelectorAll('[data-toggle-password]').forEach((button) => {
    button.addEventListener('click', () => togglePassVer(button.dataset.togglePassword, button));
  });
  document.querySelectorAll('[data-close-detail]').forEach((button) => {
    button.addEventListener('click', cerrarModalDetalle);
  });
  document.querySelectorAll('[data-close-delete]').forEach((button) => {
    button.addEventListener('click', cerrarModalEliminar);
  });
}

function cargarPedidosCliente() {
  const contenedor = document.getElementById('listaPedidos');
  if (!contenedor) return;
  contenedor.textContent = 'Cargando tus pedidos…';

  if (typeof authFetch !== 'function') {
    contenedor.textContent = 'No se pudo cargar la autenticación. Recarga la página.';
    return;
  }

  authFetch('pedidos/obtener_historial_cliente.php')
    .then(async (respuesta) => {
      const datos = await respuesta.json();
      if (!respuesta.ok || !datos.ok) {
        throw new Error(datos.mensaje || 'No se pudo consultar el historial.');
      }
      return datos.pedidos;
    })
    .then((pedidos) => {
      contenedor.replaceChildren();
      if (!pedidos.length) {
        const vacio = document.createElement('p');
        vacio.textContent = 'Aún no has realizado ningún pedido.';
        contenedor.appendChild(vacio);
        return;
      }

      pedidos.forEach((pedido) => {
        const tarjeta = document.createElement('article');
        tarjeta.className = 'pedido-cliente';

        const titulo = document.createElement('h3');
        titulo.textContent = `Pedido ${pedido.id_pedido} · ${pedido.nom_pyme}`;
        tarjeta.appendChild(titulo);

        const estado = document.createElement('p');
        estado.textContent = `Estado: ${pedido.estado_pedido.replace(/_/g, ' ')} · Pago: ${pedido.estado_pago.replace(/_/g, ' ')}`;
        tarjeta.appendChild(estado);

        const fecha = document.createElement('p');
        fecha.textContent = `Fecha: ${pedido.fecha_creacion}`;
        tarjeta.appendChild(fecha);

        const items = document.createElement('ul');
        pedido.items.forEach((item) => {
          const linea = document.createElement('li');
          linea.textContent = `${item.nom_tela} (${item.id_color_hexa}) · ${item.cantidad} × $${Number(item.precio_unitario).toLocaleString('es-CO')}`;
          items.appendChild(linea);
        });
        tarjeta.appendChild(items);

        const total = document.createElement('strong');
        total.textContent = `Total: $${Number(pedido.total_a_pagar).toLocaleString('es-CO')} COP`;
        tarjeta.appendChild(total);

        if (pedido.id_factura_codigo) {
          const factura = document.createElement('p');
          factura.textContent = `Factura: ${pedido.id_factura_codigo}`;
          tarjeta.appendChild(factura);
        }
        contenedor.appendChild(tarjeta);
      });
    })
    .catch((error) => {
      contenedor.textContent = error.message;
    });
}

// ── Exports globales (para los onclick del HTML) ────────────────
window.mostrarSeccion = mostrarSeccion;
window.togglePassVer = togglePassVer;
window.cerrarSesionUsuario = cerrarSesionUsuario;
window.guardarCambiosPerfil = guardarCambiosPerfil;
window.cambiarPasswordCliente = cambiarPasswordCliente;
window.guardarConfiguracion = guardarConfiguracion;
window.confirmarEliminarCuenta = confirmarEliminarCuenta;
window.cerrarModalEliminar = cerrarModalEliminar;
window.cerrarModalDetalle = cerrarModalDetalle;
window.eliminarCuenta = eliminarCuenta;

// ── Lista de deseos (antes vivía inline en perfilusuario.html) ──
// Pinta la lista de deseos real (independiente del resto de este archivo)
// usando el módulo favoritos.js.
(function () {
  const VACIO_HTML = `
                        <div class="estado-vacio">
                            <i class="far fa-heart"></i>
                            <p>Tu lista de deseos está vacía.</p>
                            <a href="../../index.html" class="btn-link">Descubrir productos</a>
                        </div>`;

  function pintarDeseos() {
    if (window.Favoritos) {
      Favoritos.render("listaDeseos", { vacioHtml: VACIO_HTML });
    }
  }

  document.addEventListener("DOMContentLoaded", pintarDeseos);
  document.addEventListener("favoritos:cambio", pintarDeseos);
})();