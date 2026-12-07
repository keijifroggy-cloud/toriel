// ═══════════════════════════════════════════════════════════════
// MODO DESARROLLO - Simulación de backend con localStorage
// ═══════════════════════════════════════════════════════════════
// Este script permite probar el frontend sin servidor PHP/PostgreSQL
// Los datos se guardan en localStorage con la misma estructura que la BD

const MODO_DEV_KEY = "toriel_modo_dev";
const MODO_DEV_ACTIVADO = true; // Cambiar a true para activar modo desarrollo

// ── Datos iniciales de prueba (misma estructura que la BD) ─────────
const DATOS_INICIALES = {
  telas: [
    {
      id_tela: "TEL001",
      nom_tela: "Algodón Pima Premium",
      composicion_tela: "100% Algodón Pima",
      ancho_util: 1.5,
      gramaje_tela: 120,
      precio_unitario_tela: 45000,
      ind_iva: true,
      ind_activa: true,
      nom_unidad_medida: "Metros",
      categorias: ["Ropa", "Accesorios"],
      colores: [
        { id_color_hexa: "FFFFFF", nom_color: "Blanco Puro" },
        { id_color_hexa: "000000", nom_color: "Negro Absoluto" },
        { id_color_hexa: "FFC0CB", nom_color: "Rosa Claro" },
      ],
    },
    {
      id_tela: "TEL002",
      nom_tela: "Seda Italiana",
      composicion_tela: "100% Seda Italiana",
      ancho_util: 1.4,
      gramaje_tela: 80,
      precio_unitario_tela: 85000,
      ind_iva: true,
      ind_activa: true,
      nom_unidad_medida: "Metros",
      categorias: ["Ropa"],
      colores: [
        { id_color_hexa: "FFFFFF", nom_color: "Blanco Puro" },
        { id_color_hexa: "000000", nom_color: "Negro Absoluto" },
        { id_color_hexa: "800080", nom_color: "Púrpura Real" },
      ],
    },
    {
      id_tela: "TEL003",
      nom_tela: "Lino Ecológico",
      composicion_tela: "100% Lino Orgánico",
      ancho_util: 1.6,
      gramaje_tela: 150,
      precio_unitario_tela: 52000,
      ind_iva: true,
      ind_activa: true,
      nom_unidad_medida: "Metros",
      categorias: ["Hogar", "Ropa"],
      colores: [
        { id_color_hexa: "F5F5DC", nom_color: "Beige Arena" },
        { id_color_hexa: "FFFFFF", nom_color: "Blanco Puro" },
      ],
    },
    {
      id_tela: "TEL004",
      nom_tela: "Poliéster Transpirable",
      composicion_tela: "100% Poliéster",
      ancho_util: 1.5,
      gramaje_tela: 200,
      precio_unitario_tela: 28000,
      ind_iva: true,
      ind_activa: true,
      nom_unidad_medida: "Rollos",
      categorias: ["Hogar"],
      colores: [
        { id_color_hexa: "FFFFFF", nom_color: "Blanco Puro" },
        { id_color_hexa: "000000", nom_color: "Negro Absoluto" },
        { id_color_hexa: "FF0000", nom_color: "Rojo Carmesí" },
      ],
    },
  ],
  almacenes: [
    {
      id_almacen: "ALM01",
      nom_almacen: "Bodega Principal",
      tipo_almacen: "PT",
      nit_pyme: "PYME900123456",
      id_ciudad: 1,
      nom_ciudad: "Bogotá",
      direccion_almacen: "Cra 10 # 20-30",
      telefono_almacen: "3001234567",
    },
    {
      id_almacen: "ALM02",
      nom_almacen: "Bodega Norte",
      tipo_almacen: "TR",
      nit_pyme: "PYME900123456",
      id_ciudad: 2,
      nom_ciudad: "Medellín",
      direccion_almacen: "Cl 45 # 12-08",
      telefono_almacen: "3007654321",
    },
  ],
  // NUEVO: catálogo de proveedores de prueba (TAB_PROVEEDORES simulada).
  // Vacío a propósito: así se puede probar el flujo real de "crear
  // proveedor desde el modal de Stock Inicial / Mis Almacenes".
  proveedores: [],
  // NUEVO: mismos departamentos que se esperan de
  // ../../php/api/departamentos.php (mismos ID_DEPARTAMENTO del schema real).
  departamentos: [
    { id_departamento: 11, nom_departamento: "Bogotá D.C." },
    { id_departamento: 5, nom_departamento: "Antioquia" },
    { id_departamento: 76, nom_departamento: "Valle del Cauca" },
    { id_departamento: 8, nom_departamento: "Atlántico" },
  ],
  // NUEVO: mismas ciudades que se esperan de ../../php/api/ciudades.php,
  // por si ese endpoint no está disponible en el entorno de pruebas.
  // Cada ciudad lleva su id_departamento para poder filtrar igual que
  // hace ciudades.php?id_departamento=X (flujo Departamento → Ciudad).
  ciudades: [
    { id_ciudad: 1, id_departamento: 11, nom_ciudad: "Bogotá", nom_departamento: "Bogotá D.C." },
    { id_ciudad: 2, id_departamento: 5, nom_ciudad: "Medellín", nom_departamento: "Antioquia" },
    { id_ciudad: 3, id_departamento: 76, nom_ciudad: "Cali", nom_departamento: "Valle del Cauca" },
    { id_ciudad: 4, id_departamento: 8, nom_ciudad: "Barranquilla", nom_departamento: "Atlántico" },
    { id_ciudad: 5, id_departamento: 5, nom_ciudad: "Envigado", nom_departamento: "Antioquia" },
  ],
  stock: [
    {
      id_almacen: "ALM01",
      id_tela: "TEL001",
      nom_tela: "Algodón Pima Premium",
      id_color_hexa: "FFFFFF",
      nom_color: "Blanco Puro",
      cantidad_en_stock: 150,
      stock_minimo: 20,
    },
    {
      id_almacen: "ALM01",
      id_tela: "TEL001",
      nom_tela: "Algodón Pima Premium",
      id_color_hexa: "000000",
      nom_color: "Negro Absoluto",
      cantidad_en_stock: 120,
      stock_minimo: 20,
    },
    {
      id_almacen: "ALM02",
      id_tela: "TEL002",
      nom_tela: "Seda Italiana",
      id_color_hexa: "FFFFFF",
      nom_color: "Blanco Puro",
      cantidad_en_stock: 80,
      stock_minimo: 15,
    },
    {
      id_almacen: "ALM01",
      id_tela: "TEL003",
      nom_tela: "Lino Ecológico",
      id_color_hexa: "F5F5DC",
      nom_color: "Beige Arena",
      cantidad_en_stock: 60,
      stock_minimo: 15,
    },
  ],
};

