/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Almacen/Despachos/despachos.js
 * ----------------------------------------------------------------------------
 * Lógica funcional del módulo Despachos de Almacén.
 *
 * RESPONSABILIDADES
 * - Verificar sesión, departamento Almacén, rol y permisos antes de habilitar
 *   la pantalla. SuperAdmin solo opera con contexto de Almacén confirmado por
 *   backend. Farmacia queda rechazada. La autorización definitiva la realiza
 *   siempre Java/Spring Boot.
 * - Consultar pedidos, insumos, lotes, departamentos, servicios, estados,
 *   resumen, historial y detalle exclusivamente mediante la conexión
 *   centralizada de Almacén. No se crean datos estáticos ni se conecta a MySQL
 *   desde este archivo.
 * - Permitir selección MANUAL de lotes. No se implementa FEFO, no se ordenan
 *   lotes para sugerir elección y no se seleccionan automáticamente. El escaneo
 *   de código de barras solo identifica datos; no confirma entrega.
 * - Registrar fechas efectivas retroactivas cuando el procedimiento lo admita.
 *   La fecha y hora reales de registro se generan en el servidor.
 * - Relacionar despacho con pedido y/o salida F-15-6C según el proceso real.
 *   Si la confirmación del despacho genera la salida F-15-6C, el backend debe
 *   ejecutar ambas acciones en una sola transacción. Si ya existe una salida
 *   confirmada, el despacho se asocia y no genera otra. Nunca se descuenta
 *   inventario dos veces. JavaScript no actualiza existencias.
 * - No modificar despachos confirmados directamente. Correcciones/anulaciones
 *   deben usar el procedimiento autorizado del backend, conservando trazabilidad.
 *
 * CONTRATO DE INTEGRACIÓN
 *   Único origen de datos:
 *     ../../../conexiones/frontend/almacen.conexion.js
 *
 *   Se resuelve el primer método disponible de cada operación (nombres
 *   candidatos). Si una operación no existe todavía, se informa la dependencia
 *   con un mensaje claro y NO se simulan pedidos, insumos, lotes, departamentos,
 *   servicios, estados, documentos, despachos ni saldos. No se inventan rutas
 *   de servicio, no se duplican solicitudes y no se conecta a MySQL.
 * ============================================================================
 */

import * as base from '../../Compartidos/JS/base.js';
import * as validaciones from '../../Compartidos/JS/validaciones.js';
import * as formularios from '../../Compartidos/JS/formularios.js';
import * as listasBuscables from '../../Compartidos/JS/listas-buscables.js';
import * as controlSesion from '../../Compartidos/JS/control-sesion.js';

/** Única fuente de datos del módulo; sin solicitudes HTTP propias. */
const MODULO_CONEXION = '../../../conexiones/frontend/almacen.conexion.js';
const RUTA_AUTORIZACION = '/Frontend/Almacen/index.html';
const RUTA_MODULO = '/Frontend/Almacen/Despachos/despachos.js';
const TAMANO_PAGINA = 20;

/** Códigos explícitos de operación; no son rutas ni puntos de servicio. */
const OPERACIONES = Object.freeze({
  PERMISOS: 'CONSULTAR_PERMISOS_DESPACHOS_ALMACEN',
  CATALOGOS: 'CONSULTAR_CATALOGOS_DESPACHOS_ALMACEN',
  PEDIDOS: 'CONSULTAR_PEDIDOS_PARA_DESPACHO',
  DETALLE_PEDIDO: 'CONSULTAR_DETALLE_PEDIDO_PARA_DESPACHO',
  INSUMOS: 'BUSCAR_INSUMOS_ALMACEN',
  LOTES: 'CONSULTAR_LOTES_INSUMO_PARA_DESPACHO',
  DEPARTAMENTOS: 'CONSULTAR_DEPARTAMENTOS_DESTINO_DESPACHO',
  SERVICIOS: 'CONSULTAR_SERVICIOS_DESTINO_DESPACHO',
  ESTADOS: 'CONSULTAR_ESTADOS_DESPACHO_ALMACEN',
  RESUMEN: 'CONSULTAR_RESUMEN_DESPACHOS_ALMACEN',
  CONFIRMAR: 'CONFIRMAR_DESPACHO_ALMACEN',
  ESTADO_OPERACION: 'CONSULTAR_ESTADO_OPERACION_DESPACHO',
  HISTORIAL: 'CONSULTAR_HISTORIAL_DESPACHOS_ALMACEN',
  DETALLE: 'CONSULTAR_DETALLE_DESPACHO_ALMACEN',
  CORRECCION: 'REGISTRAR_CORRECCION_DESPACHO_ALMACEN',
  ANULACION: 'ANULAR_DESPACHO_ALMACEN',
});

