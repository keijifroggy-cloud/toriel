(function () {
  const body = document.body;
  const estados = {
    '#27704a': 'aprobado',
    '#b36a00': 'pendiente',
    '#9b2335': 'rechazado',
  };
  const estado = estados[(body.dataset.colorEstado || '').toLowerCase()];
  if (estado) body.classList.add(`confirmacion-${estado}`);

  window.limpiarCarrito = function () {
    localStorage.removeItem('toriel_carrito');
    localStorage.removeItem('toriel_referencia');
    localStorage.removeItem('toriel_wompi_ref');
  };
})();