// ── Inicializar datos de desarrollo ───────────────────────────────────
function inicializarModoDev() {
  if (!localStorage.getItem(MODO_DEV_KEY)) {
    localStorage.setItem(MODO_DEV_KEY, JSON.stringify(DATOS_INICIALES));
    console.log("🔧 Modo desarrollo inicializado con datos de prueba");
  }
}

// ── Obtener datos de desarrollo ───────────────────────────────────────
function getDatosDev() {
  return JSON.parse(
    localStorage.getItem(MODO_DEV_KEY) || JSON.stringify(DATOS_INICIALES),
  );
}

// ── Guardar datos de desarrollo ───────────────────────────────────────
function guardarDatosDev(datos) {
  localStorage.setItem(MODO_DEV_KEY, JSON.stringify(datos));
}

// ── Login simulado (reemplaza a login.php) ────────────────────────────
function loginDev(correo, password) {
  const datos = getDatosDev();
  const usuario = datos.usuarios.find(
    (u) => u.correo === correo || u.nombre === correo,
  );

  if (!usuario) {
    return Promise.reject(new Error("Usuario no encontrado"));
  }

  if (!usuario.estado) {
    return Promise.reject(new Error("Cuenta inactiva"));
  }

  // En modo dev, cualquier contraseña funciona
  const sesion = {
    id: usuario.id,
    nombre: usuario.nombre,
    correo: usuario.correo,
    rol: usuario.rol,
  };

  localStorage.setItem("toriel_sesion", JSON.stringify(sesion));
  return Promise.resolve(sesion);
}

