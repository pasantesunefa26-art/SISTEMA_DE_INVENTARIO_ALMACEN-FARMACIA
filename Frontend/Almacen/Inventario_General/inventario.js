/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Almacen/Inventario_General/inventario.js
 * -----------------------------------------------------------------------------
 * Lógica funcional del Inventario General de Almacén.
 *
 * RESPONSABILIDADES
 * - Verificar sesión, departamento Almacén, rol y permisos de consulta antes de
 *   habilitar la pantalla. SuperAdmin sólo opera con contexto de Almacén
 *   confirmado por el backend. Los usuarios de Farmacia son rechazados. La
 *   autorización definitiva la realiza siempre el backend Java/Spring Boot.
 * - Consultar insumos, lotes individuales, códigos de barras registrados,
 *   movimientos, procedencias, distribución por servicios, resumen, alertas y
 *   cierres exclusivamente mediante la conexión centralizada de Almacén.
 * - Mostrar tal cual los saldos, totales, estados y paginación informados por
 *   el backend. El navegador NO reconstruye saldos definitivos con las filas
 *   visibles, NO calcula FEFO, NO selecciona lotes automáticamente, NO genera
 *   códigos de barras y NO crea ni modifica movimientos.
 *
 * REGLAS DEL EXCEL Y DEL DEPARTAMENTO
 * - Se conserva la hoja maestra: Inventario, Entrada, Salida y Existencia.
 * - Cada lote se muestra como registro independiente: número, entrada,
 *   vencimiento, cantidad recibida, cantidad disponible, procedencia,
 *   documento, código de barras y estado. El total del insumo debe provenir de
 *   las existencias válidas informadas por el backend; no se suman filas
 *   parciales de la pantalla para inventar un saldo oficial.
 * - La distribución por servicios es una consulta de los movimientos ya
 *   registrados: no duplica salidas ni genera movimientos nuevos.
 * - La existencia final de un período es el inventario inicial del siguiente
 *   según el backend. Los períodos cerrados se consultan sin modificarlos.
 * - Después de una entrada, salida, corrección o despacho confirmado en su
 *   módulo correspondiente, se vuelven a consultar los datos confirmados.
 *
 * CONTRATO DE INTEGRACIÓN
 *   Único origen de datos:
 *     ../../../conexiones/frontend/almacen.conexion.js
 *
 *   Se resuelve el primer método disponible de cada operación (nombres
 *   candidatos; el backend puede publicar cualquiera de ellos):
 *     permisos, catalogos, insumos, lotes, resumen, movimientos,
 *     procedencias, estados, tiposMovimiento, servicios, distribucion,
 *     codigoBarras, imprimirEtiqueta, escanearCodigo, alertas, cierre.
 *
 *   Si una operación no existe aún en la conexión, se informa la dependencia
 *   con un mensaje claro en español y NO se simulan insumos, lotes, saldos,
 *   códigos, movimientos, servicios, alertas ni cierres. No se inventan
 *   endpoints, no se duplica HTTP, no se conecta a MySQL y no se almacena
 *   información del módulo en el almacenamiento local del navegador.
 * ============================================================================
 */

import * as base from '../../Compartidos/JS/base.js';
import * as validaciones from '../../Compartidos/JS/validaciones.js';
import * as listasBuscables from '../../Compartidos/JS/listas-buscables.js';
import * as controlSesion from '../../Compartidos/JS/control-sesion.js';

/** Única fuente de datos del módulo (sin solicitudes HTTP propias). */
const MODULO_CONEXION = '../../../conexiones/frontend/almacen.conexion.js';
const RUTA_AUTORIZACION = '/Frontend/Almacen/index.html';
const TAMANO_PAGINA = 20;

/** Operaciones explícitas enviadas al backend; no son rutas ni endpoints. */
const OPERACIONES = Object.freeze({
  PERMISOS: 'CONSULTAR_PERMISOS_INVENTARIO',
  CATALOGOS: 'CONSULTAR_CATALOGOS_INVENTARIO',
  INSUMOS: 'CONSULTAR_INVENTARIO_GENERAL',
  BUSCAR_INSUMOS: 'BUSCAR_INSUMOS_REGISTRADOS',
  LOTES: 'CONSULTAR_LOTES_INSUMO',
  BUSCAR_LOTES: 'BUSCAR_LOTES_INSUMO',
  RESUMEN: 'CONSULTAR_RESUMEN_INVENTARIO',
  MOVIMIENTOS: 'CONSULTAR_MOVIMIENTOS_INSUMO',
  ENTRADAS_F15: 'CONSULTAR_ENTRADAS_F15',
  SALIDAS_F15_6C: 'CONSULTAR_SALIDAS_F15_6C',
  KARDEX: 'CONSULTAR_KARDEX_INSUMO',
  DISTRIBUCION: 'CONSULTAR_DISTRIBUCION_SERVICIOS',
  CODIGO_BARRAS: 'CONSULTAR_CODIGO_BARRAS_LOTE',
  IMPRIMIR_ETIQUETA: 'IMPRIMIR_ETIQUETA_EXISTENTE',
  ESCANEAR_CODIGO: 'IDENTIFICAR_CODIGO_BARRAS',
  ALERTAS: 'CONSULTAR_ALERTAS_INVENTARIO',
  CIERRE: 'CONSULTAR_CIERRE_PERIODO',
});

/** Nombres candidatos de la conexión centralizada de Almacén. */
const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosInventario',
    'verificarPermisosInventario',
    'obtenerPermisosInventario',
    'consultarPermisosAlmacen',
  ],
  catalogos: [
    'consultarCatalogosInventario',
    'consultarCatalogosAlmacen',
    'obtenerCatalogosInventario',
  ],
  insumos: [
    'consultarInsumosInventario',
    'consultarInsumosAlmacen',
    'consultarInventarioGeneral',
    'buscarInsumosAlmacen',
    'listarInsumos',
  ],
  lotes: [
    'consultarLotesInsumo',
    'consultarLotesPorInsumo',
    'consultarLotesAlmacen',
    'listarLotesInsumo',
    'obtenerLotesInsumo',
  ],
  resumen: [
    'consultarResumenInventario',
    'consultarIndicadoresInventario',
    'obtenerResumenInventario',
  ],
  movimientos: [
    'consultarMovimientosInsumo',
    'consultarMovimientosInventario',
    'consultarMovimientosLote',
    'listarMovimientosInsumo',
  ],
  procedencias: [
    'consultarProcedencias',
    'consultarProcedenciasAlmacen',
    'listarProcedencias',
    'obtenerProcedencias',
  ],
  estados: [
    'consultarEstadosInventario',
    'consultarEstadosInsumo',
    'obtenerEstadosInventario',
  ],
  tiposMovimiento: [
    'consultarTiposMovimiento',
    'consultarTiposMovimientoAlmacen',
    'listarTiposMovimiento',
  ],
  servicios: [
    'consultarDepartamentosServicios',
    'consultarServiciosAlmacen',
    'listarDepartamentosServicios',
    'consultarDepartamentos',
  ],
  distribucion: [
    'consultarDistribucionServicios',
    'consultarSuministrosPorServicio',
    'consultarDistribucionInsumos',
    'obtenerDistribucionServicios',
  ],
  codigoBarras: [
    'consultarCodigoBarrasLote',
    'obtenerCodigoBarrasLote',
    'consultarEtiquetaLote',
    'consultarCodigoLote',
  ],
  imprimirEtiqueta: [
    'imprimirEtiquetaLote',
    'solicitarImpresionEtiqueta',
    'consultarEtiquetaImprimible',
  ],
  escanearCodigo: [
    'identificarCodigoBarras',
    'consultarPorCodigoBarras',
    'buscarLotePorCodigoBarras',
    'resolverCodigoBarras',
  ],
  alertas: [
    'consultarAlertasInventario',
    'consultarAlertasAlmacen',
    'obtenerAlertasInventario',
  ],
  cierre: [
    'consultarCierrePeriodo',
    'consultarInventarioPeriodo',
    'consultarCierresMensuales',
    'obtenerCierreMensual',
  ],
});

const IDS = Object.freeze({
  formFiltros: 'formulario-busqueda-inventario',
  busqueda: 'busqueda-insumo',
  btnBuscar: 'btn-buscar-inventario',
  btnLimpiar: 'btn-limpiar-filtros-inventario',
  filtroCodigo: 'filtro-codigo-insumo',
  filtroLote: 'filtro-lote-insumo',
  filtroProcedencia: 'filtro-procedencia-insumo',
  filtroEstado: 'filtro-estado-insumo',
  filtroVencimiento: 'filtro-fecha-vencimiento-insumo',
  filtroTipoMovimiento: 'filtro-tipo-movimiento-insumo',
  filtroServicio: 'filtro-departamento-servicio',
  filtroInicial: 'filtro-fecha-inicial-inventario',
  filtroFinal: 'filtro-fecha-final-inventario',

  resumenActualizado: 'almacen-resumen-actualizado',
  totalInsumos: 'almacen-total-insumos',
  existenciaTotal: 'almacen-existencia-total',
  totalLotes: 'almacen-total-lotes',
  lotesDisponibles: 'almacen-lotes-disponibles',
  totalEntradas: 'almacen-total-entradas',
  totalSalidas: 'almacen-total-salidas',
  proximosVencer: 'almacen-proximos-vencer',
  insumosVencidos: 'almacen-insumos-vencidos',
  stockBajo: 'almacen-stock-bajo',
  insumosAgotados: 'almacen-insumos-agotados',
  tarjetaProximos: 'tarjeta-almacen-proximos-vencer',
  tarjetaVencidos: 'tarjeta-almacen-insumos-vencidos',
  tarjetaStockBajo: 'tarjeta-almacen-stock-bajo',
  tarjetaAgotados: 'tarjeta-almacen-insumos-agotados',

  cierreInicial: 'almacen-inventario-inicial',
  cierreEntradas: 'almacen-entradas-periodo',
  cierreSalidas: 'almacen-salidas-periodo',
  cierreAjustes: 'almacen-ajustes-autorizados',
  cierreFinal: 'almacen-existencia-final',
  cierreEstado: 'almacen-estado-cierre',

  tablaInsumos: 'tabla-inventario-general',
  tablaLotes: 'tabla-lotes-insumo',
  tablaMovimientos: 'tabla-movimientos-insumo',
  tablaDistribucion: 'tabla-distribucion-servicios',
  btnActualizarInsumos: 'btn-actualizar-inventario',
  btnActualizarLotes: 'btn-actualizar-lotes',
  btnActualizarMovimientos: 'btn-actualizar-movimientos',
  btnEntradas: 'btn-entradas-f15',
  btnSalidas: 'btn-salidas-f15-6c',
  btnKardex: 'btn-consultar-kardex',
  btnDistribucion: 'btn-distribucion-servicios',
  seccionDistribucion: 'seccion-distribucion-servicios',

  detalleCodigo: 'detalle-insumo-codigo',
  detalleDescripcion: 'detalle-insumo-descripcion',
  detalleUnidad: 'detalle-insumo-unidad',
  detalleInventario: 'detalle-insumo-inventario',
  detalleEntrada: 'detalle-insumo-entrada',
  detalleSalida: 'detalle-insumo-salida',
  detalleExistencia: 'detalle-insumo-existencia',
  detalleCantidadLotes: 'detalle-insumo-cantidad-lotes',
  detalleEstadoGeneral: 'detalle-insumo-estado-general',
  detalleEstado: 'detalle-insumo-estado',

  codigoImagen: 'almacen-codigo-barras-imagen',
  codigoIdentificador: 'almacen-codigo-barras-identificador',
  codigoInsumo: 'almacen-codigo-barras-insumo',
  codigoProducto: 'almacen-codigo-barras-producto',
  codigoLote: 'almacen-codigo-barras-lote',
  codigoVencimiento: 'almacen-codigo-barras-vencimiento',
  btnImprimir: 'btn-imprimir-etiqueta',

  seccionAlertas: 'seccion-alertas-inventario',
  alertaProximos: 'alerta-almacen-proximos-vencer',
  alertaVencidos: 'alerta-almacen-vencidos',
  alertaStockBajo: 'alerta-almacen-stock-bajo',
  alertaAgotados: 'alerta-almacen-agotados',

  pagDesde: 'almacen-paginacion-desde',
  pagHasta: 'almacen-paginacion-hasta',
  pagTotal: 'almacen-paginacion-total',
  pagTamano: 'almacen-paginacion-tamano',
  pagAnterior: 'almacen-paginacion-anterior',
  pagActual: 'almacen-paginacion-actual',
  pagSiguiente: 'almacen-paginacion-siguiente',
});

const COLUMNAS_INSUMOS = Object.freeze([
  { clave: 'codigoInsumo', titulo: 'Código del insumo', alternas: ['codigo', 'codigoProducto'] },
  { clave: 'descripcion', titulo: 'Descripción del insumo', alternas: ['nombre', 'nombreInsumo'] },
  { clave: 'unidadMedida', titulo: 'Unidad de medida', alternas: ['unidad'] },
  { clave: 'inventario', titulo: 'Inventario', alternas: ['inventarioInicial', 'stockInicial'], numero: true },
  { clave: 'entrada', titulo: 'Entrada', alternas: ['entradas', 'cantidadEntrada'], numero: true },
  { clave: 'salida', titulo: 'Salida', alternas: ['salidas', 'cantidadSalida'], numero: true },
  { clave: 'existencia', titulo: 'Existencia', alternas: ['existenciaDisponible', 'saldoConfirmado'], numero: true },
  { clave: 'cantidadLotes', titulo: 'Cantidad de lotes', alternas: ['totalLotes', 'numeroLotes'], numero: true },
  { clave: 'estado', titulo: 'Estado', alternas: ['estadoDescripcion'], estado: true },
  { clave: 'acciones', titulo: 'Acciones', acciones: 'insumo' },
]);

const COLUMNAS_LOTES = Object.freeze([
  { clave: 'numeroLote', titulo: 'Número de lote', alternas: ['lote', 'numero'] },
  { clave: 'codigoProducto', titulo: 'Código del producto', alternas: ['codigoInsumo', 'codigo'] },
  { clave: 'descripcion', titulo: 'Descripción del insumo', alternas: ['nombreInsumo', 'nombre'] },
  { clave: 'fechaEntrada', titulo: 'Fecha de entrada', alternas: ['fechaIngreso', 'fechaRecepcion'] },
  { clave: 'fechaVencimiento', titulo: 'Fecha de vencimiento', alternas: ['vencimiento'] },
  { clave: 'cantidadRecibida', titulo: 'Cantidad recibida', alternas: ['cantidadEntrada'], numero: true },
  { clave: 'cantidadDisponible', titulo: 'Cantidad disponible', alternas: ['existenciaDisponible', 'existencia'], numero: true },
  { clave: 'procedencia', titulo: 'Procedencia', alternas: ['origen', 'nombreProcedencia'] },
  { clave: 'documentoEntrada', titulo: 'Documento de entrada', alternas: ['documento', 'numeroDocumento'] },
  { clave: 'codigoBarras', titulo: 'Código de barras', alternas: ['identificadorCodigo'] },
  { clave: 'estado', titulo: 'Estado', alternas: ['estadoDescripcion'], estado: true },
  { clave: 'acciones', titulo: 'Acciones', acciones: 'lote' },
]);

const COLUMNAS_MOVIMIENTOS = Object.freeze([
  { clave: 'fechaEfectiva', titulo: 'Fecha efectiva', alternas: ['fecha'] },
  { clave: 'fechaRegistro', titulo: 'Fecha y hora real del registro', alternas: ['fechaHoraRegistro', 'registradoEn'] },
  { clave: 'tipoMovimiento', titulo: 'Tipo de movimiento', alternas: ['tipo'] },
  { clave: 'cantidad', titulo: 'Cantidad', alternas: ['cantidadMovimiento'], numero: true },
  { clave: 'numeroLote', titulo: 'Lote', alternas: ['lote'] },
  { clave: 'documento', titulo: 'Documento', alternas: ['numeroDocumento', 'documentoReferencia'] },
  { clave: 'usuario', titulo: 'Usuario responsable', alternas: ['responsable', 'nombreUsuario'], personal: true },
  { clave: 'estado', titulo: 'Estado', alternas: ['estadoMovimiento'], estado: true },
]);

const COLUMNAS_DISTRIBUCION = Object.freeze([
  { clave: 'servicio', titulo: 'Departamento o servicio', alternas: ['departamento', 'nombreServicio'] },
  { clave: 'insumo', titulo: 'Insumo', alternas: ['descripcion', 'nombreInsumo'] },
  { clave: 'cantidad', titulo: 'Cantidad suministrada', alternas: ['cantidadSuministrada'], numero: true },
  { clave: 'fecha', titulo: 'Fecha', alternas: ['fechaSuministro'] },
  { clave: 'movimientoOrigen', titulo: 'Movimiento de origen', alternas: ['idMovimiento', 'documento'] },
]);

const estado = {
  conexion: null,
  conexionDisponible: false,
  usuario: null,
  rol: '',
  departamento: '',
  accesoAutorizado: false,
  permisos: {
    puedeConsultar: false,
    contextoAlmacen: false,
    puedeVerAlertas: false,
    puedeImprimirEtiqueta: false,
    puedeVerCierres: false,
    puedeVerDistribucion: false,
    puedeVerUsuarios: true,
  },
  catalogos: {
    procedencias: [],
    estados: [],
    tiposMovimiento: [],
    servicios: [],
  },
  listas: { insumo: null, lote: null },
  seleccion: { insumo: null, lote: null, codigoBarras: null },
  insumos: [],
  lotes: [],
  movimientos: [],
  distribucion: [],
  resumen: null,
  cierre: null,
  alertas: null,
  paginacion: { pagina: 1, total: 0, totalPaginas: 1, tamano: TAMANO_PAGINA, desde: null, hasta: null },
  ultimoError: null,
};

const dom = {};

/* -------------------------------------------------------------------------- */
 /* Utilidades seguras (sin HTML directo ni datos inventados)                  */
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

function crearBotonAccion(etiqueta, accion, manejador) {
  return crearElemento('button', {
    texto: etiqueta,
    clases: 'app-btn app-btn--sm app-btn--secundario',
    atributos: { type: 'button', 'aria-label': etiqueta },
    datos: { appAccionTabla: accion },
    eventos: { click: manejador },
  });
}

function extraerLista(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta;
  if (!esObjeto(respuesta)) return [];
  const candidatos = [
    ...claves,
    'resultados', 'filas', 'registros', 'items', 'data', 'contenido',
    'content', 'lista', 'rows', 'insumos', 'lotes', 'movimientos',
    'distribucion', 'servicios',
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

function extraerDato(respuesta, claves = [], defects = []) {
  for (const clave of claves) {
    const valor = respuesta?.[clave];
    if (valor !== undefined && valor !== null) return valor;
  }
  return defects;
}

function mostrarMensaje(tipo, textoMensaje, opciones = {}) {
  return base.mostrarMensaje(textoMensaje, { tipo, reemplazar: false, ...opciones });
}

function mostrarError(textoMensaje, opciones = {}) {
  return mostrarMensaje('error', textoMensaje, opciones);
}

function mostrarAdvertencia(textoMensaje, opciones = {}) {
  return mostrarMensaje('advertencia', textoMensaje, opciones);
}

function mostrarExito(textoMensaje, opciones = {}) {
  return mostrarMensaje('exito', textoMensaje, opciones);
}

function limpiarMensajes() {
  base.limpiarMensajes(dom.formFiltros?.parentElement || document.body);
}

function cacheDom() {
  Object.entries(IDS).forEach(([clave, id]) => {
    dom[clave] = base.obtenerElementoPorId(id);
  });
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
    console.warn('[inventario] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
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

function contextoBackend(adicional = {}) {
  const idUsuario = identificadorUsuario();
  return {
    modulo: 'ALMACEN',
    subsistema: 'INVENTARIO_GENERAL',
    operacion: OPERACIONES.INSUMOS,
    usuario: idUsuario === null ? null : { id: idUsuario },
    usuarioId: idUsuario,
    rol: estado.rol,
    departamento: estado.departamento,
    superadmin: esSuperAdmin(),
    contextoAlmacen: esAlmacen() || estado.permisos.contextoAlmacen === true,
    ruta: '/Frontend/Almacen/Inventario_General/inventario.js',
    permitirFechasHistoricas: true,
    limitarFechasALaActual: false,
    incluirExtremosPeriodo: true,
    respetarZonaHorariaInstitucional: true,
    modificarFechasOriginales: false,
    calcularPeriodoEnBackend: true,
    inventarioBase: 'ALMACEN',
    excluirFarmacia: true,
    noReconstruirSaldosEnCliente: true,
    noGenerarCodigosBarras: true,
    noCrearMovimientos: true,
    noModificarHistoricos: true,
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

function esJefeAlmacen() {
  return estado.rol === (controlSesion.ROLES?.JEFE_ALMACEN || 'JEFE_ALMACEN');
}

function esAdminVisual() {
  return esJefeAlmacen() || esSuperAdmin();
}

function bloquearInterfaz(bloquear) {
  if (dom.formFiltros) {
    Array.from(dom.formFiltros.elements || []).forEach((elemento) => {
      elemento.disabled = bloquear;
      if (bloquear) elemento.setAttribute('aria-disabled', 'true');
      else elemento.removeAttribute('aria-disabled');
    });
  }
  [
    dom.btnBuscar, dom.btnLimpiar, dom.btnActualizarInsumos, dom.btnActualizarLotes,
    dom.btnActualizarMovimientos, dom.btnEntradas, dom.btnSalidas, dom.btnKardex,
    dom.btnDistribucion, dom.btnImprimir,
  ].forEach((elemento) => {
    if (!elemento) return;
    elemento.disabled = bloquear;
    if (bloquear) elemento.setAttribute('aria-disabled', 'true');
    else elemento.removeAttribute('aria-disabled');
  });
  estado.listas.insumo?.setDisabled(bloquear);
  estado.listas.lote?.setDisabled(bloquear || !estado.seleccion.insumo);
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
      throw Object.assign(new Error('El backend no autoriza la consulta del inventario general.'), { codigo: 'ACCESO_DENEGADO' });
    }

    estado.accesoAutorizado = true;
    return true;
  } catch (error) {
    estado.ultimoError = error;
    console.error('[inventario] Error de sesión/acceso:', error);
    mostrarError(mensajeDeError(error));
    bloquearInterfaz(true);
    return false;
  }
}

async function consultarPermisos() {
  const respuesta = await invocarConexion('permisos', contextoBackend({ operacion: OPERACIONES.PERMISOS }));
  const objeto = extraerObjeto(respuesta) || {};

  const asignar = (destino, claves) => {
    const valor = valorDe(objeto, claves, undefined);
    if (valor !== undefined) estado.permisos[destino] = Boolean(valor);
  };

  asignar('puedeConsultar', ['puedeConsultar', 'puedeConsultarInventario', 'puedeVerInventario']);
  asignar('contextoAlmacen', ['contextoAlmacen', 'contextoAutorizadoAlmacen', 'accesoAlmacenAutorizado']);
  asignar('puedeVerAlertas', ['puedeVerAlertas', 'puedeVerAlertasAdministrativas']);
  asignar('puedeImprimirEtiqueta', ['puedeImprimirEtiqueta', 'puedeImprimirEtiquetas']);
  asignar('puedeVerCierres', ['puedeVerCierres', 'puedeConsultarCierres']);
  asignar('puedeVerDistribucion', ['puedeVerDistribucion', 'puedeConsultarDistribucion']);
  asignar('puedeVerUsuarios', ['puedeVerUsuarios', 'puedeVerResponsables']);

  if (estado.permisos.puedeConsultar === false) {
    throw Object.assign(new Error('El backend no autoriza la consulta del inventario general.'), { codigo: 'ACCESO_DENEGADO' });
  }
}

function aplicarPermisosUI() {
  const admin = esAdminVisual() && estado.permisos.puedeVerAlertas !== false;
  [
    dom.tarjetaProximos, dom.tarjetaVencidos, dom.tarjetaStockBajo, dom.tarjetaAgotados,
    dom.seccionAlertas,
  ].forEach((elemento) => {
    if (!elemento) return;
    elemento.hidden = !admin;
  });

  if (dom.btnImprimir) {
    const codigo = estado.seleccion.codigoBarras;
    const identificador = valorDe(codigo, ['identificador', 'codigoBarras', 'codigo', 'valor'], null);
    const puede = estado.permisos.puedeImprimirEtiqueta !== false &&
      Boolean(estado.seleccion.lote) &&
      identificador !== null &&
      codigo?.etiquetaDisponible !== false;
    dom.btnImprimir.disabled = !puede || !resolverMetodo('imprimirEtiqueta');
    if (dom.btnImprimir.disabled) dom.btnImprimir.setAttribute('aria-disabled', 'true');
    else dom.btnImprimir.removeAttribute('aria-disabled');
  }
  if (dom.btnDistribucion) {
    dom.btnDistribucion.disabled = estado.permisos.puedeVerDistribucion === false;
  }
}

/* -------------------------------------------------------------------------- */
 /* Filtros y fechas (se envían las fechas originales sin reescribirlas)       */
/* -------------------------------------------------------------------------- */

function valorInput(id) {
  return normalizar(dom[id]?.value);
}

function validarTextoOpcional(id, etiqueta, maximo) {
  const resultado = validaciones.validarTexto(valorInput(id), {
    campo: id,
    etiqueta,
    obligatorio: false,
    maximo,
    mensaje: `El filtro ${etiqueta} no es válido.`,
  });
  if (!resultado?.valido) {
    throw Object.assign(new Error(resultado?.mensaje || `El filtro ${etiqueta} no es válido.`), {
      codigo: 'FILTRO_INVALIDO',
      campo: id,
    });
  }
}

function validarFiltros() {
  validarTextoOpcional(IDS.busqueda, 'búsqueda de insumo', 120);
  validarTextoOpcional(IDS.filtroCodigo, 'código del insumo', 60);
  validarTextoOpcional(IDS.filtroLote, 'número de lote', 60);

  const inicio = valorInput(IDS.filtroInicial);
  const fin = valorInput(IDS.filtroFinal);
  if (inicio || fin) {
    const resultado = validaciones.validarPeriodo(inicio, fin, {
      campoInicio: IDS.filtroInicial,
      campoFin: IDS.filtroFinal,
      etiquetaInicio: 'fecha inicial',
      etiquetaFin: 'fecha final',
      obligatorio: true,
      permitirIguales: true,
      mensaje: 'El período consultado no es válido. Verifique las fechas inicial y final.',
    });
    if (!resultado?.valido) {
      throw Object.assign(new Error(resultado?.mensaje || 'El período consultado no es válido.'), {
        codigo: 'PERIODO_INVALIDO',
      });
    }
  }

  const vencimiento = valorInput(IDS.filtroVencimiento);
  if (vencimiento) {
    const resultado = validaciones.validarFecha(vencimiento, {
      campo: IDS.filtroVencimiento,
      etiqueta: 'fecha de vencimiento',
      obligatorio: true,
      mensaje: 'La fecha de vencimiento indicada no es válida.',
    });
    if (!resultado?.valido) {
      throw Object.assign(new Error(resultado?.mensaje || 'La fecha de vencimiento indicada no es válida.'), {
        codigo: 'FILTRO_INVALIDO',
        campo: IDS.filtroVencimiento,
      });
    }
  }

  return { inicio, fin, vencimiento };
}

function obtenerFiltros() {
  const fechas = validarFiltros();
  const seleccionInsumo = estado.seleccion.insumo;
  const seleccionLote = estado.seleccion.lote;
  const idInsumo = valorDe(seleccionInsumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null);
  const idLote = valorDe(seleccionLote, ['idLote', 'id', 'numeroLote', 'lote', 'numero'], null);

  return {
    busqueda: valorInput(IDS.busqueda),
    codigoInsumo: valorInput(IDS.filtroCodigo),
    numeroLote: valorInput(IDS.filtroLote),
    procedencia: valorInput(IDS.filtroProcedencia),
    estado: valorInput(IDS.filtroEstado),
    fechaVencimiento: fechas.vencimiento,
    tipoMovimiento: valorInput(IDS.filtroTipoMovimiento),
    departamentoServicio: valorInput(IDS.filtroServicio),
    fechaInicial: fechas.inicio,
    fechaFinal: fechas.fin,
    idInsumo,
    idLote,
  };
}

function aplicarPaginacion(respuesta) {
  const objeto = extraerObjeto(respuesta);
  const fuente = extraerObjeto(extraerDato(objeto, ['paginacion', 'pagination', 'meta'], {})) || {};
  const tamanoActual = Number(dom.pagTamano?.value) || estado.paginacion.tamano || TAMANO_PAGINA;
  const total = Math.max(0, Number(valorDe(fuente, ['total', 'totalRegistros', 'count'], estado.paginacion.total)) || 0);
  const tamano = Math.max(1, Number(valorDe(fuente, ['tamano', 'porPagina', 'pageSize', 'limit'], tamanoActual)) || tamanoActual);
  const pagina = Math.max(1, Number(valorDe(fuente, ['pagina', 'page', 'paginaActual'], estado.paginacion.pagina)) || 1);
  const totalPaginasInformado = Number(valorDe(fuente, ['totalPaginas', 'paginas', 'pages'], null));
  const totalPaginas = Math.max(1, Number(totalPaginasInformado) || Math.max(1, Math.ceil(total / tamano)));

  estado.paginacion = {
    pagina,
    total,
    totalPaginas,
    tamano,
    desde: valorDe(fuente, ['desde', 'primerRegistro'], null),
    hasta: valorDe(fuente, ['hasta', 'ultimoRegistro'], null),
  };
}

function renderizarPaginacion() {
  const { pagina, total, totalPaginas, desde, hasta } = estado.paginacion;
  establecerTexto(IDS.pagDesde, desde);
  establecerTexto(IDS.pagHasta, hasta);
  establecerTexto(IDS.pagTotal, total);

  if (dom.pagActual) dom.pagActual.textContent = String(pagina);
  if (dom.pagAnterior) {
    dom.pagAnterior.disabled = pagina <= 1;
    dom.pagAnterior.setAttribute('aria-disabled', String(dom.pagAnterior.disabled));
  }
  if (dom.pagSiguiente) {
    dom.pagSiguiente.disabled = pagina >= totalPaginas;
    dom.pagSiguiente.setAttribute('aria-disabled', String(dom.pagSiguiente.disabled));
  }
}

/* -------------------------------------------------------------------------- */
 /* Catálogos reales y listas buscables (proveedores inyectados)               */
/* -------------------------------------------------------------------------- */

function etiquetaCatalogo(item) {
  return mostrarValor(valorDe(item, [
    'nombre', 'descripcion', 'label', 'texto', 'procedencia',
    'estado', 'tipo', 'servicio', 'departamento',
  ], '—'));
}

function valorCatalogo(item) {
  const valor = valorDe(item, ['id', 'codigo', 'valor', 'clave', 'nombre', 'descripcion'], null);
  return valor === null || valor === undefined ? null : texto(valor);
}

function poblarSelect(id, datos) {
  const select = dom[id];
  if (!select) return;
  const primera = select.querySelector('option');
  const opciones = [primera || crearElemento('option', {
    texto: 'Todas las opciones registradas',
    atributos: { value: '' },
  })];

  (Array.isArray(datos) ? datos : []).forEach((item) => {
    const valor = esObjeto(item) ? valorCatalogo(item) : texto(item);
    if (valor === null || valor === '') return;
    opciones.push(crearElemento('option', {
      texto: esObjeto(item) ? etiquetaCatalogo(item) : texto(item),
      atributos: { value: valor },
    }));
  });

  select.replaceChildren(...opciones);
}

async function cargarCatalogos() {
  let general = null;
  const ausentes = [];

  if (resolverMetodo('catalogos')) {
    try {
      const respuesta = await invocarConexion('catalogos', contextoBackend({ operacion: OPERACIONES.CATALOGOS }));
      general = extraerObjeto(respuesta);
    } catch (error) {
      ausentes.push('catálogos generales');
      console.warn('[inventario] Catálogos no disponibles:', error);
    }
  } else {
    ausentes.push('catálogos generales');
  }

  const definiciones = [
    { destino: 'procedencias', metodo: 'procedencias', etiqueta: 'procedencias', claves: ['procedencias', 'origenes', 'origenesEntrada'] },
    { destino: 'estados', metodo: 'estados', etiqueta: 'estados', claves: ['estados', 'estadosInsumo', 'estadosLote'] },
    { destino: 'tiposMovimiento', metodo: 'tiposMovimiento', etiqueta: 'tipos de movimiento', claves: ['tiposMovimiento', 'tipos', 'movimientos'] },
    { destino: 'servicios', metodo: 'servicios', etiqueta: 'departamentos y servicios', claves: ['departamentosServicios', 'servicios', 'departamentos'] },
  ];

  for (const definicion of definiciones) {
    let datos = general ? extraerLista(general, definicion.claves) : [];
    if (!datos.length) {
      if (!resolverMetodo(definicion.metodo)) {
        ausentes.push(definicion.etiqueta);
        continue;
      }
      try {
        const respuesta = await invocarConexion(definicion.metodo, contextoBackend({ operacion: OPERACIONES.CATALOGOS }));
        datos = extraerLista(respuesta, definicion.claves);
      } catch (error) {
        ausentes.push(definicion.etiqueta);
        console.warn(`[inventario] Catálogo ${definicion.etiqueta} no disponible:`, error);
        continue;
      }
    }
    estado.catalogos[definicion.destino] = datos;
  }

  poblarSelect(IDS.filtroProcedencia, estado.catalogos.procedencias);
  poblarSelect(IDS.filtroEstado, estado.catalogos.estados);
  poblarSelect(IDS.filtroTipoMovimiento, estado.catalogos.tiposMovimiento);
  poblarSelect(IDS.filtroServicio, estado.catalogos.servicios);

  if (ausentes.length) {
    mostrarAdvertencia(
      `No se pudieron cargar catálogos reales desde Almacén: ${ausentes.join(', ')}. No se muestran opciones estáticas.`
    );
  }
}

function crearContenedorLista(etiquetaTexto) {
  const campo = crearElemento('div', {
    clases: 'app-campo app-almacen-inventario-filtros-campo',
  });
  campo.append(crearElemento('span', {
    texto: etiquetaTexto,
    clases: 'app-campo__etiqueta',
  }));
  const contenedor = crearElemento('div', {
    datos: { appListaInventario: etiquetaTexto },
  });
  campo.append(contenedor);
  return { campo, contenedor };
}

function inicializarListas() {
  if (!dom.formFiltros || typeof listasBuscables.crearListaInsumos !== 'function') return;
  const contenedores = dom.formFiltros.querySelector('.app-almacen-inventario-filtros');
  if (!contenedores) return;

  const campoInsumo = crearContenedorLista('Insumo registrado');
  const campoLote = crearContenedorLista('Lote registrado');
  contenedores.append(campoInsumo.campo, campoLote.campo);

  estado.listas.insumo = listasBuscables.crearListaInsumos({
    elemento: campoInsumo.contenedor,
    tipo: 'insumos',
    placeholder: 'Buscar insumo registrado…',
    mostrarBotonAgregar: false,
    getId: (item) => valorDe(item, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
    getLabel: (item) => mostrarValor(valorDe(item, ['descripcion', 'nombre', 'nombreInsumo', 'label'], '')),
    getCodigo: (item) => mostrarValor(valorDe(item, ['codigoInsumo', 'codigo', 'codigoProducto'], '')),
    getDetalle: (item) => [
      mostrarValor(valorDe(item, ['unidadMedida', 'unidad'], '')),
      mostrarValor(valorDe(item, ['estado'], '')),
    ].filter(Boolean).join(' • '),
    buscarProvider: async ({ query }) => {
      if (!estado.accesoAutorizado) return [];
      const filtros = obtenerFiltrosSinValidacionTexto();
      const respuesta = await invocarConexion('insumos', contextoBackend({
        operacion: OPERACIONES.BUSCAR_INSUMOS,
        busqueda: texto(query),
        ...filtros,
        pagina: 1,
        tamano: 50,
      }));
      return extraerLista(respuesta);
    },
    onSeleccion: (item) => seleccionarInsumo(item),
    onError: (error) => mostrarError(mensajeDeError(error)),
  });

  estado.listas.lote = listasBuscables.crearListaLotes({
    elemento: campoLote.contenedor,
    tipo: 'lotes',
    placeholder: 'Seleccione primero un insumo',
    mostrarBotonAgregar: false,
    disabled: true,
    getId: (item) => valorDe(item, ['idLote', 'id', 'numeroLote', 'lote', 'numero'], null),
    getLabel: (item) => mostrarValor(valorDe(item, ['numeroLote', 'lote', 'numero'], '')),
    getCodigo: (item) => mostrarValor(valorDe(item, ['codigoBarras', 'codigoLote', 'codigo'], '')),
    getDetalle: (item) => [
      valorDe(item, ['fechaVencimiento'], null) ? `Vence: ${mostrarValor(item.fechaVencimiento)}` : '',
      valorDe(item, ['cantidadDisponible', 'existenciaDisponible'], null) !== null
        ? `Disponible: ${mostrarValor(valorDe(item, ['cantidadDisponible', 'existenciaDisponible']))}`
        : '',
    ].filter(Boolean).join(' • '),
    buscarProvider: async ({ query }) => {
      if (!estado.accesoAutorizado || !estado.seleccion.insumo) return [];
      const filtros = obtenerFiltrosSinValidacionTexto();
      const respuesta = await invocarConexion('lotes', contextoBackend({
        operacion: OPERACIONES.BUSCAR_LOTES,
        busqueda: texto(query),
        ...filtros,
        idInsumo: valorDe(estado.seleccion.insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
        pagina: 1,
        tamano: 50,
      }));
      return extraerLista(respuesta);
    },
    onSeleccion: (item) => seleccionarLote(item),
    onError: (error) => mostrarError(mensajeDeError(error)),
  });
}

function obtenerFiltrosSinValidacionTexto() {
  return {
    busqueda: valorInput(IDS.busqueda),
    codigoInsumo: valorInput(IDS.filtroCodigo),
    numeroLote: valorInput(IDS.filtroLote),
    procedencia: valorInput(IDS.filtroProcedencia),
    estado: valorInput(IDS.filtroEstado),
    fechaVencimiento: valorInput(IDS.filtroVencimiento),
    tipoMovimiento: valorInput(IDS.filtroTipoMovimiento),
    departamentoServicio: valorInput(IDS.filtroServicio),
    fechaInicial: valorInput(IDS.filtroInicial),
    fechaFinal: valorInput(IDS.filtroFinal),
  };
}

/* -------------------------------------------------------------------------- */
 /* Renderizado de tablas                                                      */
/* -------------------------------------------------------------------------- */

function columnasVisibles(columnas) {
  return columnas.filter((columna) => !(columna.personal && estado.permisos.puedeVerUsuarios === false));
}

function classeEstado(valor) {
  const clave = normalizarClave(valor)
    .replace(/[\s_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const mapa = {
    DISPONIBLE: 'disponible',
    ACTIVO: 'disponible',
    STOCKBAJO: 'stock-bajo',
    'STOCK-BAJO': 'stock-bajo',
    AGOTADO: 'agotado',
    PROXIMOAVENCER: 'proximo-vencer',
    'PROXIMO-A-VENCER': 'proximo-vencer',
    VENCIDO: 'vencido',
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
    const modificador = classeEstado(valor);
    const etiqueta = crearElemento('span', {
      texto: mostrarValor(valor),
      clases: ['app-almacen-inventario-estado', modificador ? `app-almacen-inventario-estado--${modificador}` : ''].filter(Boolean),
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
  const tbody = tabla.querySelector('tbody');
  if (!tbody) return;

  const visibles = columnasVisibles(columnas);
  if (!Array.isArray(filas) || !filas.length) {
    tbody.replaceChildren(crearFilaVacia(visibles.length, 'No hay registros para mostrar', mensajeVacio));
    return;
  }

  const filasDom = filas.map((fila) => {
    const nodo = crearElemento('tr', {
      clases: 'app-tabla__fila',
      atributos: { tabindex: '0' },
      datos: {
        appIdInsumo: valorDe(fila, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], ''),
        appIdLote: valorDe(fila, ['idLote', 'id', 'numeroLote', 'lote', 'numero'], ''),
        appMovimientoAnulado: normalizarClave(valorDe(fila, ['estado', 'estadoMovimiento'], '')) === 'ANULADO',
      },
    });

    visibles.forEach((columna) => {
      const celda = crearCelda(columna, fila);
      if (columna.acciones) {
        const acciones = typeof prepararAcciones === 'function' ? prepararAcciones(fila) : [];
        acciones.forEach((accion) => celda.append(accion));
      }
      nodo.append(celda);
    });

    return nodo;
  });

  tbody.replaceChildren(...filasDom);
}

function renderizarInsumos() {
  renderizarTabla(
    IDS.tablaInsumos,
    COLUMNAS_INSUMOS,
    estado.insumos,
    'Use la búsqueda o los filtros para consultar insumos reales registrados en Almacén.',
    (fila) => [
      crearBotonAccion('Ver lotes', 'ver-lotes', () => seleccionarInsumo(fila)),
    ]
  );
}

function renderizarLotes() {
  renderizarTabla(
    IDS.tablaLotes,
    COLUMNAS_LOTES,
    estado.lotes,
    'Seleccione un insumo para consultar sus lotes individuales registrados por el backend.',
    (fila) => [
      crearBotonAccion('Ver código', 'ver-codigo', () => seleccionarLote(fila)),
      crearBotonAccion('Movimientos', 'ver-movimientos', () => seleccionarLote(fila, false)),
    ]
  );
}

function renderizarMovimientos() {
  renderizarTabla(
    IDS.tablaMovimientos,
    COLUMNAS_MOVIMIENTOS,
    estado.movimientos,
    'Seleccione un insumo, lote o período para consultar movimientos reales. No se modifican registros confirmados.',
    null
  );
}

function renderizarDistribucion() {
  renderizarTabla(
    IDS.tablaDistribucion,
    COLUMNAS_DISTRIBUCION,
    estado.distribucion,
    'Seleccione un departamento o servicio registrado para consultar suministros reales.',
    null
  );
}

/* -------------------------------------------------------------------------- */
 /* Resumen, cierres y alertas: valores exclusivamente del backend             */
/* -------------------------------------------------------------------------- */

function renderizarResumen(respuesta) {
  const objeto = extraerObjeto(respuesta);
  const resumen = extraerObjeto(extraerDato(objeto, ['resumen', 'indicadores', 'totales'], {})) || {};
  estado.resumen = Object.keys(resumen).length ? resumen : estado.resumen;

  establecerTexto(IDS.totalInsumos, valorDe(resumen, ['totalInsumos', 'insumosRegistrados', 'cantidadInsumos']));
  establecerTexto(IDS.existenciaTotal, valorDe(resumen, ['existenciaTotal', 'totalExistencias', 'saldoTotal']));
  establecerTexto(IDS.totalLotes, valorDe(resumen, ['totalLotes', 'lotesRegistrados']));
  establecerTexto(IDS.lotesDisponibles, valorDe(resumen, ['lotesDisponibles', 'lotesConExistencia']));
  establecerTexto(IDS.totalEntradas, valorDe(resumen, ['totalEntradas', 'entradasPeriodo']));
  establecerTexto(IDS.totalSalidas, valorDe(resumen, ['totalSalidas', 'salidasPeriodo']));
  establecerTexto(IDS.resumenActualizado, valorDe(resumen, ['actualizadoEn', 'fechaActualizacion'], 'Sin datos cargados'));
}

function renderizarAlertas(respuesta) {
  const objeto = extraerObjeto(respuesta);
  const alertas = extraerObjeto(extraerDato(objeto, ['alertas', 'indicadores'], {})) || {};
  estado.alertas = Object.keys(alertas).length ? alertas : estado.alertas;

  const pares = [
    [IDS.proximosVencer, ['proximosVencer', 'porVencer']],
    [IDS.insumosVencidos, ['insumosVencidos', 'vencidos']],
    [IDS.stockBajo, ['stockBajo', 'insumosStockBajo']],
    [IDS.insumosAgotados, ['insumosAgotados', 'agotados']],
  ];
  pares.forEach(([id, claves]) => establecerTexto(id, valorDe(alertas, claves)));

  establecerTexto(IDS.alertaProximos, valorDe(alertas, ['proximosVencer', 'porVencer']));
  establecerTexto(IDS.alertaVencidos, valorDe(alertas, ['insumosVencidos', 'vencidos']));
  establecerTexto(IDS.alertaStockBajo, valorDe(alertas, ['stockBajo', 'insumosStockBajo']));
  establecerTexto(IDS.alertaAgotados, valorDe(alertas, ['insumosAgotados', 'agotados']));
}

function renderizarCierre(respuesta) {
  const objeto = extraerObjeto(respuesta);
  const cierre = extraerObjeto(extraerDato(objeto, ['cierre', 'periodo', 'cierreMensual'], {})) || {};
  estado.cierre = Object.keys(cierre).length ? cierre : estado.cierre;

  establecerTexto(IDS.cierreInicial, valorDe(cierre, ['inventarioInicial', 'stockInicial', 'saldoInicial']));
  establecerTexto(IDS.cierreEntradas, valorDe(cierre, ['entradas', 'entradasPeriodo']));
  establecerTexto(IDS.cierreSalidas, valorDe(cierre, ['salidas', 'salidasPeriodo']));
  establecerTexto(IDS.cierreAjustes, valorDe(cierre, ['ajustesAutorizados', 'ajustes']));
  establecerTexto(IDS.cierreFinal, valorDe(cierre, ['existenciaFinal', 'stockFinal', 'saldoFinal']));

  const estadoCierre = valorDe(cierre, ['estadoCierre', 'estado'], null);
  establecerTexto(IDS.cierreEstado, estadoCierre === null ? '—' : `Estado del período: ${mostrarValor(estadoCierre)}`);
  if (dom.cierreEstado) dom.cierreEstado.dataset.estado = normalizarClave(estadoCierre);
}

/* -------------------------------------------------------------------------- */
 /* Detalle del insumo, códigos de barras y movimientos                        */
/* -------------------------------------------------------------------------- */

function renderizarDetalle(insumo) {
  establecerTexto(IDS.detalleCodigo, valorDe(insumo, ['codigoInsumo', 'codigo', 'codigoProducto']));
  establecerTexto(IDS.detalleDescripcion, valorDe(insumo, ['descripcion', 'nombre', 'nombreInsumo']));
  establecerTexto(IDS.detalleUnidad, valorDe(insumo, ['unidadMedida', 'unidad']));
  establecerTexto(IDS.detalleInventario, valorDe(insumo, ['inventario', 'inventarioInicial', 'stockInicial']));
  establecerTexto(IDS.detalleEntrada, valorDe(insumo, ['entrada', 'entradas', 'cantidadEntrada']));
  establecerTexto(IDS.detalleSalida, valorDe(insumo, ['salida', 'salidas', 'cantidadSalida']));
  establecerTexto(IDS.detalleExistencia, valorDe(insumo, ['existencia', 'existenciaDisponible', 'saldoConfirmado']));
  establecerTexto(IDS.detalleCantidadLotes, valorDe(insumo, ['cantidadLotes', 'totalLotes', 'numeroLotes']));

  const estadoInsumo = valorDe(insumo, ['estado', 'estadoDescripcion'], null);
  establecerTexto(IDS.detalleEstado, estadoInsumo);
  establecerTexto(IDS.detalleEstadoGeneral, estadoInsumo);
  if (dom.detalleEstadoGeneral) {
    dom.detalleEstadoGeneral.className = `app-badge app-badge--neutro app-almacen-inventario-estado ${
      classeEstado(estadoInsumo) ? `app-almacen-inventario-estado--${classeEstado(estadoInsumo)}` : ''
    }`.trim();
  }
}

function limpiarCodigoBarras() {
  estado.seleccion.codigoBarras = null;
  [
    IDS.codigoIdentificador, IDS.codigoInsumo, IDS.codigoProducto,
    IDS.codigoLote, IDS.codigoVencimiento,
  ].forEach((id) => establecerTexto(id, null));
  if (dom.codigoImagen) dom.codigoImagen.replaceChildren(document.createTextNode('—'));
  if (dom.btnImprimir) {
    dom.btnImprimir.disabled = true;
    dom.btnImprimir.setAttribute('aria-disabled', 'true');
  }
}

function renderizarCodigoBarras(respuesta) {
  const objeto = extraerObjeto(respuesta);
  const datos = extraerObjeto(extraerDato(objeto, ['codigoBarras', 'etiqueta', 'codigo'], {})) || {};
  const identificador = valorDe(datos, ['identificador', 'codigoBarras', 'codigo', 'valor'], null);
  estado.seleccion.codigoBarras = datos;

  establecerTexto(IDS.codigoIdentificador, identificador);
  establecerTexto(IDS.codigoInsumo, valorDe(datos, ['nombreInsumo', 'descripcion', 'insumo']));
  establecerTexto(IDS.codigoProducto, valorDe(datos, ['codigoProducto', 'codigoInsumo', 'codigo']));
  establecerTexto(IDS.codigoLote, valorDe(datos, ['numeroLote', 'lote']));
  establecerTexto(IDS.codigoVencimiento, valorDe(datos, ['fechaVencimiento', 'vencimiento']));

  if (dom.codigoImagen) {
    const url = valorDe(datos, ['urlImagen', 'imagenUrl', 'rutaImagen'], null);
    // La imagen, si existe, la proporciona el backend. No se dibuja ni genera aquí.
    if (url) {
      dom.codigoImagen.replaceChildren(crearElemento('img', {
        clases: 'app-codigo-barras__imagen app-codigo-barras__imagen-registrada',
        atributos: {
          src: texto(url),
          alt: `Código de barras registrado del lote ${mostrarValor(valorDe(datos, ['numeroLote', 'lote'], ''))}`,
        },
      }));
    } else {
      dom.codigoImagen.replaceChildren(document.createTextNode(
        identificador ? mostrarValor(identificador) : '—'
      ));
    }
  }

  aplicarPermisosUI();
}

/* -------------------------------------------------------------------------- */
 /* Consultas realizadas al backend                                            */
/* -------------------------------------------------------------------------- */

async function consultarResumen(filtros = null) {
  if (!estado.accesoAutorizado) return null;
  const solicitud = contextoBackend({
    operacion: OPERACIONES.RESUMEN,
    ...(filtros || obtenerFiltros()),
    pagina: estado.paginacion.pagina,
    tamano: estado.paginacion.tamano,
  });

  try {
    const respuesta = await invocarConexion('resumen', solicitud);
    renderizarResumen(respuesta);
    return respuesta;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return null;
  }
}

async function consultarInsumos(opciones = {}) {
  if (!estado.accesoAutorizado) return [];
  try {
    const filtros = obtenerFiltros();
    const pagina = Math.max(1, Number(opciones.pagina) || 1);
    const tamano = Math.max(1, Number(opciones.tamano || dom.pagTamano?.value) || TAMANO_PAGINA);
    const respuesta = await invocarConexion('insumos', contextoBackend({
      operacion: OPERACIONES.INSUMOS,
      ...filtros,
      pagina,
      tamano,
    }));

    estado.insumos = extraerLista(respuesta);
    aplicarPaginacion(respuesta);
    if (opciones.pagina) estado.paginacion.pagina = pagina;
    renderizarInsumos();
    renderizarPaginacion();
    renderizarResumen(respuesta);
    return estado.insumos;
  } catch (error) {
    estado.ultimoError = error;
    estado.insumos = [];
    renderizarInsumos();
    mostrarError(mensajeDeError(error));
    return [];
  }
}

async function consultarLotes(opciones = {}) {
  if (!estado.accesoAutorizado) return [];
  const insumo = opciones.insumo || estado.seleccion.insumo;
  if (!insumo) {
    estado.lotes = [];
    renderizarLotes();
    limpiarCodigoBarras();
    return [];
  }
  try {
    const filtros = obtenerFiltros();
    const idInsumo = valorDe(insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null);
    const respuesta = await invocarConexion('lotes', contextoBackend({
      operacion: OPERACIONES.LOTES,
      ...filtros,
      idInsumo,
    }));
    estado.lotes = extraerLista(respuesta);
    renderizarLotes();
    return estado.lotes;
  } catch (error) {
    estado.ultimoError = error;
    estado.lotes = [];
    renderizarLotes();
    mostrarError(mensajeDeError(error));
    return [];
  }
}

async function consultarMovimientos(opciones = {}) {
  if (!estado.accesoAutorizado) return [];
  try {
    const filtros = obtenerFiltros();
    const idInsumo = valorDe(opciones.insumo || estado.seleccion.insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null);
    const idLote = valorDe(opciones.lote || estado.seleccion.lote, ['idLote', 'id', 'numeroLote', 'lote', 'numero'], null);
    const respuesta = await invocarConexion('movimientos', contextoBackend({
      operacion: opciones.operacion || OPERACIONES.MOVIMIENTOS,
      ...filtros,
      idInsumo,
      idLote,
      tipoMovimientoSolicitado: opciones.tipoMovimientoSolicitado || null,
    }));
    estado.movimientos = extraerLista(respuesta);
    renderizarMovimientos();
    return estado.movimientos;
  } catch (error) {
    estado.ultimoError = error;
    estado.movimientos = [];
    renderizarMovimientos();
    mostrarError(mensajeDeError(error));
    return [];
  }
}

async function consultarDistribucion(opciones = {}) {
  if (!estado.accesoAutorizado || estado.permisos.puedeVerDistribucion === false) {
    if (!opciones.silencioso) {
      mostrarAdvertencia('El backend no autoriza la consulta de distribución por servicios para este usuario.');
    }
    return [];
  }
  if (!resolverMetodo('distribucion')) {
    if (!opciones.silencioso) mostrarError(mensajeConexion('distribucion'));
    return [];
  }
  try {
    const filtros = obtenerFiltros();
    const respuesta = await invocarConexion('distribucion', contextoBackend({
      operacion: OPERACIONES.DISTRIBUCION,
      ...filtros,
      soloMovimientosExistentes: true,
      duplicarSalidas: false,
    }));
    estado.distribucion = extraerLista(respuesta);
    renderizarDistribucion();
    if (dom.seccionDistribucion) dom.seccionDistribucion.hidden = false;
    return estado.distribucion;
  } catch (error) {
    estado.ultimoError = error;
    estado.distribucion = [];
    renderizarDistribucion();
    mostrarError(mensajeDeError(error));
    return [];
  }
}

async function consultarAlertas() {
  if (!esAdminVisual() || estado.permisos.puedeVerAlertas === false) return null;
  if (!resolverMetodo('alertas')) return null;
  try {
    const filtros = obtenerFiltros();
    const respuesta = await invocarConexion('alertas', contextoBackend({
      operacion: OPERACIONES.ALERTAS,
      ...filtros,
      calcularEnBackend: true,
    }));
    renderizarAlertas(respuesta);
    return respuesta;
  } catch (error) {
    estado.ultimoError = error;
    console.warn('[inventario] Alertas no disponibles:', error);
    return null;
  }
}

async function consultarCierre() {
  if (!estado.accesoAutorizado || estado.permisos.puedeVerCierres === false) return null;
  if (!resolverMetodo('cierre')) return null;
  try {
    const filtros = obtenerFiltros();
    const respuesta = await invocarConexion('cierre', contextoBackend({
      operacion: OPERACIONES.CIERRE,
      ...filtros,
      existenciaFinalEsInicialSiguiente: true,
      permitirModificarPeriodoCerrado: false,
    }));
    renderizarCierre(respuesta);
    return respuesta;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return null;
  }
}

async function consultarCodigoBarras(lote) {
  if (!lote || !resolverMetodo('codigoBarras')) {
    const codigoDirecto = valorDe(lote, ['codigoBarras', 'identificadorCodigo'], null);
    if (codigoDirecto === null) {
      limpiarCodigoBarras();
      if (lote) mostrarError(mensajeConexion('codigoBarras'));
    }
    return null;
  }
  try {
    const idLote = valorDe(lote, ['idLote', 'id', 'numeroLote', 'lote', 'numero'], null);
    const respuesta = await invocarConexion('codigoBarras', contextoBackend({
      operacion: OPERACIONES.CODIGO_BARRAS,
      idLote,
      idInsumo: valorDe(estado.seleccion.insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
      generarCodigo: false,
      modificarIdentificador: false,
    }));
    renderizarCodigoBarras(respuesta);
    return respuesta;
  } catch (error) {
    estado.ultimoError = error;
    limpiarCodigoBarras();
    mostrarError(mensajeDeError(error));
    return null;
  }
}

async function imprimirEtiqueta() {
  if (!estado.accesoAutorizado || estado.permisos.puedeImprimirEtiqueta === false) {
    mostrarError('Acceso denegado: no está autorizado para imprimir etiquetas de Almacén.');
    return false;
  }
  const lote = estado.seleccion.lote;
  if (!lote) {
    mostrarError('Seleccione un lote registrado antes de imprimir su etiqueta existente.');
    return false;
  }
  if (!resolverMetodo('imprimirEtiqueta')) {
    mostrarError(mensajeConexion('imprimirEtiqueta'));
    return false;
  }
  try {
    const respuesta = await invocarConexion('imprimirEtiqueta', contextoBackend({
      operacion: OPERACIONES.IMPRIMIR_ETIQUETA,
      idLote: valorDe(lote, ['idLote', 'id', 'numeroLote', 'lote', 'numero'], null),
      codigoBarras: valorDe(estado.seleccion.codigoBarras, ['identificador', 'codigoBarras', 'codigo', 'valor'], null),
      reutilizarEtiquetaExistente: true,
      generarNuevoCodigo: false,
      modificarIdentificador: false,
    }));
    if (respuesta?.ok === false || respuesta?.autorizado === false || respuesta?.error) {
      throw Object.assign(new Error('El backend rechazó la impresión de la etiqueta.'), { codigo: 'OPERACION_RECHAZADA' });
    }
    mostrarExito('El backend confirmó la impresión de la etiqueta existente.');
    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return false;
  }
}

async function identificarCodigoBarras(codigo) {
  const valor = normalizar(codigo);
  if (!valor) {
    mostrarError('Ingrese el código de barras registrado que desea identificar.');
    return null;
  }
  if (!resolverMetodo('escanearCodigo')) {
    mostrarError(mensajeConexion('escanearCodigo'));
    return null;
  }
  try {
    const respuesta = await invocarConexion('escanearCodigo', contextoBackend({
      operacion: OPERACIONES.ESCANEAR_CODIGO,
      codigoBarras: valor,
      generarCodigo: false,
      identificarEnBackend: true,
    }));
    const objeto = extraerObjeto(respuesta);
    const lote = extraerObjeto(extraerDato(objeto, ['lote', 'loteEncontrado'], null));
    const insumo = extraerObjeto(extraerDato(objeto, ['insumo', 'producto'], null));
    if (!lote) {
      throw Object.assign(new Error('No existe un lote registrado con ese código de barras.'), { codigo: 'LOTE_NO_EXISTENTE' });
    }
    if (insumo) await seleccionarInsumo(insumo);
    await seleccionarLote(lote);
    return { lote, insumo };
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return null;
  }
}

/* -------------------------------------------------------------------------- */
 /* Selección (sin FEFO ni selección automática de lotes)                      */
/* -------------------------------------------------------------------------- */

async function seleccionarInsumo(insumo) {
  if (!insumo) return;
  estado.seleccion.insumo = insumo;
  estado.seleccion.lote = null;
  renderizarDetalle(insumo);
  limpiarCodigoBarras();

  const idInsumo = valorDe(insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null);
  estado.listas.lote?.setContexto({ idInsumo });
  estado.listas.lote?.setDisabled(false);
  estado.listas.lote?.limpiar();

  await Promise.allSettled([
    consultarLotes({ insumo }),
    consultarMovimientos({ insumo, lote: null }),
  ]);
}

async function seleccionarLote(lote, consultarCodigo = true) {
  if (!lote) return;
  estado.seleccion.lote = lote;
  if (consultarCodigo) {
    const codigoDirecto = valorDe(lote, ['codigoBarras', 'identificadorCodigo'], null);
    if (codigoDirecto) renderizarCodigoBarras({ codigoBarras: { ...lote, identificador: codigoDirecto } });
    await consultarCodigoBarras(lote);
  }
  await consultarMovimientos({ lote });
}

/* -------------------------------------------------------------------------- */
 /* Actualización tras operaciones confirmadas en otros módulos                */
/* -------------------------------------------------------------------------- */

async function recargarDatosConfirmados() {
  if (!estado.accesoAutorizado) return false;
  const tareas = [
    consultarInsumos({ pagina: estado.paginacion.pagina }),
    consultarResumen(),
    consultarCierre(),
    consultarAlertas(),
    consultarDistribucion({ silencioso: true }),
  ];
  if (estado.seleccion.insumo) {
    tareas.push(consultarLotes({ insumo: estado.seleccion.insumo }));
  }
  if (estado.seleccion.insumo || estado.seleccion.lote) {
    tareas.push(consultarMovimientos({}));
  }
  await Promise.allSettled(tareas);
  return true;
}

/* -------------------------------------------------------------------------- */
 /* Eventos de la interfaz                                                     */
/* -------------------------------------------------------------------------- */

function limpiarVistas() {
  renderizarInsumos();
  renderizarLotes();
  renderizarMovimientos();
  renderizarDistribucion();
  renderizarPaginacion();
  limpiarCodigoBarras();
  renderizarDetalle({});
}

async function limpiarFiltros() {
  dom.formFiltros?.reset();
  estado.seleccion.insumo = null;
  estado.seleccion.lote = null;
  estado.insumos = [];
  estado.lotes = [];
  estado.movimientos = [];
  estado.distribucion = [];
  estado.paginacion = { pagina: 1, total: 0, totalPaginas: 1, tamano: TAMANO_PAGINA, desde: null, hasta: null };
  estado.listas.insumo?.limpiar();
  estado.listas.lote?.limpiar();
  estado.listas.lote?.setDisabled(true);
  limpiarVistas();
  limpiarMensajes();
  await consultarInsumos({ pagina: 1 });
  await consultarResumen();
  await consultarCierre();
}

function vincularEventos() {
  dom.formFiltros?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    consultarInsumos({ pagina: 1 });
  });

  dom.btnLimpiar?.addEventListener('click', (evento) => {
    evento.preventDefault();
    limpiarFiltros();
  });

  dom.btnActualizarInsumos?.addEventListener('click', () => recargarDatosConfirmados());
  dom.btnActualizarLotes?.addEventListener('click', () => consultarLotes({}));
  dom.btnActualizarMovimientos?.addEventListener('click', () => consultarMovimientos({}));
  dom.btnImprimir?.addEventListener('click', () => imprimirEtiqueta());

  dom.btnEntradas?.addEventListener('click', () => consultarMovimientos({
    operacion: OPERACIONES.ENTRADAS_F15,
    tipoMovimientoSolicitado: 'ENTRADA_F15',
  }));
  dom.btnSalidas?.addEventListener('click', () => consultarMovimientos({
    operacion: OPERACIONES.SALIDAS_F15_6C,
    tipoMovimientoSolicitado: 'SALIDA_F15_6C',
  }));
  dom.btnKardex?.addEventListener('click', () => consultarMovimientos({
    operacion: OPERACIONES.KARDEX,
    tipoMovimientoSolicitado: 'KARDEX',
  }));
  dom.btnDistribucion?.addEventListener('click', () => consultarDistribucion());

  dom.pagAnterior?.addEventListener('click', () => {
    if (estado.paginacion.pagina > 1) {
      consultarInsumos({ pagina: estado.paginacion.pagina - 1 });
    }
  });
  dom.pagSiguiente?.addEventListener('click', () => {
    if (estado.paginacion.pagina < estado.paginacion.totalPaginas) {
      consultarInsumos({ pagina: estado.paginacion.pagina + 1 });
    }
  });
  dom.pagTamano?.addEventListener('change', () => consultarInsumos({ pagina: 1 }));

  dom.tablaInsumos?.querySelector('tbody')?.addEventListener('click', (evento) => {
    const boton = evento.target instanceof Element ? evento.target.closest('button[data-app-accion-tabla]') : null;
    if (!boton) return;
    const fila = boton.closest('tr');
    if (!fila) return;
    const insumo = estado.insumos.find((item) => {
      const id = valorDe(item, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null);
      return id !== null && texto(id) === fila.dataset.appIdInsumo;
    });
    if (insumo) seleccionarInsumo(insumo);
  });

  dom.tablaLotes?.querySelector('tbody')?.addEventListener('click', (evento) => {
    const boton = evento.target instanceof Element ? evento.target.closest('button[data-app-accion-tabla]') : null;
    if (!boton) return;
    const fila = boton.closest('tr');
    if (!fila) return;
    const lote = estado.lotes.find((item) => {
      const id = valorDe(item, ['idLote', 'id', 'numeroLote', 'lote', 'numero'], null);
      return id !== null && texto(id) === fila.dataset.appIdLote;
    });
    if (!lote) return;
    if (boton.dataset.appAccionTabla === 'ver-movimientos') {
      seleccionarLote(lote, false);
    } else {
      seleccionarLote(lote);
    }
  });
}

/* -------------------------------------------------------------------------- */
 /* Mensajes de error                                                          */
/* -------------------------------------------------------------------------- */

function mensajeDeError(error) {
  const codigo = normalizarClave(error?.codigo || error?.respuesta?.codigo || error?.code);
  const mensaje = normalizar(error?.message || error?.respuesta?.mensaje || error?.respuesta?.message || error);

  const claveError = normalizar(error?.clave).toLowerCase();
  const claveValida = CONTRATO_CONEXION[claveError] ? claveError : 'insumos';
  if (codigo === 'CONEXION_NO_DISPONIBLE' || codigo === 'METODO_NO_DISPONIBLE') {
    return mensajeConexion(claveValida);
  }

  const mapa = {
    SESION_EXPIRADA: 'La sesión expiró o no es válida. Inicie sesión nuevamente.',
    SESION_INVALIDA: 'La sesión expiró o no es válida. Inicie sesión nuevamente.',
    ACCESO_DENEGADO: 'Acceso denegado: el usuario no cuenta con permisos para consultar este inventario.',
    NO_AUTORIZADO: 'El backend no autoriza esta operación para el usuario actual.',
    INSUMO_NO_EXISTENTE: 'El insumo consultado no existe o no está registrado en Almacén.',
    LOTE_NO_EXISTENTE: 'El lote consultado no existe o no está registrado para el insumo seleccionado.',
    CODIGO_BARRAS_NO_EXISTENTE: 'No existe un código de barras registrado para el lote seleccionado.',
    FILTRO_INVALIDO: 'Uno o más filtros no son válidos para la consulta.',
    FILTROS_INCORRECTOS: 'Uno o más filtros no son válidos para la consulta.',
    PERIODO_INVALIDO: 'El período consultado no es válido.',
    FECHA_INVALIDA: 'Una de las fechas indicadas no es válida.',
    INFORMACION_INCOMPLETA: 'La información devuelta por el backend está incompleta. No se muestran datos estimados.',
    CONSULTA_ERROR: 'No se pudo consultar la información solicitada.',
    CONSULTA_FALLIDA: 'No se pudo consultar la información solicitada.',
    ERROR_IMPRESION: 'No se pudo completar la impresión de la etiqueta existente.',
    OPERACION_RECHAZADA: 'El backend rechazó la operación solicitada.',
    ERROR_SERVIDOR: 'Error del servidor. La operación no fue completada.',
    ERROR_CONEXION: 'Error de conexión. Verifique la disponibilidad del servicio.',
  };
  if (codigo && mapa[codigo]) return mapa[codigo];

  if (/sesion|sesión|expirad/i.test(mensaje)) return 'La sesión expiró o no es válida. Inicie sesión nuevamente.';
  if (/permiso|autoriz|acceso|denegad/i.test(mensaje)) return 'Acceso denegado: el usuario no cuenta con permisos para consultar este inventario.';
  if (/insumo/i.test(mensaje) && /existen|no encontr/i.test(mensaje)) return 'El insumo consultado no existe o no está registrado en Almacén.';
  if (/lote/i.test(mensaje) && /existen|no encontr/i.test(mensaje)) return 'El lote consultado no existe o no está registrado para el insumo seleccionado.';
  if (/filtro/i.test(mensaje)) return 'Uno o más filtros no son válidos para la consulta.';
  if (/periodo|fecha/i.test(mensaje)) return 'El período consultado no es válido.';
  if (/etiqueta|impresion|impresión/i.test(mensaje)) return 'No se pudo completar la impresión de la etiqueta existente.';
  if (/conex|red|network|fetch/i.test(mensaje)) return 'Error de conexión. Verifique la disponibilidad del servicio.';
  if (/servidor|500|intern/i.test(mensaje)) return 'Error del servidor. La operación no fue completada.';
  return mensaje || 'No se pudo completar la operación solicitada.';
}

/* -------------------------------------------------------------------------- */
 /* Inicialización y API mínima de integración                                 */
/* -------------------------------------------------------------------------- */

async function inicializar() {
  cacheDom();
  if (!dom.formFiltros) return;

  vincularEventos();
  limpiarVistas();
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
    consultarInsumos({ pagina: 1 }),
    consultarResumen(),
    consultarCierre(),
    consultarAlertas(),
    consultarDistribucion({ silencioso: true }),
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

/** Exposición mínima para integración; sin caché de datos ni registros simulados. */
window.appInventarioGeneralAlmacen = Object.freeze({
  consultarInsumos: (opciones = {}) => consultarInsumos(opciones),
  seleccionarInsumo: (insumo) => seleccionarInsumo(insumo),
  consultarLotes: (opciones = {}) => consultarLotes(opciones),
  consultarMovimientos: (opciones = {}) => consultarMovimientos(opciones),
  consultarDistribucion: () => consultarDistribucion(),
  consultarCierre: () => consultarCierre(),
  consultarAlertas: () => consultarAlertas(),
  recargarDatosConfirmados: () => recargarDatosConfirmados(),
  identificarCodigoBarras: (codigo) => identificarCodigoBarras(codigo),
  imprimirEtiqueta: () => imprimirEtiqueta(),
  recargarCatalogos: () => cargarCatalogos(),
  obtenerEstado: () => ({
    accesoAutorizado: estado.accesoAutorizado,
    rol: estado.rol,
    departamento: estado.departamento,
    permisos: { ...estado.permisos },
    seleccion: {
      insumo: estado.seleccion.insumo ? { ...estado.seleccion.insumo } : null,
      lote: estado.seleccion.lote ? { ...estado.seleccion.lote } : null,
    },
    paginacion: { ...estado.paginacion },
    ultimoError: estado.ultimoError
      ? { codigo: estado.ultimoError.codigo || null, mensaje: mensajeDeError(estado.ultimoError) }
      : null,
  }),
});
