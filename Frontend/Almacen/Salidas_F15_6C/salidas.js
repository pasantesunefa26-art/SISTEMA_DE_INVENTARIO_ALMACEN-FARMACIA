/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Almacen/Salidas_F15_6C/salidas.js
 * ----------------------------------------------------------------------------
 * Lógica funcional del módulo Salidas F-15-6C de Almacén.
 *
 * RESPONSABILIDADES
 * - Comprobar sesión, departamento Almacén, rol y permisos antes de habilitar
 *   la pantalla. SuperAdmin sólo opera con contexto de Almacén confirmado por
 *   el backend. Los usuarios de Farmacia se rechazan. La autorización
 *   definitiva la realiza siempre Java/Spring Boot.
 * - Consultar insumos, lotes dependientes, departamentos, servicios
 *   hospitalarios, áreas de distribución, estados, resumen, historial,
 *   distribución y detalle exclusivamente mediante la conexión centralizada
 *   de Almacén. No se crean catálogos estáticos ni se conecta a MySQL desde
 *   este archivo.
 * - Permitir la selección MANUAL del lote de origen. El navegador no aplica
 *   FEFO, no ordena lotes para imponer una elección y no selecciona
 *   automáticamente el lote más antiguo ni el de menor existencia.
 * - Preparar lectores comerciales de códigos de barras como entrada de teclado
 *   (típicamente con Enter) y como evento adaptable del dispositivo. Leer un
 *   código sólo identifica datos; el trabajador debe revisarlos y confirmar la
 *   selección. La lectura NUNCA genera una salida ni un código oficial.
 * - Capturar cantidades, existencia disponible y existencia resultante
 *   informativa. El descuento definitivo, la transacción, la bitácora, el
 *   usuario responsable y la fecha/hora reales son responsabilidad del
 *   backend.
 * - Registrar fechas efectivas retroactivas sin sustituirlas por la fecha
 *   actual. La fecha y hora reales de registro se generan en el servidor.
 * - Gestionar documento F-15-6C, factura y requisición interna. Los cambios
 *   documentales posteriores usan el servicio autorizado del backend y no
 *   modifican existencias.
 *
 * CONTRATO DE INTEGRACIÓN
 *   Único origen de datos:
 *     ../../../conexiones/frontend/almacen.conexion.js
 *
 *   Se resuelve el primer método disponible de cada operación (nombres
 *   candidatos; el backend puede publicar cualquiera de ellos). Si una
 *   operación no existe todavía, se informa la dependencia con un mensaje
 *   claro y NO se simulan insumos, lotes, departamentos, servicios, áreas,
 *   códigos, documentos, salidas ni saldos. No se inventan rutas de servicio,
 *   no se duplican solicitudes y no se conecta a MySQL directamente.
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
const RUTA_MODULO = '/Frontend/Almacen/Salidas_F15_6C/salidas.js';
const TAMANO_PAGINA = 20;

/** Estados definidos por el backend; el cliente no inventa otros. */
const ESTADOS_BACKEND = Object.freeze({
  DISPONIBLE: 'Disponible',
  STOCK_INSUFICIENTE: 'Stock insuficiente',
  CONFIRMADO: 'Confirmado',
  PENDIENTE: 'Pendiente',
  ANULADO: 'Anulado',
  FALLIDO: 'Fallido',
});
const ESTADOS_LOTE = Object.freeze([ESTADOS_BACKEND.DISPONIBLE, ESTADOS_BACKEND.STOCK_INSUFICIENTE]);
const ESTADOS_SALIDA = Object.freeze([
  ESTADOS_BACKEND.CONFIRMADO,
  ESTADOS_BACKEND.PENDIENTE,
  ESTADOS_BACKEND.ANULADO,
  ESTADOS_BACKEND.FALLIDO,
]);

/** Códigos explícitos de operación; no son rutas ni puntos de servicio. */
const OPERACIONES = Object.freeze({
  PERMISOS: 'CONSULTAR_PERMISOS_SALIDAS_F15_6C',
  CATALOGOS: 'CONSULTAR_CATALOGOS_SALIDAS_F15_6C',
  BUSCAR_INSUMOS: 'BUSCAR_INSUMOS_ALMACEN',
  CREAR_INSUMO: 'ABRIR_PROCESO_CREACION_INSUMO_CATALOGOS',
  DEPARTAMENTOS: 'CONSULTAR_DEPARTAMENTOS_DESTINO_SALIDAS',
  SERVICIOS: 'CONSULTAR_SERVICIOS_HOSPITALARIOS_DESTINO',
  AREAS: 'CONSULTAR_AREAS_DISTRIBUCION_ALMACEN',
  ESTADOS: 'CONSULTAR_ESTADOS_SALIDA_F15_6C',
  LOTES: 'CONSULTAR_LOTES_INSUMO_PARA_SALIDA',
  RESUMEN: 'CONSULTAR_RESUMEN_SALIDAS_F15_6C',
  GUARDAR_SALIDA: 'CONFIRMAR_SALIDA_F15_6C',
  ESTADO_OPERACION: 'CONSULTAR_ESTADO_OPERACION_SALIDA_F15_6C',
  CODIGO_BARRAS: 'CONSULTAR_LOTE_POR_CODIGO_BARRAS',
  FLUJO_PACIENTE: 'ABRIR_FLUJO_SALIDA_PACIENTE_AUTORIZADO',
  HISTORIAL: 'CONSULTAR_HISTORIAL_SALIDAS_F15_6C',
  DETALLE_SALIDA: 'CONSULTAR_DETALLE_SALIDA_F15_6C',
  DISTRIBUCION: 'CONSULTAR_DISTRIBUCION_SERVICIOS_DESDE_SALIDAS',
  MODIFICAR_DOCUMENTO: 'MODIFICAR_REFERENCIA_DOCUMENTAL_SALIDA_F15_6C',
  CORRECCION: 'REGISTRAR_MOVIMIENTO_CORRECTIVO_SALIDA_F15_6C',
});

/** Nombres candidatos de la conexión centralizada de Almacén. */
const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosSalidasF15_6C',
    'verificarPermisosSalidas',
    'obtenerPermisosAlmacen',
    'consultarPermisosAlmacen',
  ],
  catalogos: [
    'consultarCatalogosSalidasF15_6C',
    'consultarCatalogosAlmacen',
    'obtenerCatalogosSalidas',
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
  departamentos: [
    'consultarDepartamentosSalidas',
    'consultarDepartamentosAlmacen',
    'listarDepartamentosHospital',
  ],
  servicios: [
    'consultarServiciosHospitalarios',
    'consultarServiciosPorDepartamento',
    'listarServiciosAlmacen',
  ],
  areas: [
    'consultarAreasDistribucion',
    'consultarAreasAlmacen',
    'listarAreasDistribucion',
  ],
  estados: [
    'consultarEstadosSalida',
    'consultarEstadosInventario',
    'obtenerEstadosSalida',
  ],
  lotes: [
    'consultarLotesInsumoParaSalida',
    'consultarLotesInsumo',
    'consultarLotesDisponibles',
    'listarLotesInsumo',
  ],
  resumen: [
    'consultarResumenSalidasF15_6C',
    'consultarIndicadoresSalidas',
    'obtenerResumenSalidas',
  ],
  guardarSalida: [
    'registrarSalidaF15_6C',
    'confirmarSalidaF15_6C',
    'guardarSalidaF15_6C',
  ],
  estadoOperacion: [
    'consultarEstadoOperacionSalidaF15_6C',
    'consultarResultadoOperacion',
    'verificarSalidaPorIdempotencia',
  ],
  codigoBarras: [
    'consultarLotePorCodigoBarras',
    'buscarLotePorCodigoBarras',
    'consultarCodigoBarrasLote',
  ],
  flujoPaciente: [
    'abrirFlujoSalidaPacienteAutorizado',
    'consultarFlujoSalidaPaciente',
  ],
  historial: [
    'consultarHistorialSalidasF15_6C',
    'consultarSalidasF15_6C',
    'listarSalidasF15_6C',
  ],
  detalleSalida: [
    'consultarDetalleSalidaF15_6C',
    'obtenerDetalleSalida',
    'consultarSalidaPorId',
  ],
  distribucion: [
    'consultarDistribucionServiciosSalidas',
    'consultarDistribucionServicios',
    'consultarMovimientosInventario',
  ],
  modificarDocumento: [
    'modificarReferenciaDocumentalSalida',
    'actualizarDocumentoSalidaF15_6C',
  ],
  correccion: [
    'registrarMovimientoCorrectivoSalida',
    'solicitarCorreccionSalidaF15_6C',
    'anularSalidaF15_6C',
  ],
});

/** Contrato del documento html; todos los identificadores existen en él. */
const IDS = Object.freeze({
  mensaje: 'mensaje-salida',

  btnNuevaSalida: 'btn-nueva-salida',
  btnConfirmarSalida: 'btn-confirmar-salida',
  btnCancelarSalida: 'btn-cancelar-salida',
  btnAgregarInsumo: 'btn-agregar-insumo-salida',
  btnEscanearLote: 'btn-escanear-lote',
  btnConfirmarCodigo: 'btn-confirmar-seleccion-codigo',
  btnActualizarLotes: 'btn-actualizar-lotes-salida',
  btnBuscar: 'btn-buscar-salidas',
  btnLimpiarFiltros: 'btn-limpiar-filtros-salidas',
  btnActualizarHistorial: 'btn-actualizar-historial-salidas',
  seccionSalidaPaciente: 'seccion-salida-paciente',
  seccionDistribucion: 'seccion-distribucion-servicios-salidas',
  paginacion: 'paginacion-salidas',
  formSalida: 'form-salida-f15-6c',
  formFiltros: 'form-filtros-salidas',

  resumenActualizado: 'resumen-salidas-actualizado',
  resumenTotal: 'resumen-total-salidas',
  resumenPeriodo: 'resumen-salidas-periodo',
  resumenInsumos: 'resumen-insumos-despachados',
  resumenLotes: 'resumen-lotes-utilizados',
  resumenCantidad: 'resumen-cantidad-despachada',
  resumenConfirmadas: 'resumen-salidas-confirmadas',
  resumenPendientes: 'resumen-salidas-pendientes',

  tipoSalida: 'campo-tipo-salida',
  errorTipoSalida: 'error-tipo-salida',
  listaInsumo: 'campo-insumo-salida',
  errorInsumo: 'error-insumo-salida',
  detalleCodigoInsumo: 'detalle-codigo-insumo-salida',
  detalleUnidadInsumo: 'detalle-unidad-insumo-salida',
  listaDepartamento: 'campo-departamento-destino',
  errorDepartamento: 'error-departamento-destino',
  listaServicio: 'campo-servicio-destino',
  errorServicio: 'error-servicio-destino',

  listaLote: 'campo-lote-salida',
  errorLote: 'error-lote-salida',
  detalleFechaEntradaLote: 'detalle-fecha-entrada-lote-salida',
  detalleVencimientoLote: 'detalle-vencimiento-lote-salida',
  detalleCodigoBarrasLote: 'detalle-codigo-barras-lote-salida',
  detalleEstadoLote: 'detalle-estado-lote-salida',
  codigoBarrasLeido: 'campo-codigo-barras-salida',
  errorCodigoBarras: 'error-codigo-barras-salida',
  cantidad: 'campo-cantidad-salida',
  errorCantidad: 'error-cantidad-salida',
  existenciaDisponible: 'existencia-disponible-salida',
  detalleUnidadLote: 'detalle-unidad-lote-salida',

  fechaSalida: 'campo-fecha-salida',
  errorFechaSalida: 'error-fecha-salida',

  grupoTipoSalida: 'grupo-tipo-salida',
  grupoInsumo: 'grupo-insumo-salida',
  grupoDepartamento: 'grupo-departamento-destino',
  grupoServicio: 'grupo-servicio-destino',
  grupoLote: 'grupo-lote-salida',
  grupoCodigoBarras: 'grupo-codigo-barras-salida',
  grupoCantidad: 'grupo-cantidad-salida',
  grupoFechaSalida: 'grupo-fecha-salida',

  documentoSalida: 'campo-documento-salida',
  facturaSalida: 'campo-factura-salida',
  requisicionSalida: 'campo-requisicion-salida',
  observacionesSalida: 'campo-observaciones-salida',

  tablaLotes: 'tabla-lotes-salida-f15',
  tablaHistorial: 'tabla-salidas-f15-6c',
  tablaDistribucion: 'tabla-distribucion-servicios-salidas',

  busqueda: 'busqueda-salidas',
  filtroInsumo: 'filtro-insumo-salida',
  filtroCodigo: 'filtro-codigo-salida',
  filtroLote: 'filtro-lote-salida',
  filtroDepartamento: 'filtro-departamento-salida',
  filtroServicio: 'filtro-servicio-salida',
  filtroFechaInicial: 'filtro-fecha-inicial-salida',
  filtroFechaFinal: 'filtro-fecha-final-salida',
  filtroUsuario: 'filtro-usuario-salida',
  filtroFactura: 'filtro-factura-salida',
  filtroReferencia: 'filtro-referencia-salida',
  filtroEstado: 'filtro-estado-salida',

  resumenEstado: 'resumen-estado-salida',
  resumenInsumo: 'resumen-insumo-salida',
  resumenCodigo: 'resumen-codigo-salida',
  resumenLote: 'resumen-lote-salida',
  resumenCodigoBarras: 'resumen-codigo-barras-salida',
  resumenExistencia: 'resumen-existencia-salida',
  resumenCantidadSalida: 'resumen-cantidad-salida',
  resumenExistenciaResultante: 'existencia-resultante-salida',
  resumenServicio: 'resumen-servicio-salida',
  resumenDocumento: 'resumen-documento-salida',
  resumenFactura: 'resumen-factura-salida',
  resumenFecha: 'resumen-fecha-salida',
  resumenTipo: 'resumen-tipo-salida',

  detalleId: 'detalle-id-salida',
  detalleDocumento: 'detalle-documento-salida',
  detalleFechaRegistro: 'detalle-fecha-registro-salida',
  detalleUsuario: 'detalle-usuario-salida',
  detalleEstado: 'detalle-estado-salida',

  modal: 'modal-detalle-salida',
  modalCerrar: 'modal-detalle-salida-cerrar',
  modalAceptar: 'modal-detalle-salida-aceptar',
  modalEstado: 'modal-detalle-salida-estado-carga',
  modalId: 'modal-detalle-salida-id',
  modalDocumento: 'modal-detalle-salida-documento',
  modalTipo: 'modal-detalle-salida-tipo',
  modalInsumo: 'modal-detalle-salida-insumo',
  modalCodigo: 'modal-detalle-salida-codigo',
  modalLote: 'modal-detalle-salida-lote',
  modalCodigoBarras: 'modal-detalle-salida-codigo-barras',
  modalVencimiento: 'modal-detalle-salida-vencimiento',
  modalExistenciaAnterior: 'modal-detalle-salida-existencia-anterior',
  modalCantidad: 'modal-detalle-salida-cantidad',
  modalExistenciaResultante: 'modal-detalle-salida-existencia-resultante',
  modalServicio: 'modal-detalle-salida-servicio',
  modalFactura: 'modal-detalle-salida-factura',
  modalRequisicion: 'modal-detalle-salida-requisicion',
  modalFechaEfectiva: 'modal-detalle-salida-fecha-efectiva',
  modalFechaRegistro: 'modal-detalle-salida-fecha-registro',
  modalUsuario: 'modal-detalle-salida-usuario',
  modalObservaciones: 'modal-detalle-salida-observaciones',
  modalEstadoSalida: 'modal-detalle-salida-estado',
});

const COLUMNAS_LOTES = Object.freeze([
  { clave: 'numeroLote', titulo: 'Número de lote', alternas: ['lote', 'numero'] },
  { clave: 'fechaEntrada', titulo: 'Fecha de entrada', alternas: ['fechaIngreso', 'fechaEfectiva'] },
  { clave: 'fechaVencimiento', titulo: 'Vencimiento', alternas: ['vencimiento'] },
  { clave: 'cantidadDisponible', titulo: 'Existencia disponible', alternas: ['existenciaDisponible', 'existencia', 'stock'], numero: true },
  { clave: 'codigoBarras', titulo: 'Código de barras', alternas: ['identificadorCodigo', 'identificador'] },
  { clave: 'estado', titulo: 'Estado', alternas: ['estadoLote'], estado: true },
  { clave: 'acciones', titulo: 'Selección', acciones: true },
]);

const COLUMNAS_HISTORIAL = Object.freeze([
  { clave: 'idSalida', titulo: 'Identificador', alternas: ['id', 'numeroSalida', 'idMovimiento'] },
  { clave: 'numeroDocumento', titulo: 'Documento F-15-6C', alternas: ['documento', 'documentoSalida'] },
  { clave: 'nombreInsumo', titulo: 'Insumo', alternas: ['insumo', 'descripcion'] },
  { clave: 'numeroLote', titulo: 'Lote', alternas: ['lote'] },
  { clave: 'cantidad', titulo: 'Cantidad', alternas: ['cantidadSalida', 'cantidadDespachada'], numero: true },
  { clave: 'destinatario', titulo: 'Departamento o servicio', alternas: ['servicio', 'nombreServicio', 'departamento'] },
  { clave: 'numeroFactura', titulo: 'Factura', alternas: ['factura'] },
  { clave: 'codigoRequisicion', titulo: 'Referencia de requisición', alternas: ['requisicion', 'requisicionInterna'] },
  { clave: 'fechaEfectiva', titulo: 'Fecha efectiva', alternas: ['fechaSalida'] },
  { clave: 'fechaRegistro', titulo: 'Fecha y hora de registro', alternas: ['fechaHoraRegistro', 'registradoEn'] },
  { clave: 'usuario', titulo: 'Usuario responsable', alternas: ['nombreUsuario', 'responsable'], personal: true },
  { clave: 'estado', titulo: 'Estado', alternas: ['estadoSalida'], estado: true },
  { clave: 'acciones', titulo: 'Acciones', acciones: true },
]);

const COLUMNAS_DISTRIBUCION = Object.freeze([
  { clave: 'servicio', titulo: 'Servicio', alternas: ['nombreServicio', 'destinatario'] },
  { clave: 'insumo', titulo: 'Insumo', alternas: ['nombreInsumo', 'descripcion'] },
  { clave: 'cantidad', titulo: 'Cantidad entregada', alternas: ['cantidadEntregada', 'cantidad'], numero: true },
  { clave: 'fecha', titulo: 'Fecha', alternas: ['fechaEfectiva', 'fechaSalida'] },
  { clave: 'idMovimientoOrigen', titulo: 'Movimiento de origen', alternas: ['idSalida', 'id', 'movimientoOrigen'] },
]);

/** Referencias documentales que el backend puede modificar sin tocar stock. */
const REFERENCIAS_EDITABLES = Object.freeze([
  'documentoSalida',
  'facturaSalida',
  'requisicionSalida',
]);

/** Configuración adaptable para lectores que envían el código como teclado. */
const LECTOR_CODIGOS = Object.freeze({
  tiempoEntreCaracteresMs: 80,
  longitudMinima: 4,
  teclaTerminadora: 'Enter',
});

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
    puedeRegistrarSalida: false,
    puedeCrearInsumo: false,
    puedeEditarDocumentos: false,
    puedeCorregir: false,
    puedeVerUsuarios: true,
    contextoAlmacen: false,
    requiereDestinatario: true,
    flujoPacienteAutorizado: false,
  },
  catalogos: {
    departamentos: [],
    servicios: [],
    areas: [],
    estados: [],
    dependenciaServicios: true,
    permiteFechasRetroactivas: true,
    periodosEspecialesRequierenAutorizacion: true,
  },
  listas: { insumo: null, departamento: null, servicio: null, lote: null, area: null },
  seleccion: {
    insumo: null,
    departamento: null,
    servicio: null,
    lote: null,
    candidatoCodigo: null,
    destinatarioPaciente: null,
    salida: null,
  },
  lotes: [],
  salidas: [],
  distribucion: [],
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
    ultimoResultadoInventario: null,
  },
  referenciasAnteriores: {},
  escaneo: {
    memoria: '',
    ultimaTecla: 0,
    gestionando: false,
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
    'content', 'lista', 'rows', 'salidas', 'lotes', 'insumos',
    'departamentos', 'servicios', 'areas', 'estados', 'distribucion',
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
    const elemento = base.obtenerElementoPorId(id);
    dom[clave] = elemento;
    if (clave !== id) dom[id] = elemento;
  });
}

function establecerEstadoFormulario(estadoFormulario) {
  if (!dom.formSalida) return;
  dom.formSalida.dataset.appEstado = estadoFormulario;
}

function estadoPermitido(valor, permitidos) {
  const normalizado = normalizar(valor);
  return permitidos.some((item) => item === normalizado) ? normalizado : '—';
}

function registroHabilitado(item) {
  if (!esObjeto(item)) return false;
  if (item.activo === false || item.habilitado === false || item.vigente === false) return false;
  const estadoRegistro = normalizarClave(valorDe(item, ['estado', 'situacion'], ''));
  return !['INACTIVO', 'INACTIVA', 'BAJA', 'DESHABILITADO', 'DESHABILITADA', 'ELIMINADO', 'ELIMINADA'].includes(estadoRegistro);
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
    console.warn('[salidas-f15-6c] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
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
    subsistema: 'SALIDAS_F15_6C',
    formato: 'F-15-6C',
    operacion: OPERACIONES.BUSCAR_INSUMOS,
    usuario: idUsuario === null ? null : { id: idUsuario },
    usuarioId: idUsuario,
    rol: estado.rol,
    departamento: estado.departamento,
    superadmin: esSuperAdmin(),
    contextoAlmacen: esAlmacen() || estado.permisos.contextoAlmacen === true,
    ruta: RUTA_MODULO,
    autorizacionDefinitivaEnBackend: true,
    validacionDefinitivaEnBackend: true,
    permitirFechasHistoricas: true,
    permitirFechaRetroactiva: estado.catalogos.permiteFechasRetroactivas !== false,
    limitarFechasALaActual: false,
    noSustituirFechaEfectiva: true,
    conservarFechaEfectivaOriginal: true,
    fechaRegistroGeneradaPorServidor: true,
    noEnviarFechaRegistro: true,
    registrarUsuarioResponsableEnBackend: true,
    registrarBitacoraEnBackend: true,
    respetarPeriodosCerrados: true,
    autorizacionEspecialPeriodoEnBackend: true,
    seleccionLoteManual: true,
    aplicarFEFO: false,
    seleccionAutomaticaLotes: false,
    ordenarLotesParaSugerir: false,
    descontarSoloLoteSeleccionado: true,
    permitirMultiLoteSinSeleccionExplicita: false,
    descuentoTransaccionalEnBackend: true,
    actualizarInventarioEnBackend: true,
    modificarInventarioEnCliente: false,
    noReconstruirSaldosEnCliente: true,
    duplicarMovimiento: false,
    registrarSegundaSalida: false,
    duplicarDonacion: false,
    crearEntradaDesdeSalidas: false,
    generarCodigoBarrasEnCliente: false,
    aceptarCodigoSoloDelBackend: true,
    lecturaCodigoNoRegistraSalida: true,
    noEditarSalidasConfirmadas: true,
    noEliminarSalidasConfirmadas: true,
    correccionesVinculadasAlOriginal: true,
    distribucionSoloConsulta: true,
    excluirSalidasAPacienteDeDistribucion: true,
    exclusiones: ['FARMACIA'],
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

  [dom.formSalida, dom.formFiltros].forEach((formulario) => {
    if (!formulario) return;
    Array.from(formulario.elements || []).forEach((elemento) => {
      elemento.disabled = estado.interfazBloqueada;
      if (estado.interfazBloqueada) elemento.setAttribute('aria-disabled', 'true');
      else elemento.removeAttribute('aria-disabled');
    });
  });

  [
    dom.btnNuevaSalida, dom.btnConfirmarSalida, dom.btnCancelarSalida,
    dom.btnAgregarInsumo, dom.btnEscanearLote, dom.btnConfirmarCodigo,
    dom.btnActualizarLotes, dom.btnBuscar, dom.btnLimpiarFiltros,
    dom.btnActualizarHistorial,
  ].forEach((elemento) => {
    if (!elemento) return;
    elemento.disabled = estado.interfazBloqueada;
    if (estado.interfazBloqueada) elemento.setAttribute('aria-disabled', 'true');
    else elemento.removeAttribute('aria-disabled');
  });

  Object.values(estado.listas).forEach((lista) => lista?.setDisabled?.(estado.interfazBloqueada));

  if (estado.interfazBloqueada) {
    establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.BLOQUEADO);
  }
}

function aplicarPermisosUI() {
  if (estado.interfazBloqueada) {
    bloquearInterfaz(true);
    return;
  }

  const confirmada = estado.operacion.confirmada === true;
  const enviando = estado.operacion.enviando === true;
  const puedeEditarReferencias = estado.permisos.puedeEditarDocumentos === true &&
    Boolean(resolverMetodo('modificarDocumento'));

  if (dom.formSalida) {
    Array.from(dom.formSalida.elements || []).forEach((elemento) => {
      const id = elemento.id || '';
      const esReferencia = REFERENCIAS_EDITABLES.includes(id);
      const deshabilitar = confirmada
        ? !(esReferencia && puedeEditarReferencias)
        : !estado.accesoAutorizado;
      elemento.disabled = deshabilitar;
      if (deshabilitar) elemento.setAttribute('aria-disabled', 'true');
      else elemento.removeAttribute('aria-disabled');
    });
  }

  if (dom.btnConfirmarSalida) {
    const deshabilitar = !estado.accesoAutorizado ||
      estado.permisos.puedeRegistrarSalida !== true ||
      enviando || confirmada;
    dom.btnConfirmarSalida.disabled = deshabilitar;
    if (deshabilitar) dom.btnConfirmarSalida.setAttribute('aria-disabled', 'true');
    else dom.btnConfirmarSalida.removeAttribute('aria-disabled');
  }

  if (dom.btnAgregarInsumo) {
    const mostrar = estado.permisos.puedeCrearInsumo === true &&
      Boolean(resolverMetodo('crearInsumo')) && !confirmada;
    dom.btnAgregarInsumo.hidden = !mostrar;
    dom.btnAgregarInsumo.setAttribute('aria-hidden', mostrar ? 'false' : 'true');
    dom.btnAgregarInsumo.disabled = !mostrar || enviando;
  }

  [
    dom.btnCancelarSalida, dom.btnEscanearLote, dom.btnConfirmarCodigo,
    dom.btnActualizarLotes,
  ].forEach((elemento) => {
    if (!elemento) return;
    const deshabilitar = !estado.accesoAutorizado || enviando || confirmada;
    elemento.disabled = deshabilitar;
    if (deshabilitar) elemento.setAttribute('aria-disabled', 'true');
    else elemento.removeAttribute('aria-disabled');
  });

  [
    dom.btnNuevaSalida, dom.btnBuscar, dom.btnLimpiarFiltros,
    dom.btnActualizarHistorial,
  ].forEach((elemento) => {
    if (!elemento) return;
    elemento.disabled = !estado.accesoAutorizado;
    if (!estado.accesoAutorizado) elemento.setAttribute('aria-disabled', 'true');
    else elemento.removeAttribute('aria-disabled');
  });

  ['insumo', 'departamento', 'servicio', 'lote', 'area'].forEach((clave) => {
    estado.listas[clave]?.setDisabled?.(!estado.accesoAutorizado || confirmada);
  });

  establecerEstadoFormulario(
    confirmada
      ? formularios.ESTADOS_FORMULARIO.EXITO
      : enviando
        ? formularios.ESTADOS_FORMULARIO.ENVIANDO
        : formularios.ESTADOS_FORMULARIO.LISTO
  );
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

    if (esFarmacia()) {
      throw Object.assign(
        new Error('El acceso desde Farmacia no está autorizado para salidas F-15-6C de Almacén.'),
        { codigo: 'ACCESO_DENEGADO' }
      );
    }
    if (!esAlmacen() && !esSuperAdmin()) {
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
    if (estado.permisos.puedeConsultar !== true) {
      throw Object.assign(
        new Error('El backend no autoriza la consulta de salidas F-15-6C.'),
        { codigo: 'ACCESO_DENEGADO' }
      );
    }

    estado.accesoAutorizado = true;
    return true;
  } catch (error) {
    estado.ultimoError = error;
    console.error('[salidas-f15-6c] Error de sesión/acceso:', error);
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
    'puedeConsultar', 'puedeConsultarSalidas', 'puedeVerSalidasF15_6C', 'puedeConsultarAlmacen',
  ]);
  asignar('puedeRegistrarSalida', [
    'puedeRegistrarSalida', 'puedeRegistrarSalidas', 'puedeCrearSalidaF15_6C',
  ]);
  asignar('puedeCrearInsumo', [
    'puedeCrearInsumo', 'puedeCrearInsumos', 'puedeGestionarCatalogos',
  ]);
  asignar('puedeEditarDocumentos', [
    'puedeEditarDocumentos', 'puedeModificarFactura', 'puedeCorregirReferencias',
  ]);
  asignar('puedeCorregir', [
    'puedeCorregir', 'puedeAnularSalidas', 'puedeRegistrarMovimientoCorrectivo',
  ]);
  asignar('puedeVerUsuarios', ['puedeVerUsuarios', 'puedeVerResponsables']);
  asignar('contextoAlmacen', [
    'contextoAlmacen', 'contextoAutorizadoAlmacen', 'accesoAlmacenAutorizado',
  ]);
  asignar('requiereDestinatario', [
    'requiereDestinatario', 'requiereServicioDestino', 'destinatarioObligatorio',
  ]);
  asignar('flujoPacienteAutorizado', [
    'flujoPacienteAutorizado', 'permiteSalidaPaciente', 'pacienteAutorizado',
  ]);

  if (valorDe(objeto, ['dependenciaServicios', 'serviciosDependenDeDepartamento'], undefined) !== undefined) {
    estado.catalogos.dependenciaServicios = Boolean(
      valorDe(objeto, ['dependenciaServicios', 'serviciosDependenDeDepartamento'])
    );
  }
  if (valorDe(objeto, ['permiteFechasRetroactivas'], undefined) !== undefined) {
    estado.catalogos.permiteFechasRetroactivas = Boolean(objeto.permiteFechasRetroactivas);
  }
  if (valorDe(objeto, ['periodosEspecialesRequierenAutorizacion'], undefined) !== undefined) {
    estado.catalogos.periodosEspecialesRequierenAutorizacion = Boolean(
      objeto.periodosEspecialesRequierenAutorizacion
    );
  }

  if (estado.permisos.puedeConsultar !== true) {
    throw Object.assign(
      new Error('El backend no autoriza la consulta de salidas F-15-6C.'),
      { codigo: 'ACCESO_DENEGADO' }
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Catálogos reales y listas buscables                                        */
/* -------------------------------------------------------------------------- */

function opcionesDeCatalogo(datos) {
  const vistos = new Set();
  const opciones = [];
  extraerLista(datos).forEach((item) => {
    if (!registroHabilitado(item)) return;
    const valor = valorDe(item, [
      'id', 'idDepartamento', 'idServicio', 'idEstado', 'codigo', 'clave', 'nombre', 'descripcion', 'valor',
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

function marcarEstado(elemento, valor, permitidos) {
  if (!elemento) return;
  const normalizado = normalizar(valor);
  if (permitidos.includes(normalizado)) {
    elemento.dataset.appEstado = normalizado;
    base.establecerTexto(elemento, normalizado);
  } else {
    delete elemento.dataset.appEstado;
    base.establecerTexto(elemento, '—');
  }
}

async function consultarListaBackend(clave, operacion, claves, contexto = {}) {
  if (!resolverMetodo(clave)) return [];
  const respuesta = await invocarConexion(clave, contextoBackend({
    operacion,
    soloHabilitados: true,
    ...contexto,
  }));
  return extraerLista(respuesta, claves).filter(registroHabilitado);
}

async function cargarCatalogos() {
  if (!estado.accesoAutorizado) return;

  let objeto = {};
  if (resolverMetodo('catalogos')) {
    objeto = extraerObjeto(await invocarConexion('catalogos', contextoBackend({
      operacion: OPERACIONES.CATALOGOS,
    })), ['catalogos', 'datos']) || {};
  } else {
    mostrarAdvertencia(`${mensajeConexion('catalogos')} Se consultarán por separado los catálogos implementados; no se mostrarán opciones estáticas.`);
  }

  estado.catalogos.departamentos = extraerLista(objeto, ['departamentos', 'departamentosDestino'])
    .filter(registroHabilitado);
  estado.catalogos.servicios = extraerLista(objeto, ['servicios', 'serviciosHospitalarios'])
    .filter(registroHabilitado);
  estado.catalogos.areas = extraerLista(objeto, ['areas', 'areasDistribucion'])
    .filter(registroHabilitado);
  estado.catalogos.estados = extraerLista(objeto, ['estados', 'estadosSalida'])
    .filter((item) => estadoPermitido(
      valorDe(item, ['estado', 'nombre', 'descripcion', 'valor'], ''),
      ESTADOS_SALIDA
    ) !== '—');

  if (!estado.catalogos.departamentos.length && resolverMetodo('departamentos')) {
    try {
      estado.catalogos.departamentos = await consultarListaBackend(
        'departamentos', OPERACIONES.DEPARTAMENTOS,
        ['departamentos'], { origen: 'SALIDA_F15_6C' }
      );
    } catch (error) {
      estado.ultimoError = error;
      mostrarError(mensajeDeError(error));
    }
  }

  if (!estado.catalogos.servicios.length && resolverMetodo('servicios')) {
    try {
      estado.catalogos.servicios = await consultarListaBackend(
        'servicios', OPERACIONES.SERVICIOS,
        ['servicios'], { incluirTodosLosDepartamentos: true }
      );
    } catch (error) {
      estado.ultimoError = error;
      mostrarError(mensajeDeError(error));
    }
  }

  if (!estado.catalogos.areas.length && resolverMetodo('areas')) {
    try {
      estado.catalogos.areas = await consultarListaBackend(
        'areas', OPERACIONES.AREAS,
        ['areas'], { uso: 'DISTRIBUCION_SERVICIOS' }
      );
    } catch (error) {
      estado.ultimoError = error;
      mostrarError(mensajeDeError(error));
    }
  }

  if (!estado.catalogos.estados.length && resolverMetodo('estados')) {
    try {
      const respuesta = await invocarConexion('estados', contextoBackend({
        operacion: OPERACIONES.ESTADOS,
        soloEstadosDefinidos: true,
      }));
      estado.catalogos.estados = extraerLista(respuesta, ['estados'])
        .filter((item) => estadoPermitido(
          valorDe(item, ['estado', 'nombre', 'descripcion', 'valor'], ''),
          ESTADOS_SALIDA
        ) !== '—');
    } catch (error) {
      estado.ultimoError = error;
      mostrarError(mensajeDeError(error));
    }
  }

  if (valorDe(objeto, ['dependenciaServicios', 'serviciosDependenDeDepartamento'], undefined) !== undefined) {
    estado.catalogos.dependenciaServicios = Boolean(
      valorDe(objeto, ['dependenciaServicios', 'serviciosDependenDeDepartamento'])
    );
  }
  if (valorDe(objeto, ['permiteFechasRetroactivas'], undefined) !== undefined) {
    estado.catalogos.permiteFechasRetroactivas = Boolean(objeto.permiteFechasRetroactivas);
  }
  if (valorDe(objeto, ['periodosEspecialesRequierenAutorizacion'], undefined) !== undefined) {
    estado.catalogos.periodosEspecialesRequierenAutorizacion = Boolean(
      objeto.periodosEspecialesRequierenAutorizacion
    );
  }

  poblarSelect(IDS.filtroDepartamento, estado.catalogos.departamentos, 'Todos los departamentos registrados');
  poblarSelect(IDS.filtroServicio, estado.catalogos.servicios, 'Todos los servicios registrados');
  poblarSelect(IDS.filtroEstado, estado.catalogos.estados, 'Todos los estados registrados');

  prepararListaAreaDistribucion();
  prepararFlujoPaciente();

  if (!estado.catalogos.departamentos.length || !estado.catalogos.servicios.length || !estado.catalogos.areas.length) {
    mostrarAdvertencia('El backend no devolvió todos los catálogos de destinatarios. No se muestran opciones estáticas.');
  }
}

function prepararListaAreaDistribucion() {
  if (dom.listaArea) return;
  const seccion = dom.seccionDistribucion;
  const cuerpo = seccion?.querySelector('.app-almacen-salidas-seccion-cuerpo');
  if (!cuerpo || typeof listasBuscables.crearListaGenerica !== 'function') return;

  const campo = crearElemento('div', { clases: 'app-campo' });
  campo.append(
    crearElemento('label', {
      texto: 'Área de distribución registrada',
      clases: 'app-campo__etiqueta',
      atributos: { for: 'campo-area-distribucion-salidas' },
    })
  );
  const contenedor = crearElemento('div', {
    clases: 'app-lista-buscable app-almacen-salidas-lista-buscable',
    atributos: {
      id: 'campo-area-distribucion-salidas',
      'aria-label': 'Área de distribución registrada en Almacén',
    },
    datos: { appListaTipo: 'area', appOrigen: 'backend', appSoloHabilitados: 'true' },
  });
  campo.append(contenedor);
  cuerpo.prepend(campo);
  dom.listaArea = contenedor;

  estado.listas.area = listasBuscables.crearListaGenerica({
    elemento: contenedor,
    tipo: 'areas',
    placeholder: 'Buscar área de distribución registrada…',
    mostrarBotonAgregar: false,
    getId: (item) => valorDe(item, [
      'id', 'idArea', 'codigo', 'clave', 'nombre', 'descripcion',
    ], null),
    getLabel: (item) => mostrarValor(valorDe(item, [
      'nombre', 'descripcion', 'area', 'label', 'codigo',
    ], '')),
    getCodigo: (item) => mostrarValor(valorDe(item, ['codigo', 'clave'], '')),
    getDetalle: (item) => mostrarValor(valorDe(item, ['descripcion', 'tipo'], '')),
    buscarProvider: async () => estado.catalogos.areas.filter(registroHabilitado),
    onError: (error) => mostrarError(mensajeDeError(error)),
  });
}

function prepararFlujoPaciente() {
  if (dom.btnFlujoPaciente || !dom.seccionSalidaPaciente) return;
  const boton = crearElemento('button', {
    texto: 'Seleccionar paciente en el flujo institucional',
    clases: 'app-btn app-btn--sm app-btn--secundario',
    atributos: { type: 'button' },
    eventos: { click: () => abrirFlujoPaciente() },
  });
  const estadoFlujo = crearElemento('p', {
    texto: '',
    clases: 'app-almacen-salidas-nota',
    atributos: { role: 'status', 'aria-live': 'polite' },
  });
  dom.seccionSalidaPaciente.append(boton, estadoFlujo);
  dom.btnFlujoPaciente = boton;
  dom.estadoFlujoPaciente = estadoFlujo;
}

function actualizarVisibilidadDestinatario() {
  const tipo = valorInput(IDS.tipoSalida);
  const esPaciente = tipo === 'PACIENTE';

  if (dom.seccionSalidaPaciente) {
    dom.seccionSalidaPaciente.hidden = !esPaciente;
    dom.seccionSalidaPaciente.setAttribute('aria-hidden', esPaciente ? 'false' : 'true');
  }
  if (dom.btnFlujoPaciente) {
    dom.btnFlujoPaciente.disabled = !esPaciente ||
      estado.permisos.flujoPacienteAutorizado !== true ||
      estado.interfazBloqueada || estado.operacion.confirmada;
  }
  if (dom.estadoFlujoPaciente) {
    const destinatario = estado.seleccion.destinatarioPaciente;
    base.establecerTexto(
      dom.estadoFlujoPaciente,
      destinatario
        ? 'Paciente identificado por el flujo institucional autorizado. No se muestran datos personales en esta pantalla.'
        : esPaciente
          ? 'Se requiere el flujo institucional autorizado antes de confirmar la salida a paciente.'
          : ''
    );
  }
  actualizarResumenFormulario();
}

async function abrirFlujoPaciente() {
  if (estado.permisos.flujoPacienteAutorizado !== true) {
    mostrarError('El procedimiento vigente no autoriza salidas a paciente desde este módulo.');
    return false;
  }
  if (!resolverMetodo('flujoPaciente')) {
    mostrarError(mensajeConexion('flujoPaciente'));
    return false;
  }

  try {
    const respuesta = await invocarConexion('flujoPaciente', contextoBackend({
      operacion: OPERACIONES.FLUJO_PACIENTE,
      abrirFlujoInstitucionalAutorizado: true,
      capturarDatosPersonalesEnEsteModulo: false,
      separarDeDistribucionPorServicio: true,
    }));
    const destinatario = extraerObjeto(respuesta, ['destinatario', 'paciente', 'seleccion']) || null;
    if (destinatario) vincularDestinatarioPaciente(destinatario);

    const ruta = valorDe(respuesta, ['ruta', 'url', 'rutaAutorizada', 'destino'], null);
    if (typeof ruta === 'string' && /^(\/|\.\/|\.\.\/)/.test(ruta.trim())) {
      window.location.assign(ruta.trim());
      return true;
    }

    mostrarExito('El flujo institucional autorizado está disponible. La salida a paciente no se mezcla con la distribución por servicio.');
    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return false;
  }
}

function vincularDestinatarioPaciente(destinatario) {
  if (!esObjeto(destinatario)) return false;
  estado.seleccion.destinatarioPaciente = destinatario;
  actualizarVisibilidadDestinatario();
  return true;
}

async function inicializarListas() {
  if (!estado.accesoAutorizado) return;

  if (dom.listaInsumo && typeof listasBuscables.crearListaInsumos === 'function') {
    estado.listas.insumo = listasBuscables.crearListaInsumos({
      elemento: dom.listaInsumo,
      tipo: 'insumos',
      placeholder: 'Buscar insumo registrado…',
      mostrarBotonAgregar: false,
      getId: (item) => valorDe(item, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
      getLabel: (item) => mostrarValor(valorDe(item, [
        'descripcion', 'nombre', 'nombreInsumo', 'label',
      ], '')),
      getCodigo: (item) => mostrarValor(valorDe(item, [
        'codigoInsumo', 'codigoProducto', 'codigo',
      ], '')),
      getDetalle: (item) => [
        mostrarValor(valorDe(item, ['unidadMedida', 'unidad'], '')),
        mostrarValor(valorDe(item, ['presentacion', 'descripcion'], '')),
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
        return extraerLista(respuesta, ['insumos']).filter(registroHabilitado);
      },
      onSeleccion: (item) => seleccionarInsumo(item),
      onError: (error) => mostrarError(mensajeDeError(error)),
    });
  }

  if (dom.listaDepartamento && typeof listasBuscables.crearListaDepartamentos === 'function') {
    estado.listas.departamento = listasBuscables.crearListaDepartamentos({
      elemento: dom.listaDepartamento,
      tipo: 'departamentos',
      placeholder: 'Buscar departamento destinatario…',
      mostrarBotonAgregar: false,
      getId: (item) => valorDe(item, [
        'id', 'idDepartamento', 'codigo', 'clave', 'nombre', 'descripcion',
      ], null),
      getLabel: (item) => mostrarValor(valorDe(item, [
        'nombre', 'descripcion', 'departamento', 'label',
      ], '')),
      getCodigo: (item) => mostrarValor(valorDe(item, ['codigo', 'clave'], '')),
      getDetalle: (item) => mostrarValor(valorDe(item, ['descripcion', 'tipo'], '')),
      buscarProvider: async () => estado.catalogos.departamentos.filter(registroHabilitado),
      onSeleccion: (item) => seleccionarDepartamento(item),
      onError: (error) => mostrarError(mensajeDeError(error)),
    });
  }

  if (dom.listaServicio && typeof listasBuscables.crearListaServicios === 'function') {
    estado.listas.servicio = listasBuscables.crearListaServicios({
      elemento: dom.listaServicio,
      tipo: 'servicios',
      placeholder: 'Seleccione primero el departamento…',
      mostrarBotonAgregar: false,
      getId: (item) => valorDe(item, [
        'id', 'idServicio', 'codigo', 'clave', 'nombre', 'descripcion',
      ], null),
      getLabel: (item) => mostrarValor(valorDe(item, [
        'nombre', 'descripcion', 'servicio', 'label',
      ], '')),
      getCodigo: (item) => mostrarValor(valorDe(item, ['codigo', 'clave'], '')),
      getDetalle: (item) => mostrarValor(valorDe(item, ['departamento', 'descripcion', 'tipo'], '')),
      buscarProvider: async ({ query }) => {
        if (!estado.accesoAutorizado) return [];
        const departamento = estado.seleccion.departamento;
        const idDepartamento = valorDe(departamento, [
          'idDepartamento', 'id', 'codigo', 'clave', 'nombre', 'descripcion',
        ], null);
        if (estado.catalogos.dependenciaServicios && idDepartamento === null) return [];

        if (resolverMetodo('servicios')) {
          const respuesta = await invocarConexion('servicios', contextoBackend({
            operacion: OPERACIONES.SERVICIOS,
            busqueda: texto(query),
            nombre: texto(query),
            idDepartamento,
            filtrarPorDepartamento: estado.catalogos.dependenciaServicios,
            soloHabilitados: true,
          }));
          return extraerLista(respuesta, ['servicios']).filter(registroHabilitado);
        }
        return estado.catalogos.servicios.filter((item) => {
          if (!registroHabilitado(item)) return false;
          if (!estado.catalogos.dependenciaServicios || idDepartamento === null) return true;
          const propio = valorDe(item, [
            'idDepartamento', 'departamentoId', 'departamento_id', 'id_departamento',
          ], null);
          return propio === null || texto(propio) === texto(idDepartamento);
        });
      },
      onSeleccion: (item) => seleccionarServicio(item),
      onError: (error) => mostrarError(mensajeDeError(error)),
    });
  }

  if (dom.listaLote && typeof listasBuscables.crearListaLotes === 'function') {
    estado.listas.lote = listasBuscables.crearListaLotes({
      elemento: dom.listaLote,
      tipo: 'lotes',
      placeholder: 'Buscar lote del insumo seleccionado…',
      mostrarBotonAgregar: false,
      getId: (item) => valorDe(item, ['idLote', 'id', 'numeroLote', 'lote'], null),
      getLabel: (item) => mostrarValor(valorDe(item, ['numeroLote', 'lote', 'numero'], '')),
      getCodigo: (item) => mostrarValor(valorDe(item, ['codigoLote', 'codigoBarras', 'codigo'], '')),
      getDetalle: (item) => [
        `Entrada: ${mostrarValor(valorDe(item, ['fechaEntrada', 'fechaIngreso'], ''))}`,
        `Vence: ${mostrarValor(valorDe(item, ['fechaVencimiento', 'vencimiento'], ''))}`,
        `Disponible: ${mostrarValor(valorDe(item, [
          'cantidadDisponible', 'existenciaDisponible', 'existencia', 'stock',
        ], ''))}`,
        `Estado: ${mostrarValor(valorDe(item, ['estado', 'estadoLote'], ''))}`,
      ].join(' • '),
      buscarProvider: async () => estado.lotes.filter(registroHabilitado),
      onSeleccion: (item) => seleccionarLote(item),
      onError: (error) => mostrarError(mensajeDeError(error)),
    });
  }

  actualizarVisibilidadDestinatario();
}

function limpiarSeleccionLote() {
  estado.seleccion.lote = null;
  estado.seleccion.candidatoCodigo = null;
  establecerTexto(IDS.detalleFechaEntradaLote, '—');
  establecerTexto(IDS.detalleVencimientoLote, '—');
  establecerTexto(IDS.detalleCodigoBarrasLote, '—');
  marcarEstado(dom.detalleEstadoLote, '', ESTADOS_LOTE);
  establecerTexto(IDS.existenciaDisponible, '—');
  establecerTexto(IDS.detalleUnidadLote, '—');
  if (dom.existenciaDisponible) {
    dom.existenciaDisponible.dataset.appSaldoInsuficiente = 'false';
  }
  if (dom.cantidad) dom.cantidad.value = '';
  estado.listas.lote?.limpiar?.();
  estado.listas.lote?.setItems?.([]);
  aplicarResultadoValidacion('grupo-lote-salida', IDS.errorLote, { valido: true, mensaje: '' });
  aplicarResultadoValidacion('grupo-cantidad-salida', IDS.errorCantidad, { valido: true, mensaje: '' });
  actualizarResumenFormulario();
}

async function seleccionarInsumo(insumo) {
  if (!insumo) return;
  estado.seleccion.insumo = insumo;
  limpiarSeleccionLote();
  establecerTexto(IDS.detalleCodigoInsumo, valorDe(insumo, [
    'codigoInsumo', 'codigoProducto', 'codigo',
  ], '—'));
  establecerTexto(IDS.detalleUnidadInsumo, valorDe(insumo, [
    'unidadMedida', 'unidad', 'unidadMedidaDescripcion',
  ], '—'));
  establecerTexto(IDS.detalleUnidadLote, valorDe(insumo, [
    'unidadMedida', 'unidad', 'unidadMedidaDescripcion',
  ], '—'));
  aplicarResultadoValidacion('grupo-insumo-salida', IDS.errorInsumo, { valido: true, mensaje: '' });
  actualizarResumenFormulario();
  await consultarLotes({ insumo });
}

function seleccionarDepartamento(departamento) {
  if (!departamento) return;
  estado.seleccion.departamento = departamento;
  estado.seleccion.servicio = null;
  estado.listas.servicio?.limpiar?.();
  estado.listas.servicio?.setContexto?.({
    idDepartamento: valorDe(departamento, [
      'idDepartamento', 'id', 'codigo', 'clave', 'nombre', 'descripcion',
    ], null),
  });
  estado.listas.servicio?.ejecutarBusqueda?.('');
  aplicarResultadoValidacion('grupo-departamento-destino', IDS.errorDepartamento, { valido: true, mensaje: '' });
  aplicarResultadoValidacion('grupo-servicio-destino', IDS.errorServicio, { valido: true, mensaje: '' });
  if (dom.filtroServicio) {
    dom.filtroServicio.replaceChildren(crearElemento('option', {
      texto: 'Todos los servicios registrados',
      atributos: { value: '' },
    }));
  }
  actualizarResumenFormulario();
}

function seleccionarServicio(servicio) {
  if (!servicio) return;
  estado.seleccion.servicio = servicio;
  aplicarResultadoValidacion('grupo-servicio-destino', IDS.errorServicio, { valido: true, mensaje: '' });
  actualizarResumenFormulario();
}

function renderizarDatosLote(lote) {
  if (!lote) return;
  establecerTexto(IDS.detalleFechaEntradaLote, valorDe(lote, [
    'fechaEntrada', 'fechaIngreso', 'fechaEfectiva',
  ], '—'));
  establecerTexto(IDS.detalleVencimientoLote, valorDe(lote, [
    'fechaVencimiento', 'vencimiento',
  ], '—'));
  establecerTexto(IDS.detalleCodigoBarrasLote, valorDe(lote, [
    'codigoBarras', 'identificadorCodigo', 'identificador', 'codigo',
  ], '—'));
  marcarEstado(dom.detalleEstadoLote, valorDe(lote, ['estado', 'estadoLote'], ''), ESTADOS_LOTE);
  const existencia = validaciones.obtenerExistenciaLote(lote);
  establecerTexto(IDS.existenciaDisponible, existencia === null ? '—' : existencia);
  if (dom.existenciaDisponible) {
    dom.existenciaDisponible.dataset.appSaldoInsuficiente = existencia !== null && existencia <= 0 ? 'true' : 'false';
  }
  establecerTexto(IDS.detalleUnidadLote, valorDe(lote, ['unidadMedida', 'unidad'],
    valorDe(estado.seleccion.insumo, ['unidadMedida', 'unidad'], '—')));
}

function seleccionarLote(lote) {
  if (!lote) return;
  estado.seleccion.lote = lote;
  estado.seleccion.candidatoCodigo = null;
  renderizarDatosLote(lote);
  aplicarResultadoValidacion('grupo-lote-salida', IDS.errorLote, { valido: true, mensaje: '' });
  actualizarResumenFormulario();
}

function recargarCatalogoInsumos() {
  return estado.listas.insumo?.ejecutarBusqueda?.('');
}

/* -------------------------------------------------------------------------- */
/* Validación del formulario F-15-6C                                          */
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
  if (mensaje) {
    if (valido) mensaje.removeAttribute('aria-invalid');
    else mensaje.setAttribute('aria-invalid', 'true');
  }
  return valido;
}

function limpiarValidacionesSalida() {
  [
    ['grupo-tipo-salida', IDS.errorTipoSalida],
    ['grupo-insumo-salida', IDS.errorInsumo],
    ['grupo-departamento-destino', IDS.errorDepartamento],
    ['grupo-servicio-destino', IDS.errorServicio],
    ['grupo-lote-salida', IDS.errorLote],
    ['grupo-codigo-barras-salida', IDS.errorCodigoBarras],
    ['grupo-cantidad-salida', IDS.errorCantidad],
    ['grupo-fecha-salida', IDS.errorFechaSalida],
  ].forEach(([grupoId, mensajeId]) => aplicarResultadoValidacion(grupoId, mensajeId, {
    valido: true,
    mensaje: '',
  }));
}

function identificadorDe(item, claves) {
  return valorDe(item, claves, null);
}

function construirDatosSalida() {
  const insumo = estado.seleccion.insumo;
  const departamento = estado.seleccion.departamento;
  const servicio = estado.seleccion.servicio;
  const lote = estado.seleccion.lote;
  const paciente = estado.seleccion.destinatarioPaciente;
  const tipo = valorInput(IDS.tipoSalida);
  const nombreDestinatario = servicio
    ? mostrarValor(valorDe(servicio, ['nombre', 'descripcion', 'servicio', 'label'], ''))
    : departamento
      ? mostrarValor(valorDe(departamento, ['nombre', 'descripcion', 'departamento', 'label'], ''))
      : '';

  return {
    tipoSalida: tipo,
    idInsumo: identificadorDe(insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo']),
    insumo,
    codigoInsumo: valorDe(insumo, ['codigoInsumo', 'codigoProducto', 'codigo'], ''),
    nombreInsumo: valorDe(insumo, ['descripcion', 'nombre', 'nombreInsumo'], ''),
    unidadMedida: valorDe(insumo, ['unidadMedida', 'unidad', 'unidadMedidaDescripcion'], ''),
    idDepartamento: identificadorDe(departamento, [
      'idDepartamento', 'id', 'codigo', 'clave', 'nombre', 'descripcion',
    ]),
    departamento,
    nombreDepartamento: mostrarValor(valorDe(departamento, [
      'nombre', 'descripcion', 'departamento', 'label',
    ], '')),
    idServicio: identificadorDe(servicio, [
      'idServicio', 'id', 'codigo', 'clave', 'nombre', 'descripcion',
    ]),
    servicio,
    nombreServicio: mostrarValor(valorDe(servicio, [
      'nombre', 'descripcion', 'servicio', 'label',
    ], '')),
    destinatario: nombreDestinatario,
    idLote: identificadorDe(lote, ['idLote', 'id', 'numeroLote', 'lote']),
    lote,
    numeroLote: valorDe(lote, ['numeroLote', 'lote', 'numero'], ''),
    codigoBarrasLote: valorDe(lote, ['codigoBarras', 'identificadorCodigo', 'identificador'], ''),
    lotesSeleccionados: lote ? [lote] : [],
    cantidadSalida: normalizar(valorInput(IDS.cantidad)),
    codigoBarrasLeido: normalizar(valorInput(IDS.codigoBarrasLeido)),
    fechaEfectiva: normalizar(valorInput(IDS.fechaSalida)),
    numeroDocumento: normalizar(valorInput(IDS.documentoSalida)),
    numeroFactura: normalizar(valorInput(IDS.facturaSalida)),
    codigoRequisicion: normalizar(valorInput(IDS.requisicionSalida)),
    observaciones: normalizar(valorInput(IDS.observacionesSalida)),
    destinatarioPaciente: tipo === 'PACIENTE'
      ? identificadorDe(paciente, ['id', 'idPaciente', 'pacienteId', 'referencia', 'codigo'])
      : null,
  };
}

function validarPertenenciaLote(lote, insumo) {
  if (!lote || !insumo) {
    return validaciones.resultadoInvalido(
      'lote',
      'LOTE_NO_RELACIONADO',
      'Seleccione un lote relacionado con el insumo elegido.',
      {}
    );
  }
  const delLote = valorDe(lote, [
    'idInsumo', 'productoId', 'producto_id', 'idProducto', 'id_producto', 'insumoId',
  ], null);
  const delInsumo = valorDe(insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null);

  if (delLote === null || delInsumo === null) {
    return validaciones.resultadoValido(null, { requiereVerificacionBackend: true });
  }
  if (texto(delLote) !== texto(delInsumo)) {
    return validaciones.resultadoInvalido(
      'lote',
      'LOTE_NO_RELACIONADO',
      'El lote seleccionado no está relacionado con el insumo elegido.',
      { lote, insumo }
    );
  }
  return validaciones.resultadoValido(null, { requiereVerificacionBackend: true });
}

function validarCantidadPorUnidad(datos) {
  const lote = datos.lote || {};
  const insumo = datos.insumo || {};
  const permiteDecimales = valorDe(lote, ['permiteDecimales', 'cantidadDecimalesPermitidos'],
    valorDe(insumo, ['permiteDecimales', 'cantidadDecimalesPermitidos'], undefined));
  const decimales = Number(valorDe(lote, ['decimales', 'decimalesPermitidos'],
    valorDe(insumo, ['decimales', 'decimalesPermitidos'], 3)));
  const entero = permiteDecimales === false;

  const resultado = validaciones.validarCantidadPositiva(datos.cantidadSalida, {
    campo: 'cantidadSalida',
    etiqueta: `cantidad en ${datos.unidadMedida || 'la unidad registrada'}`,
    decimales: Number.isFinite(decimales) && decimales >= 0 ? decimales : 3,
    entero,
    mensaje: 'La cantidad debe ser numérica, positiva y compatible con la unidad de medida del insumo.'
  });
  if (!resultado.valido) return resultado;

  const existencia = validaciones.obtenerExistenciaLote(lote);
  if (existencia === null) {
    return validaciones.resultadoInvalido(
      'cantidadSalida',
      'LOTE_SIN_EXISTENCIA',
      'No se pudo comprobar la existencia disponible del lote seleccionado.',
      {}
    );
  }
  return validaciones.validarCantidadContraExistencia(resultado.valor, existencia, {
    campo: 'cantidadSalida',
    etiqueta: `cantidad en ${datos.unidadMedida || 'la unidad registrada'}`,
    mensaje: 'La cantidad supera la existencia disponible del lote seleccionado.'
  });
}

function validarDestinatario(datos) {
  const tipo = datos.tipoSalida;

  if (tipo === 'PACIENTE') {
    if (estado.permisos.flujoPacienteAutorizado !== true || datos.destinatarioPaciente === null) {
      return validaciones.resultadoInvalido(
        'servicio',
        'DESTINATARIO_NO_AUTORIZADO',
        'La salida a paciente requiere un destinatario identificado por el flujo institucional autorizado.',
        {}
      );
    }
    return validaciones.resultadoValido(datos.destinatarioPaciente, { requiereVerificacionBackend: true });
  }

  if (estado.permisos.requiereDestinatario !== true) {
    return validaciones.resultadoValido(null, { requiereVerificacionBackend: true });
  }

  if (tipo === 'SERVICIO_HOSPITALARIO') {
    if (estado.catalogos.dependenciaServicios && datos.idDepartamento === null) {
      return validaciones.resultadoInvalido(
        'departamento',
        'DEPARTAMENTO_REQUERIDO',
        'Seleccione primero el departamento destinatario registrado.',
        {}
      );
    }
    return validaciones.validarSeleccion(datos.idServicio, {
      campo: 'servicio',
      etiqueta: 'un servicio hospitalario registrado',
      mensaje: 'Seleccione el servicio hospitalario destinatario registrado.',
    });
  }

  if (tipo === 'OTRO_DESTINATARIO_AUTORIZADO') {
    if (datos.idDepartamento === null && datos.idServicio === null) {
      return validaciones.resultadoInvalido(
        'servicio',
        'DESTINATARIO_REQUERIDO',
        'Seleccione un destinatario registrado y autorizado para la salida F-15-6C.',
        {}
      );
    }
    return validaciones.resultadoValido(datos.idServicio ?? datos.idDepartamento, {
      requiereVerificacionBackend: true,
    });
  }

  return validaciones.resultadoInvalido(
    'tipoSalida',
    'TIPO_SALIDA_REQUERIDO',
    'Seleccione el tipo de salida autorizado por el procedimiento institucional.',
    {}
  );
}

function validarFormularioSalida() {
  limpiarValidacionesSalida();
  const datos = construirDatosSalida();
  const resultados = [];

  const resultadoTipo = validaciones.validarSeleccion(datos.tipoSalida, {
    campo: 'tipoSalida',
    etiqueta: 'un tipo de salida autorizado',
    mensaje: 'Seleccione el tipo de salida autorizado.',
  });
  aplicarResultadoValidacion('grupo-tipo-salida', IDS.errorTipoSalida, resultadoTipo);
  resultados.push(resultadoTipo);

  const resultadoInsumo = validaciones.validarProductoSeleccionado(datos.insumo, {
    campo: 'insumo',
    etiqueta: 'un insumo registrado',
    mensaje: 'Seleccione un insumo registrado en el catálogo real de Almacén.',
  });
  aplicarResultadoValidacion('grupo-insumo-salida', IDS.errorInsumo, resultadoInsumo);
  resultados.push(resultadoInsumo);

  if (!normalizar(datos.unidadMedida)) {
    const resultadoUnidad = validaciones.validarObligatorio('', {
      campo: 'unidadMedida',
      etiqueta: 'unidad de medida del insumo',
      mensaje: 'El insumo seleccionado no informa una unidad de medida válida.',
    });
    aplicarResultadoValidacion('grupo-insumo-salida', IDS.errorInsumo, resultadoUnidad);
    resultados.push(resultadoUnidad);
  }

  const resultadoDepartamento = datos.idDepartamento === null
    ? validaciones.resultadoValido(null, { requiereVerificacionBackend: true })
    : validaciones.validarSeleccion(datos.idDepartamento, {
      campo: 'departamento',
      etiqueta: 'un departamento registrado',
      mensaje: 'El departamento indicado no existe o no está registrado.',
    });
  aplicarResultadoValidacion('grupo-departamento-destino', IDS.errorDepartamento, resultadoDepartamento);
  resultados.push(resultadoDepartamento);

  const resultadoDestinatario = validarDestinatario(datos);
  aplicarResultadoValidacion('grupo-servicio-destino', IDS.errorServicio, resultadoDestinatario);
  resultados.push(resultadoDestinatario);

  const resultadoLote = validaciones.validarLoteSeleccionado(datos.lote, {
    campo: 'lote',
    etiqueta: 'un lote registrado del insumo',
    mensaje: 'Seleccione manualmente un lote registrado del insumo.',
  });
  aplicarResultadoValidacion('grupo-lote-salida', IDS.errorLote, resultadoLote);
  resultados.push(resultadoLote);

  if (resultadoLote.valido) {
    const resultadoPertenencia = validarPertenenciaLote(datos.lote, datos.insumo);
    aplicarResultadoValidacion('grupo-lote-salida', IDS.errorLote, resultadoPertenencia);
    resultados.push(resultadoPertenencia);

    const resultadoExistencia = validaciones.validarExistenciaLote(datos.lote, {
      campo: 'lote',
      mensaje: 'El lote seleccionado no tiene existencia utilizable para la salida.',
    });
    aplicarResultadoValidacion('grupo-lote-salida', IDS.errorLote, resultadoExistencia);
    resultados.push(resultadoExistencia);
  }

  const resultadoCantidad = validarCantidadPorUnidad(datos);
  aplicarResultadoValidacion('grupo-cantidad-salida', IDS.errorCantidad, resultadoCantidad);
  resultados.push(resultadoCantidad);

  /* Sin fecha mínima: las fechas retroactivas se envían intactas al backend. */
  const resultadoFecha = validaciones.validarFecha(datos.fechaEfectiva, {
    campo: 'fechaEfectiva',
    etiqueta: 'fecha efectiva de salida',
    obligatorio: true,
    mensaje: 'La fecha efectiva de salida no es válida.',
  });
  aplicarResultadoValidacion('grupo-fecha-salida', IDS.errorFechaSalida, resultadoFecha);
  resultados.push(resultadoFecha);

  if (datos.numeroDocumento) {
    resultados.push(validaciones.validarTexto(datos.numeroDocumento, {
      campo: 'numeroDocumento', etiqueta: 'documento F-15-6C', obligatorio: false, maximo: 100,
    }));
  }
  if (datos.numeroFactura) {
    resultados.push(validaciones.validarTexto(datos.numeroFactura, {
      campo: 'numeroFactura', etiqueta: 'factura', obligatorio: false, maximo: 100,
      mensaje: 'La factura indicada no es válida. Verifique la referencia.',
    }));
  }
  if (datos.codigoRequisicion) {
    resultados.push(validaciones.validarTexto(datos.codigoRequisicion, {
      campo: 'codigoRequisicion', etiqueta: 'requisición interna', obligatorio: false, maximo: 100,
    }));
  }
  if (datos.observaciones) {
    resultados.push(validaciones.validarTexto(datos.observaciones, {
      campo: 'observaciones', etiqueta: 'observaciones', obligatorio: false, maximo: 500,
    }));
  }

  const errores = resultados.filter((resultado) => !resultado || resultado.valido !== true);
  return { valido: errores.length === 0, datos, errores };
}

/* -------------------------------------------------------------------------- */
/* Resumen, tablas, paginación, trazabilidad y modal                          */
/* -------------------------------------------------------------------------- */

function actualizarResumenFormulario() {
  const datos = construirDatosSalida();
  const existencia = validaciones.obtenerExistenciaLote(datos.lote);
  const cantidad = Number(datos.cantidadSalida);
  const hayCalculo = existencia !== null && datos.cantidadSalida !== '' && Number.isFinite(cantidad);
  const resultante = hayCalculo ? existencia - cantidad : null;

  establecerTexto(IDS.resumenInsumo, datos.nombreInsumo || '—');
  establecerTexto(IDS.resumenCodigo, datos.codigoInsumo || '—');
  establecerTexto(IDS.resumenLote, datos.numeroLote || '—');
  establecerTexto(IDS.resumenCodigoBarras, datos.codigoBarrasLote || '—');
  establecerTexto(IDS.resumenExistencia, existencia === null ? '—' : existencia);
  establecerTexto(IDS.resumenCantidadSalida, datos.cantidadSalida || '—');
  establecerTexto(IDS.resumenExistenciaResultante, resultante === null ? '—' : resultante);
  if (dom.resumenExistenciaResultante) {
    if (resultante !== null && resultante < 0) dom.resumenExistenciaResultante.dataset.appResultadoSaldo = 'negativo';
    else delete dom.resumenExistenciaResultante.dataset.appResultadoSaldo;
  }
  establecerTexto(IDS.resumenServicio, datos.destinatario || '—');
  establecerTexto(IDS.resumenDocumento, datos.numeroDocumento || '—');
  establecerTexto(IDS.resumenFactura, [datos.numeroFactura, datos.codigoRequisicion].filter(Boolean).join(' • ') || '—');
  establecerTexto(IDS.resumenFecha, datos.fechaEfectiva || '—');
  establecerTexto(IDS.resumenTipo, datos.tipoSalida || '—');
  if (estado.operacion.confirmada) {
    const salida = estado.operacion.ultimaConfirmacion || {};
    base.establecerTexto(
      dom.resumenEstado,
      estadoPermitido(valorDe(salida, ['estado', 'estadoSalida'], ''), ESTADOS_SALIDA)
    );
  }
}

function crearCelda(columna, fila) {
  const valor = valorDe(fila, [columna.clave, ...(columna.alternas || [])], null);
  const clases = ['app-tabla__celda'];
  if (columna.numero) clases.push('app-tabla__celda--numero');

  if (columna.estado) {
    const celda = crearElemento('td', { clases });
    const permitidos = columna.clave === 'estado' && ESTADOS_LOTE.includes(estadoPermitido(valor, ESTADOS_LOTE))
      ? ESTADOS_LOTE
      : ESTADOS_SALIDA;
    const etiqueta = crearElemento('span', { clases: 'app-almacen-salidas-estado' });
    marcarEstado(etiqueta, valor, permitidos);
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
        appIdSalida: valorDe(fila, ['idSalida', 'id', 'numeroSalida', 'idMovimiento'], ''),
        appIdLote: valorDe(fila, ['idLote', 'id', 'numeroLote', 'lote'], ''),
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
    'Seleccione un insumo registrado para consultar sus lotes reales.',
    (lote) => [
      crearElemento('button', {
        texto: 'Seleccionar lote',
        clases: 'app-btn app-btn--sm app-btn--secundario',
        atributos: { type: 'button', 'aria-label': 'Seleccionar manualmente este lote' },
        datos: {
          appAccionTabla: 'seleccionar-lote',
          appIdLote: valorDe(lote, ['idLote', 'id', 'numeroLote', 'lote'], ''),
        },
      }),
    ]
  );
}

function renderizarHistorial() {
  renderizarTabla(
    'tablaHistorial',
    COLUMNAS_HISTORIAL,
    estado.salidas,
    'No hay salidas para mostrar con los filtros consultados.',
    (salida) => [
      crearElemento('button', {
        texto: 'Ver detalle',
        clases: 'app-btn app-btn--sm app-btn--secundario',
        atributos: { type: 'button', 'aria-label': 'Consultar detalle de la salida' },
        datos: {
          appAccionTabla: 'ver-detalle',
          appIdSalida: valorDe(salida, ['idSalida', 'id', 'numeroSalida', 'idMovimiento'], ''),
        },
      }),
    ]
  );
}

function renderizarDistribucion() {
  renderizarTabla(
    'tablaDistribucion',
    COLUMNAS_DISTRIBUCION,
    estado.distribucion,
    'La información aparece cuando existan salidas a servicios registradas por el backend.',
    null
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

function renderizarPaginacion() {
  const contenedor = dom.paginacion;
  if (!contenedor) return;
  base.limpiarElemento(contenedor);

  const { pagina, total, totalPaginas, desde, hasta } = estado.paginacion;
  contenedor.append(crearElemento('p', {
    texto: total > 0
      ? `Página ${pagina} de ${totalPaginas}. Mostrando ${mostrarValor(desde)} a ${mostrarValor(hasta)} de ${total} salidas informadas por el backend.`
      : 'No hay salidas paginadas para mostrar.',
    clases: 'app-almacen-salidas-nota',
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
  establecerTexto(IDS.resumenActualizado, valorDe(datos, [
    'actualizado', 'fechaConsulta', 'ultimaActualizacion',
  ], 'Consultado del backend'));
  establecerTexto(IDS.resumenTotal, valorDe(datos, ['totalSalidas', 'total'], '—'));
  establecerTexto(IDS.resumenPeriodo, valorDe(datos, ['periodo', 'rangoFechas'], '—'));
  establecerTexto(IDS.resumenInsumos, valorDe(datos, ['insumosDespachados', 'totalInsumos'], '—'));
  establecerTexto(IDS.resumenLotes, valorDe(datos, ['lotesUtilizados', 'totalLotes'], '—'));
  establecerTexto(IDS.resumenCantidad, valorDe(datos, ['cantidadDespachada', 'totalCantidad'], '—'));
  establecerTexto(IDS.resumenConfirmadas, valorDe(datos, ['salidasConfirmadas', 'confirmadas'], '—'));
  establecerTexto(IDS.resumenPendientes, valorDe(datos, ['salidasPendientes', 'pendientes'], '—'));
}

function renderizarTrazabilidad(salida) {
  if (!salida) return;
  establecerTexto(IDS.detalleId, valorDe(salida, [
    'idSalida', 'id', 'numeroSalida', 'idMovimiento',
  ], '—'));
  establecerTexto(IDS.detalleDocumento, valorDe(salida, [
    'numeroDocumento', 'documento', 'documentoSalida',
  ], '—'));
  establecerTexto(IDS.detalleFechaRegistro, valorDe(salida, [
    'fechaRegistro', 'fechaHoraRegistro', 'registradoEn',
  ], '—'));
  establecerTexto(IDS.detalleUsuario, valorDe(salida, [
    'usuario', 'nombreUsuario', 'responsable',
  ], '—'));
  marcarEstado(dom.detalleEstado, valorDe(salida, ['estado', 'estadoSalida'], ''), ESTADOS_SALIDA);
}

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

function renderizarModalDetalle(salida) {
  if (!salida) return;
  establecerTexto(IDS.modalId, valorDe(salida, [
    'idSalida', 'id', 'numeroSalida', 'idMovimiento',
  ], '—'));
  establecerTexto(IDS.modalDocumento, valorDe(salida, [
    'numeroDocumento', 'documento', 'documentoSalida',
  ], '—'));
  establecerTexto(IDS.modalTipo, valorDe(salida, ['tipoSalida', 'tipo'], '—'));
  establecerTexto(IDS.modalInsumo, valorDe(salida, [
    'nombreInsumo', 'insumo', 'descripcion',
  ], '—'));
  establecerTexto(IDS.modalCodigo, valorDe(salida, [
    'codigoInsumo', 'codigoProducto', 'codigo',
  ], '—'));
  establecerTexto(IDS.modalLote, valorDe(salida, ['numeroLote', 'lote'], '—'));
  establecerTexto(IDS.modalCodigoBarras, valorDe(salida, [
    'codigoBarras', 'identificadorCodigo', 'identificador',
  ], '—'));
  establecerTexto(IDS.modalVencimiento, valorDe(salida, [
    'fechaVencimiento', 'vencimiento',
  ], '—'));
  establecerTexto(IDS.modalExistenciaAnterior, valorDe(salida, [
    'existenciaAnterior', 'existenciaDisponibleAnterior', 'saldoAnterior',
  ], '—'));
  establecerTexto(IDS.modalCantidad, valorDe(salida, [
    'cantidad', 'cantidadSalida', 'cantidadDespachada',
  ], '—'));
  establecerTexto(IDS.modalExistenciaResultante, valorDe(salida, [
    'existenciaResultante', 'saldoResultante',
  ], '—'));
  establecerTexto(IDS.modalServicio, valorDe(salida, [
    'destinatario', 'nombreServicio', 'servicio', 'departamento',
  ], '—'));
  establecerTexto(IDS.modalFactura, valorDe(salida, ['numeroFactura', 'factura'], '—'));
  establecerTexto(IDS.modalRequisicion, valorDe(salida, [
    'codigoRequisicion', 'requisicion', 'requisicionInterna',
  ], '—'));
  establecerTexto(IDS.modalFechaEfectiva, valorDe(salida, [
    'fechaEfectiva', 'fechaSalida',
  ], '—'));
  establecerTexto(IDS.modalFechaRegistro, valorDe(salida, [
    'fechaRegistro', 'fechaHoraRegistro', 'registradoEn',
  ], '—'));
  establecerTexto(IDS.modalUsuario, valorDe(salida, [
    'nombreUsuario', 'usuario', 'responsable',
  ], '—'));
  establecerTexto(IDS.modalObservaciones, valorDe(salida, ['observaciones'], '—'));
  marcarEstado(dom.modalEstadoSalida, valorDe(salida, ['estado', 'estadoSalida'], ''), ESTADOS_SALIDA);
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
    departamento: valorInput(IDS.filtroDepartamento),
    servicio: valorInput(IDS.filtroServicio),
    fechaInicial: valorInput(IDS.filtroFechaInicial),
    fechaFinal: valorInput(IDS.filtroFechaFinal),
    usuario: valorInput(IDS.filtroUsuario),
    factura: valorInput(IDS.filtroFactura),
    referencia: valorInput(IDS.filtroReferencia),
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

  if (filtros.estado) {
    if (estadoPermitido(filtros.estado, ESTADOS_SALIDA) === '—') {
      mostrarError('El estado consultado no corresponde a un estado definido por el backend.');
      return null;
    }
  }

  return filtros;
}

async function consultarLotes(opciones = {}) {
  const insumo = opciones.insumo || estado.seleccion.insumo;
  if (!insumo || !estado.accesoAutorizado) {
    estado.lotes = [];
    estado.listas.lote?.setItems?.([]);
    renderizarLotes();
    return [];
  }

  if (!resolverMetodo('lotes')) {
    estado.lotes = [];
    estado.listas.lote?.setItems?.([]);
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
      incluirFechaEntrada: true,
      incluirFechaVencimiento: true,
      incluirCodigoBarrasRegistrado: true,
      incluirEstado: true,
      soloConExistenciaUtilizable: true,
      generarCodigoBarrasEnCliente: false,
      seleccionAutomaticaLotes: false,
      aplicarFEFO: false,
      ordenarLotesParaSugerir: false,
    }));
    estado.lotes = extraerLista(respuesta, ['lotes']).filter((lote) => {
      const existencia = validaciones.obtenerExistenciaLote(lote);
      return existencia !== null && existencia > 0;
    });
    estado.listas.lote?.setItems?.(estado.lotes);
    renderizarLotes();
    return estado.lotes;
  } catch (error) {
    estado.ultimoError = error;
    estado.lotes = [];
    estado.listas.lote?.setItems?.([]);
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
  if (!filtrosValidos) return estado.salidas;

  if (!resolverMetodo('historial')) {
    estado.salidas = [];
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
      incluirFechaEfectivaSeparada: true,
      incluirResponsable: estado.permisos.puedeVerUsuarios !== false,
      incluirReferenciasDocumentales: true,
      noModificarHistoricos: true,
      noDuplicarMovimientos: true,
    }));
    estado.salidas = extraerLista(respuesta, ['salidas']);
    aplicarPaginacion(respuesta);
    renderizarHistorial();
    renderizarPaginacion();
    return estado.salidas;
  } catch (error) {
    estado.ultimoError = error;
    estado.salidas = [];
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

function agruparDistribucionDesdeSalidas(salidas) {
  const grupos = new Map();
  const movimientosVistos = new Set();

  salidas.forEach((salida) => {
    const tipo = normalizarClave(valorDe(salida, ['tipoSalida', 'tipo'], ''));
    if (tipo === 'PACIENTE') return;
    if (tipo && tipo !== 'SERVICIO_HOSPITALARIO' && tipo !== 'OTRO_DESTINATARIO_AUTORIZADO') return;

    const idMovimiento = valorDe(salida, [
      'idSalida', 'id', 'numeroSalida', 'idMovimiento',
    ], null);
    if (idMovimiento !== null) {
      const claveMovimiento = texto(idMovimiento);
      if (movimientosVistos.has(claveMovimiento)) return;
      movimientosVistos.add(claveMovimiento);
    }

    const servicio = mostrarValor(valorDe(salida, [
      'destinatario', 'nombreServicio', 'servicio', 'departamento',
    ], '—'));
    const insumo = mostrarValor(valorDe(salida, ['nombreInsumo', 'insumo', 'descripcion'], '—'));
    const cantidad = mostrarValor(valorDe(salida, [
      'cantidad', 'cantidadSalida', 'cantidadDespachada',
    ], '—'));
    const fecha = mostrarValor(valorDe(salida, ['fechaEfectiva', 'fechaSalida'], '—'));
    const clave = [servicio, insumo, cantidad, fecha].join('|');
    const existente = grupos.get(clave);
    const origen = mostrarValor(valorDe(salida, [
      'idMovimientoOrigen', 'idSalida', 'id', 'numeroSalida',
    ], '—'));

    if (existente) {
      if (origen !== '—' && !texto(existente.idMovimientoOrigen).includes(origen)) {
        existente.idMovimientoOrigen = `${texto(existente.idMovimientoOrigen)} • ${origen}`;
      }
      return;
    }

    grupos.set(clave, {
      servicio,
      insumo,
      cantidad,
      fecha,
      idMovimientoOrigen: origen,
      movimientosOrigen: idMovimiento === null ? [] : [idMovimiento],
    });
  });

  return Array.from(grupos.values());
}

async function consultarDistribucion(opciones = {}) {
  if (!estado.accesoAutorizado) return [];

  if (!resolverMetodo('distribucion')) {
    estado.distribucion = agruparDistribucionDesdeSalidas(estado.salidas);
    renderizarDistribucion();
    if (!opciones.silencioso) {
      mostrarAdvertencia('La conexión no expone la agregación del backend; se presenta sólo la agrupación de los movimientos ya consultados, sin crear salidas adicionales.');
    }
    return estado.distribucion;
  }

  try {
    const respuesta = await invocarConexion('distribucion', contextoBackend({
      operacion: OPERACIONES.DISTRIBUCION,
      agruparPor: ['servicio', 'insumo', 'fecha', 'cantidad'],
      soloMovimientosRegistrados: true,
      excluirSalidasAPaciente: true,
      duplicarMovimiento: false,
      crearSegundaSalida: false,
      conservarMovimientoOrigen: true,
    }));
    estado.distribucion = extraerLista(respuesta, ['distribucion', 'grupos']);
    renderizarDistribucion();
    return estado.distribucion;
  } catch (error) {
    estado.ultimoError = error;
    estado.distribucion = agruparDistribucionDesdeSalidas(estado.salidas);
    renderizarDistribucion();
    if (!opciones.silencioso) mostrarError(mensajeDeError(error));
    return estado.distribucion;
  }
}

async function consultarDetalleSalida(salida) {
  if (!salida) return null;
  abrirModalDetalle();
  renderizarModalDetalle(salida);

  if (!resolverMetodo('detalleSalida')) {
    base.establecerTexto(dom.modalEstado, mensajeConexion('detalleSalida'));
    return null;
  }

  const idSalida = valorDe(salida, [
    'idSalida', 'id', 'numeroSalida', 'idMovimiento',
  ], null);
  try {
    const respuesta = await invocarConexion('detalleSalida', contextoBackend({
      operacion: OPERACIONES.DETALLE_SALIDA,
      idSalida,
      incluirReferenciasDocumentales: true,
      incluirFechaRegistroSeparada: true,
      incluirBitacora: true,
      noModificarHistoricos: true,
    }));
    const detalle = extraerObjeto(respuesta, ['detalle', 'salida']) || null;
    if (detalle) renderizarModalDetalle(detalle);
    base.establecerTexto(dom.modalEstado, 'Detalle consultado del backend. No se modifican salidas confirmadas.');
    return detalle || salida;
  } catch (error) {
    estado.ultimoError = error;
    base.establecerTexto(dom.modalEstado, mensajeDeError(error));
    mostrarError(mensajeDeError(error));
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Lector de códigos de barras: capa adaptable de teclado, sin registro auto   */
/* -------------------------------------------------------------------------- */

function esControlEditable(elemento) {
  if (!(elemento instanceof HTMLElement)) return false;
  if (elemento.isContentEditable) return true;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(elemento.tagName);
}

function limpiarCodigoLeido() {
  estado.seleccion.candidatoCodigo = null;
  aplicarResultadoValidacion('grupo-codigo-barras-salida', IDS.errorCodigoBarras, {
    valido: true,
    mensaje: '',
  });
  if (dom.btnConfirmarCodigo) {
    dom.btnConfirmarCodigo.disabled = true;
    dom.btnConfirmarCodigo.setAttribute('aria-disabled', 'true');
  }
}

async function consultarDatosCodigoBarras(codigo) {
  const codigoLeido = normalizar(codigo);
  if (!codigoLeido) {
    aplicarResultadoValidacion('grupo-codigo-barras-salida', IDS.errorCodigoBarras, {
      valido: false,
      mensaje: 'Ingrese o lea un código de barras registrado.',
    });
    return null;
  }
  if (!estado.accesoAutorizado) {
    mostrarError('Su sesión no permite consultar códigos de barras de Almacén.');
    return null;
  }
  if (!resolverMetodo('codigoBarras')) {
    limpiarCodigoLeido();
    mostrarError(mensajeConexion('codigoBarras'));
    return null;
  }

  try {
    const respuesta = await invocarConexion('codigoBarras', contextoBackend({
      operacion: OPERACIONES.CODIGO_BARRAS,
      codigoBarras: codigoLeido,
      codigoLeido,
      buscarPor: ['codigoBarras'],
      soloRegistrosExistentes: true,
      generarCodigo: false,
      generarNuevoCodigo: false,
      registrarSalida: false,
      seleccionarLoteAutomaticamente: false,
    }));
    const envoltorio = extraerObjeto(respuesta, ['resultado', 'datos', 'codigoBarras']) || {};
    const lote = extraerObjeto(respuesta, ['lote']) || envoltorio;
    const insumo = valorDe(lote, ['insumo', 'producto'], null) ||
      valorDe(envoltorio, ['insumo', 'producto'], null) ||
      valorDe(respuesta, ['insumo', 'producto'], null);
    const idLote = valorDe(lote, ['idLote', 'id', 'numeroLote', 'lote'], null);
    if (idLote === null) {
      limpiarCodigoLeido();
      aplicarResultadoValidacion('grupo-codigo-barras-salida', IDS.errorCodigoBarras, {
        valido: false,
        mensaje: 'El código leído no corresponde a un lote registrado en el backend.',
      });
      return null;
    }

    estado.seleccion.candidatoCodigo = {
      insumo,
      lote,
      codigoLeido,
      existencia: validaciones.obtenerExistenciaLote(lote),
    };
    aplicarResultadoValidacion('grupo-codigo-barras-salida', IDS.errorCodigoBarras, {
      valido: true,
      mensaje: '',
    });
    if (dom.btnConfirmarCodigo) {
      dom.btnConfirmarCodigo.disabled = false;
      dom.btnConfirmarCodigo.removeAttribute('aria-disabled');
    }

    const nombreInsumo = mostrarValor(valorDe(insumo, [
      'descripcion', 'nombre', 'nombreInsumo',
    ], valorDe(lote, ['nombreInsumo', 'insumo', 'descripcion'], '—')));
    const numeroLote = mostrarValor(valorDe(lote, ['numeroLote', 'lote', 'numero'], '—'));
    const existencia = estado.seleccion.candidatoCodigo.existencia;
    mostrarExito(
      `Código registrado identificado. Insumo: ${nombreInsumo}. Lote: ${numeroLote}. ` +
      `Existencia disponible: ${existencia === null ? '—' : existencia}. Revise la información y confirme la selección; la salida no se registra por la lectura.`
    );
    return estado.seleccion.candidatoCodigo;
  } catch (error) {
    estado.ultimoError = error;
    limpiarCodigoLeido();
    aplicarResultadoValidacion('grupo-codigo-barras-salida', IDS.errorCodigoBarras, {
      valido: false,
      mensaje: mensajeDeError(error),
    });
    return null;
  }
}

function encontrarLoteEnCatalogo(lote) {
  const id = valorDe(lote, ['idLote', 'id', 'numeroLote', 'lote'], null);
  const codigo = valorDe(lote, ['codigoBarras', 'identificadorCodigo', 'identificador', 'codigo'], null);
  return estado.lotes.find((item) => {
    const itemId = valorDe(item, ['idLote', 'id', 'numeroLote', 'lote'], null);
    const itemCodigo = valorDe(item, ['codigoBarras', 'identificadorCodigo', 'identificador', 'codigo'], null);
    return (id !== null && texto(itemId) === texto(id)) ||
      (codigo !== null && texto(itemCodigo) === texto(codigo));
  }) || null;
}

async function confirmarSeleccionCodigo() {
  const candidato = estado.seleccion.candidatoCodigo;
  if (!candidato) {
    mostrarError('Lea un código registrado y revise los datos antes de confirmar la selección.');
    return false;
  }

  if (candidato.insumo) {
    await seleccionarInsumo(candidato.insumo);
  } else if (!estado.seleccion.insumo) {
    mostrarError('El código no devolvió el insumo registrado. Seleccione el insumo manualmente.');
    return false;
  }

  const lote = encontrarLoteEnCatalogo(candidato.lote);
  if (!lote) {
    mostrarAdvertencia('El lote leído no aparece en los lotes vigentes del insumo. Seleccione manualmente un lote registrado; no se aplica selección automática.');
    return false;
  }

  seleccionarLote(lote);
  mostrarExito('Selección revisada y confirmada por el usuario. Todavía debe completar la salida y confirmarla una sola vez.');
  return true;
}

function registrarEventosEscaneo() {
  if (dom.codigoBarrasLeido) {
    dom.codigoBarrasLeido.addEventListener('keydown', (evento) => {
      if (evento.key !== LECTOR_CODIGOS.teclaTerminadora) return;
      evento.preventDefault();
      consultarDatosCodigoBarras(valorInput(IDS.codigoBarrasLeido));
    });
  }

  document.addEventListener('keydown', (evento) => {
    if (dom.modal && !dom.modal.hidden) return;
    const objetivo = evento.target;
    const esCampoLectura = objetivo === dom.codigoBarrasLeido;

    if (evento.key === LECTOR_CODIGOS.teclaTerminadora) {
      const buffer = estado.escaneo.memoria;
      estado.escaneo.memoria = '';
      estado.escaneo.gestionando = false;
      if (!buffer || esCampoLectura || esControlEditable(objetivo)) return;
      if (buffer.length < LECTOR_CODIGOS.longitudMinima) return;
      consultarDatosCodigoBarras(buffer);
      return;
    }

    if (esCampoLectura || esControlEditable(objetivo) || evento.ctrlKey || evento.altKey || evento.metaKey) return;
    if (typeof evento.key !== 'string' || evento.key.length !== 1) return;

    const ahora = Date.now();
    const demasiadoTarde = ahora - estado.escaneo.ultimaTecla > LECTOR_CODIGOS.tiempoEntreCaracteresMs;
    estado.escaneo.memoria = demasiadoTarde ? evento.key : `${estado.escaneo.memoria}${evento.key}`;
    estado.escaneo.ultimaTecla = ahora;
    estado.escaneo.gestionando = true;
  });
}

/* -------------------------------------------------------------------------- */
/* Confirmación de la salida F-15-6C, idempotencia y resultados reales         */
/* -------------------------------------------------------------------------- */

function respuestaEsConfirmacion(respuesta) {
  const objeto = extraerObjeto(respuesta, ['resultado', 'salida', 'registro']) || {};
  if (objeto.ok === false || objeto.confirmada === false || objeto.registrada === false || objeto.error) {
    return false;
  }
  const id = valorDe(objeto, [
    'idSalida', 'id', 'numeroSalida', 'idMovimiento',
  ], null);
  return id !== null || objeto.confirmada === true || objeto.registrada === true;
}

function extraerSalidaConfirmada(respuesta) {
  return extraerObjeto(respuesta, ['salida', 'registro', 'resultado']) ||
    extraerObjeto(respuesta) || {};
}

/** Clave de negocio estable para idempotencia; no es un documento oficial. */
function construirClaveIdempotencia(datos) {
  return [
    'SALIDA_F15_6C',
    datos.tipoSalida,
    datos.idInsumo,
    datos.idLote,
    datos.cantidadSalida,
    datos.fechaEfectiva,
    datos.idDepartamento,
    datos.idServicio,
    datos.destinatarioPaciente,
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

function resumenParaConfirmacion(datos) {
  return [
    `Insumo: ${mostrarValor(datos.nombreInsumo || datos.idInsumo)}`,
    `Unidad: ${mostrarValor(datos.unidadMedida)}`,
    `Lote elegido manualmente: ${mostrarValor(datos.numeroLote || datos.idLote)}`,
    `Cantidad: ${mostrarValor(datos.cantidadSalida)}`,
    `Existencia disponible informada: ${mostrarValor(validaciones.obtenerExistenciaLote(datos.lote))}`,
    `Destinatario: ${mostrarValor(datos.destinatario)}`,
    `Fecha efectiva: ${mostrarValor(datos.fechaEfectiva)}`,
    datos.numeroDocumento ? `Documento F-15-6C: ${datos.numeroDocumento}` : '',
    datos.numeroFactura ? `Factura: ${datos.numeroFactura}` : '',
    datos.codigoRequisicion ? `Requisición interna: ${datos.codigoRequisicion}` : '',
    'El backend validará lote, saldo, permisos, fechas y período antes de descontar.',
    'La salida no se modificará ni eliminará directamente después de confirmada.',
  ].filter(Boolean).join(' • ');
}

function capturarReferenciasActuales(salida) {
  return {
    documentoSalida: valorDe(salida, [
      'numeroDocumento', 'documento', 'documentoSalida',
    ], ''),
    facturaSalida: valorDe(salida, ['numeroFactura', 'factura'], ''),
    requisicionSalida: valorDe(salida, [
      'codigoRequisicion', 'requisicion', 'requisicionInterna',
    ], ''),
  };
}

async function procesarSalidaConfirmada(respuesta) {
  const salida = extraerSalidaConfirmada(respuesta);
  const idSalida = valorDe(salida, [
    'idSalida', 'id', 'numeroSalida', 'idMovimiento',
  ], null);

  estado.operacion.confirmada = true;
  estado.operacion.pendiente = false;
  estado.operacion.ultimaConfirmacion = salida;
  estado.operacion.ultimoResultadoInventario = extraerObjeto(respuesta, [
    'inventario', 'resultadoInventario', 'loteActualizado', 'existencias',
  ]) || null;
  estado.seleccion.salida = salida;

  const loteBackend = valorDe(salida, ['lote', 'loteActualizado'], null);
  if (esObjeto(loteBackend)) estado.seleccion.lote = loteBackend;

  if (idSalida !== null) {
    estado.referenciasAnteriores[texto(idSalida)] = capturarReferenciasActuales(salida);
  }

  renderizarTrazabilidad(salida);
  establecerTexto(
    IDS.resumenEstado,
    estadoPermitido(valorDe(salida, ['estado', 'estadoSalida'], ''), ESTADOS_SALIDA)
  );
  mostrarExito('El backend confirmó la salida F-15-6C. El descuento definitivo y la bitácora quedaron registrados en el servidor.');
  establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.EXITO);
  if (dom.btnConfirmarSalida) base.establecerTexto(dom.btnConfirmarSalida, 'Salida confirmada');
  actualizarResumenFormulario();
  aplicarPermisosUI();

  await consultarHistorial({ pagina: 1, omitirFiltros: true, silencioso: true });
  await Promise.allSettled([
    consultarLotes({ insumo: estado.seleccion.insumo, silencioso: true }),
    consultarResumen({ silencioso: true }),
    consultarDistribucion({ silencioso: true }),
  ]);
  return salida;
}

async function recuperarOperacionPendiente(claveIdempotencia) {
  estado.operacion.pendiente = true;

  if (!resolverMetodo('estadoOperacion')) {
    mostrarError(`${mensajeConexion('estadoOperacion')} No se reenviará la salida para evitar un duplicado.`);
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
      await procesarSalidaConfirmada(respuesta);
      return true;
    }

    const puedeReintentar = valorDe(respuesta, [
      'puedeReintentar', 'permitirReintento', 'reintentoAutorizado',
    ], false) === true;

    if (puedeReintentar) {
      mostrarAdvertencia('El backend no encontró la operación y autoriza un nuevo intento. La salida no se reenvía automáticamente; verifique los datos y confirme nuevamente.');
    } else {
      mostrarError('La conexión se perdió después del envío. El backend no confirmó la salida; no se intentará registrar nuevamente sin su verificación.');
    }
    return false;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(`${mensajeDeError(error)} No se reenviará la salida para evitar un duplicado.`);
    return false;
  }
}

async function confirmarSalida(evento) {
  if (evento) evento.preventDefault();

  if (!estado.accesoAutorizado) {
    mostrarError('Su sesión no permite registrar salidas F-15-6C.');
    return false;
  }
  if (estado.permisos.puedeRegistrarSalida !== true) {
    mostrarError('El backend no autoriza el registro de salidas para el usuario actual.');
    return false;
  }
  if (estado.operacion.enviando) return false;
  if (estado.operacion.confirmada) {
    mostrarAdvertencia('La salida ya fue confirmada. Para registrar otra, use «Nueva salida».');
    return false;
  }
  if (!resolverMetodo('guardarSalida')) {
    mostrarError(mensajeConexion('guardarSalida'));
    return false;
  }

  establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.VALIDANDO);
  const validacion = validarFormularioSalida();
  if (!validacion.valido) {
    const primerError = validaciones.obtenerPrimerError({ errores: validacion.errores });
    mostrarError(primerError?.mensaje || 'Revise los campos marcados antes de continuar.');
    establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.ERROR);
    return false;
  }

  const datos = validacion.datos;
  const confirmado = await formularios.solicitarConfirmacion({
    titulo: 'Confirmar salida F-15-6C',
    mensaje: '¿Confirma el despacho con los datos revisados?',
    detalle: resumenParaConfirmacion(datos),
    textoConfirmar: 'Confirmar salida',
    textoCancelar: 'Revisar datos',
    tipo: 'advertencia',
  });
  if (!confirmado) return false;

  const claveIdempotencia = construirClaveIdempotencia(datos);
  estado.operacion.enviando = true;
  estado.operacion.claveIdempotencia = claveIdempotencia;
  aplicarPermisosUI();
  if (dom.btnConfirmarSalida) base.establecerTexto(dom.btnConfirmarSalida, 'Confirmando…');

  try {
    const respuesta = await invocarConexion('guardarSalida', contextoBackend({
      operacion: OPERACIONES.GUARDAR_SALIDA,
      ...datos,
      idempotencia: {
        claveNegocio: claveIdempotencia,
        claveIdempotencia,
        tipo: 'SALIDA_F15_6C',
        consultarEstadoAntesDeReintentar: true,
        reutilizarSiExiste: true,
        reenviarSoloSiBackendAutoriza: false,
      },
      verificarDuplicados: true,
      duplicarMovimiento: false,
      crearSegundaSalida: false,
      validarLoteAsociadoAInsumo: true,
      validarExistenciaDisponible: true,
      descontarSoloLoteSeleccionado: true,
      descontarCantidadConfirmada: true,
      permitirMultiLoteSinSeleccionExplicita: false,
      descuentoTransaccionalEnBackend: true,
      evitarDescuentoParcial: true,
      registrarBitacoraEnBackend: true,
      registrarUsuarioResponsableEnBackend: true,
      generarFechaRegistroEnServidor: true,
      conservarFechaEfectivaOriginal: true,
      respetarPeriodosCerrados: true,
      autorizacionEspecialPeriodoEnBackend: true,
      permitirFechaRetroactiva: true,
      noSustituirFechaEfectiva: true,
      noEditarSalidasConfirmadas: true,
      noEliminarSalidasConfirmadas: true,
      correccionesVinculadasAlOriginal: true,
      distribucionSoloConsulta: true,
      excluirSalidasAPacienteDeDistribucion: true,
      noCrearEntradaDesdeSalida: true,
      noDuplicarDonacion: true,
      generarCodigoBarrasEnCliente: false,
      registrarSalidaPorLecturaCodigo: false,
      confirmacionExplicitaUsuario: true,
      respuestaDebeIncluirSalidaConfirmada: true,
    }));

    if (!respuestaEsConfirmacion(respuesta)) {
      throw Object.assign(
        new Error('El backend no confirmó la salida. No se mostrará como registrada.'),
        { codigo: 'OPERACION_NO_CONFIRMADA' }
      );
    }

    await procesarSalidaConfirmada(respuesta);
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
    if (dom.btnConfirmarSalida && !estado.operacion.confirmada) {
      base.establecerTexto(dom.btnConfirmarSalida, 'Confirmar salida');
    }
    aplicarPermisosUI();
  }
}

/* -------------------------------------------------------------------------- */
/* Creación de insumo autorizada y servicios correctivos del backend          */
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
      recargarCatalogoAlVolver: true,
      permitirSeleccionDelNuevoRegistro: true,
      crearExistenciaAutomaticamente: false,
    }));

    const creado = extraerObjeto(respuesta, ['insumo', 'registro', 'creado']) || null;
    const idCreado = valorDe(creado, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null);
    const confirmado = respuesta?.confirmada === true || respuesta?.creada === true ||
      (respuesta?.ok === true && idCreado !== null);

    if (confirmado) await recargarCatalogoInsumos();
    if (esObjeto(creado) && idCreado !== null) await seleccionarInsumo(creado);

    const ruta = valorDe(respuesta, ['ruta', 'url', 'rutaAutorizada', 'destino'], null);
    if (typeof ruta === 'string' && /^(\/|\.\/|\.\.\/)/.test(ruta.trim())) {
      window.location.assign(ruta.trim());
      return true;
    }

    mostrarExito('El proceso autorizado de Catálogos está disponible. Al confirmar el insumo, el selector se consultará nuevamente y podrá elegir el registro real.');
    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return false;
  }
}

const CAMPOS_REFERENCIA_POR_ID = Object.freeze({
  [IDS.documentoSalida]: 'documentoSalida',
  [IDS.facturaSalida]: 'facturaSalida',
  [IDS.requisicionSalida]: 'requisicionSalida',
});

async function cambiarReferenciasDesdeFormulario() {
  if (!estado.operacion.confirmada) return false;
  if (estado.permisos.puedeEditarDocumentos !== true) return false;

  const salida = estado.operacion.ultimaConfirmacion || {};
  const idSalida = valorDe(salida, [
    'idSalida', 'id', 'numeroSalida', 'idMovimiento',
  ], null);
  if (idSalida === null) {
    mostrarError('El backend no devolvió un identificador para vincular el cambio documental.');
    return false;
  }

  const anteriores = estado.referenciasAnteriores[texto(idSalida)] ||
    capturarReferenciasActuales(salida);
  const nuevos = {};
  Object.entries(CAMPOS_REFERENCIA_POR_ID).forEach(([id, referencia]) => {
    const valor = normalizar(valorInput(id));
    if (valor !== normalizar(anteriores[referencia])) nuevos[referencia] = valor;
  });
  if (!Object.keys(nuevos).length) return false;

  const confirmado = await formularios.solicitarConfirmacion({
    titulo: 'Modificar referencias documentales',
    mensaje: '¿Desea registrar el cambio de las referencias documentales de la salida confirmada?',
    detalle: [
      `Valores anteriores: ${mostrarValor(Object.values(anteriores).filter(Boolean).join(' • '))}`,
      `Valores nuevos: ${mostrarValor(Object.values(nuevos).join(' • '))}`,
      'El backend conservará usuario, fecha y hora reales y la bitácora. No se modificará el stock.',
    ].join(' • '),
    textoConfirmar: 'Registrar cambio',
    textoCancelar: 'Conservar referencias',
    tipo: 'advertencia',
  });
  if (!confirmado) return false;

  const respuesta = await modificarReferenciasDocumentales({
    idSalida,
    valoresAnteriores: anteriores,
    valoresNuevos: nuevos,
  });
  if (!respuesta) return false;

  estado.referenciasAnteriores[texto(idSalida)] = {
    ...anteriores,
    ...nuevos,
  };
  return true;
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

  const idSalida = valorDe(cambios, ['idSalida', 'id', 'numeroSalida'], null);
  if (idSalida === null) {
    mostrarError('Se requiere el identificador de la salida confirmada para modificar sus referencias.');
    return null;
  }

  const valoresAnteriores = esObjeto(cambios.valoresAnteriores)
    ? cambios.valoresAnteriores
    : estado.referenciasAnteriores[texto(idSalida)] || {};
  const valoresNuevos = esObjeto(cambios.valoresNuevos)
    ? cambios.valoresNuevos
    : {
      documentoSalida: valorDe(cambios, ['documentoSalida', 'numeroDocumento'], undefined),
      facturaSalida: valorDe(cambios, ['facturaSalida', 'numeroFactura'], undefined),
      requisicionSalida: valorDe(cambios, ['requisicionSalida', 'codigoRequisicion'], undefined),
    };

  try {
    const respuesta = await invocarConexion('modificarDocumento', contextoBackend({
      operacion: OPERACIONES.MODIFICAR_DOCUMENTO,
      idSalida,
      valoresAnteriores,
      valoresNuevos,
      conservarValoresAnteriores: true,
      conservarValoresNuevos: true,
      registrarUsuarioEnBackend: true,
      fechaHoraRegistroGeneradaPorServidor: true,
      registrarBitacoraEnBackend: true,
      modificarExistencias: false,
      modificarStock: false,
      descontarStock: false,
      modificarSaldosEnCliente: false,
      noModificarSaldoLote: true,
      noModificarCantidadesHistoricas: true,
      conservarFechasOriginales: true,
      noEditarSalidaConfirmada: true,
      duplicarMovimiento: false,
    }));

    mostrarExito('El backend confirmó la modificación documental y conservó la trazabilidad del cambio.');
    await Promise.allSettled([
      consultarHistorial({ pagina: estado.paginacion.pagina, omitirFiltros: true, silencioso: true }),
      consultarResumen({ silencioso: true }),
    ]);
    actualizarResumenFormulario();
    return respuesta;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return null;
  }
}

async function registrarCorreccion(datos = {}) {
  if (!estado.accesoAutorizado || estado.permisos.puedeCorregir !== true) {
    mostrarError('El backend no autoriza correcciones o anulaciones de salidas.');
    return null;
  }
  if (!resolverMetodo('correccion')) {
    mostrarError(mensajeConexion('correccion'));
    return null;
  }

  const idSalidaOriginal = valorDe(datos, [
    'idSalidaOriginal', 'idSalida', 'id', 'numeroSalida',
  ], null);
  if (idSalidaOriginal === null) {
    mostrarError('Se requiere la salida original para registrar un movimiento correctivo.');
    return null;
  }

  if (datos.omitirConfirmacion !== true) {
    const confirmado = await formularios.solicitarConfirmacion({
      titulo: 'Registrar movimiento correctivo',
      mensaje: '¿Desea solicitar al backend el movimiento correctivo vinculado a la salida original?',
      detalle: `Motivo: ${mostrarValor(valorDe(datos, ['motivo'], '—'))}. La salida confirmada no se editará ni eliminará directamente.`,
      textoConfirmar: 'Solicitar corrección',
      textoCancelar: 'Cancelar',
      tipo: 'advertencia',
    });
    if (!confirmado) return null;
  }

  try {
    const respuesta = await invocarConexion('correccion', contextoBackend({
      operacion: OPERACIONES.CORRECCION,
      idSalidaOriginal,
      tipoCorreccion: valorDe(datos, ['tipoCorreccion', 'tipo'], ''),
      motivo: valorDe(datos, ['motivo'], ''),
      responsable: valorDe(datos, ['responsable'], identificadorUsuario()),
      fecha: valorDe(datos, ['fecha'], ''),
      valoresAnteriores: valorDe(datos, ['valoresAnteriores'], {}),
      valoresPosteriores: valorDe(datos, ['valoresPosteriores'], {}),
      autorizacionRequerida: true,
      vinculadaAlOriginal: true,
      conservarMovimientoOriginal: true,
      noEditarSalidaConfirmada: true,
      noEliminarSalidaConfirmada: true,
      modificarExistenciasEnCliente: false,
      aplicarCorreccionEnBackend: true,
      registrarBitacoraEnBackend: true,
      registrarUsuarioResponsableEnBackend: true,
      fechaRegistroGeneradaPorServidor: true,
      duplicarMovimiento: false,
      crearSegundaSalida: false,
    }));

    mostrarExito('El backend registró el movimiento correctivo vinculado a la salida original.');
    await Promise.allSettled([
      consultarHistorial({ pagina: 1, omitirFiltros: true, silencioso: true }),
      consultarResumen({ silencioso: true }),
      consultarDistribucion({ silencioso: true }),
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
  if (estado.seleccion.insumo || estado.seleccion.lote || estado.operacion.confirmada) return true;
  if (!dom.formSalida) return false;
  return Array.from(dom.formSalida.elements || []).some((elemento) => {
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(elemento.tagName)) return false;
    return normalizar(elemento.value) !== '';
  });
}

async function reiniciarFormulario(opciones = {}) {
  if (!opciones.forzar && formularioTieneDatos()) {
    const confirmado = await formularios.solicitarConfirmacion({
      titulo: 'Iniciar nueva salida F-15-6C',
      mensaje: '¿Desea limpiar la captura actual?',
      detalle: 'Esta acción no elimina ni modifica salidas confirmadas; sólo prepara el formulario para otra operación.',
      textoConfirmar: 'Limpiar formulario',
      textoCancelar: 'Conservar captura',
      tipo: 'advertencia',
    });
    if (!confirmado) return false;
  }

  dom.formSalida?.reset();
  estado.seleccion = {
    insumo: null,
    departamento: null,
    servicio: null,
    lote: null,
    candidatoCodigo: null,
    destinatarioPaciente: null,
    salida: null,
  };
  estado.lotes = [];
  estado.operacion = {
    enviando: false,
    confirmada: false,
    claveIdempotencia: '',
    pendiente: false,
    ultimaConfirmacion: null,
    ultimoResultadoInventario: null,
  };
  estado.referenciasAnteriores = {};
  estado.escaneo = { memoria: '', ultimaTecla: 0, gestionando: false };

  ['insumo', 'departamento', 'servicio', 'lote'].forEach((clave) => {
    estado.listas[clave]?.limpiar?.();
  });
  estado.listas.insumo?.setItems?.([]);
  estado.listas.departamento?.setItems?.(estado.catalogos.departamentos);
  estado.listas.servicio?.setItems?.([]);

  limpiarValidacionesSalida();
  limpiarCodigoLeido();
  renderizarLotes();
  establecerTexto(IDS.resumenEstado, '—');
  [
    IDS.detalleId, IDS.detalleDocumento, IDS.detalleFechaRegistro,
    IDS.detalleUsuario,
  ].forEach((id) => establecerTexto(id, '—'));
  marcarEstado(dom.detalleEstado, '', ESTADOS_SALIDA);
  if (dom.btnConfirmarSalida) base.establecerTexto(dom.btnConfirmarSalida, 'Confirmar salida');
  actualizarVisibilidadDestinatario();
  actualizarResumenFormulario();
  establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.LIMPIO);
  aplicarPermisosUI();
  await recargarCatalogoInsumos();
  return true;
}

async function actualizarFiltrosServicio() {
  const idDepartamento = valorInput(IDS.filtroDepartamento);
  if (!idDepartamento || !resolverMetodo('servicios')) {
    poblarSelect(IDS.filtroServicio, estado.catalogos.servicios, 'Todos los servicios registrados');
    return true;
  }

  try {
    const servicios = await consultarListaBackend(
      'servicios', OPERACIONES.SERVICIOS,
      ['servicios'], { idDepartamento, filtrarPorDepartamento: true }
    );
    poblarSelect(IDS.filtroServicio, servicios, 'Todos los servicios registrados');
    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return false;
  }
}

function vincularEventos() {
  dom.formSalida?.addEventListener('submit', (evento) => confirmarSalida(evento));
  dom.formSalida?.addEventListener('input', () => actualizarResumenFormulario());
  dom.formSalida?.addEventListener('change', (evento) => {
    actualizarResumenFormulario();
    const id = evento.target instanceof Element ? evento.target.id : '';
    if (id === IDS.tipoSalida) actualizarVisibilidadDestinatario();
    if (CAMPOS_REFERENCIA_POR_ID[id] && estado.operacion.confirmada) {
      cambiarReferenciasDesdeFormulario();
    }
  });

  dom.btnCancelarSalida?.addEventListener('click', () => reiniciarFormulario());
  dom.btnNuevaSalida?.addEventListener('click', () => reiniciarFormulario());
  dom.btnAgregarInsumo?.addEventListener('click', () => abrirCreacionInsumo());
  dom.btnEscanearLote?.addEventListener('click', () => {
    consultarDatosCodigoBarras(valorInput(IDS.codigoBarrasLeido));
  });
  dom.btnConfirmarCodigo?.addEventListener('click', () => confirmarSeleccionCodigo());
  dom.btnActualizarLotes?.addEventListener('click', () => {
    if (!estado.seleccion.insumo) {
      mostrarError('Seleccione un insumo registrado antes de consultar sus lotes.');
      return;
    }
    consultarLotes({ insumo: estado.seleccion.insumo });
  });
  dom.btnActualizarHistorial?.addEventListener('click', () => {
    consultarHistorial({ pagina: 1, omitirFiltros: true });
    consultarResumen({ silencioso: true });
    consultarDistribucion({ silencioso: true });
  });

  dom.formFiltros?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    consultarHistorial({ pagina: 1 });
    consultarResumen({ silencioso: true });
    consultarDistribucion({ silencioso: true });
  });
  dom.btnLimpiarFiltros?.addEventListener('click', (evento) => {
    evento.preventDefault();
    dom.formFiltros?.reset();
    estado.paginacion.pagina = 1;
    consultarHistorial({ pagina: 1, omitirFiltros: true });
    consultarResumen({ silencioso: true });
  });
  dom.filtroDepartamento?.addEventListener('change', () => actualizarFiltrosServicio());

  dom.tablaLotes?.querySelector('tbody')?.addEventListener('click', (evento) => {
    const boton = evento.target instanceof Element
      ? evento.target.closest('button[data-app-accion-tabla="seleccionar-lote"]')
      : null;
    if (!boton) return;
    const fila = boton.closest('tr');
    const id = boton.dataset.appIdLote || fila?.dataset.appIdLote || '';
    const lote = estado.lotes.find((item) => texto(valorDe(item, [
      'idLote', 'id', 'numeroLote', 'lote',
    ], '')) === texto(id));
    if (lote) seleccionarLote(lote);
  });

  dom.tablaHistorial?.querySelector('tbody')?.addEventListener('click', (evento) => {
    const boton = evento.target instanceof Element
      ? evento.target.closest('button[data-app-accion-tabla="ver-detalle"]')
      : null;
    if (!boton) return;
    const fila = boton.closest('tr');
    const id = boton.dataset.appIdSalida || fila?.dataset.appIdSalida || '';
    const salida = estado.salidas.find((item) => texto(valorDe(item, [
      'idSalida', 'id', 'numeroSalida', 'idMovimiento',
    ], '')) === texto(id)) || { idSalida: id };
    consultarDetalleSalida(salida);
  });

  dom.paginacion?.addEventListener('click', (evento) => {
    const boton = evento.target instanceof Element
      ? evento.target.closest('button[data-app-paginacion]')
      : null;
    if (!boton || boton.disabled) return;
    const pagina = Number(boton.dataset.appPagina);
    if (!Number.isFinite(pagina) || pagina < 1) return;
    consultarHistorial({ pagina });
  });

  dom.modalCerrar?.addEventListener('click', cerrarModalDetalle);
  dom.modalAceptar?.addEventListener('click', cerrarModalDetalle);
  dom.modal?.addEventListener('click', (evento) => {
    if (evento.target === dom.modal) cerrarModalDetalle();
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && dom.modal && !dom.modal.hidden) cerrarModalDetalle();
  });

  registrarEventosEscaneo();

  window.addEventListener('focus', () => {
    if (!estado.creacionInsumoSolicitada || !estado.accesoAutorizado) return;
    estado.creacionInsumoSolicitada = false;
    recargarCatalogoInsumos();
  });
}

/* -------------------------------------------------------------------------- */
/* Mensajes de error en español                                               */
/* -------------------------------------------------------------------------- */

function mensajeDeError(error) {
  const codigo = normalizarClave(error?.codigo || error?.respuesta?.codigo || error?.code);
  const mensaje = normalizar(error?.message || error?.respuesta?.mensaje || error?.respuesta?.message || error);
  const claveError = normalizar(error?.clave).toLowerCase();
  const claveValida = CONTRATO_CONEXION[claveError] ? claveError : 'guardarSalida';

  if (codigo === 'CONEXION_NO_DISPONIBLE' || codigo === 'METODO_NO_DISPONIBLE') {
    return mensajeConexion(claveValida);
  }

  const mapa = {
    SESION_EXPIRADA: 'La sesión expiró o no es válida. Inicie sesión nuevamente.',
    SESION_INVALIDA: 'La sesión expiró o no es válida. Inicie sesión nuevamente.',
    ACCESO_DENEGADO: 'El usuario no cuenta con permisos para realizar esta operación de Almacén.',
    FALTA_PERMISOS: 'El usuario no cuenta con permisos para realizar esta operación de Almacén.',
    PERMISOS_INSUFICIENTES: 'El usuario no cuenta con permisos para realizar esta operación de Almacén.',
    NO_AUTORIZADO: 'El backend no autoriza esta operación para el usuario actual.',
    INSUMO_NO_EXISTENTE: 'El insumo indicado no existe o no está registrado en Almacén.',
    INSUMO_INEXISTENTE: 'El insumo indicado no existe o no está registrado en Almacén.',
    LOTE_NO_RELACIONADO: 'El lote seleccionado no está relacionado con el insumo indicado.',
    LOTE_NO_PERTENECE_INSUMO: 'El lote seleccionado no está relacionado con el insumo indicado.',
    DATOS_LOTE_INCOMPATIBLES: 'El lote seleccionado no está relacionado con el insumo indicado.',
    LOTE_SIN_EXISTENCIA: 'El lote seleccionado no tiene existencia disponible para la salida.',
    LOTE_SIN_EXISTENCIA_DISPONIBLE: 'El lote seleccionado no tiene existencia disponible para la salida.',
    CANTIDAD_INVALIDA: 'La cantidad debe ser numérica, positiva y compatible con la unidad de medida del insumo.',
    CANTIDAD_SUPERIOR_SALDO: 'La cantidad solicitada supera la existencia disponible del lote.',
    CANTIDAD_MAYOR_EXISTENCIA: 'La cantidad solicitada supera la existencia disponible del lote.',
    DEPARTAMENTO_NO_EXISTENTE: 'El departamento indicado no existe o no está registrado.',
    DEPARTAMENTO_INEXISTENTE: 'El departamento indicado no existe o no está registrado.',
    SERVICIO_NO_RELACIONADO: 'El servicio indicado no está relacionado con el departamento seleccionado.',
    SERVICIO_NO_EXISTENTE: 'El servicio indicado no existe o no está registrado.',
    FECHA_INVALIDA: 'La fecha efectiva de salida no es válida.',
    PERIODO_CERRADO: 'El período se encuentra cerrado. Se requiere autorización especial del backend para registrar la salida.',
    'PERÍODO_CERRADO': 'El período se encuentra cerrado. Se requiere autorización especial del backend para registrar la salida.',
    AUTORIZACION_ESPECIAL_REQUERIDA: 'El período requiere autorización especial registrada en el backend.',
    FACTURA_INVALIDA: 'La factura indicada no es válida. Verifique la referencia registrada.',
    REFERENCIA_DOCUMENTAL_INVALIDA: 'La referencia documental indicada no es válida.',
    ERROR_CONEXION: 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.',
    FALLO_CONEXION: 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.',
    NETWORK_ERROR: 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.',
    TIMEOUT: 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.',
    ERROR_SERVIDOR: 'Error del servidor. La operación no fue completada.',
    MODIFICACION_SIMULTANEA: 'Otro usuario modificó el registro de forma simultánea. Actualice la información antes de continuar.',
    'MODIFICACIÓN_SIMULTÁNEA': 'Otro usuario modificó el registro de forma simultánea. Actualice la información antes de continuar.',
    CONFLICTO_CONCURRENCIA: 'Otro usuario modificó el registro de forma simultánea. Actualice la información antes de continuar.',
    VERSION_OBSOLETA: 'Otro usuario modificó el registro de forma simultánea. Actualice la información antes de continuar.',
    OPERACION_DUPLICADA: 'La operación ya fue registrada. El backend impidió un duplicado; no se creó otra salida.',
    'OPERACIÓN_DUPLICADA': 'La operación ya fue registrada. El backend impidió un duplicado; no se creó otra salida.',
    SALIDA_DUPLICADA: 'La operación ya fue registrada. El backend impidió un duplicado; no se creó otra salida.',
    DUPLICAR_MOVIMIENTO: 'El backend impidió duplicar el movimiento de salida.',
    IDEMPOTENCIA_REQUERIDA: 'La operación requiere verificación de idempotencia antes de reintentarse.',
    OPERACION_NO_CONFIRMADA: 'El backend no confirmó la salida. No se mostrará como registrada.',
    OPERACION_RECHAZADA: 'El backend rechazó la operación solicitada.',
    CODIGO_BARRAS_NO_EXISTENTE: 'El código de barras leído no corresponde a un lote registrado en el backend.',
    CODIGO_BARRAS_INVALIDO: 'El código de barras leído no es válido. No se generó un código alternativo.',
    FLUJO_PACIENTE_NO_AUTORIZADO: 'El procedimiento vigente no autoriza salidas a paciente desde este módulo.',
    CORRECCION_NO_AUTORIZADA: 'El backend no autoriza la corrección o anulación solicitada.',
    PERIODO_INVALIDO: 'El período consultado no es válido.',
    'PERÍODO_INVALIDO': 'El período consultado no es válido.',
    INFORMACION_INCOMPLETA: 'La información devuelta por el backend está incompleta. No se muestran datos estimados.',
  };
  if (codigo && mapa[codigo]) return mapa[codigo];

  if (/sesion|sesión|expirad/i.test(mensaje)) return 'La sesión expiró o no es válida. Inicie sesión nuevamente.';
  if (/permiso|autoriz|acceso|denegad/i.test(mensaje)) return 'El usuario no cuenta con permisos para realizar esta operación de Almacén.';
  if (/insumo/i.test(mensaje) && /existen|no encontr|inexistent/i.test(mensaje)) return 'El insumo indicado no existe o no está registrado en Almacén.';
  if (/lote/i.test(mensaje) && /relacion|pertenec|incompatib/i.test(mensaje)) return 'El lote seleccionado no está relacionado con el insumo indicado.';
  if (/lote/i.test(mensaje) && /sin existencia|existencia cero|sin saldo/i.test(mensaje)) return 'El lote seleccionado no tiene existencia disponible para la salida.';
  if (/cantidad/i.test(mensaje) && /saldo|existencia|supera|mayor/i.test(mensaje)) return 'La cantidad solicitada supera la existencia disponible del lote.';
  if (/departamento/i.test(mensaje) && /existen|no encontr|inexistent/i.test(mensaje)) return 'El departamento indicado no existe o no está registrado.';
  if (/servicio/i.test(mensaje) && /relacion|departamento/i.test(mensaje)) return 'El servicio indicado no está relacionado con el departamento seleccionado.';
  if (/fecha/i.test(mensaje) && /invalid|no válid/i.test(mensaje)) return 'La fecha efectiva de salida no es válida.';
  if (/periodo|período/i.test(mensaje) && /cerrad/i.test(mensaje)) return 'El período se encuentra cerrado. Se requiere autorización especial del backend para registrar la salida.';
  if (/factura/i.test(mensaje) && /invalid|no válid/i.test(mensaje)) return 'La factura indicada no es válida. Verifique la referencia registrada.';
  if (/simultan|concurren|version|versión|obsolet/i.test(mensaje)) return 'Otro usuario modificó el registro de forma simultánea. Actualice la información antes de continuar.';
  if (/duplicad|ya registrad|idempotenc/i.test(mensaje)) return 'La operación ya fue registrada. El backend impidió un duplicado; no se creó otra salida.';
  if (/codigo de barras|código de barras/i.test(mensaje)) return 'El backend no pudo completar la operación con el código de barras registrado. No se generó uno alternativo.';
  if (/conex|red|network|fetch/i.test(mensaje)) return 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.';
  if (/servidor|500|intern/i.test(mensaje)) return 'Error del servidor. La operación no fue completada.';
  return mensaje || 'No se pudo completar la operación solicitada.';
}

/* -------------------------------------------------------------------------- */
/* Inicialización y API mínima de integración                                 */
/* -------------------------------------------------------------------------- */

async function inicializar() {
  cacheDom();
  if (!dom.formSalida) return;

  vincularEventos();
  renderizarLotes();
  renderizarHistorial();
  renderizarDistribucion();
  renderizarPaginacion();
  renderizarResumen();
  establecerTexto(IDS.resumenEstado, '—');
  actualizarVisibilidadDestinatario();
  actualizarResumenFormulario();
  bloquearInterfaz(true);

  const conexionOk = await cargarConexion();
  if (!conexionOk) {
    mostrarAdvertencia(`No se encontró la conexión centralizada de Almacén (${MODULO_CONEXION}). Configure las conexiones para consultar datos reales.`);
  }

  const accesoOk = await verificarAcceso();
  if (!accesoOk) return;

  bloquearInterfaz(false);
  try {
    await cargarCatalogos();
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
  }
  inicializarListas();
  aplicarPermisosUI();
  actualizarVisibilidadDestinatario();

  await consultarHistorial({ pagina: 1, omitirFiltros: true, silencioso: true });
  await Promise.allSettled([
    consultarResumen({ silencioso: true }),
    consultarDistribucion({ silencioso: true }),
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
window.appSalidasF15_6CAlmacen = Object.freeze({
  confirmarSalida: (evento) => confirmarSalida(evento),
  consultarInsumos: (termino = '') => estado.listas.insumo?.ejecutarBusqueda(texto(termino)),
  consultarLotes: (opciones = {}) => consultarLotes(opciones),
  consultarHistorial: (opciones = {}) => consultarHistorial(opciones),
  consultarResumen: (opciones = {}) => consultarResumen(opciones),
  consultarDistribucion: (opciones = {}) => consultarDistribucion(opciones),
  consultarDetalle: (salida) => consultarDetalleSalida(salida),
  consultarCodigoBarras: (codigo) => consultarDatosCodigoBarras(codigo),
  abrirCreacionInsumo: () => abrirCreacionInsumo(),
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
      lote: estado.seleccion.lote ? { ...estado.seleccion.lote } : null,
      salida: estado.seleccion.salida ? { ...estado.seleccion.salida } : null,
    },
    operacion: { ...estado.operacion },
    paginacion: { ...estado.paginacion },
    ultimoError: estado.ultimoError
      ? { codigo: estado.ultimoError.codigo || null, mensaje: mensajeDeError(estado.ultimoError) }
      : null,
  }),
});