// ── Login restringido simulado (reemplaza a admin_login.php) ──────────
function loginRestringidoDev(correo, password) {
  const datos = getDatosDev();
  const usuario = datos.usuarios.find(
    (u) =>
      (u.correo === correo || u.nombre === correo) &&
      (u.rol === "admin" || u.rol === "pyme"),
  );

  if (!usuario) {
    return Promise.reject(new Error("Acceso denegado"));
  }

  if (!usuario.estado) {
    return Promise.reject(new Error("Cuenta inactiva"));
  }

  const sesion = {
    id: usuario.id,
    nombre: usuario.nombre,
    correo: usuario.correo,
    rol: usuario.rol,
  };

  localStorage.setItem("toriel_sesion", JSON.stringify(sesion));
  return Promise.resolve(sesion);
}

// ── Obtener telas simulado (reemplaza a obtener_telas.php) ─────────────
function obtenerTelasDev() {
  const datos = getDatosDev();
  return Promise.resolve({ ok: true, telas: datos.telas });
}

// ── Obtener tela por categoría simulado ───────────────────────────────
function obtenerTelasPorCategoriaDev(categoria) {
  const datos = getDatosDev();
  const telasFiltradas = datos.telas.filter((t) =>
    t.categorias.some((cat) => cat.toLowerCase() === categoria.toLowerCase()),
  );

  return Promise.resolve({
    ok: true,
    categoria: categoria,
    telas: telasFiltradas,
  });
}

// Misma lista/lógica de moderación que perfilpyme.js (contieneLenguajeInapropiado),
// repetida aquí porque este archivo se carga en páginas donde perfilpyme.js
// puede no estar presente todavía en ese momento.
const PALABRAS_PROHIBIDAS_DEV = [
  "puta", "puto", "mierda", "pendejo", "pendeja", "gonorrea", "malparido",
  "malparida", "hijueputa", "hpta", "marica", "maricon", "verga", "coño",
  "cabron", "cabrona", "imbecil", "idiota", "estupido", "estupida",
  "gilipollas", "zorra", "perra", "culiado", "culiada",
];
function contieneLenguajeInapropiadoDev(texto) {
  const norm = (texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/(.)\1{2,}/g, "$1")
    .replace(/\s/g, "");
  return PALABRAS_PROHIBIDAS_DEV.some((p) => norm.includes(p));
}

