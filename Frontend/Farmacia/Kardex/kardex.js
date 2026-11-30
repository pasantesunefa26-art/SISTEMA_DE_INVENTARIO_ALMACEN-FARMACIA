/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Farmacia/Kardex/kardex.js
 * ----------------------------------------------------------------------------
 * Lógica de consulta del Kardex de Farmacia.
 *
 * RESPONSABILIDADES
 * - Verificar sesión, departamento, rol, contexto autorizado y permisos antes
 *   de consultar o exportar.
 * - Consultar medicamentos y lotes reales mediante la conexión centralizada de
 *   Farmacia (sin catálogos estáticos, FEFO ni selección automática de lotes).
 * - Consultar al backend el historial cronológico de movimientos de Inventario
 *   Mayor, Inventario Detal y vista consolidada, respetando la vinculación de
 *   las transferencias internas Mayor → Detal.
 * - Mostrar saldos, totales y detalles calculados/confirmados por el backend.
 *   Este archivo nunca reconstruye saldos definitivos ni modifica movimientos.
 * - Aplicar filtros combinables, paginación del servidor y exportación
 *   autorizada, esperando siempre confirmación real del servidor.
 *
 * REGLAS DE NEGOCIO RESPETADAS
 * - El Kardex es de solo lectura: no edita, elimina ni altera movimientos
 *   confirmados, saldos, fechas históricas ni usuarios responsables.
 * - Las correcciones y anulaciones se muestran como movimientos vinculados al
 *   original, conservando ambos registros en el historial.
 * - En la vista consolidada, una transferencia Mayor → Detal aparece como
 *   salida en Mayor y entrada en Detal con identificador común; no se cuenta
 *   como recepción externa, donación ni salida a destinatario externo, y no
 *   altera artificialmente la existencia global.
 * - La Bitácora General de SuperAdmin es un módulo independiente.
 *
 * DEPENDENCIAS / CONTRATO DE INTEGRACIÓN
 * - ../../Compartidos/JS/base.js
 * - ../../Compartidos/JS/validaciones.js
 * - ../../Compartidos/JS/listas-buscables.js
 * - ../../Compartidos/JS/control-sesion.js
 * - Conexión centralizada obligatoria:
 *     ../../../conexiones/frontend/farmacia.conexion.js
 *
 * Si la conexión o algún método aún no existe, se documenta el contrato
 * esperado y se informa la dependencia sin simular medicamentos, lotes,
 * movimientos, saldos ni resultados de exportación.
 * ============================================================================
 */

import * as base from '../../Compartidos/JS/base.js';
import * as validaciones from '../../Compartidos/JS/validaciones.js';
import * as listasBuscables from '../../Compartidos/JS/listas-buscables.js';
import * as controlSesion from '../../Compartidos/JS/control-sesion.js';

/** Conexión centralizada de Farmacia (sin duplicar solicitudes HTTP aquí). */
const MODULO_CONEXION = '../../../conexiones/frontend/farmacia.conexion.js';

/** Tamaño de página solicitado al servidor; el backend puede ajustarlo. */
const TAMANO_PAGINA = 20;

/**
 * Contrato esperado de la conexión centralizada (nombres candidatos).
 * El módulo resuelve el primero disponible y nunca inventa endpoints propios.
 */
const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosKardex',
    'obtenerPermisosKardex',
    'verificarPermisosKardex',
  ],
  permisoExportar: [
    'consultarPermisoExportacionKardex',
    'puedeExportarKardex',
    'verificarPermisoExportacionKardex',
  ],
  medicamentos: [
    'consultarMedicamentos',
    'buscarMedicamentos',
    'listarMedicamentos',
    'obtenerMedicamentos',
  ],
  lotesPorMedicamento: [
    'consultarLotesPorMedicamento',
    'consultarLotesKardex',
    'obtenerLotesPorMedicamento',
    'listarLotesPorMedicamento',
  ],
  tiposMovimiento: [
    'consultarTiposMovimientoKardex',
    'obtenerTiposMovimientoKardex',
    'consultarTiposMovimientoFarmacia',
  ],
  usuarios: [
    'consultarUsuariosKardex',
    'obtenerUsuariosKardex',
    'consultarUsuariosFarmacia',
  ],
  estados: [
    'consultarEstadosKardex',
    'obtenerEstadosKardex',
  ],
  soporteConsolidada: [
    'consultarSoporteVistaConsolidadaKardex',
    'obtenerSoporteVistaConsolidadaKardex',
    'consultarConfiguracionKardex',
  ],
  resumen: [
    'consultarResumenKardex',
    'obtenerResumenKardex',
    'consultarSaldosKardex',
  ],
  movimientos: [
    'consultarMovimientosKardex',
    'obtenerMovimientosKardex',
    'consultarKardex',
    'listarMovimientosKardex',
  ],
  detalle: [
    'consultarDetalleMovimientoKardex',
    'obtenerDetalleMovimientoKardex',
    'consultarDetalleKardex',
  ],
  exportar: [
    'exportarKardex',
    'generarExportacionKardex',
    'solicitarExportacionKardex',
  ],
});

const IDS = Object.freeze({
  formFiltros: 'form-filtros-kardex',
  mensaje: 'mensaje-kardex',
  inventario: 'filtro-inventario-kardex',
  medicamento: 'campo-medicamento-kardex',
  lote: 'campo-lote-kardex',
  todosLotes: 'ambito-todos-lotes-kardex',
  loteEspecifico: 'ambito-lote-especifico-kardex',
  fechaInicio: 'filtro-fecha-inicio-kardex',
  fechaFin: 'filtro-fecha-fin-kardex',
  tipoMovimiento: 'filtro-tipo-movimiento-kardex',
  usuario: 'filtro-usuario-kardex',
  documento: 'filtro-documento-kardex',
  filtroLote: 'filtro-lote-kardex',
  estado: 'filtro-estado-kardex',
  btnBuscar: 'btn-buscar-kardex',
  btnLimpiar: 'btn-limpiar-kardex',
  btnExportar: 'btn-exportar-kardex',
  tabla: 'tabla-kardex',
  paginacion: 'paginacion-kardex',
  modal: 'modal-detalle-movimiento',
  modalCerrar: 'modal-detalle-movimiento-cerrar',
  modalAceptar: 'modal-detalle-movimiento-aceptar',
  modalEstado: 'modal-detalle-movimiento-estado-carga',
  resumenInicial: 'kardex-existencia-inicial',
  resumenEntradas: 'kardex-total-entradas',
  resumenSalidas: 'kardex-total-salidas',
  resumenTransferencias: 'kardex-total-transferencias',
  resumenAjustes: 'kardex-total-ajustes',
  resumenFinal: 'kardex-existencia-final',
  resumenMovimientos: 'kardex-total-movimientos',
});

const estado = {
  conexion: null,
  conexionDisponible: false,
  usuario: null,
  rol: '',
  departamento: '',
  contexto: null,
  permisos: {
    puedeConsultar: null,
    puedeExportar: null,
  },
  listaMedicamentos: null,
  listaLotes: null,
  medicamentoSeleccionado: null,
  loteSeleccionado: null,
  catalogos: {
    tiposMovimiento: [],
    usuarios: [],
    estados: [],
  },
  soporteConsolidada: null,
  consultando: false,
  exportando: false,
  consultado: false,
  filtros: {
    inventario: 'CONSOLIDADA',
    medicamentoId: '',
    medicamentoCodigo: '',
    medicamentoNombre: '',
    loteId: '',
    numeroLote: '',
    todosLotes: true,
    fechaInicial: '',
    fechaFinal: '',
    tipoMovimiento: '',
    usuario: '',
    documento: '',
    estado: '',
  },
  historial: {
    items: [],
    pagina: 1,
    tamano: TAMANO_PAGINA,
    total: 0,
    totalPaginas: 1,
  },
  ultimoError: null,
};

const dom = {};

/* -------------------------------------------------------------------------- */
/* Utilidades DOM y formato                                                   */
/* -------------------------------------------------------------------------- */

function $(id) {
  return base.obtenerElementoPorId(id) || document.getElementById(id);
}

function cacheDom() {
  Object.values(IDS).forEach((id) => {
    if (!dom[id]) dom[id] = $(id);
  });
  dom.tbody = dom[IDS.tabla]?.querySelector('tbody') || null;
  dom.modalDialogo = dom[IDS.modal]?.querySelector('.app-modal__dialogo') || null;
  dom.opcionConsolidada = dom[IDS.inventario]?.querySelector('option[value="CONSOLIDADA"]') || null;
}

