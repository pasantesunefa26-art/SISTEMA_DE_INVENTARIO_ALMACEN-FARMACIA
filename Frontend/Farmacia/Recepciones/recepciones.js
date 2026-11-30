/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Farmacia/Recepciones/recepciones.js
 * -----------------------------------------------------------------------------
 * Lógica funcional del módulo de Recepciones de Farmacia.
 *
 * RESPONSABILIDADES
 * - Verificar sesión, departamento, rol y permisos visuales antes de operar.
 * - Consultar medicamentos, lotes y procedencias reales mediante la conexión
 *   centralizada de Farmacia (sin catálogos estáticos ni datos simulados).
 * - Registrar recepciones ordinarias (nunca donaciones) con selección manual
 *   de lote existente o datos de lote nuevo validados por el backend.
 * - Validar frontend cantidad, fecha efectiva (incluye retroactivas),
 *   procedencia y documentación; la decisión definitiva corresponde al backend.
 * - Consultar resumen, historial, filtros, paginación y detalle de recepciones.
 *
 * REGLAS DE NEGOCIO RESPETADAS
 * - Una recepción confirmada se incorpora a Inventario Mayor por el backend
 *   dentro de una transacción. No se incorporan cantidades a Detal desde este
 *   formulario; Detal se abastece mediante transferencias desde Mayor.
 * - Cada lote conserva su identidad y existencia individual: no se combinan
 *   lotes, no se generan números ficticios y no se selecciona FEFO ni lote
 *   automáticamente.
 * - No se editan ni eliminan directamente recepciones confirmadas. Las
 *   correcciones se realizan mediante movimientos correctivos vinculados por
 *   el backend (motivo, usuario, fecha/hora, valores anterior/posterior,
 *   autorización y bitácora).
 * - Las donaciones se registran exclusivamente en su módulo específico.
 *
 * DEPENDENCIAS / CONTRATO DE INTEGRACIÓN
 * - Utilidades compartidas: ../../Compartidos/JS/base.js
 * - Validaciones: ../../Compartidos/JS/validaciones.js
 * - Formularios: ../../Compartidos/JS/formularios.js
 * - Listas buscables: ../../Compartidos/JS/listas-buscables.js
 * - Control de sesión: ../../Compartidos/JS/control-sesion.js
 * - Conexión centralizada (obligatoria para datos/operaciones reales):
 *     ../../../conexiones/frontend/farmacia.conexion.js
 *
 * Si la conexión o algún método aún no existe, se documenta el contrato
 * esperado y se informa la dependencia sin simular medicamentos, lotes,
 * existencias ni resultados. La autorización definitiva se realiza en el
 * backend Java/Spring Boot.
 * ============================================================================
 */

import * as base from '../../Compartidos/JS/base.js';
import * as validaciones from '../../Compartidos/JS/validaciones.js';
import * as formularios from '../../Compartidos/JS/formularios.js';
import * as listasBuscables from '../../Compartidos/JS/listas-buscables.js';
import * as controlSesion from '../../Compartidos/JS/control-sesion.js';

/** Conexión centralizada de Farmacia (sin duplicar solicitudes HTTP aquí). */
const MODULO_CONEXION = '../../../conexiones/frontend/farmacia.conexion.js';

/**
 * Contrato esperado de la conexión centralizada (nombres candidatos).
 * El módulo resuelve el primero disponible y nunca inventa endpoints propios.
 */
const CONTRATO_CONEXION = Object.freeze({
  medicamentos: [
    'consultarMedicamentos',
    'buscarMedicamentos',
    'listarMedicamentos',
    'obtenerMedicamentos',
  ],
  lotesPorMedicamento: [
    'consultarLotesPorMedicamento',
    'consultarLotesMedicamento',
    'obtenerLotesPorMedicamento',
    'listarLotesPorMedicamento',
  ],
  procedencias: [
    'consultarProcedenciasRecepcion',
    'consultarProcedenciasRecepciones',
    'obtenerProcedenciasRecepciones',
    'consultarProcedencias',
  ],
  estados: [
    'consultarEstadosRecepcion',
    'obtenerEstadosRecepciones',
    'consultarEstadosRecepciones',
  ],
  registrar: [
    'registrarRecepcion',
    'confirmarRecepcion',
    'registrarRecepcionFarmacia',
    'crearRecepcion',
  ],
  resumen: [
    'consultarResumenRecepciones',
    'obtenerResumenRecepciones',
    'consultarEstadisticasRecepciones',
  ],
  historial: [
    'consultarHistorialRecepciones',
    'obtenerHistorialRecepciones',
    'listarRecepciones',
    'consultarRecepciones',
  ],
  detalle: [
    'consultarDetalleRecepcion',
    'obtenerDetalleRecepcion',
  ],
  existenciasMayor: [
    'consultarExistenciasMayor',
    'obtenerExistenciasMayor',
    'consultarExistenciaLoteMayor',
  ],
  permisoCrearMedicamento: [
    'consultarPermisoCrearMedicamento',
    'puedeCrearMedicamento',
    'verificarPermisoCrearMedicamento',
  ],
  abrirCrearMedicamento: [
    'abrirRegistroMedicamento',
    'iniciarCreacionMedicamento',
    'solicitarCreacionMedicamento',
  ],
  permisosOperacion: [
    'consultarPermisosRecepcion',
    'obtenerPermisosRecepcion',
    'verificarPermisosOperacion',
  ],
});

const IDS = Object.freeze({
  form: 'form-recepcion',
  formFiltros: 'form-filtros-recepciones',
  mensaje: 'mensaje-recepcion',
  medicamento: 'campo-medicamento-recepcion',
  btnAgregarMedicamento: 'btn-agregar-medicamento-recepcion',
  lote: 'campo-lote-recepcion',
  cantidad: 'campo-cantidad-recepcion',
  fecha: 'campo-fecha-recepcion',
  procedencia: 'campo-procedencia-recepcion',
  observaciones: 'campo-observaciones-recepcion',
  tabla: 'tabla-recepciones',
  busqueda: 'busqueda-recepciones',
  filtroMedicamento: 'filtro-medicamento-recepcion',
  filtroCodigo: 'filtro-codigo-recepcion',
  filtroLote: 'filtro-lote-recepcion',
  filtroProcedencia: 'filtro-procedencia-recepcion',
  filtroFecha: 'filtro-fecha-recepcion',
  filtroFechaInicial: 'filtro-fecha-inicial-recepcion',
  filtroFechaFinal: 'filtro-fecha-final-recepcion',
  filtroEstado: 'filtro-estado-recepcion',
  filtroUsuario: 'filtro-usuario-recepcion',
  btnNueva: 'btn-nueva-recepcion',
  btnGuardar: 'btn-guardar-recepcion',
  btnCancelar: 'btn-cancelar-recepcion',
  btnBuscar: 'btn-buscar-recepciones',
  btnLimpiar: 'btn-limpiar-filtros-recepciones',
  modal: 'modal-detalle-recepcion',
  modalCerrar: 'modal-detalle-recepcion-cerrar',
  modalAceptar: 'modal-detalle-recepcion-aceptar',
  modalEstado: 'modal-detalle-recepcion-estado-carga',
  tipoLoteExistente: 'tipo-lote-existente-recepcion',
  tipoLoteNuevo: 'tipo-lote-nuevo-recepcion',
  bloqueLoteExistente: 'contenedor-lote-existente-recepcion',
  bloqueLoteNuevo: 'contenedor-lote-nuevo-recepcion',
  numeroLoteNuevo: 'campo-numero-lote-recepcion',
  fechaEntradaLote: 'campo-fecha-entrada-lote-recepcion',
  fechaVencimientoLote: 'campo-fecha-vencimiento-lote-recepcion',
  procedenciaLote: 'campo-procedencia-lote-recepcion',
  tipoDocumento: 'campo-tipo-documento-recepcion',
  numeroDocumento: 'campo-numero-documento-recepcion',
  resumenTotal: 'resumen-total-recepciones',
  resumenMedicamentos: 'resumen-medicamentos-recibidos',
  resumenLotes: 'resumen-lotes-recibidos',
  resumenPeriodo: 'resumen-recepciones-periodo',
  resumenPendientes: 'resumen-recepciones-pendientes',
  resumenConfirmadas: 'resumen-recepciones-confirmadas',
});