// ── Crear tela simulado (reemplaza a crear_tela.php) ──────────────────
function crearTelaDev(tela) {
  const datos = getDatosDev();

  // Verificar que no exista
  if (datos.telas.some((t) => t.id_tela === tela.id_tela)) {
    return Promise.reject(new Error("El ID de tela ya existe"));
  }

  // Mismas dos validaciones que el backend real: imagen obligatoria y
  // moderación de contenido. leerPayloadDesdeBody() marca __imagenAdjunta
  // cuando sí llegó un archivo en el FormData.
  if (!tela.__imagenAdjunta) {
    return Promise.reject(new Error("Debes adjuntar una foto de la tela."));
  }
  if (
    contieneLenguajeInapropiadoDev(tela.nom_tela) ||
    contieneLenguajeInapropiadoDev(tela.descripcion)
  ) {
    return Promise.reject(
      new Error("El nombre o la descripción contienen lenguaje no permitido."),
    );
  }

  // Agregar nueva tela
  datos.telas.push({
    id_tela: tela.id_tela,
    nom_tela: tela.nom_tela,
    composicion_tela: tela.composicion_tela,
    ancho_util: tela.ancho_util,
    gramaje_tela: tela.gramaje_tela,
    precio_unitario_tela: tela.precio_unitario_tela,
    ind_iva: tela.ind_iva,
    nom_unidad_medida:
      tela.id_unidad_medida === "MTR"
        ? "Metros"
        : tela.id_unidad_medida === "RLL"
          ? "Rollos"
          : tela.id_unidad_medida === "TRA"
            ? "Tiras"
            : "Bolsas",
    categorias: tela.categorias.map((id) =>
      id === 1
        ? "Ropa"
        : id === 2
          ? "Hogar"
          : id === 3
            ? "Accesorios"
            : "Industrial",
    ),
    colores: tela.colores.map((hex) => {
      const colores = {
        FFFFFF: "Blanco Puro",
        "000000": "Negro Absoluto",
        FF0000: "Rojo Carmesí",
        "0000FF": "Azul Real",
        "00FF00": "Verde Esmeralda",
        FFFF00: "Amarillo Oro",
        FFA500: "Naranja Vibrante",
        800080: "Púrpura Real",
        FFC0CB: "Rosa Claro",
        808080: "Gris Medio",
        "8B4513": "Marrón Cuero",
        F5F5DC: "Beige Arena",
      };
      return { id_color_hexa: hex, nom_color: colores[hex] || hex };
    }),
  });

  // Agregar stock inicial
  tela.colores.forEach((hex) => {
    datos.stock.push({
      id_almacen: tela.id_almacen,
      id_tela: tela.id_tela,
      nom_tela: tela.nom_tela,
      id_color_hexa: hex,
      nom_color: tela.colores.find((c) => c === hex) || hex,
      cantidad_en_stock: tela.stock_inicial,
      stock_minimo: tela.stock_minimo || 20,
    });
  });

  guardarDatosDev(datos);
  return Promise.resolve({
    ok: true,
    mensaje: "Tela creada exitosamente (modo dev)",
  });
}

// ── Obtener stock simulado ───────────────────────────────────────────
function obtenerStockDev() {
  const datos = getDatosDev();
  return Promise.resolve({ ok: true, stock: datos.stock });
}

// ── Obtener almacenes simulado (reemplaza a obtener_almacenes.php) ───
// Filtra por NIT_PYME del usuario logueado, igual que haría la BD real.
function obtenerAlmacenesDev() {
  const datos = getDatosDev();
  const sesion = JSON.parse(localStorage.getItem("toriel_sesion") || "null");
  const usuario = sesion
    ? datos.usuarios.find((u) => u.id === sesion.id)
    : null;
  const nitPyme = usuario ? usuario.nit_pyme : null;

  const almacenes = (datos.almacenes || []).filter(
    (a) => a.nit_pyme === nitPyme,
  );

  return Promise.resolve({ ok: true, almacenes: almacenes });
}

// ── Helper: NIT de la PYME logueada actualmente ────────────────────
function nitPymeSesionDev() {
  const datos = getDatosDev();
  const sesion = JSON.parse(localStorage.getItem("toriel_sesion") || "null");
  const usuario = sesion
    ? datos.usuarios.find((u) => u.id === sesion.id)
    : null;
  return usuario ? usuario.nit_pyme : null;
}

// ── Obtener proveedores simulado (reemplaza a obtener_proveedores.php) ─
function obtenerProveedoresDev() {
  const datos = getDatosDev();
  const nitPyme = nitPymeSesionDev();
  const proveedores = (datos.proveedores || []).filter(
    (p) => p.nit_pyme === nitPyme,
  );
  return Promise.resolve({ ok: true, proveedores: proveedores });
}

