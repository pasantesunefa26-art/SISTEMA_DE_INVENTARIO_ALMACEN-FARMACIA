/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Farmacia/Control_Insulina/control-insulina.js
 * -----------------------------------------------------------------------------
 * Lógica funcional del módulo Control de Insulina de Farmacia.
 *
 * RESPONSABILIDADES
 * - Verificar sesión, departamento, rol y permisos antes de habilitar la
 *   interfaz; la autorización definitiva siempre corresponde al backend.
 * - Consultar insulinas registradas, lotes relacionados, existencia real,
 *   formatos, estados, resumen, historial, paginación y detalle mediante la
 *   conexión centralizada de Farmacia. No se crean catálogos estáticos.
 * - Registrar únicamente los datos contemplados por el formato devuelto por
 *   el backend, con selección manual de insulina y lote.
 * - Permitir fechas efectivas retroactivas sin reemplazarlas: la fecha y hora
 *   real de registro la conserva el servidor y la bitácora la genera el backend.
 *
 * REGLAS RESPETADAS
 * - No se identifican insulinas por coincidencias de texto: la clasificación
 *   y la existencia las decide el catálogo real del backend.
 * - No se implementa FEFO ni selección automática de lotes.
 * - No se modifica existencia, se generan movimientos ni se alteran registros
 *   confirmados desde esta pantalla.
 * - No se prescriben dosis, frecuencias, indicaciones médicas ni reglas de
 *   conservación; los campos clínicos sólo se generan si el backend los informa.
 * - No se almacena información personal en localStorage/sessionStorage.
 * - No se crean eventos de bitácora desde JavaScript.
 *
 * DEPENDENCIAS / CONTRATO DE INTEGRACIÓN
 * - ../../Compartidos/JS/base.js
 * - ../../Compartidos/JS/validaciones.js
 * - ../../Compartidos/JS/formularios.js
 * - ../../Compartidos/JS/listas-buscables.js
 * - ../../Compartidos/JS/control-sesion.js
 * - ../../../conexiones/frontend/farmacia.conexion.js (obligatoria)
 *
 * CONTRATO ESPERADO DE LA CONEXIÓN CENTRALIZADA
 *   permisos(...), permisoCrearMedicamento(...), abrirCrearMedicamento(...),
 *   medicamentos(...), lotesPorMedicamento(...), loteActual(...),
 *   formatos(...), estados(...), registrar(...), resumen(...),
 *   historial(...), detalle(...).
 *
 * Si un método aún no existe, se informa la dependencia con un mensaje claro
 * y NO se simulan insulinas, lotes, existencias, registros ni formatos.
 * ============================================================================
 */

import * as base from '../../Compartidos/JS/base.js';
import * as validaciones from '../../Compartidos/JS/validaciones.js';
import * as formularios from '../../Compartidos/JS/formularios.js';
import * as listasBuscables from '../../Compartidos/JS/listas-buscables.js';
import * as controlSesion from '../../Compartidos/JS/control-sesion.js';

/** Única fuente de datos/operaciones del módulo (sin duplicar HTTP aquí). */
const MODULO_CONEXION = '../../../conexiones/frontend/farmacia.conexion.js';

/** Nombres candidatos; se resuelve el primero disponible en la conexión. */
const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosControlInsulina',
    'consultarPermisosInsulina',
    'obtenerPermisosControlInsulina',
    'verificarPermisosControlInsulina',
  ],
  permisoCrearMedicamento: [
    'puedeCrearMedicamento',
    'consultarPermisoCrearMedicamento',
    'verificarPermisoCrearMedicamento',
  ],
  abrirCrearMedicamento: [
    'abrirCrearMedicamento',
    'iniciarCreacionMedicamento',
    'abrirRegistroMedicamento',
  ],
  medicamentos: [
    'consultarInsulinasRegistradas',
    'consultarMedicamentosInsulina',
    'buscarInsulinas',
    'consultarMedicamentos',
    'buscarMedicamentos',
    'listarMedicamentos',
    'obtenerMedicamentos',
  ],
  lotesPorMedicamento: [
    'consultarLotesInsulina',
    'consultarLotesPorMedicamento',
    'consultarLotesMedicamento',
    'obtenerLotesPorMedicamento',
    'listarLotesPorMedicamento',
  ],
  loteActual: [
    'consultarLoteInsulinaActual',
    'consultarLoteActual',
    'consultarExistenciaLoteInsulina',
    'consultarExistenciaLote',
    'verificarLoteInsulina',
  ],
  formatos: [
    'consultarFormatosControlInsulina',
    'consultarCamposControlInsulina',
    'obtenerFormatosControlInsulina',
    'consultarConfiguracionControlInsulina',
  ],
  estados: [
    'consultarEstadosControlInsulina',
    'consultarEstadosInsulina',
    'obtenerEstadosControlInsulina',
  ],
  registrar: [
    'registrarControlInsulina',
    'guardarControlInsulina',
    'crearControlInsulina',
    'registrarControlInsulinaFarmacia',
  ],
  resumen: [
    'consultarResumenControlInsulina',
    'obtenerResumenControlInsulina',
    'consultarEstadisticasControlInsulina',
  ],
  historial: [
    'consultarHistorialControlInsulina',
    'obtenerHistorialControlInsulina',
    'listarControlesInsulina',
    'consultarControlesInsulina',
  ],
  detalle: [
    'consultarDetalleControlInsulina',
    'obtenerDetalleControlInsulina',
    'consultarControlInsulina',
  ],
});

const IDS = Object.freeze({
  form: 'form-control-insulina',
  formFiltros: 'form-filtros-control-insulina',
  mensaje: 'mensaje-control-insulina',
  identificador: 'campo-identificador-control-insulina',
  fechaRegistro: 'campo-fecha-registro-control-insulina',
  medicamento: 'campo-insulina',
  btnAgregarMedicamento: 'btn-agregar-insulina',
  lote: 'campo-lote-insulina',
  camposFormato: 'campos-formatos-control-insulina',
  fechaControl: 'campo-fecha-control-insulina',
  responsable: 'campo-responsable-insulina',
  observaciones: 'campo-observaciones-insulina',
  tabla: 'tabla-control-insulina',
  busqueda: 'busqueda-control-insulina',
  filtroInsulina: 'filtro-insulina-control-insulina',
  filtroCodigo: 'filtro-codigo-control-insulina',
  filtroLote: 'filtro-lote-insulina',
  filtroFechaInicial: 'filtro-fecha-inicial-insulina',
  filtroFechaFinal: 'filtro-fecha-final-insulina',
  filtroResponsable: 'filtro-responsable-control-insulina',
  filtroEstado: 'filtro-estado-insulina',
  paginacion: 'paginacion-control-insulina',
  resumenTotal: 'insulina-total-registros',
  resumenActivos: 'insulina-registros-activos',
  resumenPeriodo: 'insulina-registros-periodo',
  resumenCantidad: 'insulina-cantidad-registrada',
  resumenLotes: 'insulina-total-lotes',
  resumenPendientes: 'insulina-pendientes-revision',
  btnNuevo: 'btn-nuevo-control-insulina',
  btnGuardar: 'btn-guardar-control-insulina',
  btnCancelar: 'btn-cancelar-control-insulina',
  btnBuscar: 'btn-buscar-control-insulina',
  btnLimpiar: 'btn-limpiar-filtros-control-insulina',
  modal: 'modal-detalle-insulina',
  modalCerrar: 'modal-detalle-insulina-cerrar',
  modalAceptar: 'modal-detalle-insulina-aceptar',
  modalEstado: 'modal-detalle-insulina-estado-carga',
  errorMedicamento: 'error-insulina-control-insulina',
  errorLote: 'error-lote-control-insulina',
  errorFechas: 'error-fechas-control-insulina',
});

const LOTE_IDS = Object.freeze({
  medicamento: 'lote-insulina-medicamento',
  presentacion: 'lote-insulina-presentacion',
  numero: 'lote-insulina-numero',
  fechaEntrada: 'lote-insulina-fecha-entrada',
  fechaVencimiento: 'lote-insulina-fecha-vencimiento',
  existencia: 'lote-insulina-existencia',
  estado: 'lote-insulina-estado',
  codigoBarras: 'lote-insulina-codigo-barras',
});

const DETALLE_IDS = Object.freeze({
  identificador: 'detalle-insulina-identificador',
  medicamento: 'detalle-insulina-medicamento',
  lote: 'detalle-insulina-lote',
  informacion: 'detalle-insulina-informacion',
  fechaEfectiva: 'detalle-insulina-fecha-efectiva',
  fechaRegistro: 'detalle-insulina-fecha-registro',
  responsable: 'detalle-insulina-responsable',
  estado: 'detalle-insulina-estado',
  observaciones: 'detalle-insulina-observaciones',
  historial: 'detalle-insulina-historial',
});

const MODAL_IDS = Object.freeze({
  identificador: 'modal-detalle-insulina-identificador',
  medicamento: 'modal-detalle-insulina-medicamento',
  lote: 'modal-detalle-insulina-lote',
  informacion: 'modal-detalle-insulina-informacion',
  fechaEfectiva: 'modal-detalle-insulina-fecha-efectiva',
  fechaRegistro: 'modal-detalle-insulina-fecha-registro',
  responsable: 'modal-detalle-insulina-responsable',
  estado: 'modal-detalle-insulina-estado',
  observaciones: 'modal-detalle-insulina-observaciones',
  historial: 'modal-detalle-insulina-historial',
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
    contextoFarmacia: null,
    puedeVerResponsables: null,
    puedeVerHistorial: null,
  },
  accesoAutorizado: false,
  listas: {
    medicamento: null,
    lote: null,
  },
  seleccion: {
    medicamento: null,
    lote: null,
  },
  loteActual: null,
  loteVerificado: false,
  bloqueoVerificacionLote: false,
  formatos: [],
  configuracion: {},
  estados: [],
  detalleId: null,
  historial: {
    items: [],
    pagina: 1,
    tamano: 20,
    total: 0,
    totalPaginas: 1,
  },
  filtros: {
    busqueda: '',
    insulina: '',
    codigo: '',
    lote: '',
    fechaInicial: '',
    fechaFinal: '',
    responsable: '',
    estado: '',
  },
  ultimoError: null,
};