/** Nombres candidatos de la conexión centralizada de Almacén. */
const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosDespachosAlmacen',
    'verificarPermisosDespachos',
    'obtenerPermisosAlmacen',
    'consultarPermisosAlmacen',
  ],
  catalogos: [
    'consultarCatalogosDespachosAlmacen',
    'consultarCatalogosAlmacen',
    'obtenerCatalogosDespachos',
  ],
  pedidos: [
    'consultarPedidosParaDespacho',
    'consultarPedidosDisponiblesDespacho',
    'listarPedidosParaDespacho',
    'consultarPedidosAlmacen',
  ],
  detallePedido: [
    'consultarDetallePedidoParaDespacho',
    'consultarDetallePedidoAlmacen',
    'obtenerDetallePedido',
    'consultarPedidoPorId',
  ],
  insumos: [
    'buscarInsumosAlmacen',
    'consultarInsumosAlmacen',
    'consultarInsumosInventario',
    'listarInsumos',
  ],
  lotes: [
    'consultarLotesInsumoParaDespacho',
    'consultarLotesInsumoParaSalida',
    'consultarLotesInsumo',
    'consultarLotesDisponibles',
    'listarLotesInsumo',
  ],
  departamentos: [
    'consultarDepartamentosDespachos',
    'consultarDepartamentosDestinoDespacho',
    'consultarDepartamentosAlmacen',
    'listarDepartamentosHospital',
  ],
  servicios: [
    'consultarServiciosDespachos',
    'consultarServiciosDestinoDespacho',
    'consultarServiciosPorDepartamento',
    'consultarServiciosHospitalarios',
    'listarServiciosAlmacen',
  ],
  estados: [
    'consultarEstadosDespachoAlmacen',
    'consultarEstadosDespacho',
    'obtenerEstadosDespacho',
  ],
  resumen: [
    'consultarResumenDespachosAlmacen',
    'consultarIndicadoresDespachos',
    'obtenerResumenDespachos',
  ],
  confirmar: [
    'confirmarDespachoAlmacen',
    'registrarDespachoAlmacen',
    'guardarDespachoAlmacen',
    'crearDespachoAlmacen',
  ],
  estadoOperacion: [
    'consultarEstadoOperacionDespacho',
    'consultarResultadoOperacionDespacho',
    'verificarDespachoPorIdempotencia',
    'consultarResultadoOperacion',
  ],
  historial: [
    'consultarHistorialDespachosAlmacen',
    'consultarDespachosAlmacen',
    'listarDespachosAlmacen',
  ],
  detalle: [
    'consultarDetalleDespachoAlmacen',
    'obtenerDetalleDespacho',
    'consultarDespachoPorId',
  ],
  correccion: [
    'registrarCorreccionDespachoAlmacen',
    'registrarMovimientoCorrectivoDespacho',
    'solicitarCorreccionDespacho',
  ],
  anulacion: [
    'anularDespachoAlmacen',
    'solicitarAnulacionDespacho',
  ],
});