// ── Registrar proveedor simulado (reemplaza a registrar_proveedor.php) ─
function registrarProveedorDev(datos_) {
  const datos = getDatosDev();
  const nitPyme = nitPymeSesionDev();

  if (!nitPyme) {
    return Promise.reject(new Error("Sesión de empresa requerida."));
  }
  const idProveedor = (datos_.id_proveedor || "").trim();
  const nomProveedor = (datos_.nom_proveedor || "").trim();
  if (idProveedor === "" || nomProveedor === "" || !datos_.id_ciudad) {
    return Promise.reject(
      new Error("Falta el NIT, el nombre o la ciudad del proveedor."),
    );
  }
  if ((datos.proveedores || []).some((p) => p.id_proveedor === idProveedor)) {
    return Promise.reject(new Error("Ya existe un proveedor con ese NIT."));
  }

  const ciudad = (datos.ciudades || []).find(
    (c) => String(c.id_ciudad) === String(datos_.id_ciudad),
  );

  const proveedor = {
    id_proveedor: idProveedor,
    nom_proveedor: nomProveedor,
    nit_pyme: nitPyme,
    id_ciudad: Number(datos_.id_ciudad),
    nom_ciudad: ciudad ? ciudad.nom_ciudad : "",
    telefono_prov: datos_.telefono_prov || "",
    direccion_prov: datos_.direccion_prov || "",
    correo_prov: datos_.correo_prov || "",
  };

  datos.proveedores = datos.proveedores || [];
  datos.proveedores.push(proveedor);
  guardarDatosDev(datos);

  return Promise.resolve({
    ok: true,
    id_proveedor: proveedor.id_proveedor,
    nom_proveedor: proveedor.nom_proveedor,
  });
}

// ── Registrar almacén simulado (reemplaza a registrar_almacenes.php) ──
// Misma numeración ALM01, ALM02... por PYME que hace el backend real.
function registrarAlmacenDev(datos_) {
  const datos = getDatosDev();
  const nitPyme = nitPymeSesionDev();

  if (!nitPyme) {
    return Promise.reject(new Error("Sesión de empresa requerida."));
  }
  const nomAlmacen = (datos_.nom_almacen || "").trim();
  const tipoAlmacen = (datos_.tipo_almacen || "").toUpperCase();
  if (nomAlmacen === "" || !["PT", "TR"].includes(tipoAlmacen)) {
    return Promise.reject(
      new Error("Falta el nombre del almacén o el tipo (PT/TR) no es válido."),
    );
  }
  if (!datos_.id_ciudad || (datos_.direccion_almacen || "").trim() === "") {
    return Promise.reject(
      new Error("La ciudad y la dirección del almacén son obligatorias."),
    );
  }

  const propios = (datos.almacenes || []).filter(
    (a) => a.nit_pyme === nitPyme,
  );
  if (propios.some((a) => a.nom_almacen === nomAlmacen)) {
    return Promise.reject(new Error("Ya tienes un almacén con ese nombre."));
  }

  let maxNum = 0;
  propios.forEach((a) => {
    const m = /^ALM(\d{2})$/.exec(a.id_almacen);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  });
  const idAlmacen = "ALM" + String(maxNum + 1).padStart(2, "0");

  const ciudad = (datos.ciudades || []).find(
    (c) => String(c.id_ciudad) === String(datos_.id_ciudad),
  );

  datos.almacenes.push({
    id_almacen: idAlmacen,
    nom_almacen: nomAlmacen,
    tipo_almacen: tipoAlmacen,
    nit_pyme: nitPyme,
    id_ciudad: Number(datos_.id_ciudad),
    nom_ciudad: ciudad ? ciudad.nom_ciudad : "",
    direccion_almacen: (datos_.direccion_almacen || "").trim(),
    telefono_almacen: datos_.telefono_almacen || "",
  });
  guardarDatosDev(datos);

  return Promise.resolve({
    ok: true,
    id_almacen: idAlmacen,
    nom_almacen: nomAlmacen,
  });
}

