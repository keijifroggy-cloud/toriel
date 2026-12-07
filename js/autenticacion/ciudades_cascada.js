// ============================================================
//  ciudades_cascada.js — TORIEL
//  Llena en cascada los <select> de Departamento -> Ciudad
// ============================================================

(function () {
  "use strict";

  // Ruta correcta para tus endpoints PHP
  const API_BASE = "../../php/api";  // ← Asegúrate que esta ruta sea correcta

  const PARES_CASCADA = [
    { depId: "regDepartamento", ciudadId: "regCiudad" },
    { depId: "pymeDepartamento", ciudadId: "pymeCiudad" },
    // checkout (carrito.html): esta es la única pareja que necesita
    // autocompletar el código postal, por eso lleva postalId.
    { depId: "envioDepartamento", ciudadId: "envioCiudad", postalId: "envioPostal" },
  ];

  async function obtenerJSON(url) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} al llamar ${url}`);
      }
      const data = await resp.json();
      if (!data.ok) {
        throw new Error(data.mensaje || "Respuesta no-ok del servidor");
      }
      return data;
    } catch (error) {
      console.error("Error en obtenerJSON:", error);
      throw error;
    }
  }

  function poblarSelect(select, opciones, placeholder) {
    select.innerHTML = "";
    const optPlaceholder = document.createElement("option");
    optPlaceholder.value = "";
    optPlaceholder.textContent = placeholder;
    select.appendChild(optPlaceholder);

    opciones.forEach((op) => {
      const option = document.createElement("option");
      option.value = op.value;
      option.textContent = op.label;
      // [CORRECCIÓN] El código postal viaja en el propio <option> (data-postal),
      // no se pedía ni se guardaba en ningún lado. Se guarda aquí para poder
      // leerlo al momento en que el usuario selecciona la ciudad.
      if (op.postal) option.dataset.postal = op.postal;
      select.appendChild(option);
    });
  }

  async function cargarDepartamentos(selectDep) {
    try {
      const data = await obtenerJSON(`${API_BASE}/departamentos.php`);
      const opciones = data.departamentos.map((d) => ({
        value: d.id_departamento,
        label: d.nom_departamento,
      }));
      poblarSelect(selectDep, opciones, "Selecciona tu departamento…");
      return true;
    } catch (err) {
      console.error("TORIEL: no se pudieron cargar los departamentos", err);
      poblarSelect(selectDep, [], "Error: No se pudo cargar la lista");
      return false;
    }
  }

  async function cargarCiudades(selectCiudad, idDepartamento) {
    selectCiudad.disabled = true;

    if (!idDepartamento) {
      poblarSelect(selectCiudad, [], "Primero selecciona un departamento…");
      selectCiudad.disabled = false;
      return;
    }

    poblarSelect(selectCiudad, [], "Cargando ciudades…");

    try {
      const data = await obtenerJSON(
        `${API_BASE}/ciudades.php?id_departamento=${encodeURIComponent(idDepartamento)}`
      );
      const opciones = data.ciudades.map((c) => ({
        value: c.id_ciudad,
        label: c.nom_ciudad,
        // ciudades.php devuelve VAL_ZIP (TAB_CIUDADES) como "cod_postal".
        postal: c.cod_postal ?? "",
      }));
      poblarSelect(selectCiudad, opciones, "Selecciona tu ciudad…");
      selectCiudad.disabled = false;
    } catch (err) {
      console.error("TORIEL: no se pudieron cargar las ciudades", err);
      poblarSelect(selectCiudad, [], "Error: No se pudo cargar la lista");
      selectCiudad.disabled = false;
    }
  }

  function inicializarPar(depId, ciudadId, postalId) {
    const selectDep = document.getElementById(depId);
    const selectCiudad = document.getElementById(ciudadId);
    const inputPostal = postalId ? document.getElementById(postalId) : null;

    // Cada página solo tiene su propio par de selects: si no está ninguno, es normal.
    if (!selectDep && !selectCiudad) return;

    if (!selectDep || !selectCiudad) {
      console.warn(`No se encontraron los selects: ${depId}, ${ciudadId}`);
      return;
    }

    // Cargar departamentos al inicio
    cargarDepartamentos(selectDep);

    // Evento para cargar ciudades al cambiar departamento
    selectDep.addEventListener("change", () => {
      // Al cambiar de departamento la ciudad ya no es válida, así que
      // tampoco lo es el postal que hubiera quedado de una selección previa.
      if (inputPostal) inputPostal.value = "";
      cargarCiudades(selectCiudad, selectDep.value);
    });

    if (inputPostal) {
      selectCiudad.addEventListener("change", () => {
        const opcionSeleccionada = selectCiudad.selectedOptions[0];
        inputPostal.value = opcionSeleccionada?.dataset.postal || "";
      });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    console.log("Inicializando cascada departamento-ciudad...");
    PARES_CASCADA.forEach(({ depId, ciudadId, postalId }) =>
      inicializarPar(depId, ciudadId, postalId)
    );
  });
})();