const dom = {};
let controladorFormulario = null;

/* -------------------------------------------------------------------------- */
/* Utilidades DOM y formato                                                   */
/* -------------------------------------------------------------------------- */

function $(id) {
  return base.obtenerElementoPorId(id) || document.getElementById(id);
}

function cacheDom() {
  [...Object.values(IDS), ...Object.values(LOTE_IDS), ...Object.values(DETALLE_IDS), ...Object.values(MODAL_IDS)].forEach((id) => {
    if (!dom[id]) dom[id] = $(id);
  });
  dom.tbody = dom[IDS.tabla]?.querySelector('tbody') || null;
  dom.modalDialogo = dom[IDS.modal]?.querySelector('.app-modal__dialogo') || null;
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

function aEntero(valor, defecto = 0) {
  if (valor === '' || valor === null || valor === undefined) return defecto;
  const numero = Number(valor);
  return Number.isFinite(numero) ? Math.trunc(numero) : defecto;
}

function formatearTexto(valor) {
  const texto = normalizarTexto(valor);
  return texto === '' ? '—' : texto;
}

function formatearFecha(valor) {
  const texto = normalizarTexto(valor);
  if (!texto) return '—';
  if (typeof base.formatearFecha === 'function') {
    try {
      const fecha = base.formatearFecha(valor);
      if (fecha) return fecha;
    } catch (_) { /* conserva el valor devuelto por el backend */ }
  }
  return texto;
}

function formatearFechaHora(valor) {
  const texto = normalizarTexto(valor);
  if (!texto) return '—';
  if (typeof base.formatearFechaHora === 'function') {
    try {
      const fecha = base.formatearFechaHora(valor);
      if (fecha) return fecha;
    } catch (_) { /* conserva el valor devuelto por el backend */ }
  }
  return texto;
}

function crearElemento(etiqueta, opciones = {}) {
  const elemento = document.createElement(etiqueta);
  if (opciones.clases) {
    const clases = Array.isArray(opciones.clases) ? opciones.clases : String(opciones.clases).split(/\s+/);
    elemento.classList.add(...clases.filter(Boolean));
  }
  if (opciones.texto !== undefined && opciones.texto !== null) elemento.textContent = String(opciones.texto);
  if (opciones.atributos) {
    for (const [clave, valor] of Object.entries(opciones.atributos)) {
      if (valor === undefined || valor === null || valor === false) continue;
      elemento.setAttribute(clave, valor === true ? clave : String(valor));
    }
  }
  return elemento;
}

function crearBoton(texto, clase = 'app-btn app-btn--secundario app-btn--sm', manejador = null) {
  const boton = crearElemento('button', {
    texto,
    clases: clase,
    atributos: { type: 'button' },
  });
  if (typeof manejador === 'function') boton.addEventListener('click', manejador);
  return boton;
}

function establecerTexto(id, valor) {
  const elemento = typeof id === 'string' ? $(id) : id;
  if (!elemento) return;
  const texto = formatearTexto(valor);
  if (typeof base.establecerTexto === 'function') base.establecerTexto(elemento, texto);
  else elemento.textContent = texto;
}

function limpiarContenedorMensajes() {
  const contenedor = dom[IDS.mensaje];
  if (!contenedor) return;
  if (typeof base.limpiarMensajes === 'function') base.limpiarMensajes(contenedor);
  else contenedor.replaceChildren();
}

function mostrarMensaje(tipo, texto, opciones = {}) {
  const contenedor = dom[IDS.mensaje];
  if (!contenedor) return;
  if (opciones.reemplazar !== false) limpiarContenedorMensajes();
  if (typeof base.mostrarMensaje === 'function') {
    base.mostrarMensaje(texto, {
      tipo,
      contenedor,
      reemplazar: false,
      duracion: 0,
    });
    return;
  }
  const alerta = crearElemento('div', {
    clases: `app-alerta app-alerta--${tipo || 'info'} app-farmacia-control-insulina-mensaje`,
    texto,
    atributos: { role: tipo === 'error' ? 'alert' : 'status' },
  });
  contenedor.appendChild(alerta);
}

function mostrarError(texto, opciones = {}) { mostrarMensaje('error', texto, opciones); }
function mostrarExito(texto, opciones = {}) { mostrarMensaje('exito', texto, opciones); }
function mostrarInfo(texto, opciones = {}) { mostrarMensaje('info', texto, opciones); }
function mostrarAdvertencia(texto, opciones = {}) { mostrarMensaje('advertencia', texto, opciones); }

function limpiarTabla(
  columnas = 7,
  titulo = 'No hay registros de control para mostrar',
  texto = 'Use la búsqueda y los filtros para consultar los registros reales del sistema.'
) {
  const tbody = dom.tbody;
  if (!tbody) return;
  const fila = crearElemento('tr', { clases: 'app-tabla__fila' });
  const celda = crearElemento('td', {
    clases: 'app-tabla__celda app-tabla__celda--estado',
    atributos: { colspan: String(columnas) },
  });
  const contenedor = crearElemento('div', { clases: 'app-tabla__estado-vacio' });
  contenedor.append(
    crearElemento('p', { clases: 'app-tabla__estado-vacio-titulo', texto: titulo }),
    crearElemento('p', { clases: 'app-tabla__estado-vacio-texto', texto })
  );
  celda.appendChild(contenedor);
  fila.appendChild(celda);
  tbody.replaceChildren(fila);
}

function emitirEvento(nombre, detalle = {}) {
  if (typeof document === 'undefined' || typeof CustomEvent !== 'function') return;
  document.dispatchEvent(new CustomEvent(nombre, { detail: detalle }));
}

/* -------------------------------------------------------------------------- */
/* Conexión centralizada (contrato documentado, sin endpoints inventados)     */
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
    console.warn('[control-insulina] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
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
  for (const clave of candidatos) {
    const valor = respuesta[clave];
    if (Array.isArray(valor)) return valor;
    if (!esObjeto(valor)) continue;
    for (const subclave of candidatos) {
      if (Array.isArray(valor[subclave])) return valor[subclave];
    }
  }
  return [];
}

function extraerObjeto(respuesta) {
  if (!esObjeto(respuesta)) return respuesta ?? null;
  if (Array.isArray(respuesta.data)) return respuesta;
  if (esObjeto(respuesta.data)) return respuesta.data;
  if (esObjeto(respuesta.resultado)) return respuesta.resultado;
  return respuesta;
}

function extraerRegistro(respuesta, claves = []) {
  const objeto = extraerObjeto(respuesta);
  if (!esObjeto(objeto)) return null;
  for (const clave of [...claves, 'registro', 'detalle', 'data.registro']) {
    if (objeto[clave] !== undefined && esObjeto(objeto[clave])) return objeto[clave];
  }
  return objeto;
}

function extraerPaginacion(respuesta, items) {
  const objeto = extraerObjeto(respuesta);
  const fuente = valorDe(objeto, ['paginacion', 'pagination'], objeto) || {};
  const pagina = Math.max(1, aEntero(valorDe(fuente, ['pagina', 'page', 'numeroPagina'], 1), 1));
  const totalBruto = valorDe(
    fuente,
    ['total', 'totalRegistros', 'totalElementos', 'count'],
    valorDe(objeto, ['total', 'totalRegistros', 'totalElementos'], Array.isArray(items) ? items.length : 0)
  );
  const total = Math.max(0, aEntero(totalBruto, 0));
  const totalPaginasBruto = valorDe(fuente, ['totalPaginas', 'paginas', 'pages'], null);
  const totalPaginas = totalPaginasBruto === null
    ? Math.max(1, Math.ceil(total / Math.max(1, estado.historial.tamano)))
    : Math.max(1, aEntero(totalPaginasBruto, 1));

  return { pagina, total, totalPaginas };
}

function identificadorUsuario() {
  return valorDe(estado.usuario, ['id', 'idUsuario', 'usuarioId'], null);
}

function contextoBackend(adicional = {}) {
  const idUsuario = identificadorUsuario();
  return {
    modulo: 'FARMACIA',
    operacion: 'CONTROL_INSULINA',
    usuario: idUsuario === null ? null : { id: idUsuario },
    usuarioId: idUsuario,
    rol: estado.rol,
    departamento: estado.departamento,
    superadmin: esSuperAdmin(),
    contextoFarmacia: esFarmacia() || estado.permisos.contextoFarmacia === true,
    ruta: '/Frontend/Farmacia/Control_Insulina/control-insulina.html',
    ...adicional,
  };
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
  const almacen = controlSesion.DEPARTAMENTOS?.ALMACEN || 'ALMACEN';
  return estado.departamento === almacen ||
    estado.rol === (controlSesion.ROLES?.JEFE_ALMACEN || 'JEFE_ALMACEN') ||
    estado.rol === (controlSesion.ROLES?.TRABAJADOR_ALMACEN || 'TRABAJADOR_ALMACEN');
}

function rolFarmacia() {
  return estado.rol === (controlSesion.ROLES?.JEFE_FARMACIA || 'JEFE_FARMACIA') ||
    estado.rol === (controlSesion.ROLES?.TRABAJADOR_FARMACIA || 'TRABAJADOR_FARMACIA');
}

async function verificarAcceso() {
  try {
    if (typeof controlSesion.verificarSesionAntesDeAcceder === 'function') {
      // La ruta específica no está en NAVEGACION_VISUAL: se valida el contexto
      // de Farmacia y no se redirige automáticamente desde este módulo.
      const resultado = await controlSesion.verificarSesionAntesDeAcceder({
        redirigir: false,
        ruta: '/Frontend/Farmacia/',
      });
      estado.usuario = resultado?.usuario || controlSesion.obtenerUsuarioActual?.() || null;
      estado.rol = normalizarTexto(
        resultado?.rol || controlSesion.obtenerRolUsuario?.(estado.usuario)
      ).toUpperCase();
      estado.departamento = normalizarTexto(
        resultado?.departamento || controlSesion.obtenerDepartamentoUsuario?.(estado.usuario)
      ).toUpperCase();
    } else {
      const usuario = controlSesion.obtenerUsuarioActual?.() ||
        controlSesion.obtenerDatosSesionSegura?.()?.usuario || null;
      estado.usuario = usuario;
      estado.rol = normalizarTexto(controlSesion.obtenerRolUsuario?.(usuario)).toUpperCase();
      estado.departamento = normalizarTexto(controlSesion.obtenerDepartamentoUsuario?.(usuario)).toUpperCase();
      if (!usuario || !estado.rol) throw new Error('Sesión no válida.');
    }

    const permisoVisualFarmacia = typeof controlSesion.verificarPermisoVisual === 'function'
      ? controlSesion.verificarPermisoVisual(estado.rol, estado.departamento, '/Frontend/Farmacia/')
      : (rolFarmacia() || esSuperAdmin());

    // Almacén queda excluido. SuperAdmin sólo podrá continuar si el backend
    // confirma posteriormente su contexto autorizado de Farmacia.
    if ((esAlmacen() && !esSuperAdmin()) || (!rolFarmacia() && !(esSuperAdmin() && permisoVisualFarmacia))) {
      mostrarError('Acceso no autorizado. Este módulo es exclusivo de Farmacia o de SuperAdmin en contexto autorizado de Farmacia.');
      bloquearInterfaz(true);
      return false;
    }

    const permisosOk = await consultarPermisos();
    if (!permisosOk) return false;

    // Comprobación final: si los permisos no pudieron consultarse, el contexto
    // de Farmacia de SuperAdmin no se asume y la interfaz permanece bloqueada.
    if (esSuperAdmin() && estado.permisos.contextoFarmacia !== true) {
      mostrarError('El usuario SuperAdmin no cuenta con contexto autorizado de Farmacia confirmado por el backend.');
      bloquearInterfaz(true);
      return false;
    }

    estado.accesoAutorizado = true;
    return true;
  } catch (error) {
    estado.ultimoError = error;
    console.error('[control-insulina] Error de sesión/acceso:', error);
    mostrarError(mensajeDeError(error));
    bloquearInterfaz(true);
    return false;
  }
}

async function consultarPermisos() {
  try {
    const respuesta = await invocarConexion('permisos', contextoBackend({
      operacion: 'CONSULTA_CONTROL_INSULINA',
    }));
    const objeto = extraerObjeto(respuesta) || {};

    if (objeto.puedeConsultar !== undefined) estado.permisos.puedeConsultar = Boolean(objeto.puedeConsultar);
    if (objeto.puedeRegistrar !== undefined) estado.permisos.puedeRegistrar = Boolean(objeto.puedeRegistrar);
    if (objeto.puedeCrearMedicamento !== undefined) estado.permisos.puedeCrearMedicamento = Boolean(objeto.puedeCrearMedicamento);
    if (objeto.contextoFarmacia !== undefined) estado.permisos.contextoFarmacia = Boolean(objeto.contextoFarmacia);
    if (objeto.puedeVerResponsables !== undefined) estado.permisos.puedeVerResponsables = Boolean(objeto.puedeVerResponsables);
    if (objeto.puedeVerHistorialCorrecciones !== undefined) estado.permisos.puedeVerHistorial = Boolean(objeto.puedeVerHistorialCorrecciones);

    if (esSuperAdmin() && estado.permisos.contextoFarmacia !== true) {
      mostrarError('El usuario SuperAdmin no cuenta con contexto autorizado de Farmacia para este módulo.');
      bloquearInterfaz(true);
      return false;
    }

    if (estado.permisos.puedeConsultar === false) {
      mostrarError('El backend no autoriza la consulta del control de insulina para este usuario.');
      bloquearInterfaz(true);
      return false;
    }

    if (estado.permisos.puedeCrearMedicamento === null) {
      try {
        const respuestaCrear = await invocarConexion('permisoCrearMedicamento', contextoBackend({
          operacion: 'CREACION_MEDICAMENTO',
        }));
        if (typeof respuestaCrear === 'boolean') {
          estado.permisos.puedeCrearMedicamento = respuestaCrear;
        } else if (esObjeto(extraerObjeto(respuestaCrear))) {
          const permiso = valorDe(extraerObjeto(respuestaCrear), ['puedeCrear', 'autorizado', 'permitido'], null);
          if (permiso !== null) estado.permisos.puedeCrearMedicamento = Boolean(permiso);
        }
      } catch (_) {
        // Permiso desconocido: el botón permanece oculto y el backend decide.
      }
    }

    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarAdvertencia(`No se pudieron consultar los permisos del control de insulina. La interfaz no asume autorizaciones. Verifique ${MODULO_CONEXION}.`, { reemplazar: false });
    estado.permisos.puedeConsultar = null;
    estado.permisos.puedeRegistrar = null;
    estado.permisos.puedeCrearMedicamento = null;
    estado.permisos.contextoFarmacia = null;
    estado.permisos.puedeVerResponsables = null;
    estado.permisos.puedeVerHistorial = null;
    return true;
  }
}

function bloquearInterfaz(bloquear) {
  [IDS.form, IDS.formFiltros].forEach((id) => {
    const formulario = dom[id];
    if (!formulario) return;
    Array.from(formulario.elements || []).forEach((elemento) => {
      if (bloquear) {
        elemento.disabled = true;
        elemento.setAttribute('aria-disabled', 'true');
      }
    });
  });
  [
    IDS.btnNuevo, IDS.btnGuardar, IDS.btnBuscar, IDS.btnAgregarMedicamento,
  ].forEach((id) => {
    if (!dom[id]) return;
    dom[id].disabled = bloquear;
    if (bloquear) dom[id].setAttribute('aria-disabled', 'true');
    else dom[id].removeAttribute('aria-disabled');
  });
  estado.listas.medicamento?.setDisabled(bloquear);
  estado.listas.lote?.setDisabled(bloquear || !estado.seleccion.medicamento);
}

function aplicarPermisosUI() {
  if (!estado.accesoAutorizado) return;

  if (estado.permisos.puedeRegistrar !== true || estado.bloqueoVerificacionLote) {
    if (dom[IDS.btnGuardar]) {
      dom[IDS.btnGuardar].disabled = true;
      dom[IDS.btnGuardar].setAttribute('aria-disabled', 'true');
    }
    if (dom[IDS.btnNuevo]) {
      dom[IDS.btnNuevo].disabled = true;
      dom[IDS.btnNuevo].setAttribute('aria-disabled', 'true');
    }
  }

  const mostrarAgregar = estado.permisos.puedeCrearMedicamento === true &&
    estado.permisos.puedeRegistrar === true;
  if (dom[IDS.btnAgregarMedicamento]) {
    dom[IDS.btnAgregarMedicamento].hidden = !mostrarAgregar;
    if (mostrarAgregar) dom[IDS.btnAgregarMedicamento].removeAttribute('aria-hidden');
    else dom[IDS.btnAgregarMedicamento].setAttribute('aria-hidden', 'true');
  }

  estado.listas.lote?.setDisabled(!estado.seleccion.medicamento);
}

function textoResponsable(valor) {
  if (estado.permisos.puedeVerResponsables === false) return 'No autorizado';
  return formatearTexto(valor);
}

/* -------------------------------------------------------------------------- */
/* Identificadores y datos de catálogo                                        */
/* -------------------------------------------------------------------------- */

function obtenerIdMedicamento(item) {
  return valorDe(item, ['id', 'idMedicamento', 'medicamentoId', 'insulinaId', 'codigo', 'codigoMedicamento', 'uuid'], null);
}

function obtenerIdLote(item) {
  return valorDe(item, ['id', 'idLote', 'loteId', 'numeroLote', 'lote', 'numero', 'codigoLote'], null);
}

function obtenerIdControl(item) {
  return valorDe(item, ['id', 'idControl', 'controlInsulinaId', 'identificador', 'folio'], null);
}

function etiquetaMedicamento(item) {
  if (!esObjeto(item)) return normalizarTexto(item) || 'Insulina registrada';
  const nombre = valorDe(item, ['nombre', 'nombreMedicamento', 'descripcion', 'medicamento'], '');
  const codigo = valorDe(item, ['codigo', 'codigoMedicamento'], '');
  if (nombre && codigo) return `${nombre} (${codigo})`;
  return normalizarTexto(nombre || codigo) || 'Insulina registrada';
}

function datosMedicamentoSeleccionado() {
  const item = estado.seleccion.medicamento;
  if (!item) return null;
  return {
    id: obtenerIdMedicamento(item),
    codigo: valorDe(item, ['codigo', 'codigoMedicamento'], null),
    nombre: valorDe(item, ['nombre', 'nombreMedicamento', 'descripcion'], null),
    presentacion: valorDe(item, ['presentacion', 'descripcionPresentacion'], null),
  };
}

function datosLoteSeleccionado() {
  const item = estado.seleccion.lote;
  if (!item) return null;
  return {
    id: obtenerIdLote(item),
    numeroLote: valorDe(item, ['numeroLote', 'lote', 'numero', 'codigoLote'], null),
  };
}

/* -------------------------------------------------------------------------- */
/* Listas buscables (proveedores reales, sin catálogos locales)               */
/* -------------------------------------------------------------------------- */

async function proveedorMedicamentos({ query } = {}) {
  try {
    // La clasificación y la existencia las resuelve el backend; este módulo no
    // decide qué medicamento es insulina por coincidencia de texto.
    const respuesta = await invocarConexion('medicamentos', contextoBackend({
      operacion: 'CONSULTA_INSULINAS_REGISTRADAS',
      busqueda: normalizarTexto(query),
      nombre: normalizarTexto(query),
      codigo: normalizarTexto(query),
      presentacion: normalizarTexto(query),
      soloExistentes: true,
      soloClasificacionAutorizada: true,
      modulo: 'CONTROL_INSULINA',
    }));
    return extraerLista(respuesta, ['insulinas', 'medicamentos', 'productos', 'items']);
  } catch (error) {
    estado.ultimoError = error;
    console.warn('[control-insulina] No se pudieron consultar insulinas:', error);
    mostrarAdvertencia('No se pudo consultar el catálogo real de insulinas. Verifique la conexión centralizada de Farmacia.', { reemplazar: false });
    return [];
  }
}

async function proveedorLotes({ query, contexto } = {}) {
  const medicamento = datosMedicamentoSeleccionado();
  if (!medicamento || medicamento.id === null || medicamento.id === undefined) return [];

  try {
    const respuesta = await invocarConexion('lotesPorMedicamento', contextoBackend({
      operacion: 'CONSULTA_LOTES_CONTROL_INSULINA',
      medicamento,
      medicamentoId: medicamento.id,
      busqueda: normalizarTexto(query),
      soloRelacionados: true,
      seleccionManual: true,
      contexto: contexto || {},
    }));
    return extraerLista(respuesta, ['lotes', 'items']);
  } catch (error) {
    estado.ultimoError = error;
    console.warn('[control-insulina] No se pudieron consultar lotes:', error);
    mostrarAdvertencia('No se pudieron consultar los lotes relacionados con la insulina seleccionada.', { reemplazar: false });
    return [];
  }
}

function limpiarInfoLote() {
  Object.values(LOTE_IDS).forEach((id) => establecerTexto(id, '—'));
}

function renderizarInfoLote(lote) {
  if (!esObjeto(lote)) return;
  const medicamento = datosMedicamentoSeleccionado();

  establecerTexto(LOTE_IDS.medicamento,
    valorDe(lote, ['medicamento', 'nombreMedicamento', 'medicamentoNombre'], medicamento?.nombre));
  establecerTexto(LOTE_IDS.presentacion,
    valorDe(lote, ['presentacion', 'descripcionPresentacion'], medicamento?.presentacion));
  establecerTexto(LOTE_IDS.numero,
    valorDe(lote, ['numeroLote', 'lote', 'numero', 'codigoLote'], ''));
  establecerTexto(LOTE_IDS.fechaEntrada,
    formatearFecha(valorDe(lote, ['fechaEntrada', 'fechaIngreso', 'fechaEntradaLote'], '')));
  establecerTexto(LOTE_IDS.fechaVencimiento,
    formatearFecha(valorDe(lote, ['fechaVencimiento', 'vencimiento'], '')));
  establecerTexto(LOTE_IDS.existencia,
    valorDe(lote, ['existenciaDisponible', 'existencia', 'saldo', 'disponible'], ''));
  establecerTexto(LOTE_IDS.estado, valorDe(lote, ['estado', 'estatus'], ''));
  establecerTexto(LOTE_IDS.codigoBarras,
    valorDe(lote, ['codigoBarras', 'codigoDeBarras', 'barcode'], ''));
}

function alSeleccionarMedicamento(item) {
  estado.seleccion.medicamento = item || null;
  estado.seleccion.lote = null;
  estado.loteActual = null;
  estado.loteVerificado = false;
  estado.bloqueoVerificacionLote = false;

  if (estado.listas.lote) {
    estado.listas.lote.limpiar();
    estado.listas.lote.setDisabled(!estado.seleccion.medicamento);
    estado.listas.lote.setContexto({ medicamento: datosMedicamentoSeleccionado() });
  }

  Object.values(LOTE_IDS).forEach((id) => establecerTexto(id, '—'));
  [IDS.errorMedicamento, IDS.errorLote].forEach((id) => {
    const elemento = $(id);
    if (elemento) elemento.textContent = '';
  });

  if (estado.seleccion.medicamento && estado.listas.lote) {
    estado.listas.lote.ejecutarBusqueda('');
  }

  aplicarPermisosUI();
}

function alSeleccionarLote(item) {
  estado.seleccion.lote = item || null;
  estado.loteActual = null;
  estado.loteVerificado = false;
  estado.bloqueoVerificacionLote = false;
  limpiarInfoLote();

  const errorLote = $(IDS.errorLote);
  if (errorLote) errorLote.textContent = '';

  if (estado.seleccion.lote) {
    verificarLoteSeleccionado(estado.seleccion.lote);
  } else {
    aplicarPermisosUI();
  }
}

function inicializarListas() {
  estado.listas.medicamento = listasBuscables.crearListaBuscable({
    elemento: dom[IDS.medicamento],
    tipo: 'insulina',
    placeholder: 'Buscar insulina por nombre o código…',
    buscarProvider: proveedorMedicamentos,
    getId: (item) => obtenerIdMedicamento(item),
    getLabel: (item) => etiquetaMedicamento(item),
    getCodigo: (item) => valorDe(item, ['codigo', 'codigoMedicamento'], ''),
    getDetalle: (item) => valorDe(item, ['presentacion', 'descripcionPresentacion'], ''),
    onSeleccion: (item) => alSeleccionarMedicamento(item),
  });

  estado.listas.lote = listasBuscables.crearListaBuscable({
    elemento: dom[IDS.lote],
    tipo: 'lote',
    placeholder: 'Seleccione primero una insulina…',
    disabled: true,
    buscarProvider: proveedorLotes,
    getId: (item) => obtenerIdLote(item),
    getLabel: (item) => normalizarTexto(valorDe(item, ['numeroLote', 'lote', 'numero', 'codigoLote'], 'Lote')),
    getCodigo: (item) => valorDe(item, ['codigoBarras', 'codigoLote', 'codigo'], ''),
    getDetalle: (item) => {
      const partes = [];
      const vencimiento = valorDe(item, ['fechaVencimiento', 'vencimiento'], '');
      if (vencimiento) partes.push(`Vence: ${formatearFecha(vencimiento)}`);
      const existencia = valorDe(item, ['existenciaDisponible', 'existencia', 'saldo'], '');
      if (existencia !== '' && existencia !== null && existencia !== undefined) {
        partes.push(`Disponible: ${normalizarTexto(existencia)}`);
      }
      const estadoLote = valorDe(item, ['estado', 'estatus'], '');
      if (estadoLote) partes.push(`Estado: ${normalizarTexto(estadoLote)}`);
      return partes.join(' · ');
    },
    onSeleccion: (item) => alSeleccionarLote(item),
  });
}

async function abrirCrearMedicamento() {
  if (estado.permisos.puedeCrearMedicamento !== true || estado.permisos.puedeRegistrar !== true) {
    mostrarAdvertencia('No cuenta con permiso para crear medicamentos. El botón permanece disponible solo si el backend autoriza la operación.');
    return;
  }

  try {
    await invocarConexion('abrirCrearMedicamento', contextoBackend({
      operacion: 'CREACION_MEDICAMENTO',
      origen: 'CONTROL_INSULINA_FARMACIA',
    }));
    await estado.listas.medicamento?.ejecutarBusqueda('');
    mostrarInfo('El proceso autorizado de creación de medicamentos finalizó. Se actualizó el catálogo real.', { reemplazar: false });
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
  }
}

/* -------------------------------------------------------------------------- */
/* Verificación vigente del lote seleccionado                                 */
/* -------------------------------------------------------------------------- */

async function verificarLoteSeleccionado(item) {
  const medicamento = datosMedicamentoSeleccionado();
  const lote = datosLoteSeleccionado();

  if (!medicamento || medicamento.id === null || medicamento.id === undefined ||
      !lote || lote.id === null || lote.id === undefined) {
    const errorLote = $(IDS.errorLote);
    if (errorLote) errorLote.textContent = 'Seleccione una insulina y un lote registrados antes de continuar.';
    estado.bloqueoVerificacionLote = true;
    aplicarPermisosUI();
    return;
  }

  try {
    // No se reutiliza la existencia cargada en la lista como comprobación: se
    // consulta nuevamente al backend antes de permitir el registro.
    const respuesta = await invocarConexion('loteActual', contextoBackend({
      operacion: 'VERIFICACION_LOTE_CONTROL_INSULINA',
      medicamento,
      medicamentoId: medicamento.id,
      lote,
      loteId: lote.id,
      soloRelacionados: true,
      seleccionManual: true,
      verificarPertenencia: true,
      verificarDisponibilidad: true,
    }));

    // Evita aplicar una respuesta tardía si el usuario cambió de insulina o lote.
    const medicamentoActual = datosMedicamentoSeleccionado();
    const loteActualSeleccionado = datosLoteSeleccionado();
    if (medicamentoActual?.id !== medicamento.id || loteActualSeleccionado?.id !== lote.id) return;

    const actual = extraerRegistro(respuesta, ['lote', 'loteActual', 'insulinaLote']);
    if (!esObjeto(actual)) {
      throw new Error('El backend no devolvió información actualizada del lote seleccionado.');
    }

    const disponible = valorDe(actual, ['disponible', 'activo', 'habilitado'], null);
    if (disponible === false) {
      throw new Error('El lote seleccionado no está disponible según el backend.');
    }

    estado.loteActual = actual;
    estado.loteVerificado = true;
    estado.bloqueoVerificacionLote = false;
    renderizarInfoLote(actual);

    const errorLote = $(IDS.errorLote);
    if (errorLote) errorLote.textContent = '';
  } catch (error) {
    const medicamentoActual = datosMedicamentoSeleccionado();
    const loteActualSeleccionado = datosLoteSeleccionado();
    if (medicamentoActual?.id !== medicamento.id || loteActualSeleccionado?.id !== lote.id) return;

    estado.ultimoError = error;
    estado.loteActual = null;
    estado.loteVerificado = false;
    estado.bloqueoVerificacionLote = true;
    limpiarInfoLote();

    const errorLote = $(IDS.errorLote);
    if (errorLote) errorLote.textContent = mensajeDeError(error);
    mostrarAdvertencia('No se pudo verificar el lote con información actualizada del backend. El registro permanece bloqueado.', { reemplazar: false });
  } finally {
    aplicarPermisosUI();
  }
}

/* -------------------------------------------------------------------------- */
/* Catálogos reales: formatos y estados                                       */
/* -------------------------------------------------------------------------- */

function normalizarClaveFormato(valor) {
  return normalizarTexto(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '');
}

function extraerFormatos(respuesta) {
  const objeto = extraerObjeto(respuesta);
  let lista = extraerLista(respuesta, ['formatos', 'campos', 'camposFormato', 'definiciones']);

  if (lista.length === 0 && esObjeto(objeto) && esObjeto(objeto.campos)) {
    lista = Object.entries(objeto.campos).map(([clave, valor]) => ({
      clave,
      ...(esObjeto(valor) ? valor : { etiqueta: valor }),
    }));
  }

  return lista.filter(esObjeto).map((item) => {
    const clave = normalizarClaveFormato(valorDe(item, ['clave', 'campo', 'nombre', 'id'], ''));
    if (!clave) return null;
    const tiposPermitidos = ['text', 'date', 'number', 'textarea', 'select'];
    const tipoBruto = normalizarTexto(valorDe(item, ['tipo', 'type', 'control'], 'text')).toLowerCase();
    return {
      clave,
      nombre: `formato_${clave}`,
      etiqueta: normalizarTexto(valorDe(item, ['etiqueta', 'label', 'nombreVisible', 'titulo'], '')) || clave,
      ayuda: normalizarTexto(valorDe(item, ['ayuda', 'descripcion', 'instruccion', 'help'], '')),
      tipo: tiposPermitidos.includes(tipoBruto) ? tipoBruto : 'text',
      requerido: valorDe(item, ['requerido', 'obligatorio', 'required'], false) === true,
      opciones: extraerLista(valorDe(item, ['opciones', 'options'], []), ['opciones', 'options']),
    };
  }).filter(Boolean);
}

function crearControlFormato(descriptor) {
  let control;

  if (descriptor.tipo === 'textarea') {
    control = crearElemento('textarea', { clases: 'app-campo__control app-campo__control--textarea' });
    control.rows = 3;
  } else if (descriptor.tipo === 'select') {
    control = crearElemento('select', { clases: 'app-campo__control app-campo__control--select' });
    const vacia = crearElemento('option', { texto: 'Seleccione…' });
    vacia.value = '';
    control.appendChild(vacia);
    descriptor.opciones.forEach((opcion) => {
      const valor = esObjeto(opcion)
        ? valorDe(opcion, ['valor', 'id', 'codigo', 'value'], '')
        : opcion;
      const etiqueta = esObjeto(opcion)
        ? normalizarTexto(valorDe(opcion, ['etiqueta', 'label', 'nombre', 'descripcion'], valor))
        : normalizarTexto(opcion);
      if (valor === '' || etiqueta === '') return;
      const elementoOpcion = crearElemento('option', { texto: etiqueta });
      elementoOpcion.value = String(valor);
      control.appendChild(elementoOpcion);
    });
  } else {
    control = crearElemento('input', { clases: 'app-campo__control' });
    control.type = descriptor.tipo;
    if (descriptor.tipo === 'date') {
      control.setAttribute('aria-describedby', 'ayuda-fechas-control-insulina');
    }
  }

  control.id = descriptor.nombre;
  control.name = descriptor.nombre;
  if (descriptor.requerido) control.setAttribute('aria-required', 'true');
  return control;
}

function aplicarFormatos(descriptors, respuesta) {
  estado.formatos = Array.isArray(descriptors) ? descriptors : [];
  const contenedor = dom[IDS.camposFormato];
  if (!contenedor) return;

  if (estado.formatos.length === 0) {
    const nota = crearElemento('p', {
      clases: 'app-farmacia-control-insulina-nota',
      texto: normalizarTexto(valorDe(extraerObjeto(respuesta), ['mensaje', 'descripcion'], '')) ||
        'El backend no informó campos adicionales del formato de control de insulina; no se generan campos clínicos por esta pantalla.',
    });
    contenedor.replaceChildren(nota);
    return;
  }

  const fragmento = document.createDocumentFragment();
  estado.formatos.forEach((descriptor) => {
    const campo = crearElemento('div', { clases: 'app-campo' });
    campo.appendChild(crearElemento('label', {
      clases: 'app-campo__etiqueta',
      texto: descriptor.etiqueta,
      atributos: { for: descriptor.nombre },
    }));
    campo.appendChild(crearControlFormato(descriptor));
    if (descriptor.ayuda) {
      campo.appendChild(crearElemento('p', { clases: 'app-campo__ayuda', texto: descriptor.ayuda }));
    }
    fragmento.appendChild(campo);
  });
  contenedor.replaceChildren(fragmento);
}

function leerCamposFormato() {
  const valores = {};
  estado.formatos.forEach((descriptor) => {
    const control = $(descriptor.nombre);
    valores[descriptor.clave] = control ? normalizarTexto(control.value) : '';
  });
  return valores;
}

function extraerEstados(respuesta) {
  const lista = extraerLista(respuesta, ['estados', 'items']);
  return lista.map((item) => {
    if (!esObjeto(item)) {
      return { valor: normalizarTexto(item), etiqueta: normalizarTexto(item) };
    }
    return {
      valor: valorDe(item, ['valor', 'id', 'codigo', 'clave', 'estado'], ''),
      etiqueta: normalizarTexto(valorDe(item, ['etiqueta', 'nombre', 'descripcion', 'estado'], '')),
    };
  }).filter((item) => item.valor !== '' && item.etiqueta !== '');
}

async function cargarFormatos() {
  try {
    const respuesta = await invocarConexion('formatos', contextoBackend({
      operacion: 'CONFIGURACION_FORMATOS_CONTROL_INSULINA',
    }));
    const objeto = extraerObjeto(respuesta) || {};
    estado.configuracion = esObjeto(objeto) ? { ...objeto } : {};
    aplicarFormatos(extraerFormatos(respuesta), respuesta);
  } catch (error) {
    estado.ultimoError = error;
    estado.configuracion = {};
    aplicarFormatos([], { mensaje: mensajeDeError(error) });
    mostrarAdvertencia('No se pudo consultar el formato institucional autorizado. No se inventan campos de control.', { reemplazar: false });
  }
}

async function cargarEstados() {
  const select = dom[IDS.filtroEstado];
  if (!select) return;

  try {
    const respuesta = await invocarConexion('estados', contextoBackend({
      operacion: 'CONSULTA_ESTADOS_CONTROL_INSULINA',
    }));
    estado.estados = extraerEstados(respuesta);
  } catch (error) {
    estado.ultimoError = error;
    estado.estados = [];
    mostrarAdvertencia('No se pudieron consultar los estados reales del procedimiento. El filtro permanecerá sin opciones adicionales.', { reemplazar: false });
    return;
  }

  const todos = crearElemento('option', { texto: 'Todos' });
  todos.value = '';
  replaceSelectOptions(select, [todos]);

  estado.estados.forEach((item) => {
    const opcion = crearElemento('option', { texto: item.etiqueta });
    opcion.value = String(item.valor);
    select.appendChild(opcion);
  });
}

function replaceSelectOptions(select, opciones) {
  const fragmento = document.createDocumentFragment();
  opciones.forEach((opcion) => fragmento.appendChild(opcion));
  select.replaceChildren(fragmento);
}

/* -------------------------------------------------------------------------- */
/* Registro de control                                                        */
/* -------------------------------------------------------------------------- */

function validacionAdicional() {
  const errores = [];

  if (estado.permisos.puedeRegistrar !== true) {
    errores.push('El backend no autoriza el registro de controles de insulina para este usuario.');
  }

  const medicamento = datosMedicamentoSeleccionado();
  if (!medicamento || medicamento.id === null || medicamento.id === undefined) {
    errores.push({ campo: IDS.medicamento, mensaje: 'Seleccione una insulina registrada en el catálogo real.' });
  }

  const lote = datosLoteSeleccionado();
  if (!lote || lote.id === null || lote.id === undefined) {
    errores.push({ campo: IDS.lote, mensaje: 'Seleccione manualmente un lote relacionado con la insulina.' });
  } else if (!estado.loteVerificado || estado.bloqueoVerificacionLote) {
    errores.push({ campo: IDS.lote, mensaje: 'El lote seleccionado no pudo verificarse con información actualizada del backend.' });
  }

  const fecha = $(IDS.fechaControl)?.value || '';
  const resultadoFecha = validaciones.validarFechaEfectiva(fecha, {
    campo: IDS.fechaControl,
    etiqueta: 'fecha efectiva del control',
    obligatorio: estado.configuracion?.fechaControlRequerida !== false,
    permitirRetroactiva: true,
    permitirFutura: estado.configuracion?.permitirFechaFutura !== false,
  });
  if (!resultadoFecha.valido) {
    errores.push({ campo: IDS.fechaControl, mensaje: resultadoFecha.mensaje });
  }

  estado.formatos.forEach((descriptor) => {
    if (!descriptor.requerido) return;
    const control = $(descriptor.nombre);
    const resultado = validaciones.validarObligatorio(control?.value || '', {
      campo: descriptor.nombre,
      etiqueta: descriptor.etiqueta,
    });
    if (!resultado.valido) errores.push({ campo: descriptor.nombre, mensaje: resultado.mensaje });
  });

  if (estado.configuracion?.responsableRequerido === true) {
    const resultadoResponsable = validaciones.validarTexto($(IDS.responsable)?.value || '', {
      campo: IDS.responsable,
      etiqueta: 'responsable del control',
      obligatorio: true,
    });
    if (!resultadoResponsable.valido) {
      errores.push({ campo: IDS.responsable, mensaje: resultadoResponsable.mensaje });
    }
  }

  if (errores.length === 0) {
    const fechaError = $(IDS.errorFechas);
    if (fechaError) fechaError.textContent = '';
  }

  return errores;
}

function construirPayload() {
  const medicamento = datosMedicamentoSeleccionado();
  const lote = datosLoteSeleccionado();
  const fechaEfectiva = normalizarTexto($(IDS.fechaControl)?.value);
  const resultadoFecha = validaciones.validarFechaEfectiva(fechaEfectiva, {
    campo: IDS.fechaControl,
    etiqueta: 'fecha efectiva del control',
    obligatorio: true,
    permitirRetroactiva: true,
    permitirFutura: estado.configuracion?.permitirFechaFutura !== false,
  });

  return {
    contexto: contextoBackend({ operacion: 'REGISTRO_CONTROL_INSULINA' }),
    origen: 'CONTROL_INSULINA_FARMACIA',
    medicamento,
    medicamentoId: medicamento?.id ?? null,
    insulinaId: medicamento?.id ?? null,
    lote,
    loteId: lote?.id ?? null,
    seleccionManualLote: true,
    soloRelacionados: true,
    fechaControlInsulina: fechaEfectiva,
    fechaEfectiva,
    fechaEfectivaRetroactiva: resultadoFecha?.datos?.retroactiva === true,
    responsableInsulina: normalizarTexto($(IDS.responsable)?.value),
    observacionesInsulina: normalizarTexto($(IDS.observaciones)?.value),
    camposFormato: leerCamposFormato(),
    // La fecha y hora real de registro NO se envían: el servidor la conserva.
  };
}

async function enviarControl() {
  if (!estado.accesoAutorizado || estado.permisos.puedeRegistrar !== true) {
    throw new Error('El backend no ha autorizado el registro del control de insulina para este usuario.');
  }
  if (!estado.loteVerificado || estado.bloqueoVerificacionLote) {
    throw new Error('El lote seleccionado no pudo verificarse con información actualizada del backend.');
  }

  const respuesta = await invocarConexion('registrar', construirPayload());
  const objeto = extraerObjeto(respuesta);

  if (respuesta === false || objeto?.exito === false || objeto?.ok === false ||
      objeto?.success === false || objeto?.error === true || objeto?.confirmado === false ||
      objeto?.registrado === false) {
    const mensaje = normalizarTexto(valorDe(objeto, ['mensaje', 'error', 'detalle'], '')) ||
      'El backend no confirmó el registro del control de insulina.';
    const error = new Error(mensaje);
    error.respuesta = respuesta;
    throw error;
  }

  return {
    exito: true,
    registro: extraerRegistro(respuesta, ['control', 'controlInsulina']) || objeto || {},
    respuesta: respuesta ?? null,
  };
}

async function alGuardarExito(respuesta) {
  const registro = extraerRegistro(respuesta, ['control', 'controlInsulina']) || extraerObjeto(respuesta) || {};
  estado.loteActual = null;
  estado.loteVerificado = false;

  if (esObjeto(registro)) {
    establecerTexto(IDS.identificador, valorDe(registro, [
      'identificador', 'id', 'controlInsulinaId', 'idControl', 'folio',
    ], ''));
    establecerTexto(IDS.fechaRegistro, formatearFechaHora(valorDe(registro, [
      'fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro', 'creadoEn',
    ], '')));
  }

  emitirEvento('farmacia:control-insulina:registrado', { registro });

  await Promise.allSettled([
    consultarResumen(),
    consultarHistorial({ pagina: 1 }),
  ]);
}

function inicializarFormularioControl() {
  if (typeof formularios.inicializarFormulario !== 'function') return null;

  controladorFormulario = formularios.inicializarFormulario(dom[IDS.form], {
    nombre: 'control-insulina-farmacia',
    modo: 'registro',
    reglas: [],
    validar: validacionAdicional,
    enviar: enviarControl,
    alExito: alGuardarExito,
    contenedorMensajes: dom[IDS.mensaje],
    crearContenedorMensajes: false,
    crearEstadoEnvio: false,
    fechasEfectivas: ['fechaControlInsulina'],
    permitirFechaFutura: true,
    limpiarAlGuardar: false,
    confirmarGuardar: true,
    textos: {
      guardarRegistro: '¿Confirmar el registro del control con los datos del formato autorizado?',
      fechaRetroactiva: 'La fecha efectiva introducida es anterior a la fecha actual. El servidor conservará la fecha real de registro y la bitácora la registrará el backend.',
    },
  });

  return controladorFormulario;
}

function reiniciarFormulario() {
  estado.seleccion.medicamento = null;
  estado.seleccion.lote = null;
  estado.loteActual = null;
  estado.loteVerificado = false;
  estado.bloqueoVerificacionLote = false;
  estado.detalleId = null;

  estado.listas.medicamento?.limpiar();
  if (estado.listas.lote) {
    estado.listas.lote.limpiar();
    estado.listas.lote.setDisabled(true);
    estado.listas.lote.setContexto({ medicamento: null });
  }

  [IDS.errorMedicamento, IDS.errorLote, IDS.errorFechas].forEach((id) => {
    const elemento = $(id);
    if (elemento) elemento.textContent = '';
  });

  Object.values(LOTE_IDS).forEach((id) => establecerTexto(id, '—'));
  establecerTexto(IDS.identificador, '');
  establecerTexto(IDS.fechaRegistro, '');
  limpiarInfoLote();
  limpiarDetalle();

  if (controladorFormulario?.limpiar) {
    controladorFormulario.limpiar({ confirmar: false }).catch(() => {});
  } else {
    dom[IDS.form]?.reset();
  }

  aplicarPermisosUI();
}

/* -------------------------------------------------------------------------- */
/* Resumen, historial, filtros y paginación                                   */
/* -------------------------------------------------------------------------- */

function limpiarResumen() {
  [
    IDS.resumenTotal, IDS.resumenActivos, IDS.resumenPeriodo,
    IDS.resumenCantidad, IDS.resumenLotes, IDS.resumenPendientes,
  ].forEach((id) => establecerTexto(id, ''));
}

async function consultarResumen() {
  if (!estado.accesoAutorizado) return;

  try {
    const respuesta = await invocarConexion('resumen', contextoBackend({
      operacion: 'RESUMEN_CONTROL_INSULINA',
      filtros: { ...estado.filtros },
    }));
    const objeto = extraerObjeto(respuesta) || {};

    establecerTexto(IDS.resumenTotal, valorDe(objeto, ['total', 'totalRegistros', 'registrosTotales'], null));
    establecerTexto(IDS.resumenActivos, valorDe(objeto, ['activos', 'registrosActivos', 'totalActivos'], null));
    establecerTexto(IDS.resumenPeriodo, valorDe(objeto, ['registrosPeriodo', 'periodo', 'actividadPeriodo'], null));

    const cantidad = valorDe(objeto, ['cantidadInsulina', 'cantidadRegistrada', 'totalCantidad'], null);
    const unidad = normalizarTexto(valorDe(objeto, ['unidadCantidad', 'unidad'], ''));
    establecerTexto(IDS.resumenCantidad, cantidad === null || cantidad === undefined
      ? null
      : `${cantidad}${unidad ? ` ${unidad}` : ''}`);

    establecerTexto(IDS.resumenLotes, valorDe(objeto, ['totalLotes', 'lotesRelacionados', 'lotes'], null));

    const tarjetaPendientes = $(IDS.resumenPendientes)?.closest('.app-farmacia-control-insulina-tarjeta');
    if (valorDe(objeto, ['pendientesRevisionHabilitado', 'estadoRevisionExiste'], null) === false) {
      if (tarjetaPendientes) tarjetaPendientes.hidden = true;
    } else {
      if (tarjetaPendientes) tarjetaPendientes.hidden = false;
      establecerTexto(IDS.resumenPendientes, valorDe(objeto, ['pendientesRevision', 'pendientes'], null));
    }
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error), { reemplazar: false });
  }
}