const estado = {
  conexion: null,
  conexionDisponible: false,
  usuario: null,
  rol: '',
  departamento: '',
  permisos: {
    puedeConsultar: null,
    puedeRegistrar: null,
    puedeCrearMedicamento: null,
  },
  listaMedicamentos: null,
  listaLotes: null,
  medicamentoSeleccionado: null,
  loteSeleccionado: null,
  procedencias: [],
  enviando: false,
  historial: {
    items: [],
    pagina: 1,
    tamano: 20,
    total: 0,
    totalPaginas: 1,
  },
  filtros: {
    busqueda: '',
    medicamento: '',
    codigo: '',
    lote: '',
    procedencia: '',
    fechaInicial: '',
    fechaFinal: '',
    estado: '',
    usuario: '',
  },
  ultimoError: null,
};

let idempotenciaActual = null;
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
  dom.paginacion = $('paginacion-recepciones');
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
    if (obj[clave] !== undefined && obj[clave] !== null && obj[clave] !== '') return obj[clave];
    if (obj[clave] === 0 || obj[clave] === false) return obj[clave];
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
    } catch (_) { /* conservar original */ }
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
    } catch (_) { /* conservar original */ }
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
  alerta.className = `app-alerta app-alerta--${tipo || 'info'} app-farmacia-recepciones-mensaje`;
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
    console.warn('[recepciones] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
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
  const candidatos = [...claves, 'data', 'items', 'contenido', 'content', 'resultados', 'registros', 'lista', 'rows'];
  for (const c of candidatos) {
    const v = respuesta[c];
    if (Array.isArray(v)) return v;
    if (esObjeto(v) && Array.isArray(v.items)) return v.items;
    if (esObjeto(v) && Array.isArray(v.content)) return v.content;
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

async function verificarAcceso() {
  try {
    if (typeof controlSesion.verificarSesionAntesDeAcceder === 'function') {
      const resultado = await controlSesion.verificarSesionAntesDeAcceder({ redirigir: true });
      estado.usuario = resultado?.usuario || controlSesion.obtenerUsuarioActual?.() || null;
      estado.rol = normalizarTexto(resultado?.rol || controlSesion.obtenerRolUsuario?.(estado.usuario)).toUpperCase();
      estado.departamento = normalizarTexto(resultado?.departamento || controlSesion.obtenerDepartamentoUsuario?.(estado.usuario)).toUpperCase();
    } else {
      const usuario = controlSesion.obtenerUsuarioActual?.() || controlSesion.obtenerDatosSesionSegura?.()?.usuario || null;
      estado.usuario = usuario;
      estado.rol = normalizarTexto(controlSesion.obtenerRolUsuario?.(usuario)).toUpperCase();
      estado.departamento = normalizarTexto(controlSesion.obtenerDepartamentoUsuario?.(usuario)).toUpperCase();
      if (!usuario || !estado.rol) throw new Error('Sesión no válida.');
    }

    if (esAlmacen() || (!esFarmacia() && !esSuperAdmin())) {
      mostrarError('Acceso no autorizado. Este módulo es exclusivo para usuarios autorizados de Farmacia (o SuperAdmin en contexto de Farmacia).');
      bloquearFormulario(true);
      return false;
    }

    await consultarPermisos();
    return true;
  } catch (error) {
    console.error('[recepciones] Error de acceso/sesión:', error);
    mostrarError('No se pudo validar la sesión o los permisos. Inicie sesión nuevamente.');
    bloquearFormulario(true);
    return false;
  }
}

async function consultarPermisos() {
  try {
    const resp = await invocarConexion('permisosOperacion', {
      modulo: 'FARMACIA',
      operacion: 'RECEPCION_ORDINARIA',
      usuario: estado.usuario,
      rol: estado.rol,
      departamento: estado.departamento,
    });
    const obj = extraerObjeto(resp) || {};
    if (obj.puedeConsultar !== undefined) estado.permisos.puedeConsultar = Boolean(obj.puedeConsultar);
    if (obj.puedeRegistrar !== undefined) estado.permisos.puedeRegistrar = Boolean(obj.puedeRegistrar);
    if (obj.puedeCrearMedicamento !== undefined) estado.permisos.puedeCrearMedicamento = Boolean(obj.puedeCrearMedicamento);
  } catch (_) {
    // Permiso desconocido: la interfaz no asume autorización total; backend decide.
    estado.permisos.puedeConsultar = null;
    estado.permisos.puedeRegistrar = null;
  }
  aplicarPermisosUI();
}

function aplicarPermisosUI() {
  if (estado.permisos.puedeRegistrar === false) {
    if (dom[IDS.btnGuardar]) {
      dom[IDS.btnGuardar].disabled = true;
      dom[IDS.btnGuardar].setAttribute('aria-disabled', 'true');
    }
    if (dom[IDS.btnNueva]) dom[IDS.btnNueva].disabled = true;
  }
  actualizarVisibilidadBotonAgregar();
}

function bloquearFormulario(bloquear) {
  const form = dom[IDS.form];
  if (!form) return;
  Array.from(form.elements || []).forEach((el) => {
    if (bloquear) {
      el.disabled = true;
      el.setAttribute('aria-disabled', 'true');
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Medicamentos (lista buscable, solo registros reales)                       */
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
    });
    return extraerLista(resp, ['medicamentos', 'productos', 'items']);
  } catch (error) {
    console.warn('[recepciones] No se pudieron consultar medicamentos:', error);
    mostrarAdvertencia('No se pudo consultar el catálogo de medicamentos. Verifique la conexión centralizada.', { reemplazar: false });
    return [];
  }
}

function onMedicamentoSeleccionado(item) {
  estado.medicamentoSeleccionado = item || null;
  // Limpiar lote/cantidad/detalle al cambiar de medicamento (sin autoselección).
  limpiarSeleccionLote();
  limpiarCamposCantidadYDocumento();
  actualizarDetalleLote();

  if (estado.listaLotes) {
    estado.listaLotes.setContexto({
      medicamentoId: obtenerIdMedicamento(item),
      medicamento: item,
      inventario: 'MAYOR',
    });
    estado.listaLotes.limpiar();
    estado.listaLotes.setDisabled(!item || esModoLoteNuevo());
    if (item && !esModoLoteNuevo()) estado.listaLotes.ejecutarBusqueda('');
  }
}

async function actualizarVisibilidadBotonAgregar() {
  const btn = dom[IDS.btnAgregarMedicamento];
  if (!btn) return;
  let permitido = estado.permisos.puedeCrearMedicamento;
  if (permitido === null || permitido === undefined) {
    try {
      const resp = await invocarConexion('permisoCrearMedicamento', {
        usuario: estado.usuario,
        rol: estado.rol,
        departamento: estado.departamento,
      });
      if (typeof resp === 'boolean') permitido = resp;
      else {
        const obj = extraerObjeto(resp) || resp || {};
        permitido = Boolean(valorDe(obj, ['permitido', 'puede', 'puedeCrear', 'autorizado'], false));
      }
    } catch (_) {
      permitido = false;
    }
    estado.permisos.puedeCrearMedicamento = permitido;
  }
  btn.hidden = !permitido;
  if (permitido) btn.removeAttribute('aria-hidden');
  else btn.setAttribute('aria-hidden', 'true');
}

async function manejarAgregarMedicamento() {
  if (estado.permisos.puedeCrearMedicamento !== true) {
    mostrarError('No tiene permiso para registrar medicamentos.');
    return;
  }
  try {
    const metodo = resolverMetodo('abrirCrearMedicamento');
    if (!metodo) {
      mostrarAdvertencia('No hay un mecanismo de creación de medicamentos configurado en la conexión centralizada. Utilice el proceso autorizado de administración de catálogos.');
      return;
    }
    const resultado = await metodo.fn({
      usuario: estado.usuario,
      rol: estado.rol,
      departamento: estado.departamento,
    });
    const exito = resultado === true || valorDe(extraerObjeto(resultado) || {}, ['exito', 'ok', 'registrado', 'creado'], false);
    if (exito) await recargarMedicamentos(resultado);
  } catch (error) {
    console.error('[recepciones] Error al crear medicamento:', error);
    mostrarError('No se pudo completar el registro del medicamento. Utilice el proceso autorizado de catálogos.');
  }
}

async function recargarMedicamentos(resultadoCreacion) {
  if (estado.listaMedicamentos) {
    await estado.listaMedicamentos.ejecutarBusqueda(estado.listaMedicamentos.busqueda || '');
  }
  const creado = extraerObjeto(resultadoCreacion);
  const idCreado = obtenerIdMedicamento(creado);
  if (idCreado && estado.listaMedicamentos) {
    const encontrado = (estado.listaMedicamentos.items || []).find(
      (m) => String(obtenerIdMedicamento(m)) === String(idCreado)
    );
    if (encontrado) estado.listaMedicamentos.seleccionar(encontrado);
  }
}

/* -------------------------------------------------------------------------- */
/* Lotes: existente (selección manual) o nuevo (datos al backend)             */
/* -------------------------------------------------------------------------- */

function esModoLoteNuevo() {
  return Boolean(dom[IDS.tipoLoteNuevo]?.checked);
}

function obtenerIdLote(item) {
  return valorDe(item, ['id', 'idLote', 'loteId', 'identificadorLote', 'numeroLote', 'lote', 'codigoLote']);
}

function obtenerIdMedicamentoDeLote(item) {
  return valorDe(item, ['idMedicamento', 'medicamentoId', 'productoId', 'idProducto']);
}

function etiquetaLote(item) {
  return valorDe(item, ['numeroLote', 'lote', 'numero', 'codigoLote', 'codigo'], 'Lote');
}

async function proveedorLotes({ query } = {}) {
  const med = estado.medicamentoSeleccionado;
  const medId = obtenerIdMedicamento(med);
  if (!med || !medId || esModoLoteNuevo()) return [];
  try {
    const resp = await invocarConexion('lotesPorMedicamento', {
      medicamentoId: medId,
      idMedicamento: medId,
      medicamento: med,
      busqueda: normalizarTexto(query),
      numeroLote: normalizarTexto(query),
      inventario: 'MAYOR',
    });
    const lista = extraerLista(resp, ['lotes', 'items', 'registros']);
    // Solo lotes del medicamento seleccionado. Posteriormente backend revalida.
    return (Array.isArray(lista) ? lista : []).filter((l) => {
      const idMedLote = obtenerIdMedicamentoDeLote(l);
      return idMedLote === undefined || idMedLote === null || String(idMedLote) === String(medId);
    });
  } catch (error) {
    console.warn('[recepciones] No se pudieron consultar lotes:', error);
    mostrarAdvertencia('No se pudieron consultar los lotes del medicamento seleccionado.', { reemplazar: false });
    return [];
  }
}

async function onLoteSeleccionado(item) {
  estado.loteSeleccionado = item || null;
  actualizarDetalleLote();
}

function limpiarSeleccionLote() {
  estado.loteSeleccionado = null;
  if (estado.listaLotes) {
    estado.listaLotes.seleccionado = null;
    if (estado.listaLotes.input) estado.listaLotes.input.value = '';
  }
}

function alternarModoLote() {
  const nuevo = esModoLoteNuevo();
  if (dom[IDS.bloqueLoteExistente]) dom[IDS.bloqueLoteExistente].hidden = nuevo;
  if (dom[IDS.bloqueLoteNuevo]) {
    dom[IDS.bloqueLoteNuevo].hidden = !nuevo;
    dom[IDS.bloqueLoteNuevo].setAttribute('aria-hidden', nuevo ? 'false' : 'true');
  }
  if (dom[IDS.bloqueLoteExistente]) {
    dom[IDS.bloqueLoteExistente].setAttribute('aria-hidden', nuevo ? 'true' : 'false');
  }
  if (estado.listaLotes) {
    estado.listaLotes.setDisabled(nuevo || !estado.medicamentoSeleccionado);
    if (nuevo) limpiarSeleccionLote();
    else if (estado.medicamentoSeleccionado) estado.listaLotes.ejecutarBusqueda('');
  }
  if (nuevo) limpiarCamposLoteNuevo();
  actualizarDetalleLote();
  limpiarErroresCampos();
}

function limpiarCamposLoteNuevo() {
  [IDS.numeroLoteNuevo, IDS.fechaEntradaLote, IDS.fechaVencimientoLote, IDS.procedenciaLote]
    .forEach((id) => { const el = dom[id]; if (el) el.value = ''; });
}

function limpiarCamposCantidadYDocumento() {
  if (dom[IDS.cantidad]) dom[IDS.cantidad].value = '';
  if (dom[IDS.tipoDocumento]) dom[IDS.tipoDocumento].value = '';
  if (dom[IDS.numeroDocumento]) dom[IDS.numeroDocumento].value = '';
}

function leerLoteNuevo() {
  return {
    numeroLote: normalizarTexto(dom[IDS.numeroLoteNuevo]?.value),
    fechaEntrada: normalizarTexto(dom[IDS.fechaEntradaLote]?.value),
    fechaVencimiento: normalizarTexto(dom[IDS.fechaVencimientoLote]?.value),
    procedencia: normalizarTexto(dom[IDS.procedenciaLote]?.value),
  };
}

function actualizarDetalleLote() {
  const med = estado.medicamentoSeleccionado || {};
  const lote = estado.loteSeleccionado || null;
  const nuevo = esModoLoteNuevo() ? leerLoteNuevo() : null;
  const cantidad = dom[IDS.cantidad]?.value || '';

  establecerTexto('detalle-lote-codigo-medicamento', valorDe(med, ['codigo', 'codigoMedicamento']));
  establecerTexto('detalle-lote-nombre-medicamento', valorDe(med, ['nombre', 'nombreMedicamento', 'descripcion']));
  establecerTexto('detalle-lote-numero', lote ? etiquetaLote(lote) : nuevo?.numeroLote);
  establecerTexto('detalle-lote-cantidad-recibida', cantidad === '' ? null : cantidad);
  establecerTexto('detalle-lote-fecha-entrada', lote ? valorDe(lote, ['fechaEntrada', 'fechaEntradaOriginal', 'fechaIngreso']) : nuevo?.fechaEntrada);
  establecerTexto('detalle-lote-fecha-vencimiento', lote ? valorDe(lote, ['fechaVencimiento', 'vencimiento', 'fechaCaducidad']) : nuevo?.fechaVencimiento);
  establecerTexto('detalle-lote-procedencia', lote ? valorDe(lote, ['procedencia', 'origen', 'proveedor']) : nuevo?.procedencia);
  const doc = [normalizarTexto(dom[IDS.tipoDocumento]?.value), normalizarTexto(dom[IDS.numeroDocumento]?.value)].filter(Boolean).join(' · ');
  establecerTexto('detalle-lote-documento', doc || null);
  establecerTexto('detalle-lote-estado', lote ? valorDe(lote, ['estado', 'estadoLote', 'situacion']) : (nuevo ? 'Pendiente de validación del backend' : null));
}

/* -------------------------------------------------------------------------- */
/* Catálogos: procedencias y estados (sin listas estáticas)                   */
/* -------------------------------------------------------------------------- */

function normalizarOpcionCatalogo(item) {
  if (typeof item === 'string' || typeof item === 'number') {
    const texto = normalizarTexto(item);
    return texto ? { valor: texto, etiqueta: texto } : null;
  }
  const valor = valorDe(item, ['id', 'codigo', 'valor', 'nombre', 'descripcion', 'procedencia', 'estado'], '');
  const etiqueta = valorDe(item, ['etiqueta', 'nombre', 'descripcion', 'procedencia', 'estado'], valor);
  if (valor === '' && etiqueta === '') return null;
  return { valor: String(valor || etiqueta), etiqueta: String(etiqueta || valor) };
}

async function cargarCatalogos() {
  // Procedencias: solo fuente MySQL/catálogo autorizado de la conexión centralizada.
  try {
    const resp = await invocarConexion('procedencias', { modulo: 'FARMACIA', tipoOperacion: 'RECEPCION_ORDINARIA' });
    estado.procedencias = extraerLista(resp, ['procedencias', 'items', 'registros'])
      .map(normalizarOpcionCatalogo)
      .filter(Boolean);
  } catch (error) {
    console.warn('[recepciones] No se pudo consultar procedencias:', error);
    estado.procedencias = [];
    mostrarAdvertencia('No se pudieron consultar las procedencias autorizadas. Verifique la conexión centralizada.', { reemplazar: false });
  }
  llenarSelect(dom[IDS.procedencia], estado.procedencias, 'Seleccione una procedencia');
  llenarSelect(dom[IDS.filtroProcedencia], estado.procedencias, 'Todas');

  // Estados: solo estados reales informados por backend (si están disponibles).
  try {
    const resp = await invocarConexion('estados', { modulo: 'FARMACIA', operacion: 'RECEPCION' });
    const estados = extraerLista(resp, ['estados', 'items', 'registros']).map(normalizarOpcionCatalogo).filter(Boolean);
    llenarSelect(dom[IDS.filtroEstado], estados, 'Todos');
  } catch (_) {
    // Sin estados informados se conserva únicamente la opción "Todos" del HTML.
  }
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

/* -------------------------------------------------------------------------- */
/* Validación frontend                                                        */
/* -------------------------------------------------------------------------- */

function limpiarErroresCampos() {
  [
    'error-medicamento-recepcion',
    'error-lote-recepcion',
    'error-cantidad-recepcion',
    'error-fecha-recepcion',
    'error-procedencia-recepcion',
    'error-documento-recepcion',
  ].forEach((id) => { const el = $(id); if (el) el.textContent = ''; });
  [
    'grupo-medicamento-recepcion',
    'grupo-lote-recepcion',
    'grupo-cantidad-recepcion',
    'grupo-fecha-recepcion',
    'grupo-procedencia-recepcion',
  ].forEach((id) => $(id)?.classList.remove('app-campo--error'));
  [IDS.cantidad, IDS.fecha, IDS.procedencia].forEach((id) => dom[id]?.removeAttribute('aria-invalid'));
}

function marcarError(grupoId, mensajeId, mensaje) {
  $(grupoId)?.classList.add('app-campo--error');
  const m = $(mensajeId);
  if (m) m.textContent = mensaje;
}

function validarFormulario() {
  limpiarErroresCampos();
  const errores = [];

  const med = estado.medicamentoSeleccionado;
  const medId = obtenerIdMedicamento(med);
  if (!med || !medId) {
    errores.push({ tipo: 'medicamento', mensaje: 'Debe seleccionar un medicamento registrado.' });
    marcarError('grupo-medicamento-recepcion', 'error-medicamento-recepcion', 'Medicamento obligatorio.');
  }

  const cantidad = aNumero(dom[IDS.cantidad]?.value);
  if (cantidad === null) {
    errores.push({ tipo: 'cantidad', mensaje: 'La cantidad ingresada es inválida.' });
    marcarError('grupo-cantidad-recepcion', 'error-cantidad-recepcion', 'Cantidad inválida.');
    dom[IDS.cantidad]?.setAttribute('aria-invalid', 'true');
  } else if (cantidad <= 0 || !Number.isInteger(cantidad)) {
    errores.push({ tipo: 'cantidad', mensaje: 'La cantidad recibida debe ser numérica, positiva y en el formato permitido.' });
    marcarError('grupo-cantidad-recepcion', 'error-cantidad-recepcion', 'La cantidad debe ser un número entero mayor que cero.');
    dom[IDS.cantidad]?.setAttribute('aria-invalid', 'true');
  }

  const fecha = normalizarTexto(dom[IDS.fecha]?.value);
  if (!fecha) {
    errores.push({ tipo: 'fecha', mensaje: 'Debe indicar la fecha efectiva de recepción.' });
    marcarError('grupo-fecha-recepcion', 'error-fecha-recepcion', 'Fecha no válida.');
    dom[IDS.fecha]?.setAttribute('aria-invalid', 'true');
  } else {
    const fnValidar = typeof validaciones.validarFechaEfectiva === 'function'
      ? validaciones.validarFechaEfectiva
      : validaciones.validarFecha;
    if (typeof fnValidar === 'function') {
      const resultado = fnValidar(fecha, { campo: 'fechaEfectivaRecepcion', obligatorio: true, permitirAnteriores: true });
      if (resultado && resultado.valido === false) {
        errores.push({ tipo: 'fecha', mensaje: 'La fecha de recepción no es válida.' });
        marcarError('grupo-fecha-recepcion', 'error-fecha-recepcion', 'Fecha no válida.');
        dom[IDS.fecha]?.setAttribute('aria-invalid', 'true');
      }
    }
  }

  const procedencia = normalizarTexto(dom[IDS.procedencia]?.value);
  if (!procedencia) {
    errores.push({ tipo: 'procedencia', mensaje: 'Debe indicar la procedencia autorizada.' });
    marcarError('grupo-procedencia-recepcion', 'error-procedencia-recepcion', 'Procedencia obligatoria.');
    dom[IDS.procedencia]?.setAttribute('aria-invalid', 'true');
  } else if (estado.procedencias.length && !estado.procedencias.some((op) => op.valor === procedencia)) {
    errores.push({ tipo: 'procedencia', mensaje: 'La procedencia indicada no corresponde a una opción autorizada.' });
    marcarError('grupo-procedencia-recepcion', 'error-procedencia-recepcion', 'Procedencia no autorizada.');
    dom[IDS.procedencia]?.setAttribute('aria-invalid', 'true');
  }

  // Lote: existente (selección manual y pertenencia) o nuevo (datos mínimos).
  if (esModoLoteNuevo()) {
    const nuevo = leerLoteNuevo();
    if (!nuevo.numeroLote || !nuevo.fechaEntrada || !nuevo.fechaVencimiento) {
      errores.push({ tipo: 'lote', mensaje: 'Debe proporcionar número de lote, fecha de entrada y fecha de vencimiento del lote nuevo.' });
      marcarError('grupo-lote-recepcion', 'error-lote-recepcion', 'Datos del lote nuevo incompletos.');
    } else {
      const fEntrada = typeof validaciones.esFechaValida === 'function' ? validaciones.esFechaValida(nuevo.fechaEntrada) : true;
      const fVence = typeof validaciones.esFechaValida === 'function' ? validaciones.esFechaValida(nuevo.fechaVencimiento) : true;
      if (!fEntrada || !fVence) {
        errores.push({ tipo: 'lote', mensaje: 'Las fechas del lote nuevo no son válidas.' });
        marcarError('grupo-lote-recepcion', 'error-lote-recepcion', 'Fechas del lote no válidas.');
      }
    }
  } else {
    const lote = estado.loteSeleccionado;
    if (!lote || !obtenerIdLote(lote)) {
      errores.push({ tipo: 'lote', mensaje: 'Debe seleccionar un lote existente o registrar un lote nuevo.' });
      marcarError('grupo-lote-recepcion', 'error-lote-recepcion', 'Lote obligatorio.');
    } else {
      const idMedLote = obtenerIdMedicamentoDeLote(lote);
      if (medId && idMedLote && String(medId) !== String(idMedLote)) {
        errores.push({ tipo: 'lote', mensaje: 'El lote seleccionado no pertenece al medicamento indicado.' });
        marcarError('grupo-lote-recepcion', 'error-lote-recepcion', 'Lote no relacionado con el medicamento.');
      }
    }
  }

  // Documento: se marca visualmente cuando está incompleto; backend decide si es obligatorio.
  const tipoDoc = normalizarTexto(dom[IDS.tipoDocumento]?.value);
  const numDoc = normalizarTexto(dom[IDS.numeroDocumento]?.value);
  if ((tipoDoc && !numDoc) || (!tipoDoc && numDoc)) {
    const msg = $('error-documento-recepcion');
    if (msg) msg.textContent = 'Documento incompleto: indique la referencia y el número, o deje ambos campos vacíos.';
  }

  return { valido: errores.length === 0, errores };
}

/* -------------------------------------------------------------------------- */
/* Registro de recepción                                                      */
/* -------------------------------------------------------------------------- */

function generarIdempotencia() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `rec-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function construirPayloadRecepcion() {
  const med = estado.medicamentoSeleccionado || {};
  const medId = obtenerIdMedicamento(med);
  const lote = esModoLoteNuevo() ? null : (estado.loteSeleccionado || {});
  const loteId = lote ? obtenerIdLote(lote) : null;
  const medDesdeLote = lote ? obtenerIdMedicamentoDeLote(lote) : null;

  return {
    // Identidad del medicamento existente (nunca texto libre)
    medicamentoId: medId,
    idMedicamento: medId,
    codigoMedicamento: valorDe(med, ['codigo', 'codigoMedicamento']),
    nombreMedicamento: valorDe(med, ['nombre', 'nombreMedicamento', 'descripcion']),

    // Lote: existente (identidad conservada) o nuevo (lo crea/valida backend)
    tipoLote: esModoLoteNuevo() ? 'NUEVO' : 'EXISTENTE',
    loteId,
    idLote: loteId,
    numeroLote: lote ? valorDe(lote, ['numeroLote', 'lote', 'numero']) : leerLoteNuevo().numeroLote,
    loteNuevo: esModoLoteNuevo() ? leerLoteNuevo() : null,
    idMedicamentoLote: medDesdeLote || medId,

    // Movimiento (entrada ordinaria a Mayor; nunca Detal ni donación)
    cantidadRecibida: aNumero(dom[IDS.cantidad]?.value),
    fechaEfectiva: normalizarTexto(dom[IDS.fecha]?.value) || null,
    procedencia: normalizarTexto(dom[IDS.procedencia]?.value) || null,
    tipoDocumento: normalizarTexto(dom[IDS.tipoDocumento]?.value) || null,
    numeroDocumento: normalizarTexto(dom[IDS.numeroDocumento]?.value) || null,
    observaciones: normalizarTexto(dom[IDS.observaciones]?.value) || '',

    destino: 'MAYOR',
    inventarioDestino: 'MAYOR',
    tipoMovimiento: 'RECEPCION_ORDINARIA_FARMACIA',
    esDonacion: false,
    moduloOrigen: 'RECEPCIONES',
    registrarEn: 'MAYOR',

    // Idempotencia/auditoría (backend valida usuario/rol/permisos y fecha real de registro)
    claveIdempotencia: idempotenciaActual,
    idempotencyKey: idempotenciaActual,
    usuario: estado.usuario,
    rol: estado.rol,
    departamento: estado.departamento,
  };
}

async function iniciarRegistroRecepcion(evento) {
  if (evento) evento.preventDefault();
  if (estado.enviando) return;

  const { valido, errores } = validarFormulario();
  if (!valido) {
    if (errores.some((e) => e.tipo === 'medicamento')) {
      mostrarError('No se puede registrar la recepción: seleccione un medicamento registrado.');
    } else {
      mostrarError('Revise los campos obligatorios antes de guardar la recepción.');
    }
    return;
  }
  if (estado.permisos.puedeRegistrar === false) {
    mostrarError('No tiene permisos para registrar recepciones.');
    return;
  }

  const resumen = [
    `Medicamento: ${formatearTexto(etiquetaMedicamento(estado.medicamentoSeleccionado))}`,
    `Lote: ${formatearTexto(esModoLoteNuevo() ? leerLoteNuevo().numeroLote : etiquetaLote(estado.loteSeleccionado))}`,
    `Cantidad recibida: ${formatearTexto(dom[IDS.cantidad]?.value)}`,
    `Fecha efectiva: ${formatearTexto(dom[IDS.fecha]?.value)}`,
    `Procedencia: ${formatearTexto(dom[IDS.procedencia]?.value)}`,
    'Destino: Inventario Mayor (no Detal). No es una donación.',
  ].join('\n');

  if (typeof formularios.solicitarConfirmacion === 'function') {
    try {
      const confirmado = await formularios.solicitarConfirmacion({
        titulo: 'Confirmar recepción',
        mensaje: 'Se registrará una recepción ordinaria y su incorporación a Inventario Mayor conforme a las reglas del backend.',
        detalle: resumen,
        textoConfirmar: 'Confirmar y enviar',
        textoCancelar: 'Cancelar',
        tipo: 'info',
      });
      if (!confirmado) {
        mostrarInfo('Registro cancelado. No se realizó ninguna incorporación al inventario.');
        return;
      }
    } catch (_) { /* si falla el diálogo, se mantiene la confirmación implícita del envío */ }
  }

  idempotenciaActual = generarIdempotencia();
  await enviarRecepcion();
}

async function enviarRecepcion() {
  if (estado.enviando) return;
  const btn = dom[IDS.btnGuardar];
  estado.enviando = true;
  if (btn) { btn.disabled = true; btn.setAttribute('aria-disabled', 'true'); }
  dom[IDS.form]?.classList.add('app-farmacia-recepciones--procesando');
  mostrarInfo('Registrando recepción. Espere la confirmación del servidor antes de cerrar esta ventana.');

  try {
    const payload = construirPayloadRecepcion();
    const resp = await invocarConexion('registrar', payload);
    const obj = extraerObjeto(resp) || resp || {};
    const exito = resp === true ||
      valorDe(obj, ['exito', 'ok', 'confirmada', 'registrada', 'success'], false) === true ||
      (!valorDe(obj, ['error', 'fallo'], false) && valorDe(obj, ['id', 'identificador', 'recepcionId'], null) !== null);

    if (!exito) {
      const msg = normalizarTexto(valorDe(obj, ['mensaje', 'message', 'detalle', 'error'], '')) ||
        'La recepción no fue confirmada por el servidor.';
      throw Object.assign(new Error(msg), { respuesta: obj, codigo: valorDe(obj, ['codigo', 'code']) });
    }

    // Solo tras confirmación real se informa éxito y se actualizan datos.
    mostrarExito(normalizarTexto(valorDe(obj, ['mensaje', 'message'], 'Recepción registrada y confirmada correctamente.')));
    document.dispatchEvent(new CustomEvent('app:recepcion:confirmada', { detail: { respuesta: obj, payload } }));
    document.dispatchEvent(new CustomEvent('farmacia:recepcion:confirmada', { detail: { respuesta: obj } }));

    await Promise.allSettled([
      cargarResumen(),
      cargarHistorial({ pagina: 1 }),
      consultarExistenciasMayor(obj),
    ]);
    resetFormulario();
  } catch (error) {
    console.error('[recepciones] Error al registrar recepción:', error);
    estado.ultimoError = error;
    const mensaje = resolverMensajeError(error);
    mostrarError(mensaje);
    // No asumir éxito parcial: reconsultar datos confirmados por servidor.
    await Promise.allSettled([cargarResumen(), cargarHistorial({ pagina: estado.historial.pagina })]);
  } finally {
    estado.enviando = false;
    dom[IDS.form]?.classList.remove('app-farmacia-recepciones--procesando');
    if (btn && estado.permisos.puedeRegistrar !== false) {
      btn.disabled = false;
      btn.removeAttribute('aria-disabled');
    }
    idempotenciaActual = null;
  }
}

function resolverMensajeError(error) {
  const codigo = normalizarTexto(error?.codigo || error?.respuesta?.codigo || error?.code).toUpperCase();
  const msg = normalizarTexto(error?.message || error?.respuesta?.mensaje || error?.respuesta?.message || '');
  const mapa = {
    MEDICAMENTO_INEXISTENTE: 'Medicamento inexistente.',
    LOTE_INEXISTENTE: 'Lote inexistente.',
    LOTE_NO_CORRESPONDE: 'El lote indicado no pertenece al medicamento seleccionado.',
    LOTE_DUPLICADO: 'Ya existe un lote con esa identificación. Verifique los datos del lote.',
    CANTIDAD_INVALIDA: 'Cantidad inválida.',
    FECHA_INVALIDA: 'Fecha de recepción no válida.',
    PROCEDENCIA_INCORRECTA: 'Procedencia incorrecta o no autorizada.',
    DOCUMENTO_INCOMPLETO: 'Documento incompleto o no válido.',
    NO_AUTORIZADO: 'Usuario sin permisos para registrar la recepción.',
    SESION_EXPIRADA: 'Sesión expirada. Inicie sesión nuevamente.',
    ERROR_SERVIDOR: 'Error del servidor. La recepción no fue confirmada.',
    CONFLICTO_CONCURRENCIA: 'Conflicto por actualización simultánea. Consulte nuevamente los datos.',
  };
  if (codigo && mapa[codigo]) return mapa[codigo];
  if (/sesion/i.test(msg)) return 'Sesión expirada o no válida.';
  if (/permiso|autoriz/i.test(msg)) return 'Usuario sin permisos o recepción no autorizada.';
  if (/lote/i.test(msg)) return 'No se pudo validar el lote indicado. Verifique su identificación y medicamento.';
  if (/cantidad/i.test(msg)) return 'Cantidad inválida. Verifique el valor recibido.';
  if (/fecha|periodo/i.test(msg)) return 'Fecha de recepción no válida o período no autorizado.';
  if (/procedencia/i.test(msg)) return 'Procedencia incorrecta o no autorizada.';
  if (/documento/i.test(msg)) return 'Documento incompleto o no válido.';
  if (/conex|red|network|fetch/i.test(msg)) return 'Error de conexión. No se confirmó la recepción; verifique los datos actuales.';
  if (/servidor|500|intern/i.test(msg)) return 'Error del servidor. No se confirmó la recepción; consulte nuevamente el historial.';
  if (error?.codigo === 'CONEXION_NO_DISPONIBLE' || error?.codigo === 'METODO_NO_DISPONIBLE') {
    return `No se pudo registrar la recepción: ${mensajeConexion('registrar')}`;
  }
  return msg || 'No se pudo registrar la recepción. Consulte el historial antes de reintentar.';
}

async function consultarExistenciasMayor(respuesta) {
  const obj = extraerObjeto(respuesta) || {};
  const loteId = valorDe(obj, ['loteId', 'idLote'], estado.loteSeleccionado ? obtenerIdLote(estado.loteSeleccionado) : null);
  if (!loteId || !resolverMetodo('existenciasMayor')) return;
  try {
    await invocarConexion('existenciasMayor', {
      loteId,
      idLote: loteId,
      medicamentoId: valorDe(obj, ['medicamentoId', 'idMedicamento'], null),
    });
  } catch (_) { /* actualización de existencias depende del backend */ }
}

function resetFormulario() {
  if (estado.listaMedicamentos) estado.listaMedicamentos.limpiar();
  if (estado.listaLotes) { estado.listaLotes.limpiar(); estado.listaLotes.setDisabled(true); }
  estado.medicamentoSeleccionado = null;
  estado.loteSeleccionado = null;
  if (dom[IDS.tipoLoteExistente]) dom[IDS.tipoLoteExistente].checked = true;
  alternarModoLote();
  [IDS.cantidad, IDS.fecha, IDS.procedencia, IDS.observaciones, IDS.tipoDocumento, IDS.numeroDocumento]
    .forEach((id) => { const el = dom[id]; if (el) el.value = ''; });
  limpiarCamposLoteNuevo();
  limpiarErroresCampos();
  actualizarDetalleLote();
}

/* -------------------------------------------------------------------------- */
/* Resumen e historial                                                        */
/* -------------------------------------------------------------------------- */

function leerFiltros() {
  estado.filtros.busqueda = normalizarTexto(dom[IDS.busqueda]?.value);
  estado.filtros.medicamento = normalizarTexto(dom[IDS.filtroMedicamento]?.value);
  estado.filtros.codigo = normalizarTexto(dom[IDS.filtroCodigo]?.value);
  estado.filtros.lote = normalizarTexto(dom[IDS.filtroLote]?.value);
  estado.filtros.procedencia = normalizarTexto(dom[IDS.filtroProcedencia]?.value);
  estado.filtros.fechaInicial = normalizarTexto(dom[IDS.filtroFechaInicial]?.value);
  estado.filtros.fechaFinal = normalizarTexto(dom[IDS.filtroFechaFinal]?.value);
  estado.filtros.estado = normalizarTexto(dom[IDS.filtroEstado]?.value);
  estado.filtros.usuario = normalizarTexto(dom[IDS.filtroUsuario]?.value);
}

function paramsFiltros() {
  return {
    busqueda: estado.filtros.busqueda,
    medicamento: estado.filtros.medicamento,
    codigo: estado.filtros.codigo,
    lote: estado.filtros.lote,
    procedencia: estado.filtros.procedencia || null,
    fechaInicial: estado.filtros.fechaInicial || null,
    fechaFinal: estado.filtros.fechaFinal || null,
    estado: estado.filtros.estado || null,
    usuario: estado.filtros.usuario,
    modulo: 'FARMACIA',
    tipoMovimiento: 'RECEPCION_ORDINARIA_FARMACIA',
    excluirDonaciones: true,
  };
}

async function cargarResumen() {
  leerFiltros();
  try {
    const resp = await invocarConexion('resumen', {
      ...paramsFiltros(),
      pagina: estado.historial.pagina,
      tamano: estado.historial.tamano,
    });
    const obj = extraerObjeto(resp) || {};
    establecerTexto(IDS.resumenTotal, valorDe(obj, ['totalRecepciones', 'total', 'cantidadRecepciones'], null));
    establecerTexto(IDS.resumenMedicamentos, valorDe(obj, ['medicamentosRecibidos', 'cantidadMedicamentos', 'totalMedicamentos'], null));
    establecerTexto(IDS.resumenLotes, valorDe(obj, ['lotesRecibidos', 'cantidadLotes', 'totalLotes'], null));
    establecerTexto(IDS.resumenPeriodo, valorDe(obj, ['recepcionesPeriodo', 'periodo', 'recepcionesDelPeriodo'], null));
    establecerTexto(IDS.resumenPendientes, valorDe(obj, ['recepcionesPendientes', 'pendientes'], null));
    establecerTexto(IDS.resumenConfirmadas, valorDe(obj, ['recepcionesConfirmadas', 'confirmadas'], null));
  } catch (error) {
    console.warn('[recepciones] No se pudo cargar el resumen:', error);
    [IDS.resumenTotal, IDS.resumenMedicamentos, IDS.resumenLotes, IDS.resumenPeriodo, IDS.resumenPendientes, IDS.resumenConfirmadas]
      .forEach((id) => establecerTexto(id, '—'));
  }
}

async function cargarHistorial({ pagina = 1 } = {}) {
  leerFiltros();
  estado.historial.pagina = pagina;
  try {
    const resp = await invocarConexion('historial', {
      ...paramsFiltros(),
      pagina,
      tamano: estado.historial.tamano,
      limite: estado.historial.tamano,
    });
    const obj = extraerObjeto(resp) || {};
    const items = extraerLista(resp, ['recepciones', 'historial', 'items', 'registros']);
    estado.historial.items = items;
    estado.historial.total = aNumero(valorDe(obj, ['total', 'totalRegistros', 'totalElementos'], items.length)) ?? items.length;
    estado.historial.totalPaginas = Math.max(1, Math.ceil(estado.historial.total / estado.historial.tamano));
    renderizarHistorial();
    renderizarPaginacion();
  } catch (error) {
    console.warn('[recepciones] No se pudo consultar el historial:', error);
    estado.historial.items = [];
    estado.historial.total = 0;
    estado.historial.totalPaginas = 1;
    limpiarTabla(dom.tbody, 11, 'No se pudo cargar el historial', mensajeConexion('historial'));
    renderizarPaginacion();
  }
}

function renderizarHistorial() {
  const tbody = dom.tbody;
  if (!tbody) return;
  const items = estado.historial.items || [];
  if (!items.length) {
    limpiarTabla(tbody, 11, 'No hay recepciones para mostrar', 'Use la búsqueda y los filtros para consultar las recepciones registradas en el sistema.');
    return;
  }
  tbody.innerHTML = '';
  items.forEach((item) => {
    const tr = document.createElement('tr');
    tr.className = 'app-tabla__fila';
    const estadoTexto = normalizarTexto(valorDe(item, ['estado', 'estatus'], ''));

    const celdas = [
      formatearTexto(valorDe(item, ['identificador', 'id', 'recepcionId', 'codigo', 'folio'])),
      formatearFecha(valorDe(item, ['fechaEfectiva', 'fechaRecepcion', 'fecha'])),
      formatearFechaHora(valorDe(item, ['fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro', 'creadoEn', 'registradoEn'])),
      formatearTexto(valorDe(item, ['medicamento', 'nombreMedicamento', 'producto'])),
      formatearTexto(valorDe(item, ['numeroLote', 'lote', 'loteNumero'])),
      formatearNumero(valorDe(item, ['cantidad', 'cantidadRecibida'])),
      formatearTexto(valorDe(item, ['procedencia', 'origen'])),
      formatearTexto(valorDe(item, ['documento', 'referenciaDocumento', 'numeroDocumento'])),
      formatearTexto(valorDe(item, ['usuarioResponsable', 'usuario', 'responsable', 'registradoPor'])),
      estadoTexto || '—',
    ];

    celdas.forEach((texto, idx) => {
      const td = document.createElement('td');
      td.className = 'app-tabla__celda' + (idx === 5 ? ' app-tabla__celda--numero' : '');
      if (idx === 9) {
        const badge = document.createElement('span');
        badge.className = `app-farmacia-recepciones-estado app-farmacia-recepciones-estado--${claseEstado(estadoTexto)}`;
        badge.textContent = texto;
        td.appendChild(badge);
      } else {
        td.textContent = texto;
      }
      tr.appendChild(td);
    });

    const tdAccion = document.createElement('td');
    tdAccion.className = 'app-tabla__celda app-tabla__celda--acciones';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'app-btn app-btn--secundario app-btn--sm';
    btn.textContent = 'Ver detalle';
    btn.addEventListener('click', () => consultarDetalleRecepcion(item));
    tdAccion.appendChild(btn);
    tr.appendChild(tdAccion);
    tbody.appendChild(tr);
  });
}

function claseEstado(texto) {
  const t = normalizarTexto(texto).toLowerCase();
  if (/confirm/.test(t)) return 'confirmado';
  if (/pendient/.test(t)) return 'pendiente';
  if (/anul/.test(t)) return 'anulado';
  if (/error|rechaz/.test(t)) return 'error';
  if (/proces|curso/.test(t)) return 'en-proceso';
  return 'informativo';
}

function renderizarPaginacion() {
  if (!dom.paginacion) return;
  dom.paginacion.innerHTML = '';
  const total = estado.historial.total || 0;
  if (!total) return;
  const pagina = estado.historial.pagina;
  const totalPaginas = estado.historial.totalPaginas || 1;

  const info = document.createElement('span');
  info.className = 'app-farmacia-recepciones-paginacion-info';
  info.textContent = `Página ${pagina} de ${totalPaginas} · ${total} registros`;
  dom.paginacion.appendChild(info);

  const anterior = document.createElement('button');
  anterior.type = 'button';
  anterior.className = 'app-btn app-btn--secundario app-btn--sm';
  anterior.textContent = 'Anterior';
  anterior.disabled = pagina <= 1;
  anterior.addEventListener('click', () => cargarHistorial({ pagina: pagina - 1 }));

  const siguiente = document.createElement('button');
  siguiente.type = 'button';
  siguiente.className = 'app-btn app-btn--secundario app-btn--sm';
  siguiente.textContent = 'Siguiente';
  siguiente.disabled = pagina >= totalPaginas;
  siguiente.addEventListener('click', () => cargarHistorial({ pagina: pagina + 1 }));

  dom.paginacion.append(anterior, siguiente);
}

/* -------------------------------------------------------------------------- */
/* Detalle de recepción                                                       */
/* -------------------------------------------------------------------------- */

function abrirModal() {
  const modal = dom[IDS.modal];
  if (!modal) return;
  modal.hidden = false;
  modal.removeAttribute('aria-hidden');
  if (dom.modalEstado) dom.modalEstado.textContent = '';
  (dom.modalAceptar || dom.modalCerrar)?.focus?.();
}

function cerrarModal() {
  const modal = dom[IDS.modal];
  if (!modal) return;
  modal.hidden = true;
  modal.setAttribute('aria-hidden', 'true');
}

async function consultarDetalleRecepcion(item) {
  const id = valorDe(item, ['id', 'identificador', 'recepcionId', 'codigo']);
  abrirModal();
  if (dom.modalEstado) dom.modalEstado.textContent = 'Consultando detalle de la recepción…';
  try {
    const resp = id ? await invocarConexion('detalle', { id, recepcionId: id, identificador: id }) : null;
    const det = extraerObjeto(resp) || item || {};
    establecerTexto('modal-detalle-recepcion-id', valorDe(det, ['identificador', 'id', 'recepcionId', 'codigo']));
    establecerTexto('modal-detalle-recepcion-fecha-efectiva', formatearFecha(valorDe(det, ['fechaEfectiva', 'fechaRecepcion', 'fecha'])));
    establecerTexto('modal-detalle-recepcion-fecha-registro', formatearFechaHora(valorDe(det, ['fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro'])));
    establecerTexto('modal-detalle-recepcion-medicamento', valorDe(det, ['medicamento', 'nombreMedicamento']));
    establecerTexto('modal-detalle-recepcion-codigo', valorDe(det, ['codigoMedicamento', 'codigo']));
    establecerTexto('modal-detalle-recepcion-lote', valorDe(det, ['numeroLote', 'lote', 'loteNumero']));
    establecerTexto('modal-detalle-recepcion-cantidad', formatearNumero(valorDe(det, ['cantidad', 'cantidadRecibida'])));
    establecerTexto('modal-detalle-recepcion-procedencia', valorDe(det, ['procedencia', 'origen']));
    establecerTexto('modal-detalle-recepcion-documento', valorDe(det, ['documento', 'referenciaDocumento', 'numeroDocumento']));
    establecerTexto('modal-detalle-recepcion-usuario', valorDe(det, ['usuarioResponsable', 'usuario', 'responsable']));
    establecerTexto('modal-detalle-recepcion-estado', valorDe(det, ['estado', 'estatus']));
    establecerTexto('modal-detalle-recepcion-fecha-entrada', formatearFecha(valorDe(det, ['fechaEntrada', 'fechaEntradaLote', 'fechaIngreso'])));
    establecerTexto('modal-detalle-recepcion-fecha-vencimiento', formatearFecha(valorDe(det, ['fechaVencimiento', 'vencimiento'])));
    establecerTexto('modal-detalle-recepcion-observaciones', valorDe(det, ['observaciones']));
    if (dom.modalEstado) dom.modalEstado.textContent = '';
  } catch (error) {
    console.warn('[recepciones] Error al consultar detalle:', error);
    if (dom.modalEstado) dom.modalEstado.textContent = 'No se pudo consultar el detalle. Verifique la conexión centralizada.';
  }
}

/* -------------------------------------------------------------------------- */
/* Eventos e inicialización                                                   */
/* -------------------------------------------------------------------------- */

function crearPaginacionSiFalta() {
  if ($('paginacion-recepciones')) return;
  const marco = dom[IDS.tabla]?.closest('.app-farmacia-recepciones-tabla-marco');
  const destino = marco?.parentElement || dom[IDS.tabla]?.parentElement;
  if (!destino) return;
  const wrapper = document.createElement('div');
  wrapper.id = 'paginacion-recepciones';
  wrapper.className = 'app-formulario__acciones app-farmacia-recepciones-paginacion';
  wrapper.setAttribute('role', 'group');
  wrapper.setAttribute('aria-label', 'Paginación del historial de recepciones');
  destino.appendChild(wrapper);
  dom.paginacion = wrapper;
}

function vincularEventos() {
  dom[IDS.form]?.addEventListener('submit', iniciarRegistroRecepcion);

  dom[IDS.btnNueva]?.addEventListener('click', () => {
    resetFormulario();
    limpiarContenedorMensajes();
    dom[IDS.medicamento]?.querySelector('input')?.focus?.();
    dom[IDS.form]?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  });

  dom[IDS.btnCancelar]?.addEventListener('click', () => {
    resetFormulario();
    limpiarContenedorMensajes();
    mostrarInfo('Operación cancelada. No se registró ninguna recepción.');
  });

  dom[IDS.btnAgregarMedicamento]?.addEventListener('click', manejarAgregarMedicamento);

  [IDS.tipoLoteExistente, IDS.tipoLoteNuevo].forEach((id) => {
    dom[id]?.addEventListener('change', alternarModoLote);
  });

  [IDS.numeroLoteNuevo, IDS.fechaEntradaLote, IDS.fechaVencimientoLote, IDS.procedenciaLote, IDS.cantidad, IDS.tipoDocumento, IDS.numeroDocumento]
    .forEach((id) => dom[id]?.addEventListener('input', actualizarDetalleLote));

  dom[IDS.formFiltros]?.addEventListener('submit', (e) => {
    e.preventDefault();
    cargarResumen();
    cargarHistorial({ pagina: 1 });
  });
  dom[IDS.formFiltros]?.addEventListener('reset', () => {
    setTimeout(() => {
      cargarResumen();
      cargarHistorial({ pagina: 1 });
    }, 0);
  });

  dom.modalCerrar?.addEventListener('click', cerrarModal);
  dom.modalAceptar?.addEventListener('click', cerrarModal);
  dom[IDS.modal]?.addEventListener('click', (e) => {
    if (e.target === dom[IDS.modal]) cerrarModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dom[IDS.modal] && !dom[IDS.modal].hidden) cerrarModal();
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
      placeholder: 'Seleccione un medicamento para ver sus lotes…',
      disabled: true,
      buscarProvider: proveedorLotes,
      getId: (item) => obtenerIdLote(item),
      getLabel: (item) => {
        const num = valorDe(item, ['numeroLote', 'lote', 'numero'], 'Lote');
        const vence = valorDe(item, ['fechaVencimiento', 'vencimiento'], '');
        return vence ? `${num} · Vence: ${formatearFecha(vence)}` : String(num);
      },
      getCodigo: (item) => valorDe(item, ['codigoLote', 'codigoBarras', 'codigo'], ''),
      getDetalle: (item) => {
        const partes = [];
        const entra = valorDe(item, ['fechaEntrada', 'fechaIngreso'], '');
        if (entra) partes.push(`Entrada: ${formatearFecha(entra)}`);
        const proc = valorDe(item, ['procedencia', 'origen'], '');
        if (proc) partes.push(`Procedencia: ${proc}`);
        const est = valorDe(item, ['estado', 'estadoLote'], '');
        if (est) partes.push(`Estado: ${est}`);
        return partes.join(' · ');
      },
      onSeleccion: (item) => onLoteSeleccionado(item),
      onCambio: (item) => onLoteSeleccionado(item),
    });
  }
}

async function inicializar() {
  cacheDom();
  crearPaginacionSiFalta();
  vincularEventos();
  inicializarListas();
  alternarModoLote();

  const conexionOk = await cargarConexion();
  if (!conexionOk) {
    mostrarAdvertencia(`No se encontró la conexión centralizada (${MODULO_CONEXION}). Configure las conexiones de frontend para consultar datos reales y registrar recepciones.`, { reemplazar: false });
  }

  const accesoOk = await verificarAcceso();
  if (!accesoOk) return;

  await Promise.allSettled([
    cargarCatalogos(),
    cargarResumen(),
    cargarHistorial({ pagina: 1 }),
  ]);

  actualizarDetalleLote();
}

if (typeof base.alCargarDOM === 'function') {
  base.alCargarDOM(() => { inicializar(); });
} else if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { inicializar(); });
} else {
  inicializar();
}

// Exposición mínima para depuración/integración controlada (sin datos simulados).
window.appRecepcionesFarmacia = Object.freeze({
  recargarHistorial: () => cargarHistorial({ pagina: 1 }),
  recargarResumen: () => cargarResumen(),
  recargarMedicamentos: () => recargarMedicamentos(null),
  obtenerEstado: () => ({ ...estado, conexion: undefined }),
});