function normalizarTexto(valor) {
  return valor === undefined || valor === null ? '' : String(valor).trim();
}

function esObjeto(valor) {
  return Object.prototype.toString.call(valor) === '[object Object]';
}

function valorDe(obj, claves, defecto = undefined) {
  if (!obj || typeof obj !== 'object') return defecto;
  for (const clave of claves) {
    const valor = obj[clave];
    if (valor !== undefined && valor !== null && valor !== '') return valor;
    if (valor === 0 || valor === false) return valor;
  }
  return defecto;
}

function aNumero(valor) {
  if (valor === '' || valor === null || valor === undefined) return null;
  const n = Number(String(valor).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function formatearTexto(valor) {
  const t = normalizarTexto(valor);
  return t === '' ? '—' : t;
}

function formatearNumero(valor) {
  const n = aNumero(valor);
  return n === null ? '—' : String(n);
}

function formatearFecha(valor) {
  const t = normalizarTexto(valor);
  if (!t) return '—';
  if (typeof base.formatearFecha === 'function') {
    try {
      const f = base.formatearFecha(valor);
      if (f) return f;
    } catch (_) { /* conservar el valor devuelto por el backend */ }
  }
  return t;
}

function formatearFechaHora(valor) {
  const t = normalizarTexto(valor);
  if (!t) return '—';
  if (typeof base.formatearFechaHora === 'function') {
    try {
      const f = base.formatearFechaHora(valor);
      if (f) return f;
    } catch (_) { /* conservar el valor devuelto por el backend */ }
  }
  return t;
}

function limpiarContenedorMensajes() {
  const cont = dom[IDS.mensaje];
  if (!cont) return;
  if (typeof base.limpiarMensajes === 'function') base.limpiarMensajes(cont);
  else cont.innerHTML = '';
}

function mostrarMensaje(tipo, texto, opciones = {}) {
  const cont = dom[IDS.mensaje];
  if (!cont) return;
  if (opciones.reemplazar !== false) limpiarContenedorMensajes();
  if (typeof base.mostrarMensaje === 'function') {
    base.mostrarMensaje(texto, { tipo, contenedor: cont, reemplazar: false, duracion: 0 });
    return;
  }
  const alerta = document.createElement('div');
  alerta.className = `app-alerta app-alerta--${tipo || 'info'} app-farmacia-kardex-mensaje`;
  alerta.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  alerta.textContent = texto;
  cont.appendChild(alerta);
}

function mostrarError(texto, opciones = {}) { mostrarMensaje('error', texto, opciones); }
function mostrarExito(texto, opciones = {}) { mostrarMensaje('exito', texto, opciones); }
function mostrarInfo(texto, opciones = {}) { mostrarMensaje('info', texto, opciones); }
function mostrarAdvertencia(texto, opciones = {}) { mostrarMensaje('advertencia', texto, opciones); }

function establecerTexto(id, valor) {
  const el = $(id);
  if (!el) return;
  const texto = formatearTexto(valor);
  if (typeof base.establecerTexto === 'function') base.establecerTexto(el, texto);
  else el.textContent = texto;
}

function limpiarTabla(tbody, columnas, titulo, texto) {
  if (!tbody) return;
  tbody.innerHTML = '';
  const tr = document.createElement('tr');
  tr.className = 'app-tabla__fila';
  const td = document.createElement('td');
  td.colSpan = columnas;
  td.className = 'app-tabla__celda app-tabla__celda--estado';
  const wrap = document.createElement('div');
  wrap.className = 'app-tabla__estado-vacio';
  const p1 = document.createElement('p');
  p1.className = 'app-tabla__estado-vacio-titulo';
  p1.textContent = titulo;
  const p2 = document.createElement('p');
  p2.className = 'app-tabla__estado-vacio-texto';
  p2.textContent = texto;
  wrap.append(p1, p2);
  td.appendChild(wrap);
  tr.appendChild(td);
  tbody.appendChild(tr);
}

/* -------------------------------------------------------------------------- */
/* Conexión centralizada (contrato esperado, sin endpoints inventados)        */
/* -------------------------------------------------------------------------- */

function resolverMetodo(clave) {
  const fuente = estado.conexion || {};
  for (const nombre of CONTRATO_CONEXION[clave] || []) {
    if (typeof fuente[nombre] === 'function') return { nombre, fn: fuente[nombre].bind(fuente) };
    if (fuente.default && typeof fuente.default[nombre] === 'function') {
      return { nombre, fn: fuente.default[nombre].bind(fuente.default) };
    }
  }
  return null;
}

async function cargarConexion() {
  try {
    const modulo = await import(MODULO_CONEXION);
    const conexion = modulo?.default || modulo?.farmaciaConexion || modulo?.conexionFarmacia || modulo;
    if (conexion && typeof conexion === 'object') {
      estado.conexion = conexion;
      estado.conexionDisponible = true;
      return true;
    }
  } catch (error) {
    console.warn('[kardex] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
  }
  estado.conexion = null;
  estado.conexionDisponible = false;
  return false;
}

function mensajeConexion(clave) {
  const candidatos = (CONTRATO_CONEXION[clave] || []).join(', ');
  return `No se pudo completar la operación porque la conexión centralizada de Farmacia no está disponible o no implementa el método requerido (${candidatos || 'contrato no definido'}). Verifique ${MODULO_CONEXION}.`;
}

async function invocarConexion(clave, ...args) {
  if (!estado.conexionDisponible || !estado.conexion) {
    const error = new Error(mensajeConexion(clave));
    error.codigo = 'CONEXION_NO_DISPONIBLE';
    throw error;
  }
  const metodo = resolverMetodo(clave);
  if (!metodo) {
    const error = new Error(mensajeConexion(clave));
    error.codigo = 'METODO_NO_DISPONIBLE';
    throw error;
  }
  return metodo.fn(...args);
}

function extraerLista(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta;
  if (!esObjeto(respuesta)) return [];
  const candidatos = [...claves, 'data', 'items', 'contenido', 'content', 'resultados', 'registros', 'lista', 'movimientos', 'rows'];
  for (const c of candidatos) {
    const valor = respuesta[c];
    if (Array.isArray(valor)) return valor;
    if (esObjeto(valor) && Array.isArray(valor.items)) return valor.items;
    if (esObjeto(valor) && Array.isArray(valor.content)) return valor.content;
  }
  return [];
}

function extraerObjeto(respuesta) {
  if (!esObjeto(respuesta)) return respuesta ?? null;
  if (Array.isArray(respuesta)) return null;
  if (esObjeto(respuesta.data) && !Array.isArray(respuesta.data)) return respuesta.data;
  if (esObjeto(respuesta.resultado) && !Array.isArray(respuesta.resultado)) return respuesta.resultado;
  return respuesta;
}

function extraerInconsistencias(respuesta) {
  const obj = extraerObjeto(respuesta);
  if (!obj) return [];
  const valor = valorDe(obj, ['inconsistencias', 'advertencias', 'errores', 'warnings'], []);
  if (Array.isArray(valor)) return valor.map((v) => normalizarTexto(v)).filter(Boolean);
  if (typeof valor === 'string' && normalizarTexto(valor)) return [normalizarTexto(valor)];
  return [];
}

/* -------------------------------------------------------------------------- */
/* Sesión, acceso y permisos                                                  */
/* -------------------------------------------------------------------------- */

function esSuperAdmin() {
  return estado.rol === (controlSesion.ROLES?.SUPERADMIN || 'SUPERADMIN');
}

function esFarmacia() {
  return estado.departamento === (controlSesion.DEPARTAMENTOS?.FARMACIA || 'FARMACIA');
}

function esAlmacen() {
  return estado.departamento === (controlSesion.DEPARTAMENTOS?.ALMACEN || 'ALMACEN') ||
    estado.rol === (controlSesion.ROLES?.JEFE_ALMACEN || 'JEFE_ALMACEN') ||
    estado.rol === (controlSesion.ROLES?.TRABAJADOR_ALMACEN || 'TRABAJADOR_ALMACEN');
}

function contextoFarmaciaAutorizado() {
  const fuentes = [
    estado.departamento,
    estado.contexto?.departamento,
    estado.contexto?.farmacia,
    estado.usuario?.departamento,
    estado.usuario?.contexto?.departamento,
  ];
  return fuentes.some((valor) => normalizarTexto(valor).toUpperCase() === 'FARMACIA');
}

async function verificarAcceso() {
  try {
    if (typeof controlSesion.verificarSesionAntesDeAcceder === 'function') {
      const resultado = await controlSesion.verificarSesionAntesDeAcceder({ redirigir: true });
      estado.usuario = resultado?.usuario || controlSesion.obtenerUsuarioActual?.() || null;
      estado.rol = normalizarTexto(resultado?.rol || controlSesion.obtenerRolUsuario?.(estado.usuario)).toUpperCase();
      estado.departamento = normalizarTexto(resultado?.departamento || controlSesion.obtenerDepartamentoUsuario?.(estado.usuario)).toUpperCase();
      estado.contexto = resultado?.contexto || resultado?.contextoFarmacia || estado.usuario?.contexto || null;
    } else {
      const usuario = controlSesion.obtenerUsuarioActual?.() || controlSesion.obtenerDatosSesionSegura?.()?.usuario || null;
      estado.usuario = usuario;
      estado.rol = normalizarTexto(controlSesion.obtenerRolUsuario?.(usuario)).toUpperCase();
      estado.departamento = normalizarTexto(controlSesion.obtenerDepartamentoUsuario?.(usuario)).toUpperCase();
      estado.contexto = usuario?.contexto || null;
      if (!usuario || !estado.rol) throw new Error('Sesión no válida.');
    }

    if (esAlmacen()) {
      mostrarError('Acceso no autorizado. El Kardex de Farmacia no está disponible para usuarios de Almacén.');
      bloquearFormulario(true);
      return false;
    }

    const accesoFarmacia = esFarmacia() || (esSuperAdmin() && contextoFarmaciaAutorizado());
    if (!accesoFarmacia) {
      mostrarError('Acceso no autorizado. Se requiere un usuario de Farmacia o SuperAdmin con contexto autorizado de Farmacia.');
      bloquearFormulario(true);
      return false;
    }

    await consultarPermisos();
    if (estado.permisos.puedeConsultar === false) {
      mostrarError('Su usuario no tiene permisos para consultar el Kardex de Farmacia.');
      bloquearFormulario(true);
      return false;
    }

    return true;
  } catch (error) {
    console.error('[kardex] Error de acceso/sesión:', error);
    mostrarError('No se pudo validar la sesión o los permisos. Inicie sesión nuevamente.');
    bloquearFormulario(true);
    return false;
  }
}

async function consultarPermisos() {
  try {
    const resp = await invocarConexion('permisos', {
      modulo: 'FARMACIA',
      operacion: 'CONSULTAR_KARDEX',
      usuario: estado.usuario,
      rol: estado.rol,
      departamento: estado.departamento,
    });
    const obj = extraerObjeto(resp) || {};
    if (obj.puedeConsultar !== undefined) estado.permisos.puedeConsultar = Boolean(obj.puedeConsultar);
    if (obj.puedeExportar !== undefined) estado.permisos.puedeExportar = Boolean(obj.puedeExportar);
  } catch (_) {
    // Permiso desconocido: la interfaz no asume autorización para exportar.
    estado.permisos.puedeConsultar = null;
    estado.permisos.puedeExportar = null;
  }
  await resolverPermisoExportacion();
  aplicarPermisosUI();
}

async function resolverPermisoExportacion() {
  if (estado.permisos.puedeExportar !== null && estado.permisos.puedeExportar !== undefined) return;
  try {
    const resp = await invocarConexion('permisoExportar', {
      modulo: 'FARMACIA',
      operacion: 'EXPORTAR_KARDEX',
      usuario: estado.usuario,
      rol: estado.rol,
      departamento: estado.departamento,
    });
    if (typeof resp === 'boolean') estado.permisos.puedeExportar = resp;
    else {
      const obj = extraerObjeto(resp) || resp || {};
      estado.permisos.puedeExportar = Boolean(valorDe(obj, ['permitido', 'puede', 'puedeExportar', 'autorizado'], false));
    }
  } catch (_) {
    estado.permisos.puedeExportar = false;
  }
}

function aplicarPermisosUI() {
  const btn = dom[IDS.btnExportar];
  if (btn) {
    const permitido = estado.permisos.puedeExportar === true;
    btn.hidden = !permitido;
    if (permitido) btn.removeAttribute('aria-hidden');
    else btn.setAttribute('aria-hidden', 'true');
  }
  if (estado.permisos.puedeConsultar === false) {
    if (dom[IDS.btnBuscar]) {
      dom[IDS.btnBuscar].disabled = true;
      dom[IDS.btnBuscar].setAttribute('aria-disabled', 'true');
    }
  }
}

function bloquearFormulario(bloquear) {
  const form = dom[IDS.formFiltros];
  if (!form) return;
  Array.from(form.elements || []).forEach((el) => {
    if (bloquear) {
      el.disabled = true;
      el.setAttribute('aria-disabled', 'true');
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Medicamentos y lotes (solo registros reales, selección manual)             */
/* -------------------------------------------------------------------------- */

function obtenerIdMedicamento(item) {
  return valorDe(item, ['id', 'idMedicamento', 'medicamentoId', 'codigo', 'codigoMedicamento', 'uuid']);
}

function etiquetaMedicamento(item) {
  const nombre = valorDe(item, ['nombre', 'nombreMedicamento', 'descripcion', 'medicamento'], '');
  const codigo = valorDe(item, ['codigo', 'codigoMedicamento'], '');
  if (nombre && codigo) return `${nombre} (${codigo})`;
  return nombre || codigo || 'Medicamento';
}

async function proveedorMedicamentos({ query } = {}) {
  try {
    const resp = await invocarConexion('medicamentos', {
      busqueda: normalizarTexto(query),
      nombre: normalizarTexto(query),
      codigo: normalizarTexto(query),
      soloExistentes: true,
      modulo: 'FARMACIA',
      contexto: 'KARDEX',
    });
    return extraerLista(resp, ['medicamentos', 'productos', 'items']);
  } catch (error) {
    console.warn('[kardex] No se pudieron consultar medicamentos:', error);
    mostrarAdvertencia('No se pudo consultar el catálogo de medicamentos. Verifique la conexión centralizada.', { reemplazar: false });
    return [];
  }
}

function limpiarSeleccionLote() {
  estado.loteSeleccionado = null;
  if (estado.listaLotes) {
    estado.listaLotes.seleccionado = null;
    if (estado.listaLotes.input) estado.listaLotes.input.value = '';
  }
}

function onMedicamentoSeleccionado(item) {
  estado.medicamentoSeleccionado = item || null;
  limpiarSeleccionLote();

  const medId = obtenerIdMedicamento(item);
  if (estado.listaLotes) {
    estado.listaLotes.setContexto({
      medicamentoId: medId,
      medicamento: item,
      inventario: estado.filtros.inventario,
    });
    estado.listaLotes.limpiar();
    estado.listaLotes.setDisabled(!medId || estado.filtros.todosLotes);
    if (medId && !estado.filtros.todosLotes) estado.listaLotes.ejecutarBusqueda('');
  }
}

function obtenerIdLote(item) {
  return valorDe(item, ['id', 'idLote', 'loteId', 'identificadorLote', 'numeroLote', 'lote', 'codigoLote']);
}

function obtenerIdMedicamentoDeLote(item) {
  return valorDe(item, ['idMedicamento', 'medicamentoId', 'productoId', 'idProducto']);
}

async function proveedorLotes({ query } = {}) {
  const med = estado.medicamentoSeleccionado;
  const medId = obtenerIdMedicamento(med);
  if (!medId || estado.filtros.todosLotes) return [];

  const inventario = estado.filtros.inventario;
  const parametros = {
    medicamentoId: medId,
    idMedicamento: medId,
    medicamento: med,
    busqueda: normalizarTexto(query),
    numeroLote: normalizarTexto(query),
    soloExistentes: true,
    modulo: 'FARMACIA',
    contexto: 'KARDEX',
    inventario: inventario === 'CONSOLIDADA' ? undefined : inventario,
    inventarios: inventario === 'CONSOLIDADA' ? ['MAYOR', 'DETAL'] : [inventario],
  };

  try {
    const resp = await invocarConexion('lotesPorMedicamento', parametros);
    const lista = extraerLista(resp, ['lotes', 'items', 'registros']);
    return lista.filter((lote) => {
      const idMedLote = obtenerIdMedicamentoDeLote(lote);
      return idMedLote === undefined || idMedLote === null || String(idMedLote) === String(medId);
    });
  } catch (error) {
    console.warn('[kardex] No se pudieron consultar lotes:', error);
    mostrarAdvertencia('No se pudieron consultar los lotes del medicamento seleccionado.', { reemplazar: false });
    return [];
  }
}

function onLoteSeleccionado(item) {
  estado.loteSeleccionado = item || null;
}

function alternarAmbitoLote() {
  const especifico = Boolean(dom[IDS.loteEspecifico]?.checked);
  estado.filtros.todosLotes = !especifico;
  if (!estado.listaLotes) return;

  if (!especifico) {
    limpiarSeleccionLote();
    estado.listaLotes.setDisabled(true);
    estado.listaLotes.limpiar();
    return;
  }

  if (!obtenerIdMedicamento(estado.medicamentoSeleccionado)) {
    estado.listaLotes.setDisabled(true);
    mostrarInfo('Seleccione un medicamento antes de consultar un lote específico. No se seleccionará ningún lote automáticamente.', { reemplazar: false });
    return;
  }

  estado.listaLotes.setDisabled(false);
  estado.listaLotes.ejecutarBusqueda('');
}

function alCambiarInventario() {
  estado.filtros.inventario = normalizarTexto(dom[IDS.inventario]?.value).toUpperCase() || 'CONSOLIDADA';
  limpiarSeleccionLote();
  if (estado.listaLotes) {
    estado.listaLotes.setContexto({
      medicamentoId: obtenerIdMedicamento(estado.medicamentoSeleccionado),
      medicamento: estado.medicamentoSeleccionado,
      inventario: estado.filtros.inventario,
    });
    estado.listaLotes.limpiar();
    estado.listaLotes.setDisabled(estado.filtros.todosLotes);
    if (!estado.filtros.todosLotes && obtenerIdMedicamento(estado.medicamentoSeleccionado)) {
      estado.listaLotes.ejecutarBusqueda('');
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Catálogos: tipos, usuarios, estados y vista consolidada                    */
/* -------------------------------------------------------------------------- */

function normalizarOpcionCatalogo(item) {
  if (typeof item === 'string' || typeof item === 'number') {
    const texto = normalizarTexto(item);
    return texto ? { valor: texto, etiqueta: texto } : null;
  }
  const valor = valorDe(item, ['id', 'codigo', 'valor', 'clave', 'nombre', 'descripcion', 'tipo', 'estado', 'usuario'], '');
  const etiqueta = valorDe(item, ['etiqueta', 'nombre', 'descripcion', 'tipoMovimiento', 'estado', 'usuario', 'label'], valor);
  if (valor === '' && etiqueta === '') return null;
  return { valor: String(valor || etiqueta), etiqueta: String(etiqueta || valor) };
}

function llenarSelect(select, opciones, textoVacio) {
  if (!select) return;
  const anterior = select.value;
  select.innerHTML = '';
  const vacia = document.createElement('option');
  vacia.value = '';
  vacia.textContent = textoVacio;
  select.appendChild(vacia);
  opciones.forEach((op) => {
    const option = document.createElement('option');
    option.value = op.valor;
    option.textContent = op.etiqueta;
    select.appendChild(option);
  });
  if (opciones.some((op) => op.valor === anterior)) select.value = anterior;
}

async function cargarCatalogos() {
  const tareas = [
    ['tiposMovimiento', 'tiposMovimiento', { modulo: 'FARMACIA', contexto: 'KARDEX' }, 'No se pudieron consultar los tipos de movimiento autorizados.'],
    ['usuarios', 'usuarios', { modulo: 'FARMACIA', contexto: 'KARDEX' }, 'No se pudieron consultar los usuarios responsables autorizados.'],
    ['estados', 'estados', { modulo: 'FARMACIA', contexto: 'KARDEX' }, 'No se pudieron consultar los estados reales de movimiento.'],
  ];

  for (const [claveConexion, claveEstado, parametros, mensaje] of tareas) {
    try {
      const resp = await invocarConexion(claveConexion, parametros);
      estado.catalogos[claveEstado] = extraerLista(resp, [claveEstado, 'items', 'registros'])
        .map(normalizarOpcionCatalogo)
        .filter(Boolean);
    } catch (error) {
      console.warn(`[kardex] No se pudo consultar ${claveEstado}:`, error);
      estado.catalogos[claveEstado] = [];
      mostrarAdvertencia(mensaje, { reemplazar: false });
    }
  }

  llenarSelect(dom[IDS.tipoMovimiento], estado.catalogos.tiposMovimiento, 'Todos los tipos');
  llenarSelect(dom[IDS.usuario], estado.catalogos.usuarios, 'Todos los usuarios');
  llenarSelect(dom[IDS.estado], estado.catalogos.estados, 'Todos los estados');

  await consultarSoporteConsolidada();
}

async function consultarSoporteConsolidada() {
  try {
    const resp = await invocarConexion('soporteConsolidada', {
      modulo: 'FARMACIA',
      vista: 'CONSOLIDADA',
      contexto: 'KARDEX',
    });
    if (typeof resp === 'boolean') estado.soporteConsolidada = resp;
    else {
      const obj = extraerObjeto(resp) || resp || {};
      estado.soporteConsolidada = Boolean(valorDe(obj, ['soportada', 'soportado', 'disponible', 'habilitada', 'permitida'], false));
    }
  } catch (_) {
    estado.soporteConsolidada = null;
  }

  const permitida = estado.soporteConsolidada !== false;
  if (dom.opcionConsolidada) {
    dom.opcionConsolidada.hidden = !permitida;
    dom.opcionConsolidada.disabled = !permitida;
    if (!permitida) dom.opcionConsolidada.setAttribute('aria-hidden', 'true');
    else dom.opcionConsolidada.removeAttribute('aria-hidden');
  }
  if (!permitida && dom[IDS.inventario]?.value === 'CONSOLIDADA') {
    dom[IDS.inventario].value = 'MAYOR';
    estado.filtros.inventario = 'MAYOR';
  }
}

/* -------------------------------------------------------------------------- */
/* Filtros y validación                                                       */
/* -------------------------------------------------------------------------- */

function leerFiltros() {
  estado.filtros.inventario = normalizarTexto(dom[IDS.inventario]?.value).toUpperCase() || 'CONSOLIDADA';
  estado.filtros.medicamentoId = obtenerIdMedicamento(estado.medicamentoSeleccionado) ?? '';
  estado.filtros.medicamentoCodigo = valorDe(estado.medicamentoSeleccionado, ['codigo', 'codigoMedicamento'], '');
  estado.filtros.medicamentoNombre = valorDe(estado.medicamentoSeleccionado, ['nombre', 'nombreMedicamento', 'descripcion'], '');
  estado.filtros.loteId = estado.filtros.todosLotes ? '' : (obtenerIdLote(estado.loteSeleccionado) ?? '');
  estado.filtros.numeroLote = normalizarTexto(dom[IDS.filtroLote]?.value);
  estado.filtros.todosLotes = Boolean(dom[IDS.todosLotes]?.checked);
  estado.filtros.fechaInicial = normalizarTexto(dom[IDS.fechaInicio]?.value);
  estado.filtros.fechaFinal = normalizarTexto(dom[IDS.fechaFin]?.value);
  estado.filtros.tipoMovimiento = normalizarTexto(dom[IDS.tipoMovimiento]?.value);
  estado.filtros.usuario = normalizarTexto(dom[IDS.usuario]?.value);
  estado.filtros.documento = normalizarTexto(dom[IDS.documento]?.value);
  estado.filtros.estado = normalizarTexto(dom[IDS.estado]?.value);
}

function validarFiltros() {
  leerFiltros();
  const errores = [];

  if (!['MAYOR', 'DETAL', 'CONSOLIDADA'].includes(estado.filtros.inventario)) {
    errores.push('Seleccione un inventario válido.');
  }
  if (estado.filtros.inventario === 'CONSOLIDADA' && estado.soporteConsolidada === false) {
    errores.push('La vista consolidada no está disponible según la configuración del backend.');
  }
  if (!estado.filtros.todosLotes) {
    if (!estado.filtros.medicamentoId) {
      errores.push('Debe seleccionar un medicamento para consultar un lote específico.');
    }
    if (!estado.filtros.loteId && !estado.filtros.numeroLote) {
      errores.push('Debe seleccionar un lote específico o indicar su número.');
    }
  }

  for (const [valor, etiqueta] of [
    [estado.filtros.fechaInicial, 'fecha inicial'],
    [estado.filtros.fechaFinal, 'fecha final'],
  ]) {
    if (valor && typeof validaciones.esFechaValida === 'function' && !validaciones.esFechaValida(valor)) {
      errores.push(`La ${etiqueta} no es válida.`);
    }
  }

  if (estado.filtros.fechaInicial && estado.filtros.fechaFinal) {
    const periodo = typeof validaciones.validarPeriodo === 'function'
      ? validaciones.validarPeriodo(estado.filtros.fechaInicial, estado.filtros.fechaFinal, {
        campoInicio: 'fechaInicialKardex',
        campoFin: 'fechaFinalKardex',
        etiquetaInicio: 'fecha inicial',
        etiquetaFin: 'fecha final',
        permitirIguales: true,
      })
      : null;
    if (periodo && periodo.valido === false) errores.push(periodo.mensaje || 'El período consultado no es válido.');
  }

  return errores;
}

function construirParametros({ pagina = 1, exportar = false } = {}) {
  return {
    modulo: 'FARMACIA',
    contexto: 'KARDEX',
    inventario: estado.filtros.inventario,
    vistaConsolidada: estado.filtros.inventario === 'CONSOLIDADA',
    medicamentoId: estado.filtros.medicamentoId || null,
    medicamentoCodigo: estado.filtros.medicamentoCodigo || null,
    medicamentoNombre: estado.filtros.medicamentoNombre || null,
    loteId: estado.filtros.loteId || null,
    numeroLote: estado.filtros.numeroLote || null,
    todosLotes: estado.filtros.todosLotes,
    fechaInicial: estado.filtros.fechaInicial || null,
    fechaFinal: estado.filtros.fechaFinal || null,
    incluirFechaFinal: true,
    tipoMovimiento: estado.filtros.tipoMovimiento || null,
    usuario: estado.filtros.usuario || null,
    documento: estado.filtros.documento || null,
    estado: estado.filtros.estado || null,
    pagina,
    tamano: estado.historial.tamano,
    limite: estado.historial.tamano,
    ordenCronologico: true,
    soloMovimientosRegistrados: true,
    ...(exportar ? { exportarTodo: true } : {}),
  };
}

/* -------------------------------------------------------------------------- */
/* Consulta de resumen e historial                                            */
/* -------------------------------------------------------------------------- */

async function consultar({ pagina = 1 } = {}) {
  if (estado.consultando) return;
  const errores = validarFiltros();
  if (errores.length) {
    mostrarError(errores[0]);
    return;
  }
  if (estado.permisos.puedeConsultar === false) {
    mostrarError('Su usuario no tiene permisos para consultar el Kardex de Farmacia.');
    return;
  }

  estado.consultando = true;
  dom[IDS.btnBuscar]?.setAttribute('aria-busy', 'true');
  if (dom[IDS.btnBuscar]) dom[IDS.btnBuscar].disabled = true;
  mostrarInfo('Consultando el historial real del Kardex. Espere la respuesta del servidor.', { reemplazar: false });

  const params = construirParametros({ pagina });
  try {
    const [resumenResp, movimientosResp] = await Promise.all([
      invocarConexion('resumen', params),
      invocarConexion('movimientos', params),
    ]);
    aplicarResumen(resumenResp);
    aplicarHistorial(movimientosResp, pagina);

    const inconsistencias = [
      ...extraerInconsistencias(resumenResp),
      ...extraerInconsistencias(movimientosResp),
    ];
    if (inconsistencias.length) {
      mostrarAdvertencia(`El backend informó inconsistencias históricas: ${inconsistencias.join('; ')}`, { reemplazar: false });
    } else {
      limpiarContenedorMensajes();
      mostrarExito(`Consulta confirmada. Se cargaron ${estado.historial.total} movimientos registrados.`);
    }

    document.dispatchEvent(new CustomEvent('farmacia:kardex:consultado', {
      detail: { filtros: { ...estado.filtros }, pagina, total: estado.historial.total },
    }));
  } catch (error) {
    console.error('[kardex] Error al consultar el Kardex:', error);
    estado.ultimoError = error;
    mostrarError(resolverMensajeError(error));
    limpiarResumen();
    estado.historial.items = [];
    estado.historial.total = 0;
    estado.historial.totalPaginas = 1;
    limpiarTabla(dom.tbody, 15, 'No se pudo cargar el historial', resolverMensajeError(error));
    renderizarPaginacion();
  } finally {
    estado.consultando = false;
    estado.consultado = true;
    dom[IDS.btnBuscar]?.removeAttribute('aria-busy');
    if (dom[IDS.btnBuscar] && estado.permisos.puedeConsultar !== false) dom[IDS.btnBuscar].disabled = false;
  }
}

function limpiarResumen() {
  [
    IDS.resumenInicial,
    IDS.resumenEntradas,
    IDS.resumenSalidas,
    IDS.resumenTransferencias,
    IDS.resumenAjustes,
    IDS.resumenFinal,
    IDS.resumenMovimientos,
  ].forEach((id) => establecerTexto(id, '—'));
}

function aplicarResumen(respuesta) {
  const obj = extraerObjeto(respuesta) || {};
  establecerTexto(IDS.resumenInicial, valorDe(obj, ['existenciaInicial', 'saldoInicial', 'saldoAnteriorPeriodo'], null));
  establecerTexto(IDS.resumenEntradas, valorDe(obj, ['totalEntradas', 'entradas', 'cantidadEntradas'], null));
  establecerTexto(IDS.resumenSalidas, valorDe(obj, ['totalSalidas', 'salidas', 'cantidadSalidas'], null));
  establecerTexto(IDS.resumenTransferencias, valorDe(obj, ['totalTransferencias', 'transferenciasInternas', 'cantidadTransferencias'], null));
  establecerTexto(IDS.resumenAjustes, valorDe(obj, ['totalAjustes', 'ajustes', 'cantidadAjustes'], null));
  establecerTexto(IDS.resumenFinal, valorDe(obj, ['existenciaFinal', 'saldoFinal', 'saldoPosteriorPeriodo'], null));
  establecerTexto(IDS.resumenMovimientos, valorDe(obj, ['totalMovimientos', 'cantidadMovimientos', 'total'], null));
}

function aplicarHistorial(respuesta, pagina) {
  const obj = extraerObjeto(respuesta) || {};
  const items = extraerLista(respuesta, ['movimientos', 'historial', 'items', 'registros']);
  estado.historial.items = items;
  estado.historial.pagina = pagina;
  estado.historial.total = aNumero(valorDe(obj, ['total', 'totalRegistros', 'totalElementos'], items.length)) ?? items.length;
  estado.historial.totalPaginas = Math.max(1, Math.ceil(estado.historial.total / estado.historial.tamano));
  renderizarHistorial();
  renderizarPaginacion();
}

/* -------------------------------------------------------------------------- */
/* Renderizado de la tabla cronológica                                        */
/* -------------------------------------------------------------------------- */

function normalizarClave(valor) {
  return normalizarTexto(valor)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function claseOperacion(valor) {
  const t = normalizarClave(valor);
  if (!t) return '';
  if (/transferencia/.test(t)) return 'transferencia';
  if (/donacion/.test(t)) return 'entrada';
  if (/recepcion|entrada|ingreso/.test(t)) return 'entrada';
  if (/salida|egreso/.test(t)) return 'salida';
  if (/ajuste/.test(t)) return 'ajuste';
  if (/correccion|correctivo/.test(t)) return 'correccion';
  if (/anulacion|anulado/.test(t)) return 'anulacion';
  return '';
}

function claseEstado(valor) {
  const t = normalizarClave(valor);
  if (!t) return '';
  if (/confirmad/.test(t)) return 'confirmada';
  if (/pendient/.test(t)) return 'pendiente';
  if (/anulad/.test(t)) return 'anulada';
  if (/proces|curso/.test(t)) return 'en-proceso';
  if (/rechaz|error/.test(t)) return 'error';
  return '';
}

function claseInventario(valor) {
  const t = normalizarClave(valor);
  if (/mayor/.test(t)) return 'mayor';
  if (/detal/.test(t)) return 'detal';
  if (/consolidad|farmacia/.test(t)) return 'consolidada';
  return '';
}

function crearCelda(texto, claseExtra = '') {
  const td = document.createElement('td');
  td.className = `app-tabla__celda${claseExtra ? ` ${claseExtra}` : ''}`;
  td.textContent = texto;
  return td;
}

function crearCeldaNumerica(valor) {
  return crearCelda(formatearNumero(valor), 'app-tabla__celda--numero');
}

function crearCeldaEstado(valor) {
  const td = document.createElement('td');
  td.className = 'app-tabla__celda app-tabla__celda--estado';
  const texto = formatearTexto(valor);
  const clase = claseEstado(valor);
  if (!clase) {
    td.textContent = texto;
    return td;
  }
  const badge = document.createElement('span');
  badge.className = `app-farmacia-kardex-estado app-farmacia-kardex-estado--${clase}`;
  badge.textContent = texto;
  td.appendChild(badge);
  return td;
}

function crearCeldaInventario(valor) {
  const td = document.createElement('td');
  td.className = 'app-tabla__celda';
  const texto = formatearTexto(valor);
  const clase = claseInventario(valor);
  if (!clase) {
    td.textContent = texto;
    return td;
  }
  const badge = document.createElement('span');
  badge.className = `app-farmacia-kardex-inventario app-farmacia-kardex-inventario--${clase}`;
  badge.textContent = texto;
  td.appendChild(badge);
  return td;
}

function crearCeldaOperacion(valor) {
  const td = document.createElement('td');
  td.className = 'app-tabla__celda';
  const texto = formatearTexto(valor);
  const clase = claseOperacion(valor);
  if (!clase) {
    td.textContent = texto;
    return td;
  }
  const badge = document.createElement('span');
  badge.className = `app-farmacia-kardex-operacion app-farmacia-kardex-operacion--${clase}`;
  badge.textContent = texto;
  td.appendChild(badge);
  return td;
}

function cantidadSegunTipo(item) {
  const cantidad = valorDe(item, ['cantidad', 'cantidadMovimiento'], null);
  const tipo = normalizarTexto(valorDe(item, ['tipoMovimiento', 'tipoOperacion', 'operacion', 'tipo', 'descripcionTipo'], ''));
  const clave = normalizarClave(tipo);
  const esEntrada = /transferencia.*recib|entrada|recepcion|donacion|ingreso/.test(clave);
  const esSalida = /transferencia.*envi|salida|egreso/.test(clave);

  const entrada = valorDe(item, ['entrada', 'cantidadEntrada'], esEntrada ? cantidad : null);
  const salida = valorDe(item, ['salida', 'cantidadSalida'], esSalida ? cantidad : null);
  return { entrada, salida };
}

function renderizarHistorial() {
  const tbody = dom.tbody;
  if (!tbody) return;
  const items = estado.historial.items || [];
  if (!items.length) {
    limpiarTabla(tbody, 15, 'No hay movimientos para mostrar', 'Aplique los filtros y consulte el historial real de movimientos de Farmacia.');
    return;
  }

  tbody.innerHTML = '';
  items.forEach((item) => {
    const tr = document.createElement('tr');
    tr.className = 'app-tabla__fila';

    const transferenciaId = valorDe(item, ['transferenciaId', 'idTransferencia', 'identificadorTransferencia'], null);
    const originalId = valorDe(item, ['movimientoOriginalId', 'idMovimientoOriginal', 'movimientoRelacionadoId'], null);
    if (transferenciaId) tr.classList.add('app-farmacia-kardex-relacionado');
    if (originalId) tr.classList.add('app-farmacia-kardex-relacionado--correccion');

    const id = valorDe(item, ['identificador', 'id', 'movimientoId', 'codigo', 'folio']);
    const tdId = document.createElement('td');
    tdId.className = 'app-tabla__celda';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'app-btn app-btn--secundario app-btn--sm';
    btn.textContent = formatearTexto(id);
    btn.setAttribute('aria-label', `Consultar detalle del movimiento ${formatearTexto(id)}`);
    btn.addEventListener('click', () => consultarDetalleMovimiento(item));
    tdId.appendChild(btn);

    const med = valorDe(item, ['medicamento', 'nombreMedicamento', 'producto'], '');
    const codigoMed = valorDe(item, ['codigoMedicamento', 'codigo'], '');
    const etiquetaMed = codigoMed && med ? `${med} (${codigoMed})` : (med || codigoMed || '—');
    const { entrada, salida } = cantidadSegunTipo(item);

    const celdas = [
      tdId,
      crearCelda(formatearFecha(valorDe(item, ['fechaEfectiva', 'fechaMovimiento', 'fecha'])), 'app-farmacia-kardex-fecha-efectiva'),
      crearCelda(formatearFechaHora(valorDe(item, ['fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro', 'creadoEn', 'registradoEn'])), 'app-farmacia-kardex-fecha-registro'),
      crearCeldaOperacion(valorDe(item, ['tipoMovimiento', 'tipoOperacion', 'operacion', 'tipo', 'descripcionTipo'])),
      crearCelda(valorDe(item, ['documento', 'referenciaDocumento', 'numeroDocumento'])),
      crearCelda(etiquetaMed),
      crearCelda(valorDe(item, ['numeroLote', 'lote', 'loteNumero'])),
      crearCeldaNumerica(entrada),
      crearCeldaNumerica(salida),
      crearCeldaNumerica(valorDe(item, ['ajuste', 'cantidadAjuste', 'diferenciaAjuste'])),
      crearCeldaNumerica(valorDe(item, ['saldoAnterior', 'saldoPrevio', 'existenciaAnterior'])),
      crearCeldaNumerica(valorDe(item, ['saldoPosterior', 'saldoSiguiente', 'existenciaPosterior'])),
      crearCelda(valorDe(item, ['usuarioResponsable', 'usuario', 'responsable', 'registradoPor'])),
      crearCeldaInventario(valorDe(item, ['inventario', 'inventarioMovimiento', 'almacen'])),
      crearCeldaEstado(valorDe(item, ['estado', 'estatus'])),
    ];

    celdas.forEach((celda) => tr.appendChild(celda));
    tbody.appendChild(tr);
  });
}

function renderizarPaginacion() {
  if (!dom.paginacion) return;
  dom.paginacion.innerHTML = '';
  const total = estado.historial.total || 0;
  if (!total) return;

  const pagina = estado.historial.pagina;
  const totalPaginas = estado.historial.totalPaginas || 1;

  const info = document.createElement('span');
  info.className = 'app-farmacia-kardex-paginacion-info';
  info.textContent = `Página ${pagina} de ${totalPaginas} · ${total} movimientos`;
  dom.paginacion.appendChild(info);

  const anterior = document.createElement('button');
  anterior.type = 'button';
  anterior.className = 'app-btn app-btn--secundario app-btn--sm';
  anterior.textContent = 'Anterior';
  anterior.disabled = pagina <= 1;
  anterior.addEventListener('click', () => consultar({ pagina: pagina - 1 }));

  const siguiente = document.createElement('button');
  siguiente.type = 'button';
  siguiente.className = 'app-btn app-btn--secundario app-btn--sm';
  siguiente.textContent = 'Siguiente';
  siguiente.disabled = pagina >= totalPaginas;
  siguiente.addEventListener('click', () => consultar({ pagina: pagina + 1 }));

  dom.paginacion.append(anterior, siguiente);
}

/* -------------------------------------------------------------------------- */
/* Detalle del movimiento (solo lectura)                                      */
/* -------------------------------------------------------------------------- */

function abrirModal() {
  const modal = dom[IDS.modal];
  if (!modal) return;
  modal.hidden = false;
  modal.removeAttribute('aria-hidden');
  if (dom.modalEstado) dom.modalEstado.textContent = '';
  (dom[IDS.modalCerrar] || dom[IDS.modalAceptar])?.focus?.();
}

function cerrarModal() {
  const modal = dom[IDS.modal];
  if (!modal) return;
  modal.hidden = true;
  modal.setAttribute('aria-hidden', 'true');
}

function aplicarClaseDetalle(id, clase) {
  const el = $(id);
  if (!el) return;
  el.className = clase || '';
}

function llenarDetalle(prefijo, detalle) {
  const med = valorDe(detalle, ['medicamento', 'nombreMedicamento', 'producto'], '');
  const codigoMed = valorDe(detalle, ['codigoMedicamento', 'codigo'], '');
  const etiquetaMed = codigoMed && med ? `${med} (${codigoMed})` : (med || codigoMed || '');
  const tipo = valorDe(detalle, ['tipoMovimiento', 'tipoOperacion', 'operacion', 'tipo', 'descripcionTipo'], '');
  const { entrada, salida } = cantidadSegunTipo(detalle);
  const cantidad = valorDe(detalle, ['cantidad', 'cantidadMovimiento'], entrada ?? salida ?? null);
  const originalId = valorDe(detalle, ['movimientoOriginalId', 'idMovimientoOriginal', 'movimientoRelacionadoId'], null);
  const correctivoId = valorDe(detalle, ['movimientoCorrectivoId', 'idMovimientoCorrectivo'], null);
  const transferenciaId = valorDe(detalle, ['transferenciaId', 'idTransferencia', 'identificadorTransferencia'], null);

  establecerTexto(`${prefijo}-id`, valorDe(detalle, ['identificador', 'id', 'movimientoId', 'codigo', 'folio']));
  establecerTexto(`${prefijo}-tipo`, tipo);
  establecerTexto(`${prefijo}-medicamento`, etiquetaMed);
  establecerTexto(`${prefijo}-lote`, valorDe(detalle, ['numeroLote', 'lote', 'loteNumero']));
  establecerTexto(`${prefijo}-inventario`, valorDe(detalle, ['inventario', 'inventarioMovimiento', 'almacen']));
  establecerTexto(`${prefijo}-cantidad`, cantidad);
  establecerTexto(`${prefijo}-saldo-anterior`, valorDe(detalle, ['saldoAnterior', 'saldoPrevio', 'existenciaAnterior']));
  establecerTexto(`${prefijo}-saldo-posterior`, valorDe(detalle, ['saldoPosterior', 'saldoSiguiente', 'existenciaPosterior']));
  establecerTexto(`${prefijo}-fecha-efectiva`, formatearFecha(valorDe(detalle, ['fechaEfectiva', 'fechaMovimiento', 'fecha'])));
  establecerTexto(`${prefijo}-fecha-registro`, formatearFechaHora(valorDe(detalle, ['fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro', 'creadoEn', 'registradoEn'])));
  establecerTexto(`${prefijo}-usuario`, valorDe(detalle, ['usuarioResponsable', 'usuario', 'responsable', 'registradoPor']));
  establecerTexto(`${prefijo}-documento`, valorDe(detalle, ['documento', 'referenciaDocumento', 'numeroDocumento']));
  establecerTexto(`${prefijo}-observaciones`, valorDe(detalle, ['observaciones', 'comentarios']));
  establecerTexto(`${prefijo}-estado`, valorDe(detalle, ['estado', 'estatus']));
  establecerTexto(`${prefijo}-motivo`, valorDe(detalle, ['motivo', 'motivoCorreccion', 'razon']));
  establecerTexto(`${prefijo}-transferencia`, transferenciaId);

  if (prefijo === 'detalle-kardex') {
    establecerTexto('detalle-kardex-movimiento-original', originalId);
    establecerTexto('detalle-kardex-movimiento-correctivo', correctivoId);
    establecerTexto('detalle-kardex-diferencia', valorDe(detalle, ['diferencia', 'diferenciaSaldos', 'cambioSaldo']));
    aplicarClaseDetalle('detalle-kardex-transferencia', transferenciaId ? 'app-farmacia-kardex-transferencia app-farmacia-kardex-transferencia-id' : '');
    aplicarClaseDetalle('detalle-kardex-movimiento-original', originalId ? 'app-farmacia-kardex-correccion app-farmacia-kardex-correccion--original' : '');
    aplicarClaseDetalle('detalle-kardex-movimiento-correctivo', correctivoId ? 'app-farmacia-kardex-correccion app-farmacia-kardex-correccion--correctivo' : '');
    aplicarClaseDetalle('detalle-kardex-diferencia', 'app-farmacia-kardex-diferencia');
  } else {
    establecerTexto('modal-detalle-movimiento-original', originalId);
    aplicarClaseDetalle('modal-detalle-movimiento-transferencia', transferenciaId ? 'app-farmacia-kardex-transferencia app-farmacia-kardex-transferencia-id' : '');
    aplicarClaseDetalle('modal-detalle-movimiento-original', originalId ? 'app-farmacia-kardex-correccion app-farmacia-kardex-correccion--original' : '');
  }
}

async function consultarDetalleMovimiento(item) {
  const id = valorDe(item, ['identificador', 'id', 'movimientoId', 'codigo', 'folio']);
  abrirModal();
  if (dom.modalEstado) dom.modalEstado.textContent = 'Consultando el detalle del movimiento…';

  let detalle = item || {};
  let ampliado = false;
  if (id) {
    try {
      const resp = await invocarConexion('detalle', {
        id,
        movimientoId: id,
        identificador: id,
        modulo: 'FARMACIA',
        contexto: 'KARDEX',
      });
      const obj = extraerObjeto(resp);
      if (obj && typeof obj === 'object') {
        detalle = { ...item, ...obj };
        ampliado = true;
      }
    } catch (error) {
      console.warn('[kardex] No se pudo consultar el detalle ampliado:', error);
    }
  }

  llenarDetalle('detalle-kardex', detalle);
  llenarDetalle('modal-detalle-movimiento', detalle);
  if (dom.modalEstado) {
    dom.modalEstado.textContent = ampliado
      ? ''
      : 'Detalle mostrado con los datos del registro consultado. El backend no proporcionó información ampliada adicional.';
  }
}

/* -------------------------------------------------------------------------- */
/* Exportación (solo si el backend autoriza y confirma)                       */
/* -------------------------------------------------------------------------- */

async function exportarKardex() {
  if (estado.exportando) return;
  if (estado.permisos.puedeExportar !== true) {
    mostrarError('Su usuario no tiene permisos para exportar el Kardex de Farmacia.');
    return;
  }
  const errores = validarFiltros();
  if (errores.length) {
    mostrarError(errores[0]);
    return;
  }

  estado.exportando = true;
  const btn = dom[IDS.btnExportar];
  if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
  mostrarInfo('Solicitando la exportación al servidor. Espere la confirmación antes de cerrar esta ventana.', { reemplazar: false });

  try {
    const params = construirParametros({ pagina: 1, exportar: true });
    const resp = await invocarConexion('exportar', params);
    const obj = extraerObjeto(resp) || resp || {};
    const confirmado = resp === true ||
      valorDe(obj, ['exito', 'ok', 'confirmada', 'generada', 'success'], false) === true ||
      (!valorDe(obj, ['error', 'fallo'], false) && (
        valorDe(obj, ['url', 'archivo', 'nombreArchivo', 'exportacionId'], null) !== null
      ));

    if (!confirmado) {
      const msg = normalizarTexto(valorDe(obj, ['mensaje', 'message', 'detalle', 'error'], '')) ||
        'La exportación no fue confirmada por el servidor.';
      throw Object.assign(new Error(msg), { respuesta: obj, codigo: valorDe(obj, ['codigo', 'code']) });
    }

    const referencia = valorDe(obj, ['nombreArchivo', 'archivo', 'url', 'identificador', 'exportacionId'], '');
    mostrarExito(referencia
      ? `Exportación confirmada por el servidor: ${formatearTexto(referencia)}`
      : 'Exportación confirmada por el servidor.');
    document.dispatchEvent(new CustomEvent('farmacia:kardex:exportado', {
      detail: { filtros: { ...estado.filtros }, respuesta: obj },
    }));
  } catch (error) {
    console.error('[kardex] Error al exportar:', error);
    estado.ultimoError = error;
    mostrarError(`No se pudo exportar el Kardex: ${resolverMensajeError(error)}`);
  } finally {
    estado.exportando = false;
    btn?.removeAttribute('aria-busy');
    if (btn) btn.disabled = estado.permisos.puedeExportar !== true;
  }
}

/* -------------------------------------------------------------------------- */
/* Manejo de errores                                                          */
/* -------------------------------------------------------------------------- */

function resolverMensajeError(error) {
  const codigo = normalizarTexto(error?.codigo || error?.respuesta?.codigo || error?.code).toUpperCase();
  const msg = normalizarTexto(error?.message || error?.respuesta?.mensaje || error?.respuesta?.message || '');
  const mapa = {
    SESION_EXPIRADA: 'Sesión expirada. Inicie sesión nuevamente.',
    ACCESO_DENEGADO: 'Acceso denegado. No tiene permisos para consultar el Kardex.',
    NO_AUTORIZADO: 'Usuario sin permisos para realizar esta consulta o exportación.',
    MEDICAMENTO_INEXISTENTE: 'Medicamento inexistente en el catálogo autorizado.',
    LOTE_INEXISTENTE: 'Lote inexistente o no relacionado con el medicamento consultado.',
    FILTRO_INVALIDO: 'Uno o más filtros no son válidos.',
    FECHA_INVALIDA: 'Fecha de consulta no válida.',
    PERIODO_INVALIDO: 'El período consultado no es válido.',
    CONSULTA_ERROR: 'No se pudo consultar el historial del Kardex.',
    EXPORTACION_ERROR: 'No se pudo completar la exportación autorizada.',
    INCONSISTENCIA_HISTORICA: 'El backend informó una inconsistencia histórica. No se han modificado los saldos ni los movimientos.',
    ERROR_SERVIDOR: 'Error del servidor. La consulta no fue completada.',
  };
  if (codigo && mapa[codigo]) return mapa[codigo];
  if (error?.codigo === 'CONEXION_NO_DISPONIBLE' || error?.codigo === 'METODO_NO_DISPONIBLE') {
    return mensajeConexion(error?.codigo === 'METODO_NO_DISPONIBLE' ? 'movimientos' : 'movimientos');
  }
  if (/sesion/i.test(msg)) return 'Sesión expirada o no válida.';
  if (/permiso|autoriz|acceso/i.test(msg)) return 'Usuario sin permisos o consulta no autorizada.';
  if (/medicamento/i.test(msg)) return 'Medicamento inexistente o no autorizado.';
  if (/lote/i.test(msg)) return 'Lote inexistente o no relacionado con el medicamento.';
  if (/fecha|periodo/i.test(msg)) return 'Fecha o período de consulta no válido.';
  if (/export/i.test(msg)) return 'No se pudo completar la exportación autorizada.';
  if (/inconsistencia/i.test(msg)) return 'El backend informó una inconsistencia histórica.Revise el estado informado.';
  if (/conex|red|network|fetch/i.test(msg)) return 'Error de conexión. No se cargaron movimientos.';
  if (/servidor|500|intern/i.test(msg)) return 'Error del servidor. La consulta no fue completada.';
  return msg || 'No se pudo completar la consulta del Kardex.';
}

/* -------------------------------------------------------------------------- */
/* Eventos e inicialización                                                   */
/* -------------------------------------------------------------------------- */

function vincularEventos() {
  dom[IDS.formFiltros]?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    consultar({ pagina: 1 });
  });

  dom[IDS.formFiltros]?.addEventListener('reset', () => {
    setTimeout(() => {
      estado.medicamentoSeleccionado = null;
      estado.loteSeleccionado = null;
      if (estado.listaMedicamentos) estado.listaMedicamentos.limpiar();
      if (estado.listaLotes) {
        estado.listaLotes.limpiar();
        estado.listaLotes.setDisabled(true);
      }
      if (dom[IDS.inventario]) dom[IDS.inventario].value = estado.soporteConsolidada === false ? 'MAYOR' : 'CONSOLIDADA';
      if (dom[IDS.todosLotes]) dom[IDS.todosLotes].checked = true;
      if (dom[IDS.loteEspecifico]) dom[IDS.loteEspecifico].checked = false;
      alternarAmbitoLote();
      alCambiarInventario();
      limpiarResumen();
      limpiarTabla(dom.tbody, 15, 'No hay movimientos para mostrar', 'Aplique los filtros y consulte el historial real de movimientos de Farmacia.');
      if (dom.paginacion) dom.paginacion.innerHTML = '';
      estado.consultado = false;
      limpiarContenedorMensajes();
    }, 0);
  });

  dom[IDS.inventario]?.addEventListener('change', () => {
    alCambiarInventario();
    if (estado.consultado) consultar({ pagina: 1 });
  });

  [IDS.todosLotes, IDS.loteEspecifico].forEach((id) => {
    dom[id]?.addEventListener('change', () => {
      alternarAmbitoLote();
      if (estado.consultado) consultar({ pagina: 1 });
    });
  });

  [IDS.fechaInicio, IDS.fechaFin, IDS.tipoMovimiento, IDS.usuario, IDS.estado].forEach((id) => {
    dom[id]?.addEventListener('change', () => {
      if (estado.consultado) consultar({ pagina: 1 });
    });
  });

  [IDS.documento, IDS.filtroLote].forEach((id) => {
    dom[id]?.addEventListener('keydown', (evento) => {
      if (evento.key === 'Enter') {
        evento.preventDefault();
        consultar({ pagina: 1 });
      }
    });
  });

  dom[IDS.btnExportar]?.addEventListener('click', exportarKardex);

  dom[IDS.modalCerrar]?.addEventListener('click', cerrarModal);
  dom[IDS.modalAceptar]?.addEventListener('click', cerrarModal);
  dom[IDS.modal]?.addEventListener('click', (evento) => {
    if (evento.target === dom[IDS.modal]) cerrarModal();
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && dom[IDS.modal] && !dom[IDS.modal].hidden) cerrarModal();
  });
}

function inicializarListas() {
  const contMed = dom[IDS.medicamento];
  const contLote = dom[IDS.lote];

  if (contMed && typeof listasBuscables.crearListaBuscable === 'function') {
    estado.listaMedicamentos = listasBuscables.crearListaBuscable({
      elemento: contMed,
      tipo: 'medicamentos',
      placeholder: 'Buscar medicamento por nombre o código…',
      buscarProvider: proveedorMedicamentos,
      getId: (item) => obtenerIdMedicamento(item),
      getLabel: (item) => etiquetaMedicamento(item),
      getCodigo: (item) => valorDe(item, ['codigo', 'codigoMedicamento'], ''),
      getDetalle: (item) => valorDe(item, ['presentacion', 'formaFarmaceutica', 'concentracion'], ''),
      onSeleccion: (item) => onMedicamentoSeleccionado(item),
      onCambio: (item) => onMedicamentoSeleccionado(item),
      mostrarBotonAgregar: false,
    });
  }

  if (contLote && typeof listasBuscables.crearListaBuscable === 'function') {
    estado.listaLotes = listasBuscables.crearListaBuscable({
      elemento: contLote,
      tipo: 'lotes',
      placeholder: 'Seleccione un medicamento y active “Lote específico”…',
      disabled: true,
      buscarProvider: proveedorLotes,
      getId: (item) => obtenerIdLote(item),
      getLabel: (item) => {
        const numero = valorDe(item, ['numeroLote', 'lote', 'numero', 'codigoLote'], 'Lote');
        const vence = valorDe(item, ['fechaVencimiento', 'vencimiento'], '');
        return vence ? `${numero} · Vence: ${formatearFecha(vence)}` : String(numero);
      },
      getCodigo: (item) => valorDe(item, ['codigoLote', 'codigoBarras', 'codigo'], ''),
      getDetalle: (item) => {
        const partes = [];
        const inventario = valorDe(item, ['inventario', 'almacen'], '');
        if (inventario) partes.push(`Inventario: ${inventario}`);
        const vence = valorDe(item, ['fechaVencimiento', 'vencimiento'], '');
        if (vence) partes.push(`Vence: ${formatearFecha(vence)}`);
        const existencia = valorDe(item, ['existenciaDisponible', 'existencia', 'saldo'], '');
        if (existencia !== '') partes.push(`Disponible: ${formatearNumero(existencia)}`);
        return partes.join(' · ');
      },
      onSeleccion: (item) => onLoteSeleccionado(item),
      onCambio: (item) => onLoteSeleccionado(item),
    });
  }
}

async function inicializar() {
  cacheDom();
  vincularEventos();
  inicializarListas();
  alternarAmbitoLote();

  const conexionOk = await cargarConexion();
  if (!conexionOk) {
    mostrarAdvertencia(`No se encontró la conexión centralizada (${MODULO_CONEXION}). Configure las conexiones de frontend para consultar el historial real del Kardex.`, { reemplazar: false });
  }

  const accesoOk = await verificarAcceso();
  if (!accesoOk) return;

  await Promise.allSettled([cargarCatalogos()]);
  aplicarPermisosUI();
  limpiarResumen();
}

if (typeof base.alCargarDOM === 'function') {
  base.alCargarDOM(() => { inicializar(); });
} else if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { inicializar(); });
} else {
  inicializar();
}

// Exposición mínima para depuración/integración controlada (sin datos simulados).
window.appKardexFarmacia = Object.freeze({
  consultar: () => consultar({ pagina: 1 }),
  recargarCatalogos: () => cargarCatalogos(),
  exportar: () => exportarKardex(),
  obtenerEstado: () => ({
    ...estado,
    conexion: undefined,
    listaMedicamentos: undefined,
    listaLotes: undefined,
  }),
});