function capturarFiltros() {
  const valor = (id) => normalizarTexto(dom[id]?.value);
  estado.filtros = {
    busqueda: valor(IDS.busqueda),
    insulina: valor(IDS.filtroInsulina),
    codigo: valor(IDS.filtroCodigo),
    lote: valor(IDS.filtroLote),
    fechaInicial: valor(IDS.filtroFechaInicial),
    fechaFinal: valor(IDS.filtroFechaFinal),
    responsable: valor(IDS.filtroResponsable),
    estado: valor(IDS.filtroEstado),
  };
  return estado.filtros;
}

function claseEstado(valor) {
  const normalizado = normalizarTexto(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-');
  const mapa = {
    activo: 'app-farmacia-control-insulina-estado--activo',
    vigente: 'app-farmacia-control-insulina-estado--activo',
    pendiente: 'app-farmacia-control-insulina-estado--pendiente',
    'pendiente-revision': 'app-farmacia-control-insulina-estado--pendiente',
    revisado: 'app-farmacia-control-insulina-estado--revisado',
    verificado: 'app-farmacia-control-insulina-estado--revisado',
    finalizado: 'app-farmacia-control-insulina-estado--finalizado',
    cerrado: 'app-farmacia-control-insulina-estado--finalizado',
  };
  const clase = mapa[normalizado] || 'app-farmacia-control-insulina-estado--sin-estado';
  return `app-farmacia-control-insulina-estado ${clase}`;
}

function crearCelda(texto, clase = '') {
  return crearElemento('td', {
    clases: `app-tabla__celda${clase ? ` ${clase}` : ''}`,
    texto: formatearTexto(texto),
  });
}

function renderizarTabla(items) {
  const tbody = dom.tbody;
  if (!tbody) return;

  if (!Array.isArray(items) || items.length === 0) {
    limpiarTabla();
    return;
  }

  const fragmento = document.createDocumentFragment();
  items.forEach((item) => {
    const registro = esObjeto(item) ? item : {};
    const id = obtenerIdControl(registro);
    const fila = crearElemento('tr', { clases: 'app-tabla__fila' });

    const celdaId = crearElemento('td', { clases: 'app-tabla__celda' });
    const botonId = crearBoton(formatearTexto(id), 'app-btn app-btn--secundario app-btn--sm', () => consultarDetalle(registro));
    botonId.setAttribute('aria-label', `Consultar detalle del control de insulina ${formatearTexto(id)}`);
    celdaId.appendChild(botonId);
    fila.appendChild(celdaId);

    fila.appendChild(crearCelda(etiquetaMedicamento(valorDe(registro, ['medicamento', 'insulina', 'nombreMedicamento'], null))));
    fila.appendChild(crearCelda(valorDe(registro, ['numeroLote', 'lote', 'loteNumero'], '')));
    fila.appendChild(crearCelda(formatearFecha(valorDe(registro, ['fechaControl', 'fechaEfectiva', 'fechaControlInsulina'], ''))));
    fila.appendChild(crearCelda(textoResponsable(valorDe(registro, ['usuarioResponsable', 'responsable', 'registradoPor'], ''))));

    const estadoValor = valorDe(registro, ['estado', 'estatus', 'estadoControlInsulina'], '');
    const celdaEstado = crearElemento('td', { clases: 'app-tabla__celda app-tabla__celda--estado' });
    celdaEstado.appendChild(crearElemento('span', {
      clases: claseEstado(estadoValor),
      texto: formatearTexto(estadoValor),
    }));
    fila.appendChild(celdaEstado);

    const celdaAccion = crearElemento('td', { clases: 'app-tabla__celda app-tabla__celda--acciones' });
    celdaAccion.appendChild(crearBoton('Consultar', 'app-btn app-btn--secundario app-btn--sm', () => consultarDetalle(registro)));
    fila.appendChild(celdaAccion);

    fragmento.appendChild(fila);
  });
  tbody.replaceChildren(fragmento);
}

function renderizarPaginacion() {
  const contenedor = dom[IDS.paginacion];
  if (!contenedor) return;
  contenedor.replaceChildren();

  const { pagina, total, totalPaginas } = estado.historial;
  if (!total) return;

  contenedor.appendChild(crearElemento('span', {
    clases: 'app-farmacia-control-insulina-paginacion-info',
    texto: `Página ${pagina} de ${totalPaginas} · ${total} registros de control`,
  }));

  const anterior = crearBoton('Anterior', 'app-btn app-btn--secundario app-btn--sm', () => {
    consultarHistorial({ pagina: pagina - 1 });
  });
  anterior.disabled = pagina <= 1;

  const siguiente = crearBoton('Siguiente', 'app-btn app-btn--secundario app-btn--sm', () => {
    consultarHistorial({ pagina: pagina + 1 });
  });
  siguiente.disabled = pagina >= totalPaginas;

  contenedor.append(anterior, siguiente);
}

async function consultarHistorial({ pagina = 1 } = {}) {
  if (!estado.accesoAutorizado) return;

  try {
    const respuesta = await invocarConexion('historial', contextoBackend({
      operacion: 'HISTORIAL_CONTROL_INSULINA',
      filtros: { ...estado.filtros },
      pagina,
      tamanoPagina: estado.historial.tamano,
    }));

    const items = extraerLista(respuesta, ['controles', 'registros', 'items']);
    const paginacion = extraerPaginacion(respuesta, items);

    estado.historial.items = items;
    estado.historial.pagina = paginacion.pagina;
    estado.historial.total = paginacion.total;
    estado.historial.totalPaginas = paginacion.totalPaginas;

    renderizarTabla(items);
    renderizarPaginacion();
    emitirEvento('farmacia:control-insulina:consultado', {
      total: paginacion.total,
      pagina: paginacion.pagina,
    });
  } catch (error) {
    estado.ultimoError = error;
    estado.historial.items = [];
    estado.historial.total = 0;
    estado.historial.pagina = pagina;
    estado.historial.totalPaginas = 1;
    limpiarTabla(7, 'No fue posible consultar el historial', 'Verifique la conexión centralizada y los permisos autorizados.');
    if (dom[IDS.paginacion]) dom[IDS.paginacion].replaceChildren();
    mostrarError(mensajeDeError(error), { reemplazar: false });
  }
}

/* -------------------------------------------------------------------------- */
/* Detalle e historial de correcciones autorizadas                            */
/* -------------------------------------------------------------------------- */

function limpiarDetalle() {
  [...Object.values(DETALLE_IDS), ...Object.values(MODAL_IDS)].forEach((id) => {
    if (id === DETALLE_IDS.historial || id === MODAL_IDS.historial) return;
    establecerTexto(id, '—');
  });

  [dom[DETALLE_IDS.historial], dom[MODAL_IDS.historial]].forEach((contenedor) => {
    if (!contenedor) return;
    contenedor.replaceChildren(crearElemento('p', {
      clases: 'app-farmacia-control-insulina-nota',
      texto: 'El historial se mostrará cuando el backend lo proporcione para este registro.',
    }));
  });
}

function abrirModal() {
  const modal = dom[IDS.modal];
  if (!modal) return;
  modal.hidden = false;
  modal.removeAttribute('aria-hidden');
  if (dom[IDS.modalEstado]) dom[IDS.modalEstado].textContent = '';
  (dom[IDS.modalCerrar] || dom[IDS.modalAceptar])?.focus?.();
}

function cerrarModal() {
  const modal = dom[IDS.modal];
  if (!modal) return;
  modal.hidden = true;
  modal.setAttribute('aria-hidden', 'true');
}

function textoInformacionControl(valor) {
  if (esObjeto(valor)) {
    return Object.values(valor)
      .filter((dato) => dato !== null && dato !== undefined && dato !== '')
      .map((dato) => formatearTexto(dato))
      .join(' · ');
  }
  return formatearTexto(valor);
}

function renderizarHistorialCorrecciones(items, contenedor) {
  if (!contenedor) return;

  if (estado.permisos.puedeVerHistorial === false) {
    contenedor.replaceChildren(crearElemento('p', {
      clases: 'app-farmacia-control-insulina-nota',
      texto: 'La consulta del historial de correcciones no está autorizada para este usuario.',
    }));
    return;
  }

  const lista = Array.isArray(items) ? items : [];
  if (lista.length === 0) {
    contenedor.replaceChildren(crearElemento('p', {
      clases: 'app-farmacia-control-insulina-nota',
      texto: 'El backend no informó correcciones autorizadas para este registro.',
    }));
    return;
  }

  const fragmento = document.createDocumentFragment();
  lista.forEach((item) => {
    const bloque = crearElemento('div', { clases: 'app-farmacia-control-insulina-resumen-item' });
    [
      ['Fecha', formatearFechaHora(valorDe(item, ['fecha', 'fechaModificacion', 'fechaRegistro', 'creadoEn'], ''))],
      ['Usuario', textoResponsable(valorDe(item, ['usuario', 'usuarioResponsable', 'responsable'], ''))],
      ['Detalle', valorDe(item, ['detalle', 'descripcion', 'accion', 'motivo'], '')],
    ].forEach(([etiqueta, valor]) => {
      const linea = crearElemento('div', { clases: 'app-farmacia-control-insulina-lote-item' });
      linea.append(
        crearElemento('dt', { texto: etiqueta }),
        crearElemento('dd', { texto: formatearTexto(valor) })
      );
      bloque.appendChild(linea);
    });
    fragmento.appendChild(bloque);
  });
  contenedor.replaceChildren(fragmento);
}

function renderizarDetalle(respuesta) {
  const datos = extraerRegistro(respuesta, ['control', 'controlInsulina']);
  const objeto = esObjeto(datos) ? datos : {};
  const id = obtenerIdControl(objeto);
  const informacion = valorDe(objeto, ['informacionControl', 'datosFormato', 'formato', 'informacion'], '');
  const observaciones = valorDe(objeto, ['observaciones', 'notasAdministrativas'], '');
  const responsable = textoResponsable(valorDe(objeto, ['usuarioResponsable', 'responsable', 'registradoPor'], ''));
  const fechaEfectiva = valorDe(objeto, ['fechaControl', 'fechaEfectiva', 'fechaControlInsulina'], '');
  const fechaRegistro = valorDe(objeto, [
    'fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro', 'creadoEn',
  ], '');
  const estadoValor = valorDe(objeto, ['estado', 'estatus', 'estadoControlInsulina'], '');
  const correcciones = valorDe(objeto, ['historialCorrecciones', 'correcciones', 'modificaciones'], []);

  establecerTexto(DETALLE_IDS.identificador, id);
  establecerTexto(DETALLE_IDS.medicamento, etiquetaMedicamento(valorDe(objeto, ['medicamento', 'insulina', 'nombreMedicamento'], null)));
  establecerTexto(DETALLE_IDS.lote, valorDe(objeto, ['numeroLote', 'lote', 'loteNumero'], ''));
  establecerTexto(DETALLE_IDS.informacion, textoInformacionControl(informacion));
  establecerTexto(DETALLE_IDS.fechaEfectiva, formatearFecha(fechaEfectiva));
  establecerTexto(DETALLE_IDS.fechaRegistro, formatearFechaHora(fechaRegistro));
  establecerTexto(DETALLE_IDS.responsable, responsable);
  establecerTexto(DETALLE_IDS.estado, formatearTexto(estadoValor));
  establecerTexto(DETALLE_IDS.observaciones, observaciones);

  establecerTexto(MODAL_IDS.identificador, id);
  establecerTexto(MODAL_IDS.medicamento, etiquetaMedicamento(valorDe(objeto, ['medicamento', 'insulina', 'nombreMedicamento'], null)));
  establecerTexto(MODAL_IDS.lote, valorDe(objeto, ['numeroLote', 'lote', 'loteNumero'], ''));
  establecerTexto(MODAL_IDS.informacion, textoInformacionControl(informacion));
  establecerTexto(MODAL_IDS.fechaEfectiva, formatearFecha(fechaEfectiva));
  establecerTexto(MODAL_IDS.fechaRegistro, formatearFechaHora(fechaRegistro));
  establecerTexto(MODAL_IDS.responsable, responsable);
  establecerTexto(MODAL_IDS.estado, formatearTexto(estadoValor));
  establecerTexto(MODAL_IDS.observaciones, observaciones);

  renderizarHistorialCorrecciones(correcciones, dom[DETALLE_IDS.historial]);
  renderizarHistorialCorrecciones(correcciones, dom[MODAL_IDS.historial]);
}

async function consultarDetalle(item) {
  const id = esObjeto(item)
    ? obtenerIdControl(item)
    : valorDe(item, ['id', 'identificador'], item);

  if (id === null || id === undefined || normalizarTexto(id) === '') {
    mostrarAdvertencia('No se pudo identificar el registro de control consultado.');
    return;
  }

  estado.detalleId = id;
  limpiarDetalle();

  try {
    const respuesta = await invocarConexion('detalle', contextoBackend({
      operacion: 'DETALLE_CONTROL_INSULINA',
      controlInsulinaId: id,
      identificador: id,
    }));
    renderizarDetalle(respuesta);
    abrirModal();
    emitirEvento('farmacia:control-insulina:detalle-consultado', { identificador: id });
  } catch (error) {
    estado.ultimoError = error;
    limpiarDetalle();
    abrirModal();
    if (dom[IDS.modalEstado]) dom[IDS.modalEstado].textContent = mensajeDeError(error);
    mostrarError(mensajeDeError(error), { reemplazar: false });
  }
}

/* -------------------------------------------------------------------------- */
/* Errores                                                                    */
/* -------------------------------------------------------------------------- */

function mensajeDeError(error) {
  const codigo = normalizarTexto(error?.codigo).toUpperCase();
  const mensaje = normalizarTexto(error?.message || error);

  if (codigo === 'CONEXION_NO_DISPONIBLE' || codigo === 'METODO_NO_DISPONIBLE') return mensaje;
  if (codigo === 'SESION_EXPIRADA' || codigo === 'SESION_INVALIDA' || /sesion|sesión|expirad/i.test(mensaje)) {
    return 'La sesión expiró o no es válida. Inicie sesión nuevamente.';
  }
  if (codigo === 'ACCESO_DENEGADO' || /permiso|autoriz|acceso|denegad/i.test(mensaje)) {
    return 'Acceso denegado: el usuario no cuenta con permisos para esta operación.';
  }
  if (codigo === 'MEDICAMENTO_INEXISTENTE' || /medicamento|insulina/i.test(mensaje)) {
    return 'La insulina indicada no existe, no está registrada o no corresponde al catálogo autorizado.';
  }
  if (codigo === 'LOTE_NO_RELACIONADO' || codigo === 'LOTE_INEXISTENTE' ||
      codigo === 'LOTE_NO_DISPONIBLE' || /lote/i.test(mensaje)) {
    return 'El lote no existe, no está relacionado con la insulina seleccionada o no está disponible según el backend.';
  }
  if (codigo === 'FECHA_INVALIDA' || /fecha|periodo|período/i.test(mensaje)) {
    return 'La fecha o el período indicado no es válido.';
  }
  if (codigo === 'CAMPOS_INVALIDOS' || /validacion|validación|campo obligatorio/i.test(mensaje)) {
    return 'Hay campos obligatorios o formatos inválidos según el procedimiento autorizado. Revise los datos e intente nuevamente.';
  }
  if (/conex|red|network|import/i.test(mensaje)) {
    return `Error de conexión con la capa centralizada de Farmacia. Verifique ${MODULO_CONEXION}.`;
  }
  if (codigo === 'ERROR_SERVIDOR' || /servidor|500|interno/i.test(mensaje)) {
    return 'Error del servidor. La operación no fue completada.';
  }
  return 'No se pudo completar la operación. No se muestran detalles sensibles del error; consulte al administrador del sistema.';
}

/* -------------------------------------------------------------------------- */
/* Eventos e inicialización                                                   */
/* -------------------------------------------------------------------------- */

function vincularEventos() {
  dom[IDS.formFiltros]?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    const filtros = capturarFiltros();
    if (filtros.fechaInicial && filtros.fechaFinal) {
      const periodo = validaciones.validarPeriodo(filtros.fechaInicial, filtros.fechaFinal, {
        campoInicio: IDS.filtroFechaInicial,
        campoFin: IDS.filtroFechaFinal,
        etiquetaInicio: 'fecha inicial del filtro',
        etiquetaFin: 'fecha final del filtro',
        obligatorio: true,
      });
      if (!periodo.valido) {
        mostrarError(periodo.mensaje || 'El período de consulta no es válido.');
        return;
      }
    }
    consultarHistorial({ pagina: 1 });
    consultarResumen();
  });

  dom[IDS.formFiltros]?.addEventListener('reset', () => {
    window.setTimeout(() => {
      capturarFiltros();
      consultarHistorial({ pagina: 1 });
      consultarResumen();
    }, 0);
  });

  dom[IDS.btnNuevo]?.addEventListener('click', () => {
    reiniciarFormulario();
    dom[IDS.medicamento]?.querySelector('input')?.focus?.();
  });

  dom[IDS.btnCancelar]?.addEventListener('click', async () => {
    if (controladorFormulario?.cancelar) {
      await controladorFormulario.cancelar({ confirmar: false });
    } else {
      dom[IDS.form]?.reset();
    }
    reiniciarFormulario();
  });

  dom[IDS.btnAgregarMedicamento]?.addEventListener('click', abrirCrearMedicamento);

  dom[IDS.modalCerrar]?.addEventListener('click', cerrarModal);
  dom[IDS.modalAceptar]?.addEventListener('click', cerrarModal);
  dom[IDS.modal]?.addEventListener('click', (evento) => {
    if (evento.target === dom[IDS.modal]) cerrarModal();
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && dom[IDS.modal] && !dom[IDS.modal].hidden) cerrarModal();
  });
}