// ── Ciudades simuladas (reemplaza a ../../php/api/ciudades.php) ───────
// Igual que el endpoint real: si se pasa id_departamento, filtra por ese
// departamento; si no, devuelve todas (comportamiento de respaldo).
function obtenerCiudadesDev(idDepartamento) {
  const datos = getDatosDev();
  let ciudades = datos.ciudades || [];
  if (idDepartamento) {
    ciudades = ciudades.filter(
      (c) => String(c.id_departamento) === String(idDepartamento),
    );
  }
  return Promise.resolve({ ok: true, ciudades: ciudades });
}

// ── Departamentos simulados (reemplaza a ../../php/api/departamentos.php) ─
function obtenerDepartamentosDev() {
  const datos = getDatosDev();
  return Promise.resolve({ ok: true, departamentos: datos.departamentos || [] });
}

// ── Desactivar / restaurar tela simulado (reemplaza a
//    desactivar_tela.php / restaurar_tela.php) ─────────────────────────
function desactivarTelaDev(idTela) {
  const datos = getDatosDev();
  const tela = datos.telas.find((t) => t.id_tela === idTela);
  if (!tela) return Promise.reject(new Error("Tela no encontrada."));
  tela.ind_activa = false;
  guardarDatosDev(datos);
  return Promise.resolve({ ok: true });
}

function restaurarTelaDev(idTela) {
  const datos = getDatosDev();
  const tela = datos.telas.find((t) => t.id_tela === idTela);
  if (!tela) return Promise.reject(new Error("Tela no encontrada."));
  tela.ind_activa = true;
  guardarDatosDev(datos);
  return Promise.resolve({ ok: true });
}

// ── Obtener una tela por id simulado (reemplaza a obtener_tela.php) ──
function obtenerTelaDev(idTela) {
  const datos = getDatosDev();
  const tela = datos.telas.find((t) => t.id_tela === idTela);

  if (!tela) {
    return Promise.reject(new Error("Tela no encontrada"));
  }

  return Promise.resolve({ ok: true, tela: tela });
}

// ── Actualizar tela simulado (reemplaza a actualizar_tela.php) ───────
function actualizarTelaDev(cambios) {
  const datos = getDatosDev();
  const tela = datos.telas.find((t) => t.id_tela === cambios.id_tela);

  if (!tela) {
    return Promise.reject(new Error("Tela no encontrada"));
  }

  if (cambios.nom_tela !== undefined) tela.nom_tela = cambios.nom_tela;
  if (cambios.precio_unitario_tela !== undefined)
    tela.precio_unitario_tela = cambios.precio_unitario_tela;
  if (cambios.ind_iva !== undefined) tela.ind_iva = cambios.ind_iva;
  if (cambios.descripcion_tela !== undefined)
    tela.descripcion_tela = cambios.descripcion_tela;

  // Mantener sincronizado el nombre de tela mostrado en el stock
  datos.stock.forEach((s) => {
    if (s.id_tela === tela.id_tela) s.nom_tela = tela.nom_tela;
  });

  guardarDatosDev(datos);
  return Promise.resolve({
    ok: true,
    mensaje: "Tela actualizada exitosamente (modo dev)",
  });
}

// ── Eliminar tela simulado (reemplaza a eliminar_tela.php) ───────────
function eliminarTelaDev(idTela) {
  const datos = getDatosDev();
  const existe = datos.telas.some((t) => t.id_tela === idTela);

  if (!existe) {
    return Promise.reject(new Error("Tela no encontrada"));
  }

  datos.telas = datos.telas.filter((t) => t.id_tela !== idTela);
  datos.stock = datos.stock.filter((s) => s.id_tela !== idTela);

  guardarDatosDev(datos);
  return Promise.resolve({
    ok: true,
    mensaje: "Tela eliminada exitosamente (modo dev)",
  });
}