const IDS = Object.freeze({
  mensaje: 'mensaje-despacho',
  btnNuevo: 'btn-nuevo-despacho',
  btnConfirmar: 'btn-confirmar-despacho',
  btnCancelar: 'btn-cancelar-despacho',
  btnActualizarPedidos: 'btn-actualizar-pedidos-despacho',
  btnActualizarHistorial: 'btn-actualizar-despachos',
  btnBuscar: 'btn-buscar-despachos',
  btnLimpiarFiltros: 'btn-limpiar-filtros-despachos',
  formDespacho: 'form-despacho',
  formFiltros: 'form-filtros-despachos',
  tablaPedidos: 'tabla-pedidos-despacho',
  tablaHistorial: 'tabla-despachos',
  modal: 'modal-detalle-despacho',
  modalCerrar: 'modal-detalle-despacho-cerrar',
  modalAceptar: 'modal-detalle-despacho-aceptar',
  modalEstadoCarga: 'modal-detalle-despacho-estado-carga',
  listaPedido: 'campo-pedido-despacho',
  listaDepartamento: 'campo-departamento-despacho',
  listaServicio: 'campo-servicio-despacho',
  contenedorInsumos: 'contenedor-insumos-despacho',
  listaInsumo: 'campo-insumo-despacho',
  listaLote: 'campo-lote-despacho',
  cantidad: 'campo-cantidad-despacho',
  existencia: 'existencia-disponible-despacho',
  fecha: 'campo-fecha-despacho',
  referenciaF156C: 'campo-referencia-f15-6c',
  factura: 'campo-factura-despacho',
  responsableEntrega: 'campo-responsable-entrega',
  responsableRecepcion: 'campo-responsable-recepcion',
  observaciones: 'campo-observaciones-despacho',
  busqueda: 'busqueda-despachos',
  filtroPedido: 'filtro-pedido-despacho',
  filtroServicio: 'filtro-servicio-despacho',
  filtroDepartamento: 'filtro-departamento-despacho',
  filtroInsumo: 'filtro-insumo-despacho',
  filtroLote: 'filtro-lote-despacho',
  filtroResponsable: 'filtro-responsable-despacho',
  filtroFechaContenedor: 'filtro-fecha-despacho',
  filtroFechaInicial: 'filtro-fecha-inicial-despacho',
  filtroFechaFinal: 'filtro-fecha-final-despacho',
  filtroEstado: 'filtro-estado-despacho',
  paginacion: 'paginacion-despachos',
  resumenActualizado: 'resumen-despachos-actualizado',
  resumenTotal: 'resumen-total-despachos',
  resumenEnProceso: 'resumen-despachos-en-proceso',
  resumenCompletados: 'resumen-despachos-completados',
  resumenPendientes: 'resumen-despachos-pendientes',
  resumenPeriodo: 'resumen-despachos-periodo',
  resumenInsumos: 'resumen-insumos-entregados-despachos',
  panelEstado: 'panel-detalle-despacho-estado',
  panelId: 'panel-detalle-despacho-id',
  panelPedido: 'panel-detalle-despacho-pedido',
  panelF156C: 'panel-detalle-despacho-f15-6c',
  panelDestinatario: 'panel-detalle-despacho-destinatario',
  panelFechaEfectiva: 'panel-detalle-despacho-fecha-efectiva',
  panelFechaRegistro: 'panel-detalle-despacho-fecha-registro',
  panelResponsable: 'panel-detalle-despacho-responsable',
  modalId: 'modal-detalle-despacho-id',
  modalPedido: 'modal-detalle-despacho-pedido',
  modalDestinatario: 'modal-detalle-despacho-destinatario',
  modalF156C: 'modal-detalle-despacho-f15-6c',
  modalFactura: 'modal-detalle-despacho-factura',
  modalFechaEfectiva: 'modal-detalle-despacho-fecha-efectiva',
  modalFechaRegistro: 'modal-detalle-despacho-fecha-registro',
  modalRespEntrega: 'modal-detalle-despacho-responsable-entrega',
  modalRespRecepcion: 'modal-detalle-despacho-responsable-recepcion',
  modalResponsable: 'modal-detalle-despacho-responsable',
  modalEstado: 'modal-detalle-despacho-estado',
  modalObservaciones: 'modal-detalle-despacho-observaciones',
  modalTablaLineas: 'modal-detalle-despacho-tabla-lineas',
});

const CLAVES_ID = Object.freeze({
  pedido: ['idPedido', 'id', 'numeroPedido', 'folio', 'codigoPedido'],
  departamento: ['idDepartamento', 'id', 'codigoDepartamento', 'codigo', 'clave'],
  servicio: ['idServicio', 'id', 'codigoServicio', 'codigo', 'clave'],
  insumo: ['idInsumo', 'id', 'codigoInsumo', 'codigoProducto', 'codigo'],
  lote: ['idLote', 'id', 'numeroLote', 'lote', 'codigoLote'],
  despacho: ['idDespacho', 'id', 'numeroDespacho', 'folio', 'codigoDespacho'],
  salida: ['idSalidaF156C', 'idSalida', 'idMovimiento', 'numeroDocumento', 'documentoF156C', 'referenciaF156C'],
});

const ESTADOS_DESPACHO_PERMITIDOS = Object.freeze(['En proceso', 'Pendiente', 'Completado', 'Anulado', 'Fallido']);

const estado = {
  conexion: null,
  conexionDisponible: false,
  usuario: null,
  rol: '',
  departamento: '',
  accesoAutorizado: false,
  interfazBloqueada: true,
  permisos: {
    puedeConsultar: false,
    puedeGestionar: false,
    puedeConfirmar: false,
    puedeCorregir: false,
    puedeAnular: false,
    contextoAlmacen: false,
    requierePedido: false,
    permiteParcial: null, // null = desconocido, no asumir
  },
  catalogos: {
    departamentos: [],
    servicios: [],
    estados: [],
    dependenciaServicios: true,
    permiteFechasRetroactivas: true,
    permiteFechasFuturas: false,
  },
  listas: { pedido: null, departamento: null, servicio: null, insumo: null, lote: null },
  seleccion: { pedido: null, departamento: null, servicio: null, insumo: null, lote: null, despacho: null },
  pedidos: [],
  lotes: [],
  despachos: [],
  resumen: null,
  paginacion: { pagina: 1, total: 0, totalPaginas: 1, tamano: TAMANO_PAGINA, desde: null, hasta: null },
  operacion: { enviando: false, confirmada: false, claveIdempotencia: '', pendiente: false, ultimaConfirmacion: null },
  ultimoError: null,
};

const dom = {};

/* -------------------------------------------------------------------------- */
/* Utilidades                                                                 */
/* -------------------------------------------------------------------------- */

function esObjeto(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function texto(v) { return v === undefined || v === null ? '' : String(v); }
function normalizar(v) { return texto(v).trim(); }
function normalizarClave(v) { return normalizar(v).toUpperCase(); }
function valorDe(obj, claves = [], defecto = undefined) {
  if (!esObjeto(obj)) return defecto;
  for (const c of claves) { const v = obj[c]; if (v !== undefined && v !== null) return v; }
  return defecto;
}
function mostrarValor(v) {
  if (v === undefined || v === null || v === '') return '—';
  if (esObjeto(v)) return mostrarValor(valorDe(v, ['descripcion', 'nombre', 'label', 'valor', 'numero', 'id'], '—'));
  return texto(v);
}
function idDe(obj, claves) {
  if (!esObjeto(obj)) return null;
  for (const c of claves) {
    const v = obj[c];
    if (v === undefined || v === null) continue;
    const n = normalizar(v);
    if (n !== '') return n;
  }
  return null;
}
function extraerLista(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta;
  if (!esObjeto(respuesta)) return [];
  const candidatos = [...claves, 'resultados', 'filas', 'registros', 'items', 'data', 'contenido', 'content', 'lista', 'rows', 'pedidos', 'insumos', 'lotes', 'departamentos', 'servicios', 'estados', 'despachos', 'lineas', 'detalleLineas'];
  for (const c of candidatos) {
    const v = respuesta[c];
    if (Array.isArray(v)) return v;
    if (esObjeto(v)) for (const s of candidatos) if (Array.isArray(v[s])) return v[s];
  }
  return [];
}
function extraerObjeto(respuesta, claves = []) {
  if (Array.isArray(respuesta) || !esObjeto(respuesta)) return null;
  for (const c of claves) { const v = respuesta[c]; if (esObjeto(v)) return v; }
  return respuesta;
}
function establecerTexto(id, valor) {
  const el = dom[id] || base.obtenerElementoPorId?.(id);
  if (el) base.establecerTexto(el, mostrarValor(valor));
}
function crearEl(etiqueta, opciones = {}) { return base.crearElemento(etiqueta, opciones); }
function valorInput(id) { const el = dom[id]; return el ? texto(el.value) : ''; }
function registroHabilitado(item) {
  if (!esObjeto(item)) return false;
  if (item.activo === false || item.habilitado === false || item.vigente === false) return false;
  const e = normalizarClave(valorDe(item, ['estado', 'situacion'], ''));
  return !['INACTIVO', 'INACTIVA', 'BAJA', 'DESHABILITADO', 'DESHABILITADA', 'ELIMINADO', 'ELIMINADA'].includes(e);
}
function estadoPermitido(v) {
  const n = normalizar(v);
  return ESTADOS_DESPACHO_PERMITIDOS.includes(n) ? n : '';
}
function opcionesMensaje(opciones = {}) { return { contenedor: dom.mensaje || null, reemplazar: false, ...opciones }; }
function mostrarMensaje(tipo, msg, opciones = {}) { return base.mostrarMensaje(texto(msg), opcionesMensaje({ tipo, ...opciones })); }
function mostrarError(msg, opciones = {}) { return mostrarMensaje('error', msg, opciones); }
function mostrarAdvertencia(msg, opciones = {}) { return mostrarMensaje('advertencia', msg, opciones); }
function mostrarExito(msg, opciones = {}) { return mostrarMensaje('exito', msg, opciones); }

function cacheDom() {
  Object.entries(IDS).forEach(([k, id]) => {
    const el = base.obtenerElementoPorId(id);
    dom[k] = el;
    dom[id] = el;
  });
  dom.tablaPedidosCuerpo = dom.tablaPedidos?.querySelector('tbody') || null;
  dom.tablaHistorialCuerpo = dom.tablaHistorial?.querySelector('tbody') || null;
  dom.modalTablaLineasCuerpo = dom.modalTablaLineas?.querySelector('tbody') || null;
  dom.tarjetas = {};
  base.obtenerElementos('[data-app-indicador]').forEach((el) => { dom.tarjetas[el.dataset.appIndicador] = el; });
}

function establecerEstadoFormulario(v) { if (dom.formDespacho) dom.formDespacho.dataset.appEstado = v; }

/* -------------------------------------------------------------------------- */
/* Conexión centralizada                                                      */
/* -------------------------------------------------------------------------- */

function resolverMetodo(clave) {
  const fuente = estado.conexion || {};
  for (const nombre of CONTRATO_CONEXION[clave] || []) {
    if (typeof fuente[nombre] === 'function') return { nombre, fn: fuente[nombre].bind(fuente) };
    if (esObjeto(fuente.default) && typeof fuente.default[nombre] === 'function') return { nombre, fn: fuente.default[nombre].bind(fuente.default) };
  }
  return null;
}

async function cargarConexion() {
  try {
    const modulo = await import(MODULO_CONEXION);
    const conexion = modulo?.default || modulo?.almacenConexion || modulo?.conexionAlmacen || modulo;
    if (conexion && typeof conexion === 'object') {
      estado.conexion = conexion;
      estado.conexionDisponible = true;
      return true;
    }
  } catch (error) {
    console.warn('[despachos] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
  }
  estado.conexion = null;
  estado.conexionDisponible = false;
  return false;
}

function mensajeConexion(clave) {
  const candidatos = (CONTRATO_CONEXION[clave] || []).join(', ');
  return `No se pudo completar la operación porque la conexión centralizada de Almacén no está disponible o no implementa el método requerido (${candidatos || 'contrato no definido'}). Verifique ${MODULO_CONEXION}.`;
}

async function invocarConexion(clave, ...args) {
  if (!estado.conexionDisponible || !estado.conexion) {
    const err = new Error(mensajeConexion(clave));
    err.codigo = 'CONEXION_NO_DISPONIBLE';
    err.clave = clave;
    throw err;
  }
  const metodo = resolverMetodo(clave);
  if (!metodo) {
    const err = new Error(mensajeConexion(clave));
    err.codigo = 'METODO_NO_DISPONIBLE';
    err.clave = clave;
    throw err;
  }
  return metodo.fn(...args);
}

function identificadorUsuario() { return valorDe(estado.usuario, ['id', 'idUsuario', 'usuarioId'], null); }

function contextoBackend(adicional = {}) {
  const idUsuario = identificadorUsuario();
  return {
    modulo: 'ALMACEN',
    subsistema: 'DESPACHOS',
    operacion: OPERACIONES.HISTORIAL,
    usuario: idUsuario === null ? null : { id: idUsuario },
    usuarioId: idUsuario,
    rol: estado.rol,
    departamento: estado.departamento,
    superadmin: esSuperAdmin(),
    contextoAlmacen: esAlmacen() || estado.permisos.contextoAlmacen === true,
    ruta: RUTA_MODULO,
    autorizacionDefinitivaEnBackend: true,
    validacionDefinitivaEnBackend: true,
    // Reglas críticas: no doble descuento, no FEFO, no auto-lote, no escaneo confirma.
    descontarInventarioEnCliente: false,
    actualizarInventarioEnBackend: true,
    descuentoSoloPorF156C: true,
    duplicarMovimiento: false,
    duplicarSalidaF156C: false,
    crearSegundaSalida: false,
    transaccionUnicaBackend: true,
    seleccionLoteManual: true,
    aplicarFEFO: false,
    seleccionAutomaticaLotes: false,
    lecturaCodigoNoConfirmaEntrega: true,
    registrarSalidaPorLecturaCodigo: false,
    fechaRegistroGeneradaPorServidor: true,
    noEnviarFechaRegistro: true,
    conservarFechaEfectivaOriginal: true,
    permitirFechaRetroactiva: estado.catalogos.permiteFechasRetroactivas !== false,
    noSustituirFechaEfectiva: true,
    noModificarDespachosConfirmados: true,
    correccionesVinculadasAlOriginal: true,
    registrarBitacoraEnBackend: true,
    registrarUsuarioResponsableEnBackend: true,
    exclusiones: ['FARMACIA'],
    ...adicional,
  };
}

/* -------------------------------------------------------------------------- */
/* Sesión y acceso                                                            */
/* -------------------------------------------------------------------------- */

function esSuperAdmin() { return estado.rol === (controlSesion.ROLES?.SUPERADMIN || 'SUPERADMIN'); }
function esFarmacia() {
  const f = controlSesion.DEPARTAMENTOS?.FARMACIA || 'FARMACIA';
  return estado.departamento === f || estado.rol === (controlSesion.ROLES?.JEFE_FARMACIA || 'JEFE_FARMACIA') || estado.rol === (controlSesion.ROLES?.TRABAJADOR_FARMACIA || 'TRABAJADOR_FARMACIA');
}
function esAlmacen() {
  const a = controlSesion.DEPARTAMENTOS?.ALMACEN || 'ALMACEN';
  const rolAlmacen = estado.departamento === a || estado.rol === (controlSesion.ROLES?.JEFE_ALMACEN || 'JEFE_ALMACEN') || estado.rol === (controlSesion.ROLES?.TRABAJADOR_ALMACEN || 'TRABAJADOR_ALMACEN');
  return rolAlmacen && !esFarmacia();
}

function bloquearInterfaz(bloquear) {
  estado.interfazBloqueada = Boolean(bloquear);
  [dom.formDespacho, dom.formFiltros].forEach((form) => {
    if (!form) return;
    Array.from(form.elements || []).forEach((el) => {
      el.disabled = estado.interfazBloqueada;
      if (estado.interfazBloqueada) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
    });
  });
  [dom.btnNuevo, dom.btnConfirmar, dom.btnCancelar, dom.btnActualizarPedidos, dom.btnActualizarHistorial, dom.btnBuscar, dom.btnLimpiarFiltros].forEach((el) => {
    if (!el) return;
    el.disabled = estado.interfazBloqueada;
    if (estado.interfazBloqueada) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
  });
  Object.values(estado.listas).forEach((l) => l?.setDisabled?.(estado.interfazBloqueada));
  if (estado.interfazBloqueada) establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO?.BLOQUEADO || 'bloqueado');
}

function aplicarPermisosUI() {
  if (estado.interfazBloqueada) { bloquearInterfaz(true); return; }
  const enviando = estado.operacion.enviando === true;
  const confirmada = estado.operacion.confirmada === true;
  const puedeGestionar = estado.accesoAutorizado && estado.permisos.puedeGestionar === true;
  const puedeConfirmar = puedeGestionar && estado.permisos.puedeConfirmar === true && !confirmada;

  if (dom.formDespacho) {
    Array.from(dom.formDespacho.elements || []).forEach((el) => {
      const deshabilitar = !puedeConfirmar || enviando;
      el.disabled = deshabilitar;
      if (deshabilitar) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
    });
  }
  if (dom.btnConfirmar) {
    const des = !puedeConfirmar || enviando;
    dom.btnConfirmar.disabled = des;
    if (des) dom.btnConfirmar.setAttribute('aria-disabled', 'true'); else dom.btnConfirmar.removeAttribute('aria-disabled');
    base.establecerTexto(dom.btnConfirmar, confirmada ? 'Despacho confirmado' : enviando ? 'Confirmando…' : 'Confirmar despacho');
  }
  [dom.btnNuevo, dom.btnCancelar].forEach((el) => { if (!el) return; const des = !puedeGestionar || enviando; el.disabled = des; if (des) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled'); });
  [dom.btnActualizarPedidos, dom.btnActualizarHistorial, dom.btnBuscar, dom.btnLimpiarFiltros].forEach((el) => { if (!el) return; const des = !estado.accesoAutorizado || enviando; el.disabled = des; if (des) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled'); });
  Object.values(estado.listas).forEach((l) => l?.setDisabled?.(!puedeConfirmar || enviando));
  establecerEstadoFormulario(confirmada ? (formularios.ESTADOS_FORMULARIO?.EXITO || 'exito') : enviando ? (formularios.ESTADOS_FORMULARIO?.ENVIANDO || 'enviando') : puedeConfirmar ? (formularios.ESTADOS_FORMULARIO?.LISTO || 'listo') : (formularios.ESTADOS_FORMULARIO?.BLOQUEADO || 'bloqueado'));
}

async function consultarPermisos() {
  const respuesta = await invocarConexion('permisos', contextoBackend({ operacion: OPERACIONES.PERMISOS }));
  const obj = extraerObjeto(respuesta, ['permisos', 'autorizacion']) || {};
  const asignar = (dest, claves) => { const v = valorDe(obj, claves, undefined); if (v !== undefined) estado.permisos[dest] = Boolean(v); };
  asignar('puedeConsultar', ['puedeConsultar', 'puedeConsultarDespachos', 'puedeVerDespachos', 'puedeConsultarAlmacen']);
  asignar('puedeGestionar', ['puedeGestionar', 'puedeGestionarDespachos', 'puedeRegistrarDespachos', 'puedeCrearDespacho']);
  asignar('puedeConfirmar', ['puedeConfirmar', 'puedeConfirmarDespachos', 'puedeRegistrarDespachos', 'puedeCrearDespacho']);
  asignar('puedeCorregir', ['puedeCorregir', 'puedeCorregirDespachos', 'puedeRegistrarCorreccion']);
  asignar('puedeAnular', ['puedeAnular', 'puedeAnularDespachos']);
  asignar('contextoAlmacen', ['contextoAlmacen', 'contextoAutorizadoAlmacen', 'accesoAlmacenAutorizado']);
  const reqPedido = valorDe(obj, ['requierePedido', 'pedidoObligatorio'], undefined);
  if (reqPedido !== undefined) estado.permisos.requierePedido = Boolean(reqPedido);
  const parcial = valorDe(obj, ['permiteAtencionParcial', 'permiteDespachoParcial'], undefined);
  if (parcial !== undefined) estado.permisos.permiteParcial = Boolean(parcial);
  if (valorDe(obj, ['dependenciaServicios', 'serviciosDependenDeDepartamento'], undefined) !== undefined) estado.catalogos.dependenciaServicios = Boolean(valorDe(obj, ['dependenciaServicios', 'serviciosDependenDeDepartamento']));
  if (valorDe(obj, ['permiteFechasRetroactivas'], undefined) !== undefined) estado.catalogos.permiteFechasRetroactivas = Boolean(obj.permiteFechasRetroactivas);
  if (valorDe(obj, ['permiteFechasFuturas'], undefined) !== undefined) estado.catalogos.permiteFechasFuturas = Boolean(obj.permiteFechasFuturas);
  if (estado.permisos.puedeConsultar !== true) throw Object.assign(new Error('El backend no autoriza la consulta de despachos de Almacén.'), { codigo: 'ACCESO_DENEGADO' });
}

async function verificarAcceso() {
  try {
    if (typeof controlSesion.verificarSesionAntesDeAcceder === 'function') {
      const r = await controlSesion.verificarSesionAntesDeAcceder({ redirigir: false, ruta: RUTA_AUTORIZACION });
      estado.usuario = r?.usuario || controlSesion.obtenerUsuarioActual?.() || null;
      estado.rol = normalizarClave(r?.rol || controlSesion.obtenerRolUsuario?.(estado.usuario));
      estado.departamento = normalizarClave(r?.departamento || controlSesion.obtenerDepartamentoUsuario?.(estado.usuario));
    } else {
      const usuario = controlSesion.obtenerUsuarioActual?.() || controlSesion.obtenerDatosSesionSegura?.()?.usuario || null;
      estado.usuario = usuario;
      estado.rol = normalizarClave(controlSesion.obtenerRolUsuario?.(usuario));
      estado.departamento = normalizarClave(controlSesion.obtenerDepartamentoUsuario?.(usuario));
      if (!usuario || !estado.rol) throw new Error('Sesión no válida.');
    }
    const permisoVisual = typeof controlSesion.verificarPermisoVisual === 'function'
      ? controlSesion.verificarPermisoVisual(estado.rol, estado.departamento, RUTA_AUTORIZACION)
      : (esAlmacen() || esSuperAdmin());
    if (esFarmacia()) throw Object.assign(new Error('El acceso desde Farmacia no está autorizado para despachos de Almacén.'), { codigo: 'ACCESO_DENEGADO' });
    if (!esAlmacen() && !esSuperAdmin()) throw Object.assign(new Error('Acceso denegado.'), { codigo: 'ACCESO_DENEGADO' });
    if (!esAlmacen() && !(esSuperAdmin() && permisoVisual)) throw Object.assign(new Error('Acceso denegado.'), { codigo: 'ACCESO_DENEGADO' });
    await consultarPermisos();
    if (esSuperAdmin() && estado.permisos.contextoAlmacen !== true) throw Object.assign(new Error('El usuario SuperAdmin no cuenta con contexto autorizado de Almacén confirmado por el backend.'), { codigo: 'ACCESO_DENEGADO' });
    if (estado.permisos.puedeConsultar !== true) throw Object.assign(new Error('El backend no autoriza la consulta de despachos de Almacén.'), { codigo: 'ACCESO_DENEGADO' });
    estado.accesoAutorizado = true;
    return true;
  } catch (error) {
    estado.ultimoError = error;
    console.error('[despachos] Error de sesión/acceso:', error);
    mostrarError(mensajeDeError(error));
    bloquearInterfaz(true);
    return false;
  }
}