async function cargarCatalogos() {
  await Promise.allSettled([
    cargarFormatos(),
    cargarEstados(),
  ]);
}

async function inicializar() {
  cacheDom();
  vincularEventos();
  limpiarResumen();
  limpiarTabla();
  limpiarInfoLote();
  limpiarDetalle();

  const conexionOk = await cargarConexion();
  if (!conexionOk) {
    mostrarAdvertencia(`No se encontró la conexión centralizada de Farmacia (${MODULO_CONEXION}). Configure las conexiones para consultar datos reales del control de insulina.`, { reemplazar: false });
  }

  const accesoOk = await verificarAcceso();
  if (!accesoOk) return;

  inicializarFormularioControl();
  inicializarListas();
  aplicarPermisosUI();

  await cargarCatalogos();

  await Promise.allSettled([
    consultarResumen(),
    consultarHistorial({ pagina: 1 }),
  ]);

  aplicarPermisosUI();
}

if (typeof base.alCargarDOM === 'function') {
  base.alCargarDOM(() => { inicializar(); });
} else if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { inicializar(); });
} else {
  inicializar();
}

// Exposición mínima para integración controlada; sin datos simulados ni caché local.
window.appControlInsulinaFarmacia = Object.freeze({
  consultar: () => consultarHistorial({ pagina: 1 }),
  consultarDetalle: (identificador) => consultarDetalle(identificador),
  recargarCatalogos: () => cargarCatalogos(),
  recargarInsulinas: () => estado.listas.medicamento?.ejecutarBusqueda(''),
  verificarLote: () => (estado.seleccion.lote ? verificarLoteSeleccionado(estado.seleccion.lote) : Promise.resolve(false)),
  obtenerEstado: () => ({
    accesoAutorizado: estado.accesoAutorizado,
    permisos: { ...estado.permisos },
    seleccion: {
      medicamento: datosMedicamentoSeleccionado(),
      lote: datosLoteSeleccionado(),
      loteVerificado: estado.loteVerificado,
    },
    historial: {
      pagina: estado.historial.pagina,
      total: estado.historial.total,
      totalPaginas: estado.historial.totalPaginas,
    },
  }),
});