// ── Leer el payload JSON de un body que puede ser FormData o string ───
// crear_tela.php / actualizar_tela.php reciben multipart/form-data con un
// campo "payload" (el JSON) y opcionalmente "imagen" (el archivo). Este
// helper deja el mock funcionando sin importar si options.body es un
// FormData (caso real, con o sin imagen) o un JSON string (por si algo
// más adelante vuelve a mandar JSON puro).
function leerPayloadDesdeBody(body) {
  if (body instanceof FormData) {
    const crudo = body.get("payload");
    const datos = JSON.parse(crudo || "{}");
    const archivo = body.get("imagen");
    if (archivo && archivo instanceof File && archivo.size > 0) {
      datos.__imagenAdjunta = archivo.name; // solo para simular "sí llegó imagen" en dev
    }
    return datos;
  }
  return JSON.parse(body || "{}");
}

// ── Interceptar fetch si está activado modo desarrollo ───────────────
if (MODO_DEV_ACTIVADO) {
  inicializarModoDev();

  const originalFetch = window.fetch;
  window.fetch = function (url, options) {
    console.log("🔧 [MODO DEV] Interceptando fetch:", url);

    // Login normal
    if (url.includes("login.php")) {
      const body = JSON.parse(options.body);
      return loginDev(body.correo, body.password).then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Login restringido (admin/PYME)
    if (url.includes("admin_login.php")) {
      const body = JSON.parse(options.body);
      return loginRestringidoDev(body.correo, body.password).then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Obtener telas (privado, panel PYME — "Mis Telas")
    // [CORRECCIÓN] el fetch real ahora apunta a obtener_telas_pyme.php
    // (ver corrección de nombre en perfilpyme.js), así que el check aquí
    // tiene que buscar ese nombre y no "obtener_telas.php" a secas —
    // si no, con la URL corregida el modo dev dejaría de interceptar esta
    // llamada y caería al fetch original (que sí intentaría ir al
    // servidor real y fallaría fuera de un backend PHP).
    if (url.includes("obtener_telas_pyme.php")) {
      return obtenerTelasDev().then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Obtener telas por categoría
    if (url.includes("telas_por_categoria.php")) {
      const urlObj = new URL(url, window.location.origin);
      const categoria = urlObj.searchParams.get("categoria");
      return obtenerTelasPorCategoriaDev(categoria).then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Crear tela
    // [CORRECCIÓN] crear_tela.php ahora recibe multipart/form-data (para
    // poder llevar la foto), no JSON puro: options.body es un objeto
    // FormData, no un string. Antes se hacía JSON.parse(options.body)
    // directo, y JSON.parse() convierte lo que le pasen a string primero
    // ("[object FormData]"), lo cual nunca es JSON válido → SyntaxError.
    // Ahora se lee el campo "payload" (el JSON real) desde dentro del
    // FormData, igual que hace crear_tela.php en el servidor real.
    if (url.includes("crear_tela.php")) {
      const body = leerPayloadDesdeBody(options.body);
      return crearTelaDev(body)
        .then((data) => {
          return new Response(JSON.stringify(data), {
            headers: { "Content-Type": "application/json" },
          });
        })
        .catch((err) => {
          // [CORRECCIÓN] antes un reject aquí no se convertía en Response,
          // así que perfilpyme.js nunca llegaba a leer data.mensaje y
          // mostraba siempre "Error de conexión" en vez del motivo real
          // (p. ej. "Debes adjuntar una foto de la tela.").
          return new Response(
            JSON.stringify({ ok: false, mensaje: err.message }),
            { status: 422, headers: { "Content-Type": "application/json" } },
          );
        });
    }

    // Obtener stock
    if (url.includes("obtener_stock.php")) {
      return obtenerStockDev().then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Obtener almacenes (de la PYME logueada)
    if (url.includes("obtener_almacenes.php")) {
      return obtenerAlmacenesDev().then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Obtener una tela puntual (ojo: debe ir ANTES de "obtener_telas.php"
    // sería un problema si el nombre coincidiera, pero "obtener_tela.php"
    // sin la "s" no hace match con "obtener_telas.php", así que es seguro)
    if (url.includes("obtener_tela.php")) {
      const urlObj = new URL(url, window.location.origin);
      const idTela = urlObj.searchParams.get("id");
      return obtenerTelaDev(idTela).then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Actualizar tela
    // [CORRECCIÓN] mismo caso que crear_tela.php: actualizar_tela.php
    // también manda FormData (para poder reemplazar la foto), así que hay
    // que sacar el payload de ahí en vez de JSON.parse(options.body).
    if (url.includes("actualizar_tela.php")) {
      const body = leerPayloadDesdeBody(options.body);
      return actualizarTelaDev(body).then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Eliminar tela
    if (url.includes("eliminar_tela.php")) {
      const body = JSON.parse(options.body);
      return eliminarTelaDev(body.id_tela).then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Desactivar tela (reversible; reemplazó a eliminar_tela.php)
    if (url.includes("desactivar_tela.php")) {
      const body = JSON.parse(options.body);
      return desactivarTelaDev(body.id_tela)
        .then((data) => {
          return new Response(JSON.stringify(data), {
            headers: { "Content-Type": "application/json" },
          });
        })
        .catch((err) => {
          return new Response(
            JSON.stringify({ ok: false, mensaje: err.message }),
            { status: 404, headers: { "Content-Type": "application/json" } },
          );
        });
    }

    // Restaurar tela
    if (url.includes("restaurar_tela.php")) {
      const body = JSON.parse(options.body);
      return restaurarTelaDev(body.id_tela)
        .then((data) => {
          return new Response(JSON.stringify(data), {
            headers: { "Content-Type": "application/json" },
          });
        })
        .catch((err) => {
          return new Response(
            JSON.stringify({ ok: false, mensaje: err.message }),
            { status: 404, headers: { "Content-Type": "application/json" } },
          );
        });
    }

    // Obtener proveedores (de la PYME logueada)
    if (url.includes("obtener_proveedores.php")) {
      return obtenerProveedoresDev().then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Registrar proveedor
    if (url.includes("registrar_proveedor.php")) {
      const body = JSON.parse(options.body);
      return registrarProveedorDev(body)
        .then((data) => {
          return new Response(JSON.stringify(data), {
            headers: { "Content-Type": "application/json" },
          });
        })
        .catch((err) => {
          return new Response(
            JSON.stringify({ ok: false, mensaje: err.message }),
            { status: 422, headers: { "Content-Type": "application/json" } },
          );
        });
    }

    // Registrar almacén
    // OJO: el check debe ir ANTES de "obtener_almacenes.php" en cuanto a
    // orden de lectura no importa (los nombres no coinciden como
    // substring uno del otro), pero sí debe existir — antes no había
    // ningún bloque para este endpoint y la petición caía al fetch
    // original, que no tiene backend PHP real en este entorno → 404.
    if (url.includes("registrar_almacenes.php")) {
      const body = JSON.parse(options.body);
      return registrarAlmacenDev(body)
        .then((data) => {
          return new Response(JSON.stringify(data), {
            headers: { "Content-Type": "application/json" },
          });
        })
        .catch((err) => {
          return new Response(
            JSON.stringify({ ok: false, mensaje: err.message }),
            { status: 422, headers: { "Content-Type": "application/json" } },
          );
        });
    }

    // Ciudades (catálogo compartido para selects de almacén/proveedor)
    if (url.includes("ciudades.php")) {
      const urlObj = new URL(url, window.location.origin);
      const idDepartamento = urlObj.searchParams.get("id_departamento");
      return obtenerCiudadesDev(idDepartamento).then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Departamentos (paso previo a elegir ciudad)
    if (url.includes("departamentos.php")) {
      return obtenerDepartamentosDev().then((data) => {
        return new Response(JSON.stringify(data), {
          headers: { "Content-Type": "application/json" },
        });
      });
    }

    // Para otros endpoints, usar fetch original
    return originalFetch(url, options);
  };

  console.log("🔧 MODO DESARROLLO ACTIVADO - Usando localStorage");
}