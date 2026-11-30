/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Almacen/Entradas_F15/entradas.js
 * ----------------------------------------------------------------------------
 * Lógica funcional del módulo Entradas F-15 de Almacén.
 *
 * RESPONSABILIDADES
 * - Comprobar sesión, departamento Almacén, rol y permisos de consulta y
 *   registro antes de habilitar la pantalla. SuperAdmin sólo opera con
 *   contexto de Almacén confirmado por el backend. Los usuarios de Farmacia
 *   se rechazan. La autorización definitiva la realiza siempre el servidor.
 * - Consultar insumos, procedencias, estados, lotes, resumen e historial
 *   exclusivamente mediante la conexión centralizada de Almacén.
 * - Registrar entradas F-15 con lote propio, cantidad recibida, fechas
 *   efectivas retroactivas, documento, factura y requisición interna.
 * - Solicitar al backend el código de barras único del lote y la impresión de
 *   la etiqueta ya registrada. El navegador NO dibuja ni crea códigos
 *   oficiales, NO selecciona lotes automáticamente, NO aplica FEFO y NO
 *   modifica existencias directamente.
 * - Consultar entradas reales, filtros, paginación y detalle sin permitir la
 *   edición directa de cantidades históricas.
 *
 * CONTRATO DE INTEGRACIÓN
 *   Único origen de datos:
 *     ../../../conexiones/frontend/almacen.conexion.js
 *
 *   Se resuelve el primer método disponible de cada operación (nombres
 *   candidatos; el backend puede publicar cualquiera de ellos):
 *     permisos, catalogos, insumos, crearInsumo, procedencias, estados,
 *     lotes, resumen, guardarEntrada, estadoOperacion, codigoBarras,
 *     imprimirEtiqueta, historial, detalleEntrada, modificarDocumento,
 *     correccion, movimientos.
 *
 *   Si una operación no existe todavía en la conexión, se informa la
 *   dependencia con un mensaje claro y NO se simulan insumos, lotes,
 *   procedencias, códigos, documentos, entradas ni saldos. No se inventan
 *   rutas de servicio, no se duplican solicitudes y no se conecta a MySQL.
 *
 *   La fecha efectiva viaja tal como la captura el usuario. La fecha y hora
 *   reales de registro, el duplicado del lote, la vinculación única de
 *   donaciones, el código de barras, la bitácora y la actualización de
 *   inventario son decisiones del backend.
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
const TAMANO_PAGINA = 20;

/** Códigos explícitos de operación; no son rutas ni puntos de servicio. */
const OPERACIONES = Object.freeze({
  PERMISOS: 'CONSULTAR_PERMISOS_ENTRADAS_F15',
  CATALOGOS: 'CONSULTAR_CATALOGOS_ENTRADAS_F15',
  BUSCAR_INSUMOS: 'BUSCAR_INSUMOS_ALMACEN',
  CREAR_INSUMO: 'ABRIR_PROCESO_CREACION_INSUMO_CATALOGOS',
  PROCEDENCIAS: 'CONSULTAR_PROCEDENCIAS_ALMACEN',
  ESTADOS: 'CONSULTAR_ESTADOS_ENTRADA',
  LOTES: 'CONSULTAR_LOTES_INSUMO',
  RESUMEN: 'CONSULTAR_RESUMEN_ENTRADAS_F15',
  GUARDAR_ENTRADA: 'CONFIRMAR_ENTRADA_F15',
  ESTADO_OPERACION: 'CONSULTAR_ESTADO_OPERACION_ENTRADA_F15',
  CODIGO_BARRAS: 'CONSULTAR_CODIGO_BARRAS_LOTE',
  IMPRIMIR_ETIQUETA: 'IMPRIMIR_ETIQUETA_EXISTENTE',
  HISTORIAL: 'CONSULTAR_HISTORIAL_ENTRADAS_F15',
  DETALLE_ENTRADA: 'CONSULTAR_DETALLE_ENTRADA_F15',
  MODIFICAR_DOCUMENTO: 'MODIFICAR_REFERENCIA_DOCUMENTAL_F15',
  CORRECCION: 'REGISTRAR_MOVIMIENTO_CORRECTIVO_F15',
  SALIDAS_F15_6C: 'CONSULTAR_SALIDAS_F15_6C',
});

/** Nombres candidatos de la conexión centralizada de Almacén. */
const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosEntradasF15',
    'verificarPermisosEntradasF15',
    'obtenerPermisosAlmacen',
    'consultarPermisosAlmacen',
  ],
  catalogos: [
    'consultarCatalogosEntradasF15',
    'consultarCatalogosAlmacen',
    'obtenerCatalogosEntradas',
  ],
  insumos: [
    'buscarInsumosAlmacen',
    'consultarInsumosAlmacen',
    'consultarInsumosInventario',
    'listarInsumos',
  ],
  crearInsumo: [
    'abrirCreacionInsumoCatalogos',
    'abrirProcesoCreacionInsumo',
    'consultarFormularioCreacionInsumo',
  ],
  procedencias: [
    'consultarProcedenciasAlmacen',
    'consultarProcedencias',
    'listarProcedencias',
  ],
  estados: [
    'consultarEstadosEntrada',
    'consultarEstadosInventario',
    'obtenerEstadosEntrada',
  ],
  lotes: [
    'consultarLotesInsumo',
    'consultarLotesPorInsumo',
    'listarLotesInsumo',
  ],
  resumen: [
    'consultarResumenEntradasF15',
    'consultarIndicadoresEntradas',
    'obtenerResumenEntradasF15',
  ],
  guardarEntrada: [
    'registrarEntradaF15',
    'confirmarEntradaF15',
    'guardarEntradaF15',
  ],
  estadoOperacion: [
    'consultarEstadoOperacionEntradaF15',
    'consultarResultadoOperacion',
    'verificarEntradaPorIdempotencia',
  ],
  codigoBarras: [
    'consultarCodigoBarrasLote',
    'obtenerCodigoBarrasLote',
    'consultarEtiquetaLote',
  ],
  imprimirEtiqueta: [
    'imprimirEtiquetaLote',
    'solicitarImpresionEtiqueta',
    'consultarEtiquetaImprimible',
  ],
  historial: [
    'consultarHistorialEntradasF15',
    'consultarEntradasF15',
    'listarEntradasF15',
  ],
  detalleEntrada: [
    'consultarDetalleEntradaF15',
    'obtenerDetalleEntrada',
    'consultarEntradaPorId',
  ],
  modificarDocumento: [
    'modificarReferenciaDocumentalF15',
    'actualizarDocumentoEntradaF15',
  ],
  correccion: [
    'registrarMovimientoCorrectivoF15',
    'solicitarCorreccionEntradaF15',
  ],
  movimientos: [
    'consultarMovimientosInventario',
    'consultarMovimientosAlmacen',
    'consultarSalidasF15_6C',
  ],
});

/** Contrato del documento html; todos los identificadores existen en él. */
const IDS = Object.freeze({
  mensaje: 'mensaje-entrada',

  btnNuevaEntrada: 'btn-nueva-entrada',
  btnSalidas: 'acceso-salidas-f15-6c',

  resumenActualizado: 'resumen-entradas-actualizado',
  resumenTotal: 'resumen-total-entradas',
  resumenPeriodo: 'resumen-entradas-periodo',
  resumenInsumos: 'resumen-insumos-recibidos',
  resumenLotes: 'resumen-lotes-registrados',
  resumenCantidad: 'resumen-cantidad-recibida',
  resumenConfirmadas: 'resumen-entradas-confirmadas',
  resumenPendientes: 'resumen-entradas-pendientes',

  formEntrada: 'form-entrada-f15',
  listaInsumo: 'campo-insumo-entrada',
  btnAgregarInsumo: 'btn-agregar-insumo-entrada',
  errorInsumo: 'error-insumo-entrada',
  detalleCodigoInsumo: 'detalle-codigo-insumo-entrada',
  detalleUnidadInsumo: 'detalle-unidad-insumo-entrada',
  numeroLote: 'campo-numero-lote',
  errorNumeroLote: 'error-numero-lote-entrada',
  vencimientoLote: 'campo-vencimiento-lote',
  errorVencimientoLote: 'error-vencimiento-lote-entrada',
  cantidadEntrada: 'campo-cantidad-entrada',
  errorCantidad: 'error-cantidad-entrada',
  fechaEntrada: 'campo-fecha-entrada',
  errorFechaEntrada: 'error-fecha-entrada',
  listaProcedencia: 'campo-procedencia-entrada',
  errorProcedencia: 'error-procedencia-entrada',
  numeroDocumento: 'campo-numero-documento-f15',
  fechaDocumento: 'campo-fecha-documento',
  factura: 'campo-factura-entrada',
  requisicion: 'campo-requisicion-interna',
  observaciones: 'campo-observaciones-entrada',
  btnCancelar: 'btn-cancelar-entrada',
  btnGuardar: 'btn-guardar-entrada',

  seccionCodigoBarras: 'seccion-codigo-barras',
  codigoBarrasImagen: 'codigo-barras-generado',
  identificadorCodigo: 'identificador-codigo-barras-entrada',
  estadoCodigo: 'estado-codigo-barras-entrada',
  etiquetaIdentificacion: 'etiqueta-identificacion-institucional',
  etiquetaInsumo: 'etiqueta-insumo',
  etiquetaCodigoInsumo: 'etiqueta-codigo-insumo',
  etiquetaNumeroLote: 'etiqueta-numero-lote',
  etiquetaFechaVencimiento: 'etiqueta-fecha-vencimiento',
  btnImprimir: 'btn-imprimir-etiqueta',

  btnActualizarLotes: 'btn-actualizar-lotes-entrada',
  tablaLotes: 'tabla-lotes-entrada-f15',

  resumenEstado: 'resumen-estado-entrada',
  resumenInsumoEntrada: 'resumen-insumo-entrada',
  resumenLoteEntrada: 'resumen-lote-entrada',
  resumenCantidadEntrada: 'resumen-cantidad-entrada',
  resumenProcedenciaEntrada: 'resumen-procedencia-entrada',
  resumenFechaEntrada: 'resumen-fecha-entrada',
  resumenReferencia: 'resumen-referencia-entrada',

  detalleDocumentoNumero: 'detalle-documento-numero',
  detalleDocumentoFecha: 'detalle-documento-fecha',
  detalleDocumentoFactura: 'detalle-documento-factura',
  detalleDocumentoRequisicion: 'detalle-documento-requisicion',
  detalleDocumentoFechaRegistro: 'detalle-documento-fecha-registro',
  detalleDocumentoUsuario: 'detalle-documento-usuario',
  detalleDocumentoEstado: 'detalle-documento-estado',

  formFiltros: 'form-filtros-entradas',
  busqueda: 'busqueda-entradas',
  filtroInsumo: 'filtro-insumo-entrada',
  filtroCodigo: 'filtro-codigo-entrada',
  filtroLote: 'filtro-lote-entrada',
  filtroProcedencia: 'filtro-procedencia-entrada',
  filtroFechaInicial: 'filtro-fecha-inicial-entrada',
  filtroFechaFinal: 'filtro-fecha-final-entrada',
  filtroDocumento: 'filtro-documento-entrada',
  filtroFactura: 'filtro-factura-entrada',
  filtroUsuario: 'filtro-usuario-entrada',
  filtroEstado: 'filtro-estado-entrada',
  btnBuscar: 'btn-buscar-entradas',
  btnLimpiar: 'btn-limpiar-filtros-entradas',
  btnActualizarHistorial: 'btn-actualizar-historial-entradas',
  tablaHistorial: 'tabla-entradas-f15',

  modal: 'modal-detalle-entrada',
  modalCerrar: 'modal-detalle-entrada-cerrar',
  modalAceptar: 'modal-detalle-entrada-aceptar',
  modalEstado: 'modal-detalle-entrada-estado-carga',
  modalId: 'modal-detalle-entrada-id',
  modalDocumento: 'modal-detalle-entrada-documento',
  modalInsumo: 'modal-detalle-entrada-insumo',
  modalCodigo: 'modal-detalle-entrada-codigo',
  modalLote: 'modal-detalle-entrada-lote',
  modalCantidad: 'modal-detalle-entrada-cantidad',
  modalFechaEfectiva: 'modal-detalle-entrada-fecha-efectiva',
  modalFechaRegistro: 'modal-detalle-entrada-fecha-registro',
  modalProcedencia: 'modal-detalle-entrada-procedencia',
  modalFactura: 'modal-detalle-entrada-factura',
  modalRequisicion: 'modal-detalle-entrada-requisicion',
  modalCodigoBarras: 'modal-detalle-entrada-codigo-barras',
  modalVencimiento: 'modal-detalle-entrada-vencimiento',
  modalObservaciones: 'modal-detalle-entrada-observaciones',
  modalUsuario: 'modal-detalle-entrada-usuario',
  modalEstadoEntrada: 'modal-detalle-entrada-estado',
});

const COLUMNAS_LOTES = Object.freeze([
  { clave: 'numeroLote', titulo: 'Número de lote', alternas: ['lote', 'numero'] },
  { clave: 'codigoProducto', titulo: 'Código del producto', alternas: ['codigoInsumo', 'codigo'] },
  { clave: 'insumo', titulo: 'Insumo', alternas: ['nombreInsumo', 'descripcion', 'nombre'] },
  { clave: 'fechaEntrada', titulo: 'Fecha de entrada', alternas: ['fechaEfectiva', 'fechaIngreso'] },
  { clave: 'fechaVencimiento', titulo: 'Vencimiento', alternas: ['vencimiento'] },
  { clave: 'cantidadRecibida', titulo: 'Cantidad recibida', alternas: ['cantidadEntrada'], numero: true },
  { clave: 'cantidadDisponible', titulo: 'Cantidad disponible', alternas: ['existenciaDisponible', 'existencia'], numero: true },
  { clave: 'unidadMedida', titulo: 'Unidad', alternas: ['unidad'] },
  { clave: 'procedencia', titulo: 'Procedencia', alternas: ['nombreProcedencia', 'origen'] },
  { clave: 'documento', titulo: 'Documento', alternas: ['numeroDocumento', 'documentoEntrada'] },
  { clave: 'codigoBarras', titulo: 'Código de barras', alternas: ['identificadorCodigo'] },
  { clave: 'estado', titulo: 'Estado', alternas: ['estadoDescripcion'], estado: true },
]);

const COLUMNAS_HISTORIAL = Object.freeze([
  { clave: 'idEntrada', titulo: 'Identificador', alternas: ['id', 'numeroEntrada'] },
  { clave: 'documento', titulo: 'Documento F-15', alternas: ['numeroDocumento', 'documentoEntrada'] },
  { clave: 'insumo', titulo: 'Insumo', alternas: ['nombreInsumo', 'descripcion'] },
  { clave: 'numeroLote', titulo: 'Lote', alternas: ['lote'] },
  { clave: 'cantidad', titulo: 'Cantidad', alternas: ['cantidadRecibida', 'cantidadEntrada'], numero: true },
  { clave: 'fechaEfectiva', titulo: 'Fecha efectiva', alternas: ['fechaEntrada'] },
  { clave: 'procedencia', titulo: 'Procedencia', alternas: ['nombreProcedencia', 'origen'] },
  { clave: 'factura', titulo: 'Factura o referencia', alternas: ['numeroFactura', 'referencia'] },
  { clave: 'fechaRegistro', titulo: 'Fecha y hora real de registro', alternas: ['fechaHoraRegistro', 'registradoEn'] },
  { clave: 'usuario', titulo: 'Usuario responsable', alternas: ['nombreUsuario', 'responsable'], personal: true },
  { clave: 'estado', titulo: 'Estado', alternas: ['estadoEntrada'], estado: true },
  { clave: 'acciones', titulo: 'Acciones', acciones: true },
]);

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
    puedeRegistrar: false,
    puedeCrearInsumo: false,
    puedeImprimirEtiqueta: false,
    puedeEditarDocumentos: false,
    puedeVerUsuarios: true,
    contextoAlmacen: false,
  },
  catalogos: {
    procedencias: [],
    estados: [],
    identificacionInstitucional: '',
  },
  listas: { insumo: null, procedencia: null },
  seleccion: {
    insumo: null,
    procedencia: null,
    lote: null,
    codigoBarras: null,
    entrada: null,
  },
  lotes: [],
  entradas: [],
  resumen: null,
  paginacion: {
    pagina: 1,
    total: 0,
    totalPaginas: 1,
    tamano: TAMANO_PAGINA,
    desde: null,
    hasta: null,
  },
  paginacionEventosVinculados: false,
  creacionInsumoSolicitada: false,
  operacion: {
    enviando: false,
    confirmada: false,
    claveIdempotencia: '',
    pendiente: false,
    ultimaConfirmacion: null,
  },
  ultimoError: null,
};

const dom = {};

/* -------------------------------------------------------------------------- */
/* Utilidades seguras: sin HTML directo ni datos inventados                    */
/* -------------------------------------------------------------------------- */

function esObjeto(valor) {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}

function texto(valor) {
  if (valor === undefined || valor === null) return '';
  return String(valor);
}

function normalizar(valor) {
  return texto(valor).trim();
}

function normalizarClave(valor) {
  return normalizar(valor).toUpperCase();
}

function valorDe(objeto, claves = [], defecto = undefined) {
  if (!esObjeto(objeto)) return defecto;
  for (const clave of claves) {
    const valor = objeto[clave];
    if (valor !== undefined && valor !== null) return valor;
  }
  return defecto;
}

function mostrarValor(valor) {
  if (valor === undefined || valor === null || valor === '') return '—';
  if (esObjeto(valor)) {
    return texto(valorDe(valor, ['descripcion', 'nombre', 'label', 'valor', 'id'], '—'));
  }
  return texto(valor);
}

function establecerTexto(id, valor) {
  if (!dom[id]) return;
  base.establecerTexto(dom[id], mostrarValor(valor));
}

function crearElemento(etiqueta, opciones = {}) {
  return base.crearElemento(etiqueta, opciones);
}

function valorInput(id) {
  return dom[id] ? texto(dom[id].value) : '';
}

function extraerLista(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta;
  if (!esObjeto(respuesta)) return [];
  const candidatos = [
    ...claves,
    'resultados', 'filas', 'registros', 'items', 'data', 'contenido',
    'content', 'lista', 'rows', 'entradas', 'lotes', 'procedencias',
    'estados', 'insumos',
  ];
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

function extraerObjeto(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return null;
  if (!esObjeto(respuesta)) return null;
  for (const clave of claves) {
    const valor = respuesta[clave];
    if (esObjeto(valor)) return valor;
  }
  return respuesta;
}

function extraerDato(respuesta, claves = [], defecto = undefined) {
  for (const clave of claves) {
    const valor = respuesta?.[clave];
    if (valor !== undefined && valor !== null) return valor;
  }
  return defecto;
}

function opcionesMensaje(opciones = {}) {
  return { contenedor: dom.mensaje || null, reemplazar: false, ...opciones };
}

function mostrarMensaje(tipo, mensajeTexto, opciones = {}) {
  return base.mostrarMensaje(texto(mensajeTexto), opcionesMensaje({ tipo, ...opciones }));
}

function mostrarError(mensajeTexto, opciones = {}) {
  return mostrarMensaje('error', mensajeTexto, opciones);
}

function mostrarAdvertencia(mensajeTexto, opciones = {}) {
  return mostrarMensaje('advertencia', mensajeTexto, opciones);
}

function mostrarExito(mensajeTexto, opciones = {}) {
  return mostrarMensaje('exito', mensajeTexto, opciones);
}

function cacheDom() {
  Object.entries(IDS).forEach(([clave, id]) => {
    dom[clave] = base.obtenerElementoPorId(id);
  });
}

function establecerEstadoFormulario(estadoFormulario) {
  if (!dom.formEntrada) return;
  dom.formEntrada.dataset.appEstado = estadoFormulario;
}

/* -------------------------------------------------------------------------- */
/* Conexión centralizada: contrato documentado, sin endpoints inventados      */
/* -------------------------------------------------------------------------- */

function resolverMetodo(clave) {
  const fuente = estado.conexion || {};
  for (const nombre of CONTRATO_CONEXION[clave] || []) {
    if (typeof fuente[nombre] === 'function') {
      return { nombre, fn: fuente[nombre].bind(fuente) };
    }
    if (esObjeto(fuente.default) && typeof fuente.default[nombre] === 'function') {
      return { nombre, fn: fuente.default[nombre].bind(fuente.default) };
    }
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
    console.warn('[entradas-f15] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
  }
  estado.conexion = null;
  estado.conexionDisponible = false;
  return false;
}

function mensajeConexion(clave) {
  const candidatos = (CONTRATO_CONEXION[clave] || []).join(', ');
  return `No se pudo completar la operación porque la conexión centralizada de Almacén no está disponible o no implementa el método requerido (${candidatos || 'contrato no definido'}). Verifique ${MODULO_CONEXION}.`;
}

async function invocarConexion(clave, ...argumentos) {
  if (!estado.conexionDisponible || !estado.conexion) {
    const error = new Error(mensajeConexion(clave));
    error.codigo = 'CONEXION_NO_DISPONIBLE';
    error.clave = clave;
    throw error;
  }
  const metodo = resolverMetodo(clave);
  if (!metodo) {
    const error = new Error(mensajeConexion(clave));
    error.codigo = 'METODO_NO_DISPONIBLE';
    error.clave = clave;
    throw error;
  }
  return metodo.fn(...argumentos);
}

function identificadorUsuario() {
  return valorDe(estado.usuario, ['id', 'idUsuario', 'usuarioId'], null);
}

/**
 * Contexto enviado en cada operación. Las banderas aclaran al backend qué NO
 * debe hacer el navegador y quién conserva la autoridad sobre cada dato.
 */
function contextoBackend(adicional = {}) {
  const idUsuario = identificadorUsuario();
  return {
    modulo: 'ALMACEN',
    subsistema: 'ENTRADAS_F15',
    operacion: OPERACIONES.BUSCAR_INSUMOS,
    usuario: idUsuario === null ? null : { id: idUsuario },
    usuarioId: idUsuario,
    rol: estado.rol,
    departamento: estado.departamento,
    superadmin: esSuperAdmin(),
    contextoAlmacen: esAlmacen() || estado.permisos.contextoAlmacen === true,
    ruta: '/Frontend/Almacen/Entradas_F15/entradas.js',
    permitirFechasHistoricas: true,
    limitarFechasALaActual: false,
    modificarFechasOriginales: false,
    fechaRegistroGeneradaPorServidor: true,
    noEnviarFechaRegistro: true,
    registrarBitacoraEnBackend: true,
    validacionDefinitivaEnBackend: true,
    aplicarFEFO: false,
    seleccionAutomaticaLotes: false,
    generarCodigoBarrasEnCliente: false,
    aceptarCodigoSoloDelBackend: true,
    estandarCodigoBarrasSolicitado: 'Code128',
    reutilizarCodigoBarrasExistente: true,
    generarNuevoCodigoBarras: false,
    actualizarInventarioEnBackend: true,
    modificarInventarioEnCliente: false,
    duplicarMovimiento: false,
    duplicarDonacion: false,
    vincularDonacionUnica: true,
    corregirCantidadesHistoricas: false,
    exclusiones: ['FARMACIA'],
    noReconstruirSaldosEnCliente: true,
    ...adicional,
  };
}

/* -------------------------------------------------------------------------- */
/* Sesión, acceso y permisos                                                  */
/* -------------------------------------------------------------------------- */

function esSuperAdmin() {
  return estado.rol === (controlSesion.ROLES?.SUPERADMIN || 'SUPERADMIN');
}

function esAlmacen() {
  const almacen = controlSesion.DEPARTAMENTOS?.ALMACEN || 'ALMACEN';
  const almacenRol = estado.departamento === almacen ||
    estado.rol === (controlSesion.ROLES?.JEFE_ALMACEN || 'JEFE_ALMACEN') ||
    estado.rol === (controlSesion.ROLES?.TRABAJADOR_ALMACEN || 'TRABAJADOR_ALMACEN');
  return almacenRol && !esFarmacia();
}

function esFarmacia() {
  const farmacia = controlSesion.DEPARTAMENTOS?.FARMACIA || 'FARMACIA';
  return estado.departamento === farmacia ||
    estado.rol === (controlSesion.ROLES?.JEFE_FARMACIA || 'JEFE_FARMACIA') ||
    estado.rol === (controlSesion.ROLES?.TRABAJADOR_FARMACIA || 'TRABAJADOR_FARMACIA');
}

function bloquearInterfaz(bloquear) {
  estado.interfazBloqueada = Boolean(bloquear);

  [dom.formEntrada, dom.formFiltros].forEach((formulario) => {
    if (!formulario) return;
    Array.from(formulario.elements || []).forEach((elemento) => {
      elemento.disabled = estado.interfazBloqueada;
      if (estado.interfazBloqueada) elemento.setAttribute('aria-disabled', 'true');
      else elemento.removeAttribute('aria-disabled');
    });
  });

  [
    dom.btnNuevaEntrada, dom.btnSalidas, dom.btnBuscar, dom.btnLimpiar,
    dom.btnActualizarLotes, dom.btnActualizarHistorial, dom.btnAgregarInsumo,
    dom.btnGuardar, dom.btnCancelar, dom.btnImprimir,
  ].forEach((elemento) => {
    if (!elemento) return;
    elemento.disabled = estado.interfazBloqueada;
    if (estado.interfazBloqueada) elemento.setAttribute('aria-disabled', 'true');
    else elemento.removeAttribute('aria-disabled');
  });

  estado.listas.insumo?.setDisabled(estado.interfazBloqueada);
  estado.listas.procedencia?.setDisabled(estado.interfazBloqueada);

  if (estado.interfazBloqueada) {
    establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.BLOQUEADO);
  }
}

async function verificarAcceso() {
  try {
    if (typeof controlSesion.verificarSesionAntesDeAcceder === 'function') {
      const resultado = await controlSesion.verificarSesionAntesDeAcceder({
        redirigir: false,
        ruta: RUTA_AUTORIZACION,
      });
      estado.usuario = resultado?.usuario || controlSesion.obtenerUsuarioActual?.() || null;
      estado.rol = normalizarClave(
        resultado?.rol || controlSesion.obtenerRolUsuario?.(estado.usuario)
      );
      estado.departamento = normalizarClave(
        resultado?.departamento || controlSesion.obtenerDepartamentoUsuario?.(estado.usuario)
      );
    } else {
      const usuario = controlSesion.obtenerUsuarioActual?.() ||
        controlSesion.obtenerDatosSesionSegura?.()?.usuario || null;
      estado.usuario = usuario;
      estado.rol = normalizarClave(controlSesion.obtenerRolUsuario?.(usuario));
      estado.departamento = normalizarClave(controlSesion.obtenerDepartamentoUsuario?.(usuario));
      if (!usuario || !estado.rol) throw new Error('Sesión no válida.');
    }

    const permisoVisual = typeof controlSesion.verificarPermisoVisual === 'function'
      ? controlSesion.verificarPermisoVisual(estado.rol, estado.departamento, RUTA_AUTORIZACION)
      : esAlmacen() || esSuperAdmin();

    if (esFarmacia() || (!esAlmacen() && !esSuperAdmin())) {
      throw Object.assign(new Error('Acceso denegado.'), { codigo: 'ACCESO_DENEGADO' });
    }
    if (!esAlmacen() && !(esSuperAdmin() && permisoVisual)) {
      throw Object.assign(new Error('Acceso denegado.'), { codigo: 'ACCESO_DENEGADO' });
    }

    await consultarPermisos();

    if (esSuperAdmin() && estado.permisos.contextoAlmacen !== true) {
      throw Object.assign(
        new Error('El usuario SuperAdmin no cuenta con contexto autorizado de Almacén confirmado por el backend.'),
        { codigo: 'ACCESO_DENEGADO' }
      );
    }
    if (estado.permisos.puedeConsultar === false) {
      throw Object.assign(
        new Error('El backend no autoriza la consulta de entradas F-15.'),
        { codigo: 'ACCESO_DENEGADO' }
      );
    }

    estado.accesoAutorizado = true;
    return true;
  } catch (error) {
    estado.ultimoError = error;
    console.error('[entradas-f15] Error de sesión/acceso:', error);
    mostrarError(mensajeDeError(error));
    bloquearInterfaz(true);
    return false;
  }
}

async function consultarPermisos() {
  const respuesta = await invocarConexion('permisos', contextoBackend({
    operacion: OPERACIONES.PERMISOS,
  }));
  const objeto = extraerObjeto(respuesta, ['permisos', 'autorizacion']) || {};

  const asignar = (destino, claves) => {
    const valor = valorDe(objeto, claves, undefined);
    if (valor !== undefined) estado.permisos[destino] = Boolean(valor);
  };

  asignar('puedeConsultar', [
    'puedeConsultar', 'puedeConsultarEntradas', 'puedeVerEntradasF15', 'puedeConsultarAlmacen',
  ]);
  asignar('puedeRegistrar', [
    'puedeRegistrar', 'puedeRegistrarEntradas', 'puedeRegistrarEntradasF15',
  ]);
  asignar('puedeCrearInsumo', [
    'puedeCrearInsumo', 'puedeCrearInsumos', 'puedeGestionarCatalogos',
  ]);
  asignar('puedeImprimirEtiqueta', [
    'puedeImprimirEtiqueta', 'puedeImprimirEtiquetas',
  ]);
  asignar('puedeEditarDocumentos', [
    'puedeEditarDocumentos', 'puedeModificarFactura', 'puedeCorregirReferencias',
  ]);
  asignar('puedeVerUsuarios', ['puedeVerUsuarios', 'puedeVerResponsables']);
  asignar('contextoAlmacen', [
    'contextoAlmacen', 'contextoAutorizadoAlmacen', 'accesoAlmacenAutorizado',
  ]);

  if (estado.permisos.puedeConsultar === false) {
    throw Object.assign(
      new Error('El backend no autoriza la consulta de entradas F-15.'),
      { codigo: 'ACCESO_DENEGADO' }
    );
  }
}

function aplicarPermisosUI() {
  if (estado.interfazBloqueada) {
    bloquearInterfaz(true);
    return;
  }

  if (dom.btnGuardar) {
    const deshabilitar = !estado.permisos.puedeRegistrar ||
      estado.operacion.enviando || estado.operacion.confirmada;
    dom.btnGuardar.disabled = deshabilitar;
    if (deshabilitar) dom.btnGuardar.setAttribute('aria-disabled', 'true');
    else dom.btnGuardar.removeAttribute('aria-disabled');
  }

  if (dom.btnAgregarInsumo) {
    const mostrar = estado.permisos.puedeCrearInsumo === true &&
      Boolean(resolverMetodo('crearInsumo'));
    dom.btnAgregarInsumo.hidden = !mostrar;
    dom.btnAgregarInsumo.setAttribute('aria-hidden', mostrar ? 'false' : 'true');
    dom.btnAgregarInsumo.disabled = !mostrar;
  }

  if (dom.btnImprimir) {
    const codigo = estado.seleccion.codigoBarras;
    const identificador = valorDe(codigo, [
      'identificador', 'codigoBarras', 'codigo', 'valor', 'identificadorCodigo',
    ], null);
    const puede = estado.permisos.puedeImprimirEtiqueta !== false &&
      estado.operacion.confirmada === true &&
      identificador !== null &&
      codigo?.etiquetaDisponible !== false &&
      Boolean(resolverMetodo('imprimirEtiqueta'));
    dom.btnImprimir.disabled = !puede;
    if (puede) dom.btnImprimir.removeAttribute('aria-disabled');
    else dom.btnImprimir.setAttribute('aria-disabled', 'true');
  }

  establecerEstadoFormulario(
    estado.operacion.confirmada
      ? formularios.ESTADOS_FORMULARIO.EXITO
      : formularios.ESTADOS_FORMULARIO.LISTO
  );
}

/* -------------------------------------------------------------------------- */
/* Catálogos reales y listas buscables                                        */
/* -------------------------------------------------------------------------- */

function opcionesDeCatalogo(datos) {
  const vistos = new Set();
  const opciones = [];
  extraerLista(datos).forEach((item) => {
    const valor = valorDe(item, [
      'id', 'idProcedencia', 'idEstado', 'codigo', 'clave', 'nombre', 'descripcion', 'valor',
    ], null);
    if (valor === null || valor === undefined || valor === '') return;
    const clave = texto(valor);
    if (vistos.has(clave)) return;
    vistos.add(clave);
    const etiqueta = mostrarValor(valorDe(item, [
      'nombre', 'descripcion', 'label', 'valor', 'codigo', 'id',
    ], valor));
    opciones.push(crearElemento('option', {
      texto: etiqueta,
      atributos: { value: clave },
    }));
  });
  return opciones;
}

function poblarSelect(id, datos, textoVacio) {
  const select = dom[id];
  if (!select) return;
  const opciones = [crearElemento('option', {
    texto: textoVacio,
    atributos: { value: '' },
  })];
  opciones.push(...opcionesDeCatalogo(datos));
  select.replaceChildren(...opciones);
}

async function cargarCatalogos() {
  if (!estado.accesoAutorizado) return;

  try {
    const respuesta = await invocarConexion('catalogos', contextoBackend({
      operacion: OPERACIONES.CATALOGOS,
    }));
    const objeto = extraerObjeto(respuesta, ['catalogos', 'datos']);
    estado.catalogos.procedencias = extraerLista(respuesta, ['procedencias', 'origenes']);
    estado.catalogos.estados = extraerLista(respuesta, ['estados', 'estadosEntrada']);
    estado.catalogos.identificacionInstitucional = texto(valorDe(
      objeto,
      ['identificacionInstitucional', 'identidadInstitucional', 'institucion'],
      ''
    ));
  } catch (error) {
    estado.ultimoError = error;
    estado.catalogos.procedencias = [];
    estado.catalogos.estados = [];
    mostrarError(mensajeDeError(error));
  }

  if (!estado.catalogos.procedencias.length && resolverMetodo('procedencias')) {
    try {
      const respuesta = await invocarConexion('procedencias', contextoBackend({
        operacion: OPERACIONES.PROCEDENCIAS,
      }));
      estado.catalogos.procedencias = extraerLista(respuesta, ['procedencias']);
    } catch (error) {
      estado.ultimoError = error;
      mostrarError(mensajeDeError(error));
    }
  }

  if (!estado.catalogos.estados.length && resolverMetodo('estados')) {
    try {
      const respuesta = await invocarConexion('estados', contextoBackend({
        operacion: OPERACIONES.ESTADOS,
      }));
      estado.catalogos.estados = extraerLista(respuesta, ['estados']);
    } catch (error) {
      estado.ultimoError = error;
      mostrarError(mensajeDeError(error));
    }
  }

  poblarSelect(IDS.filtroProcedencia, estado.catalogos.procedencias, 'Todas las procedencias registradas');
  poblarSelect(IDS.filtroEstado, estado.catalogos.estados, 'Todos los estados registrados');

  if (!estado.catalogos.procedencias.length) {
    mostrarAdvertencia('No se obtuvieron procedencias reales del catálogo de Almacén. No se muestran opciones estáticas.');
  }
}

async function inicializarListas() {
  if (!dom.listaInsumo || typeof listasBuscables.crearListaInsumos !== 'function') return;

  estado.listas.insumo = listasBuscables.crearListaInsumos({
    elemento: dom.listaInsumo,
    tipo: 'insumos',
    placeholder: 'Buscar insumo registrado…',
    mostrarBotonAgregar: false,
    getId: (item) => valorDe(item, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
    getLabel: (item) => mostrarValor(valorDe(item, ['descripcion', 'nombre', 'nombreInsumo', 'label'], '')),
    getCodigo: (item) => mostrarValor(valorDe(item, ['codigoInsumo', 'codigo', 'codigoProducto'], '')),
    getDetalle: (item) => [
      mostrarValor(valorDe(item, ['unidadMedida', 'unidad'], '')),
      mostrarValor(valorDe(item, ['descripcion', 'presentacion'], '')),
    ].filter((parte) => parte && parte !== '—').join(' • '),
    buscarProvider: async ({ query }) => {
      if (!estado.accesoAutorizado) return [];
      const termino = texto(query);
      const respuesta = await invocarConexion('insumos', contextoBackend({
        operacion: OPERACIONES.BUSCAR_INSUMOS,
        busqueda: termino,
        nombre: termino,
        descripcion: termino,
        codigo: termino,
        buscarPor: ['nombre', 'descripcion', 'codigo'],
        soloInsumosExistentes: true,
        pagina: 1,
        tamano: 50,
      }));
      return extraerLista(respuesta, ['insumos']);
    },
    onSeleccion: (item) => seleccionarInsumo(item),
    onError: (error) => mostrarError(mensajeDeError(error)),
  });

  if (!dom.listaProcedencia || typeof listasBuscables.crearListaGenerica !== 'function') return;

  estado.listas.procedencia = listasBuscables.crearListaGenerica({
    elemento: dom.listaProcedencia,
    tipo: 'procedencias',
    placeholder: 'Buscar procedencia registrada…',
    mostrarBotonAgregar: false,
    getId: (item) => valorDe(item, [
      'id', 'idProcedencia', 'codigo', 'clave', 'nombre', 'descripcion',
    ], null),
    getLabel: (item) => mostrarValor(valorDe(item, [
      'nombre', 'descripcion', 'label', 'valor', 'codigo',
    ], '')),
    getCodigo: (item) => mostrarValor(valorDe(item, ['codigo', 'clave'], '')),
    getDetalle: (item) => mostrarValor(valorDe(item, ['descripcion', 'tipo', 'categoria'], '')),
    buscarProvider: async () => estado.catalogos.procedencias,
    onSeleccion: (item) => seleccionarProcedencia(item),
    onError: (error) => mostrarError(mensajeDeError(error)),
  });
}

async function recargarCatalogoInsumos() {
  if (!estado.listas.insumo || typeof estado.listas.insumo.ejecutarBusqueda !== 'function') return;
  await estado.listas.insumo.ejecutarBusqueda('');
}

async function seleccionarInsumo(insumo) {
  if (!insumo) return;
  estado.seleccion.insumo = insumo;
  estado.seleccion.lote = null;
  estado.seleccion.codigoBarras = null;
  establecerTexto(IDS.detalleCodigoInsumo, valorDe(insumo, [
    'codigoInsumo', 'codigoProducto', 'codigo',
  ], '—'));
  establecerTexto(IDS.detalleUnidadInsumo, valorDe(insumo, [
    'unidadMedida', 'unidad', 'unidadMedidaDescripcion',
  ], '—'));
  actualizarResumenFormulario();
  await consultarLotes({ insumo });
}

function seleccionarProcedencia(procedencia) {
  if (!procedencia) return;
  estado.seleccion.procedencia = procedencia;
  actualizarResumenFormulario();
}

/* -------------------------------------------------------------------------- */
/* Validación del formulario F-15                                             */
/* -------------------------------------------------------------------------- */

function aplicarResultadoValidacion(grupoId, mensajeId, resultado) {
  const grupo = dom[grupoId];
  const mensaje = dom[mensajeId];
  const valido = Boolean(resultado && resultado.valido === true);

  if (mensaje) base.establecerTexto(mensaje, valido ? '' : texto(resultado?.mensaje));
  if (grupo) {
    if (valido) base.quitarClases(grupo, 'app-campo--error');
    else base.agregarClases(grupo, 'app-campo--error');
  }
  return valido;
}

function limpiarValidacionesEntrada() {
  [
    ['grupo-insumo-entrada', IDS.errorInsumo],
    ['grupo-numero-lote-entrada', IDS.errorNumeroLote],
    ['grupo-vencimiento-lote-entrada', IDS.errorVencimientoLote],
    ['grupo-cantidad-entrada', IDS.errorCantidad],
    ['grupo-fecha-entrada', IDS.errorFechaEntrada],
    ['grupo-procedencia-entrada', IDS.errorProcedencia],
  ].forEach(([grupoId, mensajeId]) => aplicarResultadoValidacion(grupoId, mensajeId, {
    valido: true,
    mensaje: '',
  }));
}

function construirDatosEntrada() {
  const insumo = estado.seleccion.insumo;
  const procedencia = estado.seleccion.procedencia;
  return {
    idInsumo: valorDe(insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
    insumo,
    codigoInsumo: valorDe(insumo, ['codigoInsumo', 'codigoProducto', 'codigo'], ''),
    nombreInsumo: valorDe(insumo, ['descripcion', 'nombre', 'nombreInsumo'], ''),
    unidadMedida: valorDe(insumo, ['unidadMedida', 'unidad', 'unidadMedidaDescripcion'], ''),
    numeroLote: valorInput(IDS.numeroLote),
    fechaVencimientoLote: valorInput(IDS.vencimientoLote),
    cantidadRecibida: valorInput(IDS.cantidadEntrada),
    fechaEfectiva: valorInput(IDS.fechaEntrada),
    idProcedencia: valorDe(procedencia, [
      'idProcedencia', 'id', 'codigo', 'clave', 'nombre', 'descripcion',
    ], null),
    procedencia,
    nombreProcedencia: mostrarValor(valorDe(procedencia, [
      'nombre', 'descripcion', 'label', 'valor',
    ], '')),
    numeroDocumento: valorInput(IDS.numeroDocumento),
    fechaDocumento: valorInput(IDS.fechaDocumento),
    numeroFactura: valorInput(IDS.factura),
    codigoRequisicion: valorInput(IDS.requisicion),
    observaciones: valorInput(IDS.observaciones),
  };
}

function validarFormularioEntrada() {
  limpiarValidacionesEntrada();
  const datos = construirDatosEntrada();
  const resultados = [];

  const resultadoInsumo = validaciones.validarProductoSeleccionado(datos.insumo, {
    campo: 'insumo',
    etiqueta: 'un insumo registrado',
    mensaje: 'Seleccione un insumo registrado en el catálogo real de Almacén.',
  });
  aplicarResultadoValidacion('grupo-insumo-entrada', IDS.errorInsumo, resultadoInsumo);
  resultados.push(resultadoInsumo);

  if (!normalizar(datos.unidadMedida)) {
    const resultadoUnidad = validaciones.validarObligatorio('', {
      campo: 'unidadMedida',
      etiqueta: 'unidad de medida del insumo',
      mensaje: 'El insumo seleccionado no informa una unidad de medida válida.',
    });
    aplicarResultadoValidacion('grupo-insumo-entrada', IDS.errorInsumo, resultadoUnidad);
    resultados.push(resultadoUnidad);
  }

  const resultadoLote = validaciones.validarTexto(datos.numeroLote, {
    campo: 'numeroLote',
    etiqueta: 'número de lote',
    obligatorio: true,
    minimo: 1,
    maximo: 100,
    mensaje: 'Ingrese el número del lote recibido.',
  });
  aplicarResultadoValidacion('grupo-numero-lote-entrada', IDS.errorNumeroLote, resultadoLote);
  resultados.push(resultadoLote);

  const resultadoVencimiento = validaciones.validarFecha(datos.fechaVencimientoLote, {
    campo: 'fechaVencimientoLote',
    etiqueta: 'fecha de vencimiento del lote',
    obligatorio: true,
  });
  aplicarResultadoValidacion('grupo-vencimiento-lote-entrada', IDS.errorVencimientoLote, resultadoVencimiento);
  resultados.push(resultadoVencimiento);

  const resultadoCantidad = validaciones.validarCantidadPositiva(datos.cantidadRecibida, {
    campo: 'cantidadRecibida',
    etiqueta: 'cantidad recibida',
    decimales: 3,
  });
  aplicarResultadoValidacion('grupo-cantidad-entrada', IDS.errorCantidad, resultadoCantidad);
  resultados.push(resultadoCantidad);

  /* Sin fechaMinima: las fechas retroactivas son válidas y se envían intactas. */
  const resultadoFecha = validaciones.validarFecha(datos.fechaEfectiva, {
    campo: 'fechaEfectiva',
    etiqueta: 'fecha efectiva de entrada',
    obligatorio: true,
  });
  aplicarResultadoValidacion('grupo-fecha-entrada', IDS.errorFechaEntrada, resultadoFecha);
  resultados.push(resultadoFecha);

  const resultadoProcedencia = validaciones.validarSeleccion(datos.idProcedencia, {
    campo: 'procedencia',
    etiqueta: 'una procedencia registrada',
    mensaje: 'Seleccione una procedencia del catálogo real.',
  });
  aplicarResultadoValidacion('grupo-procedencia-entrada', IDS.errorProcedencia, resultadoProcedencia);
  resultados.push(resultadoProcedencia);

  if (normalizar(datos.numeroDocumento)) {
    resultados.push(validaciones.validarTexto(datos.numeroDocumento, {
      campo: 'numeroDocumento',
      etiqueta: 'documento F-15',
      obligatorio: false,
      maximo: 100,
    }));
  }
  if (normalizar(datos.fechaDocumento)) {
    resultados.push(validaciones.validarFecha(datos.fechaDocumento, {
      campo: 'fechaDocumento',
      etiqueta: 'fecha del documento',
      obligatorio: false,
    }));
  }
  if (normalizar(datos.numeroFactura)) {
    resultados.push(validaciones.validarTexto(datos.numeroFactura, {
      campo: 'numeroFactura',
      etiqueta: 'factura o referencia',
      obligatorio: false,
      maximo: 100,
    }));
  }
  if (normalizar(datos.codigoRequisicion)) {
    resultados.push(validaciones.validarTexto(datos.codigoRequisicion, {
      campo: 'codigoRequisicion',
      etiqueta: 'requisición interna',
      obligatorio: false,
      maximo: 100,
    }));
  }

  const errores = resultados.filter((resultado) => !resultado || resultado.valido !== true);
  return { valido: errores.length === 0, datos, errores };
}

/* -------------------------------------------------------------------------- */
/* Renderizado de tablas, resumen, paginación y detalle                       */
/* -------------------------------------------------------------------------- */

function claseEstado(valor) {
  const clave = normalizarClave(valor)
    .replace(/[\s_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const mapa = {
    CONFIRMADA: 'disponible',
    CONFIRMADO: 'disponible',
    REGISTRADA: 'disponible',
    ACTIVO: 'disponible',
    DISPONIBLE: 'disponible',
    PENDIENTE: 'stock-bajo',
    'EN-PROCESO': 'stock-bajo',
    REQUIEREATENCION: 'stock-bajo',
    'REQUIERE-ATENCION': 'stock-bajo',
    ANULADO: 'inactivo',
    INACTIVO: 'inactivo',
  };
  return mapa[clave] || '';
}

function crearCelda(columna, fila) {
  const valor = valorDe(fila, [columna.clave, ...(columna.alternas || [])], null);
  const clases = ['app-tabla__celda'];
  if (columna.numero) clases.push('app-tabla__celda--numero');

  if (columna.estado) {
    const celda = crearElemento('td', { clases });
    const modificador = claseEstado(valor);
    const etiqueta = crearElemento('span', {
      texto: mostrarValor(valor),
      clases: [
        'app-almacen-entradas-estado',
        modificador ? `app-almacen-entradas-estado--${modificador}` : '',
      ].filter(Boolean),
      datos: { appEstado: normalizarClave(valor) },
    });
    celda.append(etiqueta);
    return celda;
  }

  return crearElemento('td', {
    texto: columna.acciones ? '' : mostrarValor(valor),
    clases,
    datos: { appColumna: columna.clave },
  });
}

function crearFilaVacia(columnas, titulo, detalle) {
  const fila = crearElemento('tr', { clases: 'app-tabla__fila' });
  const celda = crearElemento('td', {
    clases: 'app-tabla__celda app-tabla__celda--estado',
    atributos: { colspan: String(columnas) },
  });
  const contenedor = crearElemento('div', { clases: 'app-tabla__estado-vacio' });
  contenedor.append(
    crearElemento('p', { texto: titulo, clases: 'app-tabla__estado-vacio-titulo' }),
    crearElemento('p', { texto: detalle, clases: 'app-tabla__estado-vacio-texto' })
  );
  celda.append(contenedor);
  fila.append(celda);
  return fila;
}

function renderizarTabla(idTabla, columnas, filas, mensajeVacio, prepararAcciones) {
  const tabla = dom[idTabla];
  if (!tabla) return;
  const cuerpo = tabla.querySelector('tbody');
  if (!cuerpo) return;

  const visibles = columnas.filter((columna) => !(columna.personal && estado.permisos.puedeVerUsuarios === false));
  if (!Array.isArray(filas) || !filas.length) {
    cuerpo.replaceChildren(crearFilaVacia(visibles.length, 'No hay registros para mostrar', mensajeVacio));
    return;
  }

  const filasDom = filas.map((fila) => {
    const nodo = crearElemento('tr', {
      clases: 'app-tabla__fila',
      atributos: { tabindex: '0' },
      datos: {
        appIdInsumo: valorDe(fila, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], ''),
        appIdLote: valorDe(fila, ['idLote', 'id', 'numeroLote', 'lote'], ''),
        appIdEntrada: valorDe(fila, ['idEntrada', 'id', 'numeroEntrada'], ''),
      },
    });

    visibles.forEach((columna) => {
      const celda = crearCelda(columna, fila);
      if (columna.acciones && typeof prepararAcciones === 'function') {
        prepararAcciones(fila).forEach((accion) => celda.append(accion));
      }
      nodo.append(celda);
    });
    return nodo;
  });

  cuerpo.replaceChildren(...filasDom);
}

function renderizarLotes() {
  renderizarTabla(
    'tablaLotes',
    COLUMNAS_LOTES,
    estado.lotes,
    'Seleccione un insumo registrado para consultar sus lotes reales.'
  );
}

function renderizarHistorial() {
  renderizarTabla(
    'tablaHistorial',
    COLUMNAS_HISTORIAL,
    estado.entradas,
    'No hay entradas para mostrar con los filtros consultados.',
    (entrada) => [
      crearElemento('button', {
        texto: 'Ver detalle',
        clases: 'app-btn app-btn--sm app-btn--secundario',
        atributos: { type: 'button', 'aria-label': 'Consultar detalle de la entrada' },
        datos: {
          appAccionTabla: 'ver-detalle',
          appIdEntrada: valorDe(entrada, ['idEntrada', 'id', 'numeroEntrada'], ''),
        },
      }),
    ]
  );
}

function aplicarPaginacion(respuesta) {
  const datos = extraerObjeto(respuesta, ['paginacion', 'meta']) || {};
  const pagina = Number(valorDe(datos, ['pagina', 'paginaActual'], estado.paginacion.pagina));
  const total = Number(valorDe(datos, ['total', 'totalRegistros'], estado.paginacion.total));
  const totalPaginas = Number(valorDe(datos, ['totalPaginas', 'paginas'], estado.paginacion.totalPaginas));
  const tamano = Number(valorDe(datos, ['tamano', 'tamanoPagina', 'limit'], estado.paginacion.tamano));

  estado.paginacion = {
    pagina: Number.isFinite(pagina) && pagina > 0 ? pagina : 1,
    total: Number.isFinite(total) && total >= 0 ? total : 0,
    totalPaginas: Number.isFinite(totalPaginas) && totalPaginas > 0 ? totalPaginas : 1,
    tamano: Number.isFinite(tamano) && tamano > 0 ? tamano : TAMANO_PAGINA,
    desde: valorDe(datos, ['desde'], null),
    hasta: valorDe(datos, ['hasta'], null),
  };
}

function asegurarContenedorPaginacion() {
  const seccion = dom.tablaHistorial?.closest('section');
  const pie = seccion?.querySelector('.app-almacen-entradas-seccion-pie');
  if (!pie) return null;

  if (!dom.paginacionHistorial) {
    dom.paginacionHistorial = crearElemento('div', {
      clases: 'app-almacen-entradas-filtros-acciones',
      datos: { appPaginacionEntradas: 'true' },
    });
    pie.append(dom.paginacionHistorial);
  }

  if (!estado.paginacionEventosVinculados) {
    base.delegarEvento(
      dom.paginacionHistorial,
      'click',
      'button[data-app-paginacion]',
      (evento, boton) => {
        evento.preventDefault();
        if (boton.disabled) return;
        const destino = Number(boton.dataset.appPagina || 1);
        if (Number.isFinite(destino)) consultarHistorial({ pagina: destino });
      }
    );
    estado.paginacionEventosVinculados = true;
  }

  return dom.paginacionHistorial;
}

function renderizarPaginacion() {
  const contenedor = asegurarContenedorPaginacion();
  if (!contenedor) return;
  base.limpiarElemento(contenedor);

  const { pagina, total, totalPaginas, desde, hasta } = estado.paginacion;
  contenedor.append(crearElemento('p', {
    texto: total > 0
      ? `Página ${pagina} de ${totalPaginas}. Mostrando ${mostrarValor(desde)} a ${mostrarValor(hasta)} de ${total} entradas informadas por el backend.`
      : 'No hay entradas paginadas para mostrar.',
    clases: 'app-almacen-entradas-nota',
  }));

  if (total <= 0 || totalPaginas <= 1) return;

  const anterior = crearElemento('button', {
    texto: 'Anterior',
    clases: 'app-btn app-btn--sm app-btn--secundario',
    atributos: { type: 'button' },
    datos: { appPaginacion: 'anterior', appPagina: String(pagina - 1) },
  });
  anterior.disabled = pagina <= 1;
  if (anterior.disabled) anterior.setAttribute('aria-disabled', 'true');

  const siguiente = crearElemento('button', {
    texto: 'Siguiente',
    clases: 'app-btn app-btn--sm app-btn--secundario',
    atributos: { type: 'button' },
    datos: { appPaginacion: 'siguiente', appPagina: String(pagina + 1) },
  });
  siguiente.disabled = pagina >= totalPaginas;
  if (siguiente.disabled) siguiente.setAttribute('aria-disabled', 'true');

  contenedor.append(anterior, siguiente);
}

function renderizarResumen() {
  const datos = estado.resumen || {};
  const actualizado = valorDe(datos, [
    'actualizado', 'fechaConsulta', 'ultimaActualizacion',
  ], 'Consultado del backend');
  establecerTexto(IDS.resumenActualizado, actualizado);
  establecerTexto(IDS.resumenTotal, valorDe(datos, ['totalEntradas', 'total'], '—'));
  establecerTexto(IDS.resumenPeriodo, valorDe(datos, ['periodo', 'rangoFechas'], '—'));
  establecerTexto(IDS.resumenInsumos, valorDe(datos, ['insumosRecibidos', 'totalInsumos'], '—'));
  establecerTexto(IDS.resumenLotes, valorDe(datos, ['lotesRegistrados', 'totalLotes'], '—'));
  establecerTexto(IDS.resumenCantidad, valorDe(datos, ['cantidadRecibida', 'totalCantidad'], '—'));
  establecerTexto(IDS.resumenConfirmadas, valorDe(datos, ['entradasConfirmadas', 'confirmadas'], '—'));
  establecerTexto(IDS.resumenPendientes, valorDe(datos, ['entradasPendientes', 'pendientes'], '—'));
}

function actualizarResumenFormulario() {
  const datos = construirDatosEntrada();
  const referencia = [
    datos.numeroDocumento,
    datos.fechaDocumento,
    datos.numeroFactura,
    datos.codigoRequisicion,
  ].filter((valor) => normalizar(valor)).join(' • ');

  establecerTexto(IDS.resumenInsumoEntrada, datos.nombreInsumo || '—');
  establecerTexto(IDS.resumenLoteEntrada, datos.numeroLote || '—');
  establecerTexto(IDS.resumenCantidadEntrada, datos.cantidadRecibida || '—');
  establecerTexto(IDS.resumenProcedenciaEntrada, datos.nombreProcedencia || '—');
  establecerTexto(IDS.resumenFechaEntrada, datos.fechaEfectiva || '—');
  establecerTexto(IDS.resumenReferencia, referencia || '—');
  establecerTexto(IDS.resumenEstado, estado.operacion.confirmada ? 'Confirmada' : 'Sin confirmar');
}

function renderizarDetalleDocumento(entrada) {
  if (!entrada) return;
  establecerTexto(IDS.detalleDocumentoNumero, valorDe(entrada, [
    'numeroDocumento', 'documento', 'documentoEntrada',
  ], '—'));
  establecerTexto(IDS.detalleDocumentoFecha, valorDe(entrada, [
    'fechaDocumento',
  ], '—'));
  establecerTexto(IDS.detalleDocumentoFactura, valorDe(entrada, [
    'numeroFactura', 'factura', 'referencia',
  ], '—'));
  establecerTexto(IDS.detalleDocumentoRequisicion, valorDe(entrada, [
    'codigoRequisicion', 'requisicion', 'requisicionInterna',
  ], '—'));
  establecerTexto(IDS.detalleDocumentoFechaRegistro, valorDe(entrada, [
    'fechaRegistro', 'fechaHoraRegistro', 'registradoEn',
  ], '—'));
  establecerTexto(IDS.detalleDocumentoUsuario, valorDe(entrada, [
    'usuario', 'nombreUsuario', 'responsable',
  ], '—'));
  establecerTexto(IDS.detalleDocumentoEstado, valorDe(entrada, [
    'estado', 'estadoEntrada',
  ], '—'));
}

/* -------------------------------------------------------------------------- */
/* Consultas reales mediante la conexión centralizada                         */
/* -------------------------------------------------------------------------- */

function obtenerFiltrosHistorial() {
  return {
    busqueda: valorInput(IDS.busqueda),
    insumo: valorInput(IDS.filtroInsumo),
    codigo: valorInput(IDS.filtroCodigo),
    lote: valorInput(IDS.filtroLote),
    procedencia: valorInput(IDS.filtroProcedencia),
    fechaInicial: valorInput(IDS.filtroFechaInicial),
    fechaFinal: valorInput(IDS.filtroFechaFinal),
    documento: valorInput(IDS.filtroDocumento),
    factura: valorInput(IDS.filtroFactura),
    usuario: valorInput(IDS.filtroUsuario),
    estado: valorInput(IDS.filtroEstado),
  };
}

function validarFiltrosHistorial() {
  const filtros = obtenerFiltrosHistorial();
  const inicio = filtros.fechaInicial;
  const fin = filtros.fechaFinal;

  if (normalizar(inicio) && normalizar(fin)) {
    const periodo = validaciones.validarPeriodo(inicio, fin, {
      campoInicio: 'fechaInicial',
      campoFin: 'fechaFinal',
      etiquetaInicio: 'fecha inicial',
      etiquetaFin: 'fecha final',
      mensaje: 'La fecha final del filtro no puede ser anterior a la fecha inicial.',
    });
    if (!periodo.valido) {
      mostrarError(periodo.mensaje);
      return null;
    }
  }

  for (const valor of [inicio, fin]) {
    if (!normalizar(valor)) continue;
    const fecha = validaciones.validarFecha(valor, {
      etiqueta: 'fecha del filtro',
      obligatorio: false,
    });
    if (!fecha.valido) {
      mostrarError(fecha.mensaje);
      return null;
    }
  }

  return filtros;
}

async function consultarLotes(opciones = {}) {
  const insumo = opciones.insumo || estado.seleccion.insumo;
  if (!insumo || !estado.accesoAutorizado) {
    estado.lotes = [];
    renderizarLotes();
    return [];
  }

  if (!resolverMetodo('lotes')) {
    estado.lotes = [];
    renderizarLotes();
    if (!opciones.silencioso) mostrarError(mensajeConexion('lotes'));
    return [];
  }

  try {
    const respuesta = await invocarConexion('lotes', contextoBackend({
      operacion: OPERACIONES.LOTES,
      idInsumo: valorDe(insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
      insumo,
      incluirCantidadDisponible: true,
      incluirCodigoBarrasRegistrado: true,
      generarCodigoBarrasEnCliente: false,
      seleccionAutomaticaLotes: false,
    }));
    estado.lotes = extraerLista(respuesta, ['lotes']);
    renderizarLotes();
    return estado.lotes;
  } catch (error) {
    estado.ultimoError = error;
    estado.lotes = [];
    renderizarLotes();
    if (!opciones.silencioso) mostrarError(mensajeDeError(error));
    return [];
  }
}

async function consultarHistorial(opciones = {}) {
  if (!estado.accesoAutorizado) return [];
  const filtrosValidos = opciones.omitirFiltros
    ? obtenerFiltrosHistorial()
    : validarFiltrosHistorial();
  if (!filtrosValidos) return estado.entradas;

  if (!resolverMetodo('historial')) {
    estado.entradas = [];
    renderizarHistorial();
    renderizarPaginacion();
    if (!opciones.silencioso) mostrarError(mensajeConexion('historial'));
    return [];
  }

  try {
    const pagina = Number.isFinite(Number(opciones.pagina)) && Number(opciones.pagina) > 0
      ? Number(opciones.pagina)
      : estado.paginacion.pagina;
    const respuesta = await invocarConexion('historial', contextoBackend({
      operacion: OPERACIONES.HISTORIAL,
      ...filtrosValidos,
      pagina,
      tamano: estado.paginacion.tamano,
      incluirFechaRegistroSeparada: true,
      incluirResponsable: estado.permisos.puedeVerUsuarios !== false,
      noModificarHistoricos: true,
    }));
    estado.entradas = extraerLista(respuesta, ['entradas']);
    aplicarPaginacion(respuesta);
    renderizarHistorial();
    renderizarPaginacion();
    return estado.entradas;
  } catch (error) {
    estado.ultimoError = error;
    estado.entradas = [];
    renderizarHistorial();
    renderizarPaginacion();
    if (!opciones.silencioso) mostrarError(mensajeDeError(error));
    return [];
  }
}

async function consultarResumen(opciones = {}) {
  if (!estado.accesoAutorizado) return null;
  if (!resolverMetodo('resumen')) {
    if (!opciones.silencioso) mostrarError(mensajeConexion('resumen'));
    return null;
  }

  try {
    const respuesta = await invocarConexion('resumen', contextoBackend({
      operacion: OPERACIONES.RESUMEN,
      ...obtenerFiltrosHistorial(),
      calcularTotalesEnBackend: true,
      noSumarFilasVisibles: true,
    }));
    estado.resumen = extraerObjeto(respuesta, ['resumen', 'indicadores']) || {};
    renderizarResumen();
    return estado.resumen;
  } catch (error) {
    estado.ultimoError = error;
    if (!opciones.silencioso) mostrarError(mensajeDeError(error));
    return null;
  }
}

async function consultarSalidasF15_6C() {
  if (!estado.accesoAutorizado) return [];
  if (!resolverMetodo('movimientos')) {
    mostrarError(mensajeConexion('movimientos'));
    return [];
  }

  try {
    const respuesta = await invocarConexion('movimientos', contextoBackend({
      operacion: OPERACIONES.SALIDAS_F15_6C,
      tipoMovimientoSolicitado: 'SALIDA_F15_6C',
      soloMovimientosRegistrados: true,
      duplicarSalidas: false,
    }));
    const salidas = extraerLista(respuesta, ['movimientos', 'salidas']);
    mostrarExito(salidas.length
      ? `Se consultaron ${salidas.length} salidas F-15-6C registradas en el backend.`
      : 'La consulta de salidas F-15-6C se realizó; el backend no devolvió filas para mostrar en esta pantalla.');
    return salidas;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return [];
  }
}

/* -------------------------------------------------------------------------- */
/* Modal de detalle                                                           */
/* -------------------------------------------------------------------------- */

function abrirModalDetalle() {
  if (!dom.modal) return;
  dom.modal.hidden = false;
  dom.modal.setAttribute('aria-hidden', 'false');
  base.establecerTexto(dom.modalEstado, 'Consultando detalle en el backend…');
  dom.modalCerrar?.focus();
}

function cerrarModalDetalle() {
  if (!dom.modal) return;
  dom.modal.hidden = true;
  dom.modal.setAttribute('aria-hidden', 'true');
  base.establecerTexto(dom.modalEstado, '');
}

function renderizarModalDetalle(entrada) {
  if (!entrada) return;
  establecerTexto(IDS.modalId, valorDe(entrada, ['idEntrada', 'id', 'numeroEntrada'], '—'));
  establecerTexto(IDS.modalDocumento, valorDe(entrada, ['numeroDocumento', 'documento', 'documentoEntrada'], '—'));
  establecerTexto(IDS.modalInsumo, valorDe(entrada, ['nombreInsumo', 'insumo', 'descripcion'], '—'));
  establecerTexto(IDS.modalCodigo, valorDe(entrada, ['codigoInsumo', 'codigoProducto', 'codigo'], '—'));
  establecerTexto(IDS.modalLote, valorDe(entrada, ['numeroLote', 'lote'], '—'));
  establecerTexto(IDS.modalCantidad, valorDe(entrada, ['cantidad', 'cantidadRecibida', 'cantidadEntrada'], '—'));
  establecerTexto(IDS.modalFechaEfectiva, valorDe(entrada, ['fechaEfectiva', 'fechaEntrada'], '—'));
  establecerTexto(IDS.modalFechaRegistro, valorDe(entrada, ['fechaRegistro', 'fechaHoraRegistro', 'registradoEn'], '—'));
  establecerTexto(IDS.modalProcedencia, valorDe(entrada, ['nombreProcedencia', 'procedencia', 'origen'], '—'));
  establecerTexto(IDS.modalFactura, valorDe(entrada, ['numeroFactura', 'factura'], '—'));
  establecerTexto(IDS.modalRequisicion, valorDe(entrada, ['codigoRequisicion', 'requisicion'], '—'));
  establecerTexto(IDS.modalCodigoBarras, valorDe(entrada, [
    'codigoBarras', 'identificadorCodigo', 'identificador',
  ], '—'));
  establecerTexto(IDS.modalVencimiento, valorDe(entrada, ['fechaVencimiento', 'vencimiento'], '—'));
  establecerTexto(IDS.modalObservaciones, valorDe(entrada, ['observaciones'], '—'));
  establecerTexto(IDS.modalUsuario, valorDe(entrada, ['nombreUsuario', 'usuario', 'responsable'], '—'));
  establecerTexto(IDS.modalEstadoEntrada, valorDe(entrada, ['estado', 'estadoEntrada'], '—'));
}

async function consultarDetalleEntrada(entrada) {
  if (!entrada) return null;
  abrirModalDetalle();
  renderizarModalDetalle(entrada);

  if (!resolverMetodo('detalleEntrada')) {
    base.establecerTexto(dom.modalEstado, mensajeConexion('detalleEntrada'));
    return null;
  }

  const idEntrada = valorDe(entrada, ['idEntrada', 'id', 'numeroEntrada'], null);
  try {
    const respuesta = await invocarConexion('detalleEntrada', contextoBackend({
      operacion: OPERACIONES.DETALLE_ENTRADA,
      idEntrada,
      incluirDocumento: true,
      incluirCodigoBarrasRegistrado: true,
      generarCodigoBarrasEnCliente: false,
      noModificarHistoricos: true,
    }));
    const detalle = extraerObjeto(respuesta, ['detalle', 'entrada']) || null;
    if (detalle) renderizarModalDetalle(detalle);
    base.establecerTexto(dom.modalEstado, 'Detalle consultado del backend. No se modifican entradas confirmadas.');
    return detalle || entrada;
  } catch (error) {
    estado.ultimoError = error;
    base.establecerTexto(dom.modalEstado, mensajeDeError(error));
    mostrarError(mensajeDeError(error));
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Código de barras y etiqueta: siempre generados por el backend              */
/* -------------------------------------------------------------------------- */

function extraerCodigoBarras(respuesta) {
  let codigo = extraerObjeto(respuesta, [
    'codigoBarras', 'barcode', 'etiqueta', 'datosCodigoBarras', 'resultado',
  ]);
  if (!codigo) return null;

  const identificador = valorDe(codigo, [
    'identificador', 'codigoBarras', 'codigo', 'valor', 'identificadorCodigo',
  ], null);
  if (identificador !== null) return codigo;

  const interno = extraerObjeto(valorDe(codigo, ['codigoBarras', 'datos', 'detalle'], null));
  if (!interno) return null;
  const internoId = valorDe(interno, [
    'identificador', 'codigoBarras', 'codigo', 'valor', 'identificadorCodigo',
  ], null);
  return internoId === null ? null : interno;
}

function identificadorDeCodigo(codigo) {
  return valorDe(codigo, [
    'identificador', 'codigoBarras', 'codigo', 'valor', 'identificadorCodigo',
  ], null);
}

function limpiarCodigoBarras(mensajeVacio = '—') {
  estado.seleccion.codigoBarras = null;
  if (dom.codigoBarrasImagen) base.establecerTexto(dom.codigoBarrasImagen, mensajeVacio);
  establecerTexto(IDS.identificadorCodigo, '—');
  establecerTexto(IDS.estadoCodigo, '—');
  aplicarPermisosUI();
}

function renderizarEtiqueta(opciones = {}) {
  const entrada = opciones.entrada || estado.seleccion.entrada || construirDatosEntrada();
  const insumo = opciones.insumo || estado.seleccion.insumo || {};
  const codigo = opciones.codigoBarras || estado.seleccion.codigoBarras || {};
  const identificacion = valorDe(codigo, ['identificacionInstitucional'], null) ||
    estado.catalogos.identificacionInstitucional || '—';

  establecerTexto(
    IDS.etiquetaIdentificacion,
    identificacion
  );
  establecerTexto(IDS.etiquetaInsumo, valorDe(entrada, [
    'nombreInsumo', 'insumo', 'descripcion', 'nombre',
  ], valorDe(insumo, ['descripcion', 'nombre', 'nombreInsumo'], '—')));
  establecerTexto(IDS.etiquetaCodigoInsumo, valorDe(entrada, [
    'codigoInsumo', 'codigoProducto', 'codigo',
  ], valorDe(insumo, ['codigoInsumo', 'codigoProducto', 'codigo'], '—')));
  establecerTexto(IDS.etiquetaNumeroLote, valorDe(entrada, [
    'numeroLote', 'lote',
  ], '—'));
  establecerTexto(IDS.etiquetaFechaVencimiento, valorDe(entrada, [
    'fechaVencimientoLote', 'fechaVencimiento', 'vencimiento',
  ], '—'));
}

function renderizarCodigoBarras(respuesta, opciones = {}) {
  const codigo = extraerCodigoBarras(respuesta);
  const identificador = identificadorDeCodigo(codigo);

  if (identificador === null || identificador === '') {
    limpiarCodigoBarras('Requiere atención');
    establecerTexto(IDS.estadoCodigo, 'El backend no devolvió un código registrado');
    return false;
  }

  estado.seleccion.codigoBarras = codigo;

  if (dom.codigoBarrasImagen) {
    const url = valorDe(codigo, ['urlImagen', 'dataUri', 'imagenUrl'], null);
    const urlTexto = typeof url === 'string' ? url.trim() : '';
    if (/^(https?:\/\/|data:image\/|\/|\.\/|\.\.\/)/i.test(urlTexto)) {
      const imagen = crearElemento('img', {
        atributos: {
          src: urlTexto,
          alt: `Código de barras registrado ${texto(identificador)}`,
        },
      });
      dom.codigoBarrasImagen.replaceChildren(imagen);
    } else {
      base.establecerTexto(dom.codigoBarrasImagen, texto(valorDe(codigo, [
        'textoVisible', 'valorLegible', 'texto', 'identificador', 'codigo', 'valor',
      ], identificador)));
    }
  }

  establecerTexto(IDS.identificadorCodigo, identificador);
  establecerTexto(IDS.estadoCodigo, valorDe(codigo, [
    'estado', 'estadoCodigo', 'situacion',
  ], 'Registrado por el backend'));
  renderizarEtiqueta({
    entrada: opciones.entrada || estado.seleccion.entrada || {},
    insumo: opciones.insumo || estado.seleccion.insumo || {},
    codigoBarras: codigo,
  });
  aplicarPermisosUI();
  return true;
}

async function consultarCodigoBarras(lote) {
  if (!lote) return null;

  const directo = extraerCodigoBarras(lote);
  if (identificadorDeCodigo(directo) !== null) {
    renderizarCodigoBarras(lote, { entrada: lote });
    return directo;
  }

  if (!resolverMetodo('codigoBarras')) {
    mostrarError(mensajeConexion('codigoBarras'));
    return null;
  }

  try {
    const respuesta = await invocarConexion('codigoBarras', contextoBackend({
      operacion: OPERACIONES.CODIGO_BARRAS,
      idLote: valorDe(lote, ['idLote', 'id', 'numeroLote', 'lote'], null),
      idInsumo: valorDe(estado.seleccion.insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
      generarCodigo: false,
      generarNuevoCodigo: false,
      reutilizarCodigoBarrasExistente: true,
      modificarIdentificador: false,
    }));
    const codigo = extraerCodigoBarras(respuesta);
    if (identificadorDeCodigo(codigo) === null) {
      limpiarCodigoBarras('Requiere atención');
      establecerTexto(IDS.estadoCodigo, 'El backend no devolvió un código registrado');
      mostrarAdvertencia('El lote existe, pero el backend no devolvió su código registrado. No se genera un código alternativo.');
      return null;
    }
    renderizarCodigoBarras(respuesta, { entrada: lote });
    return codigo;
  } catch (error) {
    estado.ultimoError = error;
    limpiarCodigoBarras('Requiere atención');
    mostrarError(mensajeDeError(error));
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Confirmación de la entrada F-15                                            */
/* -------------------------------------------------------------------------- */

function respuestaEsConfirmacion(respuesta) {
  const objeto = extraerObjeto(respuesta, ['resultado', 'entrada', 'registro']) || {};
  if (objeto.ok === false || objeto.confirmada === false || objeto.registrada === false || objeto.error) {
    return false;
  }
  const id = valorDe(objeto, [
    'idEntrada', 'id', 'numeroEntrada', 'idMovimiento',
  ], null);
  return id !== null || objeto.confirmada === true || objeto.registrada === true;
}

function extraerEntradaConfirmada(respuesta) {
  return extraerObjeto(respuesta, ['entrada', 'registro', 'resultado']) ||
    extraerObjeto(respuesta) || {};
}

/** Clave de negocio estable para idempotencia; no es un código oficial. */
function construirClaveIdempotencia(datos) {
  return [
    'ENTRADA_F15',
    datos.idInsumo,
    datos.numeroLote,
    datos.fechaEfectiva,
    datos.fechaVencimientoLote,
    datos.cantidadRecibida,
    datos.idProcedencia,
    datos.numeroDocumento,
    datos.numeroFactura,
    datos.codigoRequisicion,
  ].map((valor) => normalizar(valor)).filter(Boolean).join('|');
}

function esErrorDeConexion(error) {
  const codigo = normalizarClave(error?.codigo || error?.code || error?.respuesta?.codigo);
  return [
    'ERROR_CONEXION', 'FALLO_CONEXION', 'NETWORK_ERROR', 'TIMEOUT',
    'TIEMPO_AGOTADO', 'CONEXION_PERDIDA',
  ].includes(codigo);
}

async function procesarEntradaConfirmada(respuesta) {
  const entrada = extraerEntradaConfirmada(respuesta);
  estado.operacion.confirmada = true;
  estado.operacion.pendiente = false;
  estado.operacion.ultimaConfirmacion = entrada;
  estado.seleccion.entrada = entrada;
  estado.seleccion.lote = entrada;

  renderizarDetalleDocumento(entrada);
  renderizarEtiqueta({ entrada });

  const codigo = extraerCodigoBarras(respuesta);
  if (identificadorDeCodigo(codigo) === null) {
    const objetoCodigo = extraerObjeto(respuesta, [
      'codigoBarras', 'barcode', 'etiqueta', 'datosCodigoBarras', 'resultado',
    ]) || {};
    const mensajeCodigo = valorDe(objetoCodigo, ['mensaje', 'error', 'detalle'], null);
    limpiarCodigoBarras('Requiere atención');
    establecerTexto(IDS.estadoCodigo, 'Requiere atención del backend');
    mostrarAdvertencia(mensajeCodigo !== null
      ? `El backend confirmó la entrada, pero informó: ${texto(mensajeCodigo)}. El lote requiere atención; no se genera un código alternativo en el navegador.`
      : 'El backend confirmó la entrada, pero no devolvió el código de barras del lote. La operación requiere atención; no se genera un código alternativo en el navegador.');
  } else {
    renderizarCodigoBarras(respuesta, { entrada });
  }

  mostrarExito('El backend confirmó la entrada F-15 y el lote registrado. La etiqueta puede imprimirse cuando el código esté disponible.');
  establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.EXITO);
  if (dom.btnGuardar) base.establecerTexto(dom.btnGuardar, 'Entrada confirmada');
  actualizarResumenFormulario();
  aplicarPermisosUI();

  await Promise.allSettled([
    consultarHistorial({ pagina: 1, omitirFiltros: true, silencioso: true }),
    consultarResumen({ silencioso: true }),
    consultarLotes({ insumo: estado.seleccion.insumo, silencioso: true }),
  ]);
  return entrada;
}

async function recuperarOperacionPendiente(claveIdempotencia) {
  estado.operacion.pendiente = true;

  if (!resolverMetodo('estadoOperacion')) {
    mostrarError(`${mensajeConexion('estadoOperacion')} No se reenviará la entrada para evitar un duplicado.`);
    return false;
  }

  try {
    const respuesta = await invocarConexion('estadoOperacion', contextoBackend({
      operacion: OPERACIONES.ESTADO_OPERACION,
      claveIdempotencia,
      consultarAntesDeReintentar: true,
      reintentarSoloSiBackendAutoriza: true,
      duplicarMovimiento: false,
    }));

    if (respuestaEsConfirmacion(respuesta)) {
      await procesarEntradaConfirmada(respuesta);
      return true;
    }

    const puedeReintentar = valorDe(respuesta, [
      'puedeReintentar', 'permitirReintento', 'reintentoAutorizado',
    ], false) === true;

    if (puedeReintentar) {
      mostrarAdvertencia('El backend no encontró la operación y autoriza un nuevo intento. La entrada no se reenvía automáticamente.');
    } else {
      mostrarError('La conexión se perdió después del envío. El backend no confirmó la operación; no se intentará registrar nuevamente sin su verificación.');
    }
    return false;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(`${mensajeDeError(error)} No se reenviará la entrada para evitar un duplicado.`);
    return false;
  }
}

async function confirmarEntrada(evento) {
  if (evento) evento.preventDefault();

  if (!estado.accesoAutorizado) {
    mostrarError('Su sesión no permite registrar entradas F-15.');
    return false;
  }
  if (estado.permisos.puedeRegistrar !== true) {
    mostrarError('El backend no autoriza el registro de entradas para el usuario actual.');
    return false;
  }
  if (estado.operacion.enviando) return false;
  if (estado.operacion.confirmada) {
    mostrarAdvertencia('La entrada ya fue confirmada. Para registrar otra, use «Nueva entrada».');
    return false;
  }

  establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.VALIDANDO);
  const validacion = validarFormularioEntrada();
  if (!validacion.valido) {
    const primerError = validaciones.obtenerPrimerError({ errores: validacion.errores });
    mostrarError(primerError?.mensaje || 'Revise los campos marcados antes de continuar.');
    establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.ERROR);
    return false;
  }

  const datos = validacion.datos;
  const claveIdempotencia = construirClaveIdempotencia(datos);
  estado.operacion.enviando = true;
  estado.operacion.claveIdempotencia = claveIdempotencia;
  aplicarPermisosUI();
  if (dom.btnGuardar) base.establecerTexto(dom.btnGuardar, 'Registrando…');

  try {
    const respuesta = await invocarConexion('guardarEntrada', contextoBackend({
      operacion: OPERACIONES.GUARDAR_ENTRADA,
      ...datos,
      idempotencia: {
        claveNegocio: claveIdempotencia,
        claveIdempotencia,
        tipo: 'ENTRADA_F15',
        consultarEstadoAntesDeReintentar: true,
        reutilizarSiExiste: true,
      },
      verificarDuplicados: true,
      permitirLoteDuplicado: false,
      validarLoteAsociadoAInsumo: true,
      cantidadSoloRecibida: true,
      incorporarCantidadesPendientes: false,
      generarCodigoBarrasEnBackend: true,
      generarCodigoBarrasEnCliente: false,
      reutilizarCodigoSiYaExiste: true,
      vincularDonacionSiCorresponde: true,
      crearDonacionIndependiente: false,
      duplicarDonacion: false,
      conservarFechaEfectivaOriginal: true,
      noSobrescribirFechas: true,
    }));

    if (!respuestaEsConfirmacion(respuesta)) {
      throw Object.assign(
        new Error('El backend no confirmó el registro de la entrada. No se mostrará como exitosa.'),
        { codigo: 'OPERACION_NO_CONFIRMADA' }
      );
    }

    await procesarEntradaConfirmada(respuesta);
    return true;
  } catch (error) {
    estado.ultimoError = error;
    if (esErrorDeConexion(error)) {
      await recuperarOperacionPendiente(claveIdempotencia);
    } else {
      mostrarError(mensajeDeError(error));
      establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.ERROR);
    }
    return false;
  } finally {
    estado.operacion.enviando = false;
    if (dom.btnGuardar && !estado.operacion.confirmada) {
      base.establecerTexto(dom.btnGuardar, 'Guardar entrada');
    }
    aplicarPermisosUI();
  }
}

/* -------------------------------------------------------------------------- */
/* Impresión de la etiqueta existente                                         */
/* -------------------------------------------------------------------------- */

async function imprimirEtiqueta() {
  if (!estado.accesoAutorizado || estado.permisos.puedeImprimirEtiqueta === false) {
    mostrarError('Acceso denegado: no está autorizado para imprimir etiquetas de Almacén.');
    return false;
  }
  if (estado.operacion.confirmada !== true) {
    mostrarError('La etiqueta sólo puede imprimirse después de que el backend confirme la entrada y el lote.');
    return false;
  }

  const codigo = estado.seleccion.codigoBarras;
  const identificador = identificadorDeCodigo(codigo);
  if (identificador === null) {
    mostrarError('No hay un código de barras registrado por el backend para imprimir. No se generará uno alternativo.');
    return false;
  }
  if (!resolverMetodo('imprimirEtiqueta')) {
    mostrarError(mensajeConexion('imprimirEtiqueta'));
    return false;
  }

  const entrada = estado.seleccion.entrada || construirDatosEntrada();
  try {
    const respuesta = await invocarConexion('imprimirEtiqueta', contextoBackend({
      operacion: OPERACIONES.IMPRIMIR_ETIQUETA,
      idEntrada: valorDe(entrada, ['idEntrada', 'id', 'numeroEntrada'], null),
      idLote: valorDe(entrada, ['idLote', 'id', 'numeroLote', 'lote'], valorDe(estado.seleccion.lote, ['idLote', 'id'], null)),
      codigoBarras: identificador,
      reutilizarEtiquetaExistente: true,
      generarNuevoCodigo: false,
      modificarIdentificador: false,
      incluirDatosDeEtiqueta: true,
    }));

    if (respuesta?.ok === false || respuesta?.autorizado === false || respuesta?.error) {
      throw Object.assign(
        new Error('El backend rechazó la impresión de la etiqueta existente.'),
        { codigo: 'OPERACION_RECHAZADA' }
      );
    }

    const devuelto = extraerCodigoBarras(respuesta);
    const idDevuelto = identificadorDeCodigo(devuelto);
    if (idDevuelto !== null && texto(idDevuelto) !== texto(identificador)) {
      throw Object.assign(
        new Error('El backend devolvió un identificador distinto al registrado. La reimpresión se detuvo para conservar el código original.'),
        { codigo: 'CODIGO_BARRAS_INCONSISTENTE' }
      );
    }

    if (idDevuelto !== null) renderizarCodigoBarras(respuesta, { entrada });
    mostrarExito('El backend confirmó la impresión de la etiqueta existente con el código registrado del lote.');
    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Creación de insumo autorizada y procesos correctivos del backend           */
/* -------------------------------------------------------------------------- */

async function abrirCreacionInsumo() {
  if (!estado.accesoAutorizado || estado.permisos.puedeCrearInsumo !== true) {
    mostrarError('No cuenta con permiso para iniciar la creación de insumos en Catálogos.');
    return false;
  }
  if (!resolverMetodo('crearInsumo')) {
    mostrarError(mensajeConexion('crearInsumo'));
    return false;
  }

  try {
    estado.creacionInsumoSolicitada = true;
    const respuesta = await invocarConexion('crearInsumo', contextoBackend({
      operacion: OPERACIONES.CREAR_INSUMO,
      abrirCatalogoAutorizado: true,
      crearInsumoDirectamenteDesdeF15: false,
      retornarAlModulo: true,
      permisoVerificadoEnBackend: true,
    }));

    const creado = respuesta?.creada === true || respuesta?.confirmada === true ||
      (respuesta?.ok === true && valorDe(respuesta, ['idInsumo', 'id'], null) !== null);
    if (creado) await recargarCatalogoInsumos();

    const ruta = valorDe(respuesta, [
      'ruta', 'url', 'rutaAutorizada', 'destino',
    ], null);
    if (typeof ruta === 'string' && /^(\/|\.\/|\.\.\/)/.test(ruta.trim())) {
      window.location.assign(ruta.trim());
      return true;
    }

    mostrarExito('El proceso autorizado de Catálogos está disponible. Cuando se confirme el insumo, el selector se consultará nuevamente.');
    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return false;
  }
}

async function modificarReferenciasDocumentales(cambios = {}) {
  if (!estado.accesoAutorizado || estado.permisos.puedeEditarDocumentos !== true) {
    mostrarError('El backend no autoriza la modificación de referencias documentales.');
    return null;
  }
  if (!resolverMetodo('modificarDocumento')) {
    mostrarError(mensajeConexion('modificarDocumento'));
    return null;
  }

  try {
    const respuesta = await invocarConexion('modificarDocumento', contextoBackend({
      operacion: OPERACIONES.MODIFICAR_DOCUMENTO,
      idEntrada: valorDe(cambios, ['idEntrada', 'id'], null),
      cambios: {
        numeroDocumento: valorDe(cambios, ['numeroDocumento'], undefined),
        fechaDocumento: valorDe(cambios, ['fechaDocumento'], undefined),
        numeroFactura: valorDe(cambios, ['numeroFactura'], undefined),
        codigoRequisicion: valorDe(cambios, ['codigoRequisicion'], undefined),
      },
      conservarTrazabilidad: true,
      noModificarCantidadesHistoricas: true,
      conservarFechasOriginales: true,
      registrarBitacoraEnBackend: true,
    }));
    mostrarExito('El backend confirmó la modificación documental conservando la trazabilidad.');
    await Promise.allSettled([
      consultarHistorial({ pagina: estado.paginacion.pagina, omitirFiltros: true, silencioso: true }),
    ]);
    return respuesta;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return null;
  }
}

async function registrarCorreccion(datos = {}) {
  if (!estado.accesoAutorizado) {
    mostrarError('Su sesión no permite solicitar correcciones de entradas.');
    return null;
  }
  if (!resolverMetodo('correccion')) {
    mostrarError(mensajeConexion('correccion'));
    return null;
  }

  try {
    const respuesta = await invocarConexion('correccion', contextoBackend({
      operacion: OPERACIONES.CORRECCION,
      idEntradaOriginal: valorDe(datos, ['idEntradaOriginal', 'idEntrada', 'id'], null),
      motivo: valorDe(datos, ['motivo'], ''),
      responsable: valorDe(datos, ['responsable'], identificadorUsuario()),
      fecha: valorDe(datos, ['fecha'], ''),
      cantidadAnterior: valorDe(datos, ['cantidadAnterior'], null),
      cantidadPosterior: valorDe(datos, ['cantidadPosterior'], null),
      autorizacionRequerida: true,
      vinculadaAlOriginal: true,
      noEditarEntradaConfirmada: true,
      registrarBitacoraEnBackend: true,
    }));
    mostrarExito('El backend registró el movimiento correctivo vinculado a la entrada original.');
    await Promise.allSettled([
      consultarHistorial({ pagina: estado.paginacion.pagina, omitirFiltros: true, silencioso: true }),
      consultarResumen({ silencioso: true }),
    ]);
    return respuesta;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Reinicio del formulario y eventos                                          */
/* -------------------------------------------------------------------------- */

function formularioTieneDatos() {
  if (estado.seleccion.insumo || estado.seleccion.procedencia || estado.operacion.confirmada) return true;
  if (!dom.formEntrada) return false;
  return Array.from(dom.formEntrada.elements || []).some((elemento) => {
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(elemento.tagName)) return false;
    return normalizar(elemento.value) !== '';
  });
}

async function reiniciarFormulario(opciones = {}) {
  if (!opciones.forzar && formularioTieneDatos()) {
    const confirmado = await formularios.solicitarConfirmacion({
      titulo: 'Iniciar nueva entrada F-15',
      mensaje: '¿Desea limpiar la captura actual?',
      detalle: 'Esta acción no elimina ni modifica entradas confirmadas; sólo prepara el formulario para otra operación.',
      textoConfirmar: 'Limpiar formulario',
      textoCancelar: 'Conservar captura',
      tipo: 'advertencia',
    });
    if (!confirmado) return false;
  }

  dom.formEntrada?.reset();
  estado.seleccion = {
    insumo: null,
    procedencia: null,
    lote: null,
    codigoBarras: null,
    entrada: null,
  };
  estado.lotes = [];
  estado.operacion = {
    enviando: false,
    confirmada: false,
    claveIdempotencia: '',
    pendiente: false,
    ultimaConfirmacion: null,
  };
  estado.listas.insumo?.limpiar();
  estado.listas.procedencia?.limpiar();

  limpiarValidacionesEntrada();
  limpiarCodigoBarras('—');
  renderizarEtiqueta({ entrada: {}, insumo: {}, codigoBarras: {} });
  renderizarLotes();
  establecerTexto(IDS.resumenEstado, 'Sin confirmar');
  [
    IDS.detalleDocumentoNumero, IDS.detalleDocumentoFecha, IDS.detalleDocumentoFactura,
    IDS.detalleDocumentoRequisicion, IDS.detalleDocumentoFechaRegistro,
    IDS.detalleDocumentoUsuario, IDS.detalleDocumentoEstado,
  ].forEach((id) => establecerTexto(id, '—'));
  if (dom.btnGuardar) base.establecerTexto(dom.btnGuardar, 'Guardar entrada');
  actualizarResumenFormulario();
  establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.LIMPIO);
  aplicarPermisosUI();
  await recargarCatalogoInsumos();
  return true;
}

function vincularEventos() {
  dom.formEntrada?.addEventListener('submit', (evento) => confirmarEntrada(evento));
  dom.formEntrada?.addEventListener('input', () => actualizarResumenFormulario());
  dom.formEntrada?.addEventListener('change', () => actualizarResumenFormulario());

  dom.btnCancelar?.addEventListener('click', () => reiniciarFormulario());
  dom.btnNuevaEntrada?.addEventListener('click', () => reiniciarFormulario());
  dom.btnAgregarInsumo?.addEventListener('click', () => abrirCreacionInsumo());
  dom.btnImprimir?.addEventListener('click', () => imprimirEtiqueta());
  dom.btnSalidas?.addEventListener('click', () => consultarSalidasF15_6C());

  dom.btnActualizarLotes?.addEventListener('click', () => consultarLotes());
  dom.btnActualizarHistorial?.addEventListener('click', () => {
    consultarHistorial({ pagina: 1, omitirFiltros: true });
    consultarResumen({ silencioso: true });
  });

  dom.formFiltros?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    consultarHistorial({ pagina: 1 });
  });
  dom.btnLimpiar?.addEventListener('click', (evento) => {
    evento.preventDefault();
    dom.formFiltros?.reset();
    consultarHistorial({ pagina: 1, omitirFiltros: true });
    consultarResumen({ silencioso: true });
  });

  dom.tablaHistorial?.querySelector('tbody')?.addEventListener('click', (evento) => {
    const boton = evento.target instanceof Element
      ? evento.target.closest('button[data-app-accion-tabla="ver-detalle"]')
      : null;
    if (!boton) return;
    const fila = boton.closest('tr');
    if (!fila) return;
    const id = boton.dataset.appIdEntrada || fila.dataset.appIdEntrada || '';
    const entrada = estado.entradas.find((item) => texto(valorDe(item, [
      'idEntrada', 'id', 'numeroEntrada',
    ], '')) === id) || { idEntrada: id };
    consultarDetalleEntrada(entrada);
  });

  dom.modalCerrar?.addEventListener('click', cerrarModalDetalle);
  dom.modalAceptar?.addEventListener('click', cerrarModalDetalle);
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && dom.modal && !dom.modal.hidden) cerrarModalDetalle();
  });

  window.addEventListener('focus', () => {
    if (!estado.creacionInsumoSolicitada || !estado.accesoAutorizado) return;
    estado.creacionInsumoSolicitada = false;
    recargarCatalogoInsumos();
  });
}

/* -------------------------------------------------------------------------- */
/* Mensajes de error                                                          */
/* -------------------------------------------------------------------------- */

function mensajeDeError(error) {
  const codigo = normalizarClave(error?.codigo || error?.respuesta?.codigo || error?.code);
  const mensaje = normalizar(error?.message || error?.respuesta?.mensaje || error?.respuesta?.message || error);
  const claveError = normalizar(error?.clave).toLowerCase();
  const claveValida = CONTRATO_CONEXION[claveError] ? claveError : 'guardarEntrada';

  if (codigo === 'CONEXION_NO_DISPONIBLE' || codigo === 'METODO_NO_DISPONIBLE') {
    return mensajeConexion(claveValida);
  }

  const mapa = {
    SESION_EXPIRADA: 'La sesión expiró o no es válida. Inicie sesión nuevamente.',
    SESION_INVALIDA: 'La sesión expiró o no es válida. Inicie sesión nuevamente.',
    ACCESO_DENEGADO: 'Acceso denegado: el usuario no cuenta con permisos para esta operación de Almacén.',
    NO_AUTORIZADO: 'El backend no autoriza esta operación para el usuario actual.',
    INSUMO_NO_EXISTENTE: 'El insumo indicado no existe o no está registrado en Almacén.',
    LOTE_DUPLICADO: 'El lote ya está registrado. El backend impidió un duplicado; no se creó otra entrada.',
    DATOS_LOTE_INCOMPATIBLES: 'Los datos del lote no corresponden al insumo seleccionado.',
    FECHA_INVALIDA: 'Una de las fechas indicadas no es válida.',
    CANTIDAD_INVALIDA: 'La cantidad recibida debe ser numérica, positiva y compatible con el insumo y el lote.',
    PROCEDENCIA_NO_REGISTRADA: 'La procedencia indicada no está registrada en el catálogo autorizado.',
    ERROR_CONEXION: 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.',
    ERROR_SERVIDOR: 'Error del servidor. La operación no fue completada.',
    FALLO_CODIGO_BARRAS: 'El backend no pudo generar el código de barras del lote. No se creó un código alternativo.',
    CODIGO_BARRAS_NO_EXISTENTE: 'No existe un código de barras registrado para el lote consultado.',
    CODIGO_BARRAS_INCONSISTENTE: 'El identificador devuelto no coincide con el registrado. La impresión se detuvo.',
    ERROR_IMPRESION: 'No se pudo completar la impresión de la etiqueta existente.',
    OPERACION_NO_CONFIRMADA: 'El backend no confirmó la entrada. No se mostrará como registrada.',
    OPERACION_RECHAZADA: 'El backend rechazó la operación solicitada.',
    IDEMPOTENCIA_REQUERIDA: 'La operación requiere verificación de idempotencia antes de reintentarse.',
    DUPLICAR_DONACION: 'El backend impidió duplicar la donación vinculada a la entrada.',
    PERIODO_INVALIDO: 'El período consultado no es válido.',
    INFORMACION_INCOMPLETA: 'La información devuelta por el backend está incompleta. No se muestran datos estimados.',
  };
  if (codigo && mapa[codigo]) return mapa[codigo];

  if (/sesion|sesión|expirad/i.test(mensaje)) return 'La sesión expiró o no es válida. Inicie sesión nuevamente.';
  if (/permiso|autoriz|acceso|denegad/i.test(mensaje)) return 'Acceso denegado: el usuario no cuenta con permisos para esta operación de Almacén.';
  if (/insumo/i.test(mensaje) && /existen|no encontr/i.test(mensaje)) return 'El insumo indicado no existe o no está registrado en Almacén.';
  if (/lote/i.test(mensaje) && /duplicad|existe/i.test(mensaje)) return 'El lote ya está registrado. El backend impidió un duplicado; no se creó otra entrada.';
  if (/donacion|donación/i.test(mensaje) && /duplicad/i.test(mensaje)) return 'El backend impidió duplicar la donación vinculada a la entrada.';
  if (/codigo de barras|código de barras/i.test(mensaje)) return 'El backend no pudo completar la operación con el código de barras registrado. No se generó uno alternativo.';
  if (/impresion|impresión|etiqueta/i.test(mensaje)) return 'No se pudo completar la impresión de la etiqueta existente.';
  if (/conex|red|network|fetch/i.test(mensaje)) return 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.';
  if (/servidor|500|intern/i.test(mensaje)) return 'Error del servidor. La operación no fue completada.';
  return mensaje || 'No se pudo completar la operación solicitada.';
}

/* -------------------------------------------------------------------------- */
/* Inicialización y API mínima de integración                                 */
/* -------------------------------------------------------------------------- */

async function inicializar() {
  cacheDom();
  if (!dom.formEntrada) return;

  vincularEventos();
  renderizarLotes();
  renderizarHistorial();
  renderizarPaginacion();
  renderizarResumen();
  renderizarEtiqueta({ entrada: {}, insumo: {}, codigoBarras: {} });
  actualizarResumenFormulario();
  bloquearInterfaz(true);

  const conexionOk = await cargarConexion();
  if (!conexionOk) {
    mostrarAdvertencia(`No se encontró la conexión centralizada de Almacén (${MODULO_CONEXION}). Configure las conexiones para consultar datos reales.`);
  }

  const accesoOk = await verificarAcceso();
  if (!accesoOk) return;

  bloquearInterfaz(false);
  await cargarCatalogos();
  inicializarListas();

  await Promise.allSettled([
    consultarResumen(),
    consultarHistorial({ pagina: 1, omitirFiltros: true }),
  ]);
  aplicarPermisosUI();
  actualizarResumenFormulario();
}

if (typeof base.alCargarDOM === 'function') {
  base.alCargarDOM(() => { inicializar(); });
} else if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { inicializar(); });
} else {
  inicializar();
}

/** Exposición mínima para integración; sin registros simulados ni caché oficial. */
window.appEntradasF15Almacen = Object.freeze({
  confirmarEntrada: (evento) => confirmarEntrada(evento),
  consultarInsumos: (termino = '') => estado.listas.insumo?.ejecutarBusqueda(texto(termino)),
  consultarLotes: (opciones = {}) => consultarLotes(opciones),
  consultarHistorial: (opciones = {}) => consultarHistorial(opciones),
  consultarResumen: (opciones = {}) => consultarResumen(opciones),
  consultarDetalle: (entrada) => consultarDetalleEntrada(entrada),
  consultarCodigoBarras: (lote) => consultarCodigoBarras(lote),
  imprimirEtiqueta: () => imprimirEtiqueta(),
  abrirCreacionInsumo: () => abrirCreacionInsumo(),
  recargarCatalogoInsumos: () => recargarCatalogoInsumos(),
  consultarSalidasF15_6C: () => consultarSalidasF15_6C(),
  modificarReferenciasDocumentales: (cambios = {}) => modificarReferenciasDocumentales(cambios),
  registrarCorreccion: (datos = {}) => registrarCorreccion(datos),
  reiniciarFormulario: (opciones = {}) => reiniciarFormulario(opciones),
  obtenerEstado: () => ({
    accesoAutorizado: estado.accesoAutorizado,
    rol: estado.rol,
    departamento: estado.departamento,
    permisos: { ...estado.permisos },
    seleccion: {
      insumo: estado.seleccion.insumo ? { ...estado.seleccion.insumo } : null,
      procedencia: estado.seleccion.procedencia ? { ...estado.seleccion.procedencia } : null,
      lote: estado.seleccion.lote ? { ...estado.seleccion.lote } : null,
    },
    operacion: { ...estado.operacion },
    paginacion: { ...estado.paginacion },
    ultimoError: estado.ultimoError
      ? { codigo: estado.ultimoError.codigo || null, mensaje: mensajeDeError(estado.ultimoError) }
      : null,
  }),
});




