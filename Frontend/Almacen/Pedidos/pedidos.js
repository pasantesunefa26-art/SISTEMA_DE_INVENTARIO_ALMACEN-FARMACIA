/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Almacen/Pedidos/pedidos.js
 * ----------------------------------------------------------------------------
 * Lógica funcional del módulo Pedidos de Almacén.
 *
 * RESPONSABILIDADES
 * - Comprobar sesión, departamento Almacén, rol y permisos antes de habilitar
 *   la pantalla. SuperAdmin sólo opera con contexto de Almacén confirmado por
 *   el backend. Farmacia queda rechazada. La autorización definitiva la hace
 *   siempre Java/Spring Boot.
 * - Consultar departamentos, servicios, insumos, estados, resumen, historial,
 *   detalle y relación con despachos únicamente mediante la conexión
 *   centralizada de Almacén. No se crean catálogos estáticos ni se conecta a
 *   la base de datos institucional desde este archivo.
 * - Gestionar líneas de insumo con identificadores reales del backend, unidad
 *   de medida informada y cantidades numéricas positivas. No se usan nombres
 *   de insumos como identificadores de registro.
 * - Registrar solicitudes sin descontar existencias, sin reservar inventario,
 *   sin generar lotes, salidas F-15-6C ni despachos confirmados. El descuento
 *   real corresponde a la salida F-15-6C confirmada por el backend.
 * - Respetar fechas efectivas anteriores. La fecha y hora reales de registro,
 *   el responsable, la bitácora y los estados se generan en el servidor.
 *
 * CONTRATO DE INTEGRACIÓN
 *   Único origen de datos:
 *     ../../../conexiones/frontend/almacen.conexion.js
 *
 *   Se resuelve el primer método disponible de cada operación (nombres
 *   candidatos; el backend puede publicar cualquiera de ellos). Si una
 *   operación no existe todavía, se informa la dependencia con un mensaje
 *   claro y NO se simulan pedidos, insumos, departamentos, servicios, estados,
 *   despachos ni cantidades. No se inventan rutas de servicio, no se duplican
 *   solicitudes y no se conecta a la base de datos institucional directamente.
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
const RUTA_MODULO = '/Frontend/Almacen/Pedidos/pedidos.js';
const TAMANO_PAGINA = 20;

/** Códigos explícitos de operación; no son rutas ni puntos de servicio. */
const OPERACIONES = Object.freeze({
  PERMISOS: 'CONSULTAR_PERMISOS_PEDIDOS_ALMACEN',
  CATALOGOS: 'CONSULTAR_CATALOGOS_PEDIDOS_ALMACEN',
  DEPARTAMENTOS: 'CONSULTAR_DEPARTAMENTOS_SOLICITANTES_PEDIDO',
  SERVICIOS: 'CONSULTAR_SERVICIOS_SOLICITANTES_PEDIDO',
  BUSCAR_INSUMOS: 'BUSCAR_INSUMOS_ALMACEN',
  CREAR_INSUMO: 'ABRIR_PROCESO_CREACION_INSUMO_CATALOGOS',
  ESTADOS: 'CONSULTAR_ESTADOS_PEDIDO_ALMACEN',
  RESUMEN: 'CONSULTAR_RESUMEN_PEDIDOS_ALMACEN',
  GUARDAR_PEDIDO: 'REGISTRAR_PEDIDO_ALMACEN',
  ESTADO_OPERACION: 'CONSULTAR_ESTADO_OPERACION_PEDIDO',
  HISTORIAL: 'CONSULTAR_PEDIDOS_ALMACEN',
  DETALLE_PEDIDO: 'CONSULTAR_DETALLE_PEDIDO_ALMACEN',
  DESPACHOS: 'CONSULTAR_DESPACHOS_RELACIONADOS_PEDIDO',
});

/** Nombres candidatos de la conexión centralizada de Almacén. */
const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosPedidosAlmacen',
    'verificarPermisosPedidos',
    'obtenerPermisosAlmacen',
    'consultarPermisosAlmacen',
  ],
  catalogos: [
    'consultarCatalogosPedidosAlmacen',
    'consultarCatalogosAlmacen',
    'obtenerCatalogosPedidos',
  ],
  departamentos: [
    'consultarDepartamentosSolicitantesPedido',
    'consultarDepartamentosAlmacen',
    'listarDepartamentosHospital',
  ],
  servicios: [
    'consultarServiciosSolicitantesPedido',
    'consultarServiciosPorDepartamento',
    'listarServiciosAlmacen',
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
  estados: [
    'consultarEstadosPedidoAlmacen',
    'consultarEstadosPedido',
    'obtenerEstadosPedido',
  ],
  resumen: [
    'consultarResumenPedidosAlmacen',
    'consultarIndicadoresPedidos',
    'obtenerResumenPedidos',
  ],
  guardarPedido: [
    'registrarPedidoAlmacen',
    'guardarPedidoAlmacen',
    'crearPedidoAlmacen',
  ],
  estadoOperacion: [
    'consultarEstadoOperacionPedido',
    'consultarResultadoOperacion',
    'verificarPedidoPorIdempotencia',
  ],
  historial: [
    'consultarPedidosAlmacen',
    'listarPedidosAlmacen',
    'consultarPedidos',
  ],
  detallePedido: [
    'consultarDetallePedidoAlmacen',
    'obtenerDetallePedido',
    'consultarPedidoPorId',
  ],
  despachos: [
    'consultarDespachosRelacionadosPedido',
    'consultarDespachosPorPedido',
  ],
});

/** Claves admitidas como identificadores reales; nunca nombre ni descripción. */
const CLAVES_ID_DEPARTAMENTO = Object.freeze(['id', 'idDepartamento', 'codigoDepartamento', 'codigo', 'clave']);
const CLAVES_ID_SERVICIO = Object.freeze(['id', 'idServicio', 'codigoServicio', 'codigo', 'clave']);
const CLAVES_ID_INSUMO = Object.freeze(['idInsumo', 'id', 'codigoInsumo', 'codigoProducto', 'codigo']);
const CLAVES_ID_PEDIDO = Object.freeze(['idPedido', 'id', 'numeroPedido', 'folio', 'codigoPedido']);
const CLAVES_ESTADO = Object.freeze(['estado', 'nombreEstado', 'descripcion', 'valor', 'estadoPedido']);

/** Contrato del documento html; todos los identificadores existen en él. */
const IDS = Object.freeze({
  mensaje: 'mensaje-pedido',

  btnNuevo: 'btn-nuevo-pedido',
  btnGuardar: 'btn-guardar-pedido',
  btnCancelar: 'btn-cancelar-pedido',
  btnAgregarLinea: 'btn-agregar-linea-pedido',
  btnAgregarInsumo: 'btn-agregar-insumo-pedido',
  btnActualizar: 'btn-actualizar-pedidos',
  btnBuscar: 'btn-buscar-pedidos',
  btnLimpiarFiltros: 'btn-limpiar-filtros-pedidos',
  accesoDespachos: 'acceso-despachos-pedidos',

  formPedido: 'form-pedido',
  formFiltros: 'form-filtros-pedidos',

  resumenActualizado: 'resumen-pedidos-actualizado',
  resumenTotal: 'resumen-total-pedidos',
  resumenPendientes: 'resumen-pedidos-pendientes',
  resumenAtendidos: 'resumen-pedidos-atendidos',
  resumenDespachados: 'resumen-pedidos-despachados',
  resumenFinalizados: 'resumen-pedidos-finalizados',
  resumenAnulados: 'resumen-pedidos-anulados',

  listaDepartamento: 'campo-departamento-pedido',
  errorDepartamento: 'error-departamento-pedido',
  listaServicio: 'campo-servicio-pedido',
  errorServicio: 'error-servicio-pedido',
  solicitante: 'campo-solicitante-pedido',
  fechaPedido: 'campo-fecha-pedido',
  errorFecha: 'error-fecha-pedido',
  contenedorLineas: 'contenedor-lineas-pedido',
  plantillaLinea: 'plantilla-linea-pedido',
  observaciones: 'campo-observaciones-pedido',

  tablaPedidos: 'tabla-pedidos',
  paginacion: 'paginacion-pedidos',
  busqueda: 'busqueda-pedidos',
  filtroDepartamento: 'filtro-departamento-pedido',
  filtroServicio: 'filtro-servicio-pedido',
  filtroInsumo: 'filtro-insumo-pedido',
  filtroCodigo: 'filtro-codigo-pedido',
  filtroFechaInicial: 'filtro-fecha-inicial-pedido',
  filtroFechaFinal: 'filtro-fecha-final-pedido',
  filtroEstado: 'filtro-estado-pedido',
  filtroUsuario: 'filtro-usuario-pedido',

  panelDetalle: 'panel-detalle-pedido',
  panelEstado: 'panel-detalle-pedido-estado',
  panelId: 'panel-detalle-pedido-id',
  panelDepartamento: 'panel-detalle-pedido-departamento',
  panelServicio: 'panel-detalle-pedido-servicio',
  panelSolicitante: 'panel-detalle-pedido-solicitante',
  panelFecha: 'panel-detalle-pedido-fecha',
  panelFechaRegistro: 'panel-detalle-pedido-fecha-registro',
  panelLineas: 'panel-detalle-pedido-lineas',
  panelDespacho: 'panel-detalle-pedido-despacho',

  modal: 'modal-detalle-pedido',
  modalCerrar: 'modal-detalle-pedido-cerrar',
  modalAceptar: 'modal-detalle-pedido-aceptar',
  modalId: 'modal-detalle-pedido-id',
  modalDepartamento: 'modal-detalle-pedido-departamento',
  modalServicio: 'modal-detalle-pedido-servicio',
  modalSolicitante: 'modal-detalle-pedido-solicitante',
  modalFecha: 'modal-detalle-pedido-fecha',
  modalFechaRegistro: 'modal-detalle-pedido-fecha-registro',
  modalEstado: 'modal-detalle-pedido-estado',
  modalObservaciones: 'modal-detalle-pedido-observaciones',
  modalDespacho: 'modal-detalle-pedido-despacho',
  modalTablaLineas: 'modal-detalle-pedido-tabla-lineas',
  modalEstadoCarga: 'modal-detalle-pedido-estado-carga',
});

/** Identificadores únicos por línea; la línea 1 conserva los IDs del contrato. */
const IDS_LINEA = Object.freeze({
  insumo: (numero) => (numero === 1 ? 'campo-insumo-pedido' : `campo-insumo-pedido-${numero}`),
  agregarInsumo: (numero) => (numero === 1 ? 'btn-agregar-insumo-pedido' : `btn-agregar-insumo-pedido-${numero}`),
  codigo: (numero) => `detalle-codigo-insumo-pedido-${numero}`,
  unidad: (numero) => `detalle-unidad-insumo-pedido-${numero}`,
  cantidad: (numero) => (numero === 1 ? 'campo-cantidad-pedido' : `campo-cantidad-pedido-${numero}`),
  observacion: (numero) => `campo-observacion-linea-pedido-${numero}`,
  errorInsumo: (numero) => (numero === 1 ? 'error-insumo-pedido' : `error-insumo-pedido-${numero}`),
  errorCantidad: (numero) => (numero === 1 ? 'error-cantidad-pedido' : `error-cantidad-pedido-${numero}`),
});

const dom = Object.create(null);

const estado = {
  conexion: null,
  conexionDisponible: false,
  accesoAutorizado: false,
  interfazBloqueada: false,
  usuario: null,
  solicitanteBackend: null,
  rol: '',
  departamento: '',
  permisos: {
    puedeConsultar: false,
    puedeGuardarPedido: false,
    puedeCrearInsumo: false,
    puedeVerUsuarios: false,
    contextoAlmacen: false,
    requiereServicio: false,
    permiteInsumosRepetidos: false,
  },
  catalogos: {
    departamentos: [],
    servicios: [],
    estados: [],
    dependenciaServicios: true,
    permiteFechasRetroactivas: true,
    permiteFechasFuturas: true,
  },
  listas: {
    departamento: null,
    servicio: null,
  },
  seleccion: {
    departamento: null,
    servicio: null,
  },
  lineas: [],
  numeroLinea: 1,
  pedidos: [],
  detalle: null,
  paginacion: { pagina: 1, totalPaginas: 1, totalRegistros: 0 },
  operacion: {
    enviando: false,
    guardado: null,
    claveIdempotencia: '',
    pendiente: false,
  },
  creacionInsumoSolicitada: false,
  ultimoError: null,
};

/* -------------------------------------------------------------------------- */
/* Utilidades                                                                 */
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

function identificadorDe(entidad, claves) {
  if (!esObjeto(entidad)) return null;
  for (const clave of claves) {
    const valor = entidad[clave];
    if (valor === undefined || valor === null) continue;
    const limpio = normalizar(valor);
    if (limpio !== '') return limpio;
  }
  return null;
}

function extraerLista(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta;
  if (!esObjeto(respuesta)) return [];
  const candidatos = [
    ...claves,
    'resultados', 'filas', 'registros', 'items', 'data', 'contenido',
    'content', 'lista', 'rows', 'pedidos', 'solicitudes', 'lineas',
    'departamentos', 'servicios', 'insumos', 'estados', 'despachos',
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

function extraerPaginacion(respuesta) {
  const objeto = esObjeto(respuesta)
    ? extraerObjeto(respuesta, ['paginacion', 'meta', 'resultado']) || respuesta
    : {};
  const pagina = Number(valorDe(objeto, ['pagina', 'paginaActual', 'page'], 1));
  const totalPaginas = Number(valorDe(objeto, ['totalPaginas', 'paginas', 'pages'], 1));
  const totalRegistros = Number(valorDe(objeto, ['totalRegistros', 'total', 'count'], 0));
  return {
    pagina: Number.isFinite(pagina) && pagina > 0 ? pagina : 1,
    totalPaginas: Number.isFinite(totalPaginas) && totalPaginas > 0 ? totalPaginas : 1,
    totalRegistros: Number.isFinite(totalRegistros) && totalRegistros >= 0 ? totalRegistros : 0,
  };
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

  dom.tarjetas = Object.create(null);
  base.obtenerElementos('[data-app-indicador]').forEach((elemento) => {
    dom.tarjetas[elemento.dataset.appIndicador] = elemento;
  });
  dom.lineaInicial = base.obtenerElemento('[data-app-linea="1"]', dom.contenedorLineas);
  dom.tablaPedidosCuerpo = dom.tablaPedidos?.querySelector('tbody') || null;
  dom.tablaLineasCuerpo = dom.modalTablaLineas?.querySelector('tbody') || null;
}

function establecerEstadoFormulario(estadoFormulario) {
  if (!dom.formPedido) return;
  dom.formPedido.dataset.appEstado = estadoFormulario;
}

function registroHabilitado(item) {
  if (!esObjeto(item)) return false;
  if (item.activo === false || item.habilitado === false || item.vigente === false) return false;
  const estadoRegistro = normalizarClave(valorDe(item, ['estado', 'situacion'], ''));
  return !['INACTIVO', 'INACTIVA', 'BAJA', 'DESHABILITADO', 'DESHABILITADA', 'ELIMINADO', 'ELIMINADA'].includes(estadoRegistro);
}

/** Estado informado por el backend, tanto en objeto como en texto simple. */
function estadoDe(item) {
  return esObjeto(item) ? valorDe(item, CLAVES_ESTADO, '') : item;
}

/** Filtra únicamente registros ya devueltos por el backend; nunca inventa opciones. */
function filtrarRegistrosLocales(datos, termino) {
  const busqueda = normalizar(termino).toLocaleLowerCase('es-MX');
  const registros = extraerLista(datos).filter(registroHabilitado);
  if (busqueda === '') return registros;
  const claves = [
    'nombre', 'descripcion', 'label', 'valor', 'codigo', 'clave',
    'codigoInsumo', 'codigoProducto', 'estado', 'departamento', 'servicio',
  ];
  return registros.filter((item) => claves.some((clave) =>
    normalizar(valorDe(item, [clave], '')).toLocaleLowerCase('es-MX').includes(busqueda)
  ));
}

/** Aplica la dependencia departamento → servicio informada por el backend. */
function filtrarServiciosPorDepartamento(servicios, idDepartamento) {
  if (!estado.catalogos.dependenciaServicios || idDepartamento === null) return servicios;
  return servicios.filter((item) => {
    const propio = valorDe(item, [
      'idDepartamento', 'departamentoId', 'departamento_id', 'id_departamento',
    ], null);
    return propio === null || texto(propio) === texto(idDepartamento) ||
      valorDe(item, ['departamento'], null) === idDepartamento;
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
    console.warn('[pedidos] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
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
    subsistema: 'PEDIDOS',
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
    solicitudNoOperacionInventario: true,
    descontarExistencias: false,
    reservarInventario: false,
    reservarInsumos: false,
    crearSalidaF15_6C: false,
    crearDespachoConfirmado: false,
    despachoAutomatico: false,
    generarLote: false,
    modificarLotes: false,
    modificarExistenciasDisponibles: false,
    registrarSegundaOperacion: false,
    permitirFechasHistoricas: true,
    permitirFechaRetroactiva: estado.catalogos.permiteFechasRetroactivas !== false,
    limitarFechasALaActual: false,
    noSustituirFechaEfectiva: true,
    conservarFechaEfectivaOriginal: true,
    fechaRegistroGeneradaPorServidor: true,
    noEnviarFechaRegistro: true,
    registrarUsuarioResponsableEnBackend: true,
    registrarBitacoraEnBackend: true,
    identidadSolicitanteBloqueada: true,
    solicitanteNoEditable: true,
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

  [dom.formPedido, dom.formFiltros].forEach((formulario) => {
    if (!formulario) return;
    Array.from(formulario.elements || []).forEach((elemento) => {
      elemento.disabled = estado.interfazBloqueada;
      if (estado.interfazBloqueada) elemento.setAttribute('aria-disabled', 'true');
      else elemento.removeAttribute('aria-disabled');
    });
  });

  [
    dom.btnNuevo, dom.btnGuardar, dom.btnCancelar, dom.btnAgregarLinea,
    dom.btnAgregarInsumo, dom.btnActualizar, dom.btnBuscar,
    dom.btnLimpiarFiltros, dom.accesoDespachos,
  ].forEach((elemento) => {
    if (!elemento) return;
    elemento.disabled = estado.interfazBloqueada;
    if (estado.interfazBloqueada) elemento.setAttribute('aria-disabled', 'true');
    else elemento.removeAttribute('aria-disabled');
  });

  Object.values(estado.listas).forEach((lista) => lista?.setDisabled?.(estado.interfazBloqueada));
  estado.lineas.forEach((linea) => linea.lista?.setDisabled?.(estado.interfazBloqueada));

  if (estado.interfazBloqueada) {
    establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.BLOQUEADO);
  }
}

function aplicarPermisosUI() {
  if (estado.interfazBloqueada) {
    bloquearInterfaz(true);
    return;
  }

  const enviando = estado.operacion.enviando === true;
  const puedeCapturar = estado.accesoAutorizado && estado.permisos.puedeGuardarPedido === true;
  const deshabilitarFormulario = !puedeCapturar || enviando;

  if (dom.formPedido) {
    Array.from(dom.formPedido.elements || []).forEach((elemento) => {
      elemento.disabled = deshabilitarFormulario;
      if (deshabilitarFormulario) elemento.setAttribute('aria-disabled', 'true');
      else elemento.removeAttribute('aria-disabled');
    });
  }

  if (dom.btnGuardar) {
    dom.btnGuardar.disabled = deshabilitarFormulario;
    if (deshabilitarFormulario) dom.btnGuardar.setAttribute('aria-disabled', 'true');
    else dom.btnGuardar.removeAttribute('aria-disabled');
    base.establecerTexto(dom.btnGuardar, enviando ? 'Guardando…' : 'Guardar pedido');
  }

  [dom.btnNuevo, dom.btnCancelar, dom.btnAgregarLinea].forEach((elemento) => {
    if (!elemento) return;
    const deshabilitar = !puedeCapturar || enviando;
    elemento.disabled = deshabilitar;
    if (deshabilitar) elemento.setAttribute('aria-disabled', 'true');
    else elemento.removeAttribute('aria-disabled');
  });

  [
    dom.btnActualizar, dom.btnBuscar, dom.btnLimpiarFiltros,
    dom.accesoDespachos,
  ].forEach((elemento) => {
    if (!elemento) return;
    elemento.disabled = !estado.accesoAutorizado || enviando;
    if (!estado.accesoAutorizado || enviando) elemento.setAttribute('aria-disabled', 'true');
    else elemento.removeAttribute('aria-disabled');
  });

  estado.lineas.forEach((linea) => {
    const mostrar = estado.permisos.puedeCrearInsumo === true &&
      Boolean(resolverMetodo('crearInsumo')) && puedeCapturar;
    if (linea.botonAgregarInsumo) {
      linea.botonAgregarInsumo.hidden = !mostrar;
      linea.botonAgregarInsumo.setAttribute('aria-hidden', mostrar ? 'false' : 'true');
      linea.botonAgregarInsumo.disabled = !mostrar || enviando;
    }
    linea.lista?.setDisabled?.(deshabilitarFormulario);
  });

  estado.listas.departamento?.setDisabled?.(deshabilitarFormulario);
  estado.listas.servicio?.setDisabled?.(
    deshabilitarFormulario ||
    (estado.catalogos.dependenciaServicios && identificadorDe(estado.seleccion.departamento, CLAVES_ID_DEPARTAMENTO) === null)
  );

  establecerEstadoFormulario(
    enviando
      ? formularios.ESTADOS_FORMULARIO.ENVIANDO
      : puedeCapturar
        ? formularios.ESTADOS_FORMULARIO.LISTO
        : formularios.ESTADOS_FORMULARIO.BLOQUEADO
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
        new Error('El acceso desde Farmacia no está autorizado para pedidos de Almacén.'),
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
        new Error('El backend no autoriza la consulta de pedidos de Almacén.'),
        { codigo: 'ACCESO_DENEGADO' }
      );
    }

    estado.accesoAutorizado = true;
    return true;
  } catch (error) {
    estado.ultimoError = error;
    console.error('[pedidos] Error de sesión/acceso:', error);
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
    'puedeConsultar', 'puedeConsultarPedidos', 'puedeVerPedidosAlmacen',
  ]);
  asignar('puedeGuardarPedido', [
    'puedeGuardarPedido', 'puedeCrearPedido', 'puedeRegistrarPedidos',
  ]);
  asignar('puedeCrearInsumo', [
    'puedeCrearInsumo', 'puedeCrearInsumos', 'puedeGestionarCatalogos',
  ]);
  asignar('puedeVerUsuarios', ['puedeVerUsuarios', 'puedeVerResponsables']);
  asignar('contextoAlmacen', [
    'contextoAlmacen', 'contextoAutorizadoAlmacen', 'accesoAlmacenAutorizado',
  ]);
  asignar('requiereServicio', [
    'requiereServicio', 'requiereServicioSolicitante', 'servicioObligatorio',
  ]);
  asignar('permiteInsumosRepetidos', [
    'permiteInsumosRepetidos', 'permitirLineasRepetidas', 'consolidaInsumosRepetidos',
  ]);

  const solicitante = extraerObjeto(objeto, ['solicitante', 'usuario', 'usuarioAutenticado']);
  if (solicitante) estado.solicitanteBackend = solicitante;

  const dependencia = valorDe(objeto, ['dependenciaServicios', 'serviciosDependenDeDepartamento'], undefined);
  if (dependencia !== undefined) estado.catalogos.dependenciaServicios = Boolean(dependencia);

  const retroactiva = valorDe(objeto, ['permiteFechasRetroactivas'], undefined);
  if (retroactiva !== undefined) estado.catalogos.permiteFechasRetroactivas = Boolean(retroactiva);

  const futuras = valorDe(objeto, ['permiteFechasFuturas'], undefined);
  if (futuras !== undefined) estado.catalogos.permiteFechasFuturas = Boolean(futuras);

  if (estado.permisos.puedeConsultar !== true) {
    throw Object.assign(
      new Error('El backend no autoriza la consulta de pedidos de Almacén.'),
      { codigo: 'ACCESO_DENEGADO' }
    );
  }
}

function actualizarSolicitante() {
  const origen = estado.solicitanteBackend || estado.usuario || {};
  const nombre = valorDe(origen, [
    'nombreCompleto', 'nombre', 'nombreUsuario', 'usuario', 'usuarioNombre',
  ], '');
  base.establecerTexto(
    dom.solicitante,
    normalizar(nombre) !== ''
      ? texto(nombre)
      : 'Identidad pendiente de confirmación del backend'
  );
  if (dom.solicitante) {
    dom.solicitante.dataset.appOrigen = 'backend';
    dom.solicitante.setAttribute('aria-readonly', 'true');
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
      'id', 'idEstado', 'codigo', 'clave', 'estado', 'nombre', 'descripcion', 'valor',
    ], null);
    if (valor === null || valor === undefined || normalizar(valor) === '') return;
    const clave = texto(valor);
    if (vistos.has(clave)) return;
    vistos.add(clave);
    opciones.push(crearElemento('option', {
      texto: mostrarValor(valorDe(item, [
        'nombre', 'descripcion', 'label', 'valor', 'codigo', 'estado',
      ], valor)),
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

  estado.catalogos.departamentos = extraerLista(objeto, ['departamentos', 'departamentosSolicitantes'])
    .filter(registroHabilitado);
  estado.catalogos.servicios = extraerLista(objeto, ['servicios', 'serviciosSolicitantes', 'serviciosHospitalarios'])
    .filter(registroHabilitado);
  estado.catalogos.estados = extraerLista(objeto, ['estados', 'estadosPedido'])
    .filter(registroHabilitado)
    .filter((item) => normalizar(estadoDe(item)) !== '');

  if (!estado.catalogos.departamentos.length && resolverMetodo('departamentos')) {
    try {
      estado.catalogos.departamentos = await consultarListaBackend(
        'departamentos', OPERACIONES.DEPARTAMENTOS, ['departamentos']
      );
    } catch (error) {
      estado.ultimoError = error;
      mostrarError(mensajeDeError(error));
    }
  }

  if (!estado.catalogos.servicios.length && resolverMetodo('servicios')) {
    try {
      estado.catalogos.servicios = await consultarListaBackend(
        'servicios', OPERACIONES.SERVICIOS, ['servicios'],
        { incluirTodosLosDepartamentos: true }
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
        .filter(registroHabilitado)
        .filter((item) => normalizar(estadoDe(item)) !== '');
    } catch (error) {
      estado.ultimoError = error;
      mostrarError(mensajeDeError(error));
    }
  }

  const dependencia = valorDe(objeto, ['dependenciaServicios', 'serviciosDependenDeDepartamento'], undefined);
  if (dependencia !== undefined) estado.catalogos.dependenciaServicios = Boolean(dependencia);
  const retroactiva = valorDe(objeto, ['permiteFechasRetroactivas'], undefined);
  if (retroactiva !== undefined) estado.catalogos.permiteFechasRetroactivas = Boolean(retroactiva);
  const futuras = valorDe(objeto, ['permiteFechasFuturas'], undefined);
  if (futuras !== undefined) estado.catalogos.permiteFechasFuturas = Boolean(futuras);

  poblarSelect(IDS.filtroDepartamento, estado.catalogos.departamentos, 'Todos los departamentos registrados');
  poblarSelect(IDS.filtroEstado, estado.catalogos.estados, 'Todos los estados informados por el backend');
  await actualizarFiltrosServicio();

  if (!estado.catalogos.departamentos.length || !estado.catalogos.servicios.length) {
    mostrarAdvertencia('El backend no devolvió departamentos o servicios registrados. No se muestran opciones estáticas.');
  }
}

function proveedorDepartamentos() {
  return async ({ query }) => {
    if (!estado.accesoAutorizado) return [];
    const termino = texto(query);
    if (!resolverMetodo('departamentos')) {
      return filtrarRegistrosLocales(estado.catalogos.departamentos, termino);
    }
    const respuesta = await invocarConexion('departamentos', contextoBackend({
      operacion: OPERACIONES.DEPARTAMENTOS,
      busqueda: termino,
      nombre: termino,
      soloHabilitados: true,
    }));
    return extraerLista(respuesta, ['departamentos']).filter(registroHabilitado);
  };
}

function proveedorServicios() {
  return async ({ query }) => {
    if (!estado.accesoAutorizado) return [];
    const idDepartamento = identificadorDe(estado.seleccion.departamento, CLAVES_ID_DEPARTAMENTO);
    if (estado.catalogos.dependenciaServicios && idDepartamento === null) return [];
    const termino = texto(query);
    if (!resolverMetodo('servicios')) {
      return filtrarServiciosPorDepartamento(
        filtrarRegistrosLocales(estado.catalogos.servicios, termino),
        idDepartamento
      );
    }

    const respuesta = await invocarConexion('servicios', contextoBackend({
      operacion: OPERACIONES.SERVICIOS,
      busqueda: termino,
      nombre: termino,
      idDepartamento,
      filtrarPorDepartamento: estado.catalogos.dependenciaServicios,
      soloHabilitados: true,
    }));
    const servicios = extraerLista(respuesta, ['servicios']).filter(registroHabilitado);
    return filtrarServiciosPorDepartamento(servicios, idDepartamento);
  };
}

function proveedorInsumos() {
  return async ({ query }) => {
    if (!estado.accesoAutorizado) return [];
    if (!resolverMetodo('insumos')) return [];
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
  };
}

function datosComunesInsumo() {
  return {
    tipo: 'insumos',
    placeholder: 'Buscar insumo por nombre, descripción o código…',
    mostrarBotonAgregar: false,
    getId: (item) => identificadorDe(item, CLAVES_ID_INSUMO),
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
    onError: (error) => mostrarError(mensajeDeError(error)),
  };
}

function inicializarListasPrincipales() {
  if (!estado.accesoAutorizado) return;

  if (dom.listaDepartamento && typeof listasBuscables.crearListaDepartamentos === 'function') {
    estado.listas.departamento = listasBuscables.crearListaDepartamentos({
      elemento: dom.listaDepartamento,
      tipo: 'departamentos',
      placeholder: 'Buscar departamento solicitante registrado…',
      mostrarBotonAgregar: false,
      getId: (item) => identificadorDe(item, CLAVES_ID_DEPARTAMENTO),
      getLabel: (item) => mostrarValor(valorDe(item, [
        'nombre', 'descripcion', 'departamento', 'label',
      ], '')),
      getCodigo: (item) => mostrarValor(valorDe(item, ['codigo', 'clave'], '')),
      getDetalle: (item) => mostrarValor(valorDe(item, ['descripcion', 'tipo'], '')),
      buscarProvider: proveedorDepartamentos(),
      onSeleccion: (item) => seleccionarDepartamento(item),
      onError: (error) => mostrarError(mensajeDeError(error)),
    });

    // Si el usuario empieza a buscar otro departamento, la selección de servicio
    // anterior deja de ser válida y se limpia antes de volver a consultar.
    estado.listas.departamento?.input?.addEventListener('input', () => {
      limpiarSeleccionServicio();
      actualizarDependenciaServicio(false);
    });
  }

  if (dom.listaServicio && typeof listasBuscables.crearListaServicios === 'function') {
    estado.listas.servicio = listasBuscables.crearListaServicios({
      elemento: dom.listaServicio,
      tipo: 'servicios',
      placeholder: estado.catalogos.dependenciaServicios
        ? 'Seleccione primero el departamento…'
        : 'Buscar servicio solicitante registrado…',
      mostrarBotonAgregar: false,
      getId: (item) => identificadorDe(item, CLAVES_ID_SERVICIO),
      getLabel: (item) => mostrarValor(valorDe(item, [
        'nombre', 'descripcion', 'servicio', 'label',
      ], '')),
      getCodigo: (item) => mostrarValor(valorDe(item, ['codigo', 'clave'], '')),
      getDetalle: (item) => mostrarValor(valorDe(item, ['departamento', 'descripcion', 'tipo'], '')),
      buscarProvider: proveedorServicios(),
      onSeleccion: (item) => seleccionarServicio(item),
      onError: (error) => mostrarError(mensajeDeError(error)),
    });
  }

  actualizarDependenciaServicio(false);
}

function seleccionarDepartamento(departamento) {
  if (!esObjeto(departamento)) return false;
  estado.seleccion.departamento = departamento;
  base.establecerTexto(dom.errorDepartamento, '');
  limpiarSeleccionServicio();
  actualizarDependenciaServicio(true);
  actualizarFiltrosServicio();
  return true;
}

function seleccionarServicio(servicio) {
  if (!esObjeto(servicio)) return false;
  estado.seleccion.servicio = servicio;
  base.establecerTexto(dom.errorServicio, '');
  return true;
}

function limpiarSeleccionServicio() {
  estado.seleccion.servicio = null;
  estado.listas.servicio?.limpiar?.();
  base.establecerTexto(dom.errorServicio, '');
}

function actualizarDependenciaServicio(recargar) {
  const idDepartamento = identificadorDe(estado.seleccion.departamento, CLAVES_ID_DEPARTAMENTO);
  const lista = estado.listas.servicio;
  if (!lista) return;

  lista.setContexto({ idDepartamento });
  if (estado.catalogos.dependenciaServicios && idDepartamento === null) {
    lista.setItems([]);
    lista.setDisabled(true);
    return;
  }

  lista.setDisabled(estado.interfazBloqueada);
  if (recargar) {
    lista.ejecutarBusqueda('');
  }
}

async function actualizarFiltrosServicio() {
  const idDepartamento = normalizar(valorInput(IDS.filtroDepartamento));
  if (!idDepartamento || !estado.catalogos.dependenciaServicios) {
    poblarSelect(IDS.filtroServicio, estado.catalogos.servicios, 'Todos los servicios registrados');
    return true;
  }
  if (!resolverMetodo('servicios')) {
    poblarSelect(IDS.filtroServicio, estado.catalogos.servicios, 'Todos los servicios registrados');
    return true;
  }

  try {
    const servicios = await consultarListaBackend(
      'servicios', OPERACIONES.SERVICIOS, ['servicios'],
      { idDepartamento, filtrarPorDepartamento: true }
    );
    poblarSelect(IDS.filtroServicio, servicios, 'Todos los servicios registrados');
    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Líneas de pedido                                                           */
/* -------------------------------------------------------------------------- */

function idsLinea(numero) {
  return {
    insumo: IDS_LINEA.insumo(numero),
    agregarInsumo: IDS_LINEA.agregarInsumo(numero),
    codigo: IDS_LINEA.codigo(numero),
    unidad: IDS_LINEA.unidad(numero),
    cantidad: IDS_LINEA.cantidad(numero),
    observacion: IDS_LINEA.observacion(numero),
    errorInsumo: IDS_LINEA.errorInsumo(numero),
    errorCantidad: IDS_LINEA.errorCantidad(numero),
  };
}

function configurarLinea(numero, elemento, dinamica) {
  const ids = idsLinea(numero);
  if (dinamica) {
    elemento.id = elemento.id || `linea-pedido-${numero}`;
    elemento.dataset.appLinea = String(numero);
    const titulo = elemento.querySelector('.app-almacen-pedidos-linea-titulo');
    if (titulo) base.establecerTexto(titulo, `Línea ${numero}`);

    const contenedorInsumo = elemento.querySelector('[data-app-grupo="insumo"] .app-lista-buscable');
    if (contenedorInsumo) contenedorInsumo.id = ids.insumo;
    const botonAgregar = elemento.querySelector('[data-app-accion="crear-insumo-autorizado"]');
    if (botonAgregar) botonAgregar.id = ids.agregarInsumo;
    const codigo = elemento.querySelector('[data-app-grupo="insumo"] ~ .app-campo output');
    if (codigo) codigo.id = ids.codigo;
    const unidad = elemento.querySelectorAll('output')[1];
    if (unidad) unidad.id = ids.unidad;
    const cantidad = elemento.querySelector('[data-app-grupo="cantidad"] input');
    if (cantidad) {
      cantidad.id = ids.cantidad;
      const etiqueta = elemento.querySelector('[data-app-grupo="cantidad"] label');
      if (etiqueta) etiqueta.setAttribute('for', ids.cantidad);
    }
    const observacion = elemento.querySelector('.app-almacen-pedidos-linea-observacion input');
    if (observacion) observacion.id = ids.observacion;
    const mensajes = elemento.querySelectorAll('.app-campo__mensaje');
    if (mensajes[0]) mensajes[0].id = ids.errorInsumo;
    if (mensajes[1]) mensajes[1].id = ids.errorCantidad;

    elemento.querySelectorAll('[data-app-linea]').forEach((nodo) => {
      nodo.dataset.appLinea = String(numero);
    });
  }

  const contenedorInsumo = base.obtenerElementoPorId(ids.insumo, elemento) ||
    elemento.querySelector('[data-app-grupo="insumo"] .app-lista-buscable');
  const cantidad = base.obtenerElementoPorId(ids.cantidad, elemento) ||
    elemento.querySelector('[data-app-grupo="cantidad"] input');
  const observacion = base.obtenerElementoPorId(ids.observacion, elemento) ||
    elemento.querySelector('.app-almacen-pedidos-linea-observacion input');

  const linea = {
    numero,
    elemento,
    ids,
    contenedorInsumo,
    botonAgregarInsumo: base.obtenerElementoPorId(ids.agregarInsumo, elemento) ||
      elemento.querySelector('[data-app-accion="crear-insumo-autorizado"]'),
    codigo: base.obtenerElementoPorId(ids.codigo, elemento),
    unidad: base.obtenerElementoPorId(ids.unidad, elemento),
    cantidad,
    observacion,
    errorInsumo: base.obtenerElementoPorId(ids.errorInsumo, elemento) ||
      elemento.querySelector('[data-app-grupo="insumo"] .app-campo__mensaje'),
    errorCantidad: base.obtenerElementoPorId(ids.errorCantidad, elemento) ||
      elemento.querySelector('[data-app-grupo="cantidad"] .app-campo__mensaje'),
    grupoInsumo: contenedorInsumo?.closest('.app-campo') || null,
    grupoCantidad: cantidad?.closest('.app-campo') || null,
    lista: null,
    insumo: null,
  };

  estado.lineas = estado.lineas.filter((item) => item.numero !== numero);
  estado.lineas.push(linea);
  estado.lineas.sort((a, b) => a.numero - b.numero);
  return linea;
}

function inicializarListaInsumoLinea(linea) {
  if (!linea.contenedorInsumo || typeof listasBuscables.crearListaInsumos !== 'function') return null;
  const configuracion = datosComunesInsumo();
  linea.lista = listasBuscables.crearListaInsumos({
    ...configuracion,
    elemento: linea.contenedorInsumo,
    onSeleccion: (item) => seleccionarInsumoEnLinea(linea, item),
  });
  return linea.lista;
}

function seleccionarInsumoEnLinea(linea, insumo) {
  if (!esObjeto(insumo)) return false;
  const idInsumo = identificadorDe(insumo, CLAVES_ID_INSUMO);
  if (idInsumo === null) {
    mostrarError('El insumo devuelto por el backend no tiene un identificador válido. No se usará el nombre como identificador.');
    linea.lista?.limpiar?.();
    return false;
  }

  const duplicado = estado.lineas.some((otra) =>
    otra !== linea &&
    identificadorDe(otra.insumo, CLAVES_ID_INSUMO) === idInsumo
  );
  if (duplicado && estado.permisos.permiteInsumosRepetidos !== true) {
    mostrarAdvertencia('El insumo ya está en otra línea del pedido. No se agregó una línea duplicada.');
    linea.lista?.limpiar?.();
    linea.insumo = null;
    base.establecerTexto(linea.codigo, '—');
    base.establecerTexto(linea.unidad, '—');
    return false;
  }

  linea.insumo = insumo;
  base.establecerTexto(linea.codigo, valorDe(insumo, ['codigoInsumo', 'codigoProducto', 'codigo'], '—'));
  base.establecerTexto(linea.unidad, valorDe(insumo, ['unidadMedida', 'unidad'], '—'));
  base.establecerTexto(linea.errorInsumo, '');
  if (linea.grupoInsumo) linea.grupoInsumo.removeAttribute('data-app-invalido');
  return true;
}

function crearLineaPedido() {
  if (!estado.accesoAutorizado || estado.permisos.puedeGuardarPedido !== true) {
    mostrarError('No cuenta con permiso para capturar pedidos de Almacén.');
    return null;
  }
  if (!dom.plantillaLinea || !dom.plantillaLinea.content) return null;

  estado.numeroLinea += 1;
  const fragmento = dom.plantillaLinea.content.cloneNode(true);
  const elemento = fragmento.querySelector('article');
  if (!elemento) return null;

  const linea = configurarLinea(estado.numeroLinea, elemento, true);
  dom.contenedorLineas.append(fragmento);
  inicializarListaInsumoLinea(linea);
  aplicarPermisosUI();
  linea.lista?.setDisabled?.(false);
  return linea;
}

function quitarLineaPedido(numero) {
  if (numero === 1) {
    mostrarAdvertencia('La primera línea del pedido no se puede retirar; puede limpiarla para capturar otro insumo.');
    return false;
  }
  const linea = estado.lineas.find((item) => item.numero === numero);
  if (!linea) return false;
  linea.elemento.remove();
  estado.lineas = estado.lineas.filter((item) => item.numero !== numero);
  return true;
}

function limpiarLinea(linea) {
  if (!linea) return;
  linea.insumo = null;
  linea.lista?.limpiar?.();
  if (linea.cantidad) linea.cantidad.value = '';
  if (linea.observacion) linea.observacion.value = '';
  base.establecerTexto(linea.codigo, '—');
  base.establecerTexto(linea.unidad, '—');
  base.establecerTexto(linea.errorInsumo, '');
  base.establecerTexto(linea.errorCantidad, '');
  if (linea.grupoInsumo) linea.grupoInsumo.removeAttribute('data-app-invalido');
  if (linea.grupoCantidad) linea.grupoCantidad.removeAttribute('data-app-invalido');
  if (linea.cantidad) linea.cantidad.removeAttribute('aria-invalid');
}

/* -------------------------------------------------------------------------- */
/* Validación y construcción del pedido                                       */
/* -------------------------------------------------------------------------- */

function aplicarResultadoCampo(grupo, mensaje, resultado) {
  if (mensaje) base.establecerTexto(mensaje, resultado?.mensaje || '');
  if (!grupo) return;
  if (resultado?.valido === false) {
    grupo.dataset.appInvalido = 'true';
    const control = grupo.querySelector('input, select, textarea, .app-lista-buscable__input');
    control?.setAttribute('aria-invalid', 'true');
  } else {
    grupo.removeAttribute('data-app-invalido');
    grupo.querySelectorAll('[aria-invalid="true"]').forEach((elemento) => elemento.removeAttribute('aria-invalid'));
  }
}

function limpiarValidacionesPedido() {
  aplicarResultadoCampo(
    base.obtenerElementoPorId('grupo-departamento-pedido'),
    dom.errorDepartamento,
    { valido: true, mensaje: '' }
  );
  aplicarResultadoCampo(
    base.obtenerElementoPorId('grupo-servicio-pedido'),
    dom.errorServicio,
    { valido: true, mensaje: '' }
  );
  aplicarResultadoCampo(
    base.obtenerElementoPorId('grupo-fecha-pedido'),
    dom.errorFecha,
    { valido: true, mensaje: '' }
  );
  estado.lineas.forEach(limpiarLinea);
}

function validarFormularioPedido() {
  const errores = [];

  const idDepartamento = identificadorDe(estado.seleccion.departamento, CLAVES_ID_DEPARTAMENTO);
  if (idDepartamento === null) {
    const resultado = validaciones.resultadoInvalido(
      IDS.listaDepartamento,
      'DEPARTAMENTO_NO_EXISTENTE',
      'Seleccione un departamento registrado y habilitado.'
    );
    aplicarResultadoCampo(base.obtenerElementoPorId('grupo-departamento-pedido'), dom.errorDepartamento, resultado);
    errores.push(resultado);
  } else {
    aplicarResultadoCampo(base.obtenerElementoPorId('grupo-departamento-pedido'), dom.errorDepartamento, { valido: true, mensaje: '' });
  }

  const idServicio = identificadorDe(estado.seleccion.servicio, CLAVES_ID_SERVICIO);
  const servicioRequerido = estado.permisos.requiereServicio === true;
  if (idServicio === null && servicioRequerido) {
    const resultado = validaciones.resultadoInvalido(
      IDS.listaServicio,
      'SERVICIO_NO_RELACIONADO',
      'Seleccione un servicio registrado y relacionado con el departamento.'
    );
    aplicarResultadoCampo(base.obtenerElementoPorId('grupo-servicio-pedido'), dom.errorServicio, resultado);
    errores.push(resultado);
  } else if (idServicio === null && estado.catalogos.dependenciaServicios && idDepartamento === null) {
    const resultado = validaciones.resultadoInvalido(
      IDS.listaServicio,
      'SERVICIO_NO_RELACIONADO',
      'Seleccione primero el departamento antes de consultar el servicio.'
    );
    aplicarResultadoCampo(base.obtenerElementoPorId('grupo-servicio-pedido'), dom.errorServicio, resultado);
    errores.push(resultado);
  } else {
    aplicarResultadoCampo(base.obtenerElementoPorId('grupo-servicio-pedido'), dom.errorServicio, { valido: true, mensaje: '' });
  }

  const fecha = validaciones.validarFechaEfectiva(valorInput(IDS.fechaPedido), {
    campo: IDS.fechaPedido,
    etiqueta: 'fecha efectiva del pedido',
    permitirRetroactiva: estado.catalogos.permiteFechasRetroactivas !== false,
    permitirFutura: estado.catalogos.permiteFechasFuturas !== false,
    mensaje: 'La fecha efectiva del pedido no es válida.',
  });
  aplicarResultadoCampo(base.obtenerElementoPorId('grupo-fecha-pedido'), dom.errorFecha, fecha);
  if (!fecha.valido) errores.push(fecha);

  const lineasValidas = [];
  estado.lineas.forEach((linea) => {
    const idInsumo = identificadorDe(linea.insumo, CLAVES_ID_INSUMO);
    if (idInsumo === null) {
      const resultado = validaciones.resultadoInvalido(
        linea.ids.insumo,
        'INSUMO_INEXISTENTE',
        `Seleccione un insumo registrado en la línea ${linea.numero}.`
      );
      aplicarResultadoCampo(linea.grupoInsumo, linea.errorInsumo, resultado);
      errores.push(resultado);
    } else {
      aplicarResultadoCampo(linea.grupoInsumo, linea.errorInsumo, { valido: true, mensaje: '' });
    }

    const unidad = mostrarValor(valorDe(linea.insumo, ['unidadMedida', 'unidad'], ''));
    const entero = valorDe(linea.insumo, ['unidadEntera', 'soloEnteros', 'permiteDecimales'], undefined) === false ||
      valorDe(linea.insumo, ['unidadEntera', 'soloEnteros'], false) === true;
    const decimales = Number(valorDe(linea.insumo, ['decimalesPermitidos'], 3));
    const cantidad = validaciones.validarCantidadPositiva(linea.cantidad?.value, {
      campo: linea.ids.cantidad,
      etiqueta: `línea ${linea.numero}${unidad !== '—' ? ` (${unidad})` : ''}`,
      entero,
      decimales: Number.isFinite(decimales) ? decimales : 3,
      mensaje: `La cantidad de la línea ${linea.numero} debe ser numérica, positiva y compatible con la unidad de medida.`,
    });
    aplicarResultadoCampo(linea.grupoCantidad, linea.errorCantidad, cantidad);
    if (!cantidad.valido) errores.push(cantidad);

    if (idInsumo !== null && cantidad.valido) {
      lineasValidas.push({
        numero: linea.numero,
        idInsumo,
        codigoInsumo: mostrarValor(valorDe(linea.insumo, ['codigoInsumo', 'codigoProducto', 'codigo'], '')),
        unidadMedida: unidad === '—' ? '' : unidad,
        cantidadSolicitada: cantidad.valor,
        observacion: normalizar(linea.observacion?.value),
      });
    }
  });

  if (lineasValidas.length === 0) {
    errores.push(validaciones.resultadoInvalido(
      IDS.contenedorLineas,
      'INFORMACION_INCOMPLETA',
      'Debe capturar al menos una línea con insumo y cantidad válidos.'
    ));
  }

  if (errores.length > 0) {
    return { valido: false, errores, datos: null };
  }

  const duplicados = new Set();
  const vistos = new Set();
  lineasValidas.forEach((linea) => {
    if (vistos.has(linea.idInsumo)) duplicados.add(linea.idInsumo);
    vistos.add(linea.idInsumo);
  });
  if (duplicados.size > 0 && estado.permisos.permiteInsumosRepetidos !== true) {
    return {
      valido: false,
      errores: [validaciones.resultadoInvalido(
        IDS.contenedorLineas,
        'PEDIDO_DUPLICADO',
        'Hay líneas repetidas del mismo insumo. Consolide la cantidad o verifique con el backend si el procedimiento permite líneas separadas.'
      )],
      datos: null,
    };
  }

  return {
    valido: true,
    errores: [],
    datos: {
      idDepartamento,
      idServicio,
      departamento: estado.seleccion.departamento,
      servicio: estado.seleccion.servicio,
      fechaEfectiva: fecha.valor,
      observaciones: normalizar(valorInput(IDS.observaciones)),
      idUsuario: identificadorUsuario(),
      lineas: lineasValidas,
    },
  };
}

function resumenParaConfirmacion(datos) {
  const lineas = datos.lineas.map((linea) =>
    `• ${mostrarValor(valorDe(linea, ['descripcion', 'nombre', 'codigoInsumo', 'idInsumo'], ''))}: ${base.formatearCantidad(linea.cantidadSolicitada)} ${mostrarValor(linea.unidadMedida)}`
  );
  return [
    `Departamento: ${mostrarValor(valorDe(datos.departamento, ['nombre', 'descripcion'], datos.idDepartamento))}`,
    `Servicio: ${mostrarValor(valorDe(datos.servicio, ['nombre', 'descripcion'], datos.idServicio))}`,
    `Fecha efectiva: ${mostrarValor(datos.fechaEfectiva)}`,
    `Líneas: ${datos.lineas.length}`,
    ...lineas,
    datos.observaciones ? `Observaciones: ${datos.observaciones}` : '',
    'El registro no descontará existencias, no reservará inventario y no creará salidas ni despachos.',
    'La fecha y hora reales de registro y el responsable serán generados por el backend.',
  ].filter(Boolean).join('\n');
}

function construirClaveIdempotencia(datos) {
  return [
    'PEDIDO_ALMACEN',
    datos.idDepartamento,
    datos.idServicio,
    datos.fechaEfectiva,
    datos.idUsuario,
    ...datos.lineas.map((linea) => `${linea.idInsumo}:${linea.cantidadSolicitada}`),
  ].map((valor) => normalizar(valor)).filter(Boolean).join('|');
}

/* -------------------------------------------------------------------------- */
/* Registro del pedido                                                        */
/* -------------------------------------------------------------------------- */

function respuestaEsPedidoGuardado(respuesta) {
  const objeto = extraerObjeto(respuesta, ['pedido', 'resultado', 'registro']) || {};
  if (objeto.ok === false || objeto.guardado === false || objeto.registrado === false || objeto.error) {
    return false;
  }
  const id = identificadorDe(objeto, CLAVES_ID_PEDIDO);
  return id !== null || objeto.guardado === true || objeto.registrado === true;
}

function extraerPedidoGuardado(respuesta) {
  return extraerObjeto(respuesta, ['pedido', 'registro', 'resultado']) || extraerObjeto(respuesta) || {};
}

function esErrorDeConexion(error) {
  const codigo = normalizarClave(error?.codigo || error?.code || error?.respuesta?.codigo);
  return [
    'ERROR_CONEXION', 'FALLO_CONEXION', 'NETWORK_ERROR', 'TIMEOUT',
    'TIEMPO_AGOTADO', 'CONEXION_PERDIDA',
  ].includes(codigo);
}

async function verificarOperacionPendiente(claveIdempotencia) {
  estado.operacion.pendiente = true;
  if (!resolverMetodo('estadoOperacion')) {
    estado.operacion.pendiente = false;
    mostrarError(`${mensajeConexion('estadoOperacion')} No se reenviará el pedido para evitar un duplicado.`);
    return false;
  }

  try {
    const respuesta = await invocarConexion('estadoOperacion', contextoBackend({
      operacion: OPERACIONES.ESTADO_OPERACION,
      claveIdempotencia,
      consultarEstadoAntesDeReintentar: true,
      reenviarSoloSiBackendAutoriza: false,
      duplicarPedido: false,
    }));
    if (respuestaEsPedidoGuardado(respuesta)) {
      await procesarPedidoGuardado(respuesta);
      return true;
    }
    estado.operacion.pendiente = false;
    const puedeReintentar = valorDe(respuesta, [
      'puedeReintentar', 'permitirReintento', 'reintentoAutorizado',
    ], false) === true;
    mostrarAdvertencia(
      puedeReintentar
        ? 'El backend no encontró el pedido y autoriza un nuevo intento. Revise los datos y vuelva a guardarlo explícitamente.'
        : 'La conexión se perdió después del envío. El backend no confirmó el pedido; no se reenviará automáticamente.'
    );
    return false;
  } catch (error) {
    estado.ultimoError = error;
    estado.operacion.pendiente = false;
    mostrarError(`${mensajeDeError(error)} No se reenviará el pedido para evitar un duplicado.`);
    return false;
  }
}

async function procesarPedidoGuardado(respuesta) {
  const pedido = extraerPedidoGuardado(respuesta);
  const idPedido = identificadorDe(pedido, CLAVES_ID_PEDIDO);
  estado.operacion.guardado = pedido;
  estado.operacion.pendiente = false;
  estado.detalle = pedido;

  mostrarExito(
    idPedido !== null
      ? `El pedido ${idPedido} fue registrado por el backend. No se modificó el inventario.`
      : 'El backend registró el pedido. No se modificó el inventario.'
  );
  renderizarPanelDetalle(pedido);
  establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.EXITO);

  await Promise.allSettled([
    consultarHistorial({ pagina: 1, omitirFiltros: true, silencioso: true }),
    consultarResumen({ silencioso: true }),
  ]);
  await reiniciarFormulario({ forzar: true, silencioso: true });
  return pedido;
}

async function guardarPedido(evento) {
  if (evento) evento.preventDefault();

  if (!estado.accesoAutorizado) {
    mostrarError('Su sesión no permite registrar pedidos de Almacén.');
    return false;
  }
  if (estado.permisos.puedeGuardarPedido !== true) {
    mostrarError('El backend no autoriza el registro de pedidos para el usuario actual.');
    return false;
  }
  if (estado.operacion.enviando) return false;
  if (!resolverMetodo('guardarPedido')) {
    mostrarError(mensajeConexion('guardarPedido'));
    return false;
  }

  establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.VALIDANDO);
  const validacion = validarFormularioPedido();
  if (!validacion.valido) {
    const primerError = validaciones.obtenerPrimerError({ errores: validacion.errores });
    mostrarError(primerError?.mensaje || 'Revise los campos marcados antes de continuar.');
    validaciones.enfocarPrimerError(dom.formPedido);
    establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.ERROR);
    return false;
  }

  const datos = validacion.datos;
  const confirmado = await formularios.solicitarConfirmacion({
    titulo: 'Confirmar pedido de Almacén',
    mensaje: '¿Confirma el registro de la solicitud con los datos revisados?',
    detalle: resumenParaConfirmacion(datos),
    textoConfirmar: 'Registrar pedido',
    textoCancelar: 'Revisar solicitud',
    tipo: 'info',
  });
  if (!confirmado) return false;

  const claveIdempotencia = construirClaveIdempotencia(datos);
  estado.operacion.enviando = true;
  estado.operacion.claveIdempotencia = claveIdempotencia;
  aplicarPermisosUI();

  try {
    const respuesta = await invocarConexion('guardarPedido', contextoBackend({
      operacion: OPERACIONES.GUARDAR_PEDIDO,
      ...datos,
      idDepartamento: datos.idDepartamento,
      idServicio: datos.idServicio,
      fechaEfectiva: datos.fechaEfectiva,
      observaciones: datos.observaciones,
      lineas: datos.lineas.map((linea) => ({
        idInsumo: linea.idInsumo,
        codigoInsumo: linea.codigoInsumo,
        unidadMedida: linea.unidadMedida,
        cantidadSolicitada: linea.cantidadSolicitada,
        observacion: linea.observacion,
      })),
      idempotencia: {
        claveNegocio: claveIdempotencia,
        claveIdempotencia,
        tipo: 'PEDIDO_ALMACEN',
        consultarEstadoAntesDeReintentar: true,
        reutilizarSiExiste: true,
        reenviarSoloSiBackendAutoriza: false,
      },
      verificarDuplicados: true,
      duplicarPedido: false,
      solicitudNoOperacionInventario: true,
      descontarExistencias: false,
      reservarInventario: false,
      crearSalidaF15_6C: false,
      crearDespachoConfirmado: false,
      generarLote: false,
      modificarExistenciasDisponibles: false,
      registrarBitacoraEnBackend: true,
      registrarUsuarioResponsableEnBackend: true,
      generarFechaRegistroEnServidor: true,
      conservarFechaEfectivaOriginal: true,
      permitirFechaRetroactiva: true,
      respuestaDebeIncluirPedidoRegistrado: true,
    }));

    if (!respuestaEsPedidoGuardado(respuesta)) {
      throw Object.assign(
        new Error('El backend no confirmó el registro del pedido. No se mostrará como guardado.'),
        { codigo: 'OPERACION_NO_CONFIRMADA' }
      );
    }

    await procesarPedidoGuardado(respuesta);
    return true;
  } catch (error) {
    estado.ultimoError = error;
    if (esErrorDeConexion(error)) {
      await verificarOperacionPendiente(claveIdempotencia);
    } else {
      mostrarError(mensajeDeError(error));
      establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.ERROR);
    }
    return false;
  } finally {
    estado.operacion.enviando = false;
    aplicarPermisosUI();
  }
}

/* -------------------------------------------------------------------------- */
/* Creación de insumo autorizada y acceso a despachos                         */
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
    const respuesta = await invocarConexion('crearInsumo', contextoBackend({
      operacion: OPERACIONES.CREAR_INSUMO,
      abrirProcesoAutorizado: true,
      crearInsumoDirectamente: false,
      crearExistencia: false,
      generarCodigoEnCliente: false,
      origen: 'PEDIDOS_ALMACEN',
    }));
    estado.creacionInsumoSolicitada = true;

    const ruta = valorDe(respuesta, ['ruta', 'url', 'rutaAutorizada', 'destino'], null);
    if (typeof ruta === 'string' && /^(\/|\.\/|\.\.\/)/.test(ruta.trim())) {
      window.location.assign(ruta.trim());
      return true;
    }

    mostrarExito('El proceso autorizado de creación de insumos está disponible en Catálogos. Al volver, el selector se consultará nuevamente.');
    await recargarCatalogoInsumos();
    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return false;
  }
}

async function recargarCatalogoInsumos() {
  const recargas = estado.lineas
    .map((linea) => linea.lista?.ejecutarBusqueda?.(''))
    .filter((promesa) => promesa && typeof promesa.then === 'function');
  const resultados = await Promise.allSettled(recargas);
  if (resultados.some((resultado) => resultado.status === 'rejected')) {
    mostrarError('No fue posible actualizar el catálogo de insumos desde el backend.');
  }
}

async function abrirAccesoDespachos() {
  if (!estado.accesoAutorizado) {
    mostrarError('Su sesión no permite consultar despachos.');
    return false;
  }
  if (!resolverMetodo('despachos')) {
    mostrarAdvertencia('El acceso a Despachos debe ser informado por el backend; no se inventa una ruta ni una operación.');
    return false;
  }
  try {
    const respuesta = await invocarConexion('despachos', contextoBackend({
      operacion: OPERACIONES.DESPACHOS,
      soloRelacionadosConPedidos: true,
      noCrearDespacho: true,
    }));
    const ruta = valorDe(respuesta, ['ruta', 'url', 'rutaAutorizada', 'destino'], null);
    if (typeof ruta === 'string' && /^(\/|\.\/|\.\.\/)/.test(ruta.trim())) {
      window.location.assign(ruta.trim());
      return true;
    }
    const despachos = extraerLista(respuesta, ['despachos']);
    if (despachos.length === 0) {
      mostrarAdvertencia('El backend no informó despachos relacionados en este momento.');
    } else {
      mostrarExito(`El backend informó ${despachos.length} despacho(s) relacionado(s). Consulte el detalle del pedido para ver la referencia.`);
    }
    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Consulta, resumen, historial y detalle                                     */
/* -------------------------------------------------------------------------- */

function obtenerFiltrosHistorial() {
  return {
    busqueda: normalizar(valorInput(IDS.busqueda)),
    departamento: normalizar(valorInput(IDS.filtroDepartamento)),
    servicio: normalizar(valorInput(IDS.filtroServicio)),
    insumo: normalizar(valorInput(IDS.filtroInsumo)),
    codigo: normalizar(valorInput(IDS.filtroCodigo)),
    fechaInicial: normalizar(valorInput(IDS.filtroFechaInicial)),
    fechaFinal: normalizar(valorInput(IDS.filtroFechaFinal)),
    estado: normalizar(valorInput(IDS.filtroEstado)),
    usuario: normalizar(valorInput(IDS.filtroUsuario)),
  };
}

function validarFiltrosHistorial(filtros) {
  if (filtros.fechaInicial === '' || filtros.fechaFinal === '') return true;
  const resultado = validaciones.validarPeriodo(filtros.fechaInicial, filtros.fechaFinal, {
    campo: 'filtro-fecha-pedido',
    etiqueta: 'período de pedidos',
  });
  if (!resultado.valido) mostrarError(resultado.mensaje);
  return resultado.valido;
}

async function consultarHistorial(opciones = {}) {
  if (!estado.accesoAutorizado) return false;
  const pagina = Number.isFinite(Number(opciones.pagina)) && Number(opciones.pagina) > 0
    ? Number(opciones.pagina)
    : 1;
  const filtros = opciones.omitirFiltros === true ? {} : obtenerFiltrosHistorial();
  if (!validarFiltrosHistorial(filtros)) return false;

  try {
    const respuesta = await invocarConexion('historial', contextoBackend({
      operacion: OPERACIONES.HISTORIAL,
      filtros,
      pagina,
      tamano: TAMANO_PAGINA,
      permitirFechasHistoricas: true,
    }));
    estado.pedidos = extraerLista(respuesta, ['pedidos', 'solicitudes']);
    estado.paginacion = extraerPaginacion(respuesta);
    renderizarHistorial();
    renderizarPaginacion();
    return true;
  } catch (error) {
    estado.ultimoError = error;
    if (!opciones.silencioso) mostrarError(mensajeDeError(error));
    return false;
  }
}

async function consultarResumen(opciones = {}) {
  if (!estado.accesoAutorizado) return false;
  if (!resolverMetodo('resumen')) {
    if (!opciones.silencioso) mostrarAdvertencia(mensajeConexion('resumen'));
    return false;
  }
  try {
    const respuesta = await invocarConexion('resumen', contextoBackend({
      operacion: OPERACIONES.RESUMEN,
      soloEstadosDefinidos: true,
    }));
    renderizarResumen(respuesta);
    return true;
  } catch (error) {
    estado.ultimoError = error;
    if (!opciones.silencioso) mostrarError(mensajeDeError(error));
    return false;
  }
}

async function consultarDetallePedido(pedido) {
  if (!estado.accesoAutorizado || !esObjeto(pedido)) return false;
  const idPedido = identificadorDe(pedido, CLAVES_ID_PEDIDO);
  if (idPedido === null) {
    mostrarError('El pedido seleccionado no tiene un identificador válido devuelto por el backend.');
    return false;
  }

  const lineasIncluidas = extraerLista(pedido, ['lineas', 'insumos', 'detalleLineas']);
  let detalle = pedido;
  if (lineasIncluidas.length === 0 && resolverMetodo('detallePedido')) {
    try {
      const respuesta = await invocarConexion('detallePedido', contextoBackend({
        operacion: OPERACIONES.DETALLE_PEDIDO,
        idPedido,
        consultarUnicamenteBackend: true,
      }));
      detalle = extraerObjeto(respuesta, ['pedido', 'detalle', 'resultado']) || pedido;
    } catch (error) {
      estado.ultimoError = error;
      mostrarError(mensajeDeError(error));
      return false;
    }
  } else if (lineasIncluidas.length === 0) {
    mostrarAdvertencia(`${mensajeConexion('detallePedido')} No se muestran líneas estimadas.`);
  }

  estado.detalle = detalle;
  renderizarPanelDetalle(detalle);
  renderizarModalDetalle(detalle);
  abrirModalDetalle();
  return true;
}

function crearCelda(textoContenido, opciones = {}) {
  return crearElemento('td', {
    texto: mostrarValor(textoContenido),
    clases: [
      'app-tabla__celda',
      opciones.clase || '',
      opciones.numero ? 'app-tabla__celda--numero' : '',
    ].filter(Boolean).join(' '),
    atributos: {
      ...(opciones.atributos || {}),
      ...(opciones.numero ? { 'data-app-numero': 'true' } : {}),
    },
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
    crearElemento('p', {
      texto: titulo,
      clases: 'app-tabla__estado-vacio-titulo',
    }),
    crearElemento('p', {
      texto: detalle,
      clases: 'app-tabla__estado-vacio-texto',
    })
  );
  celda.append(contenedor);
  fila.append(celda);
  return fila;
}

function crearEstado(valor, tono) {
  const elemento = crearElemento('span', {
    texto: mostrarValor(valor),
    clases: 'app-badge app-badge--neutro',
  });
  const nombre = normalizar(valor);
  if (nombre === '') {
    elemento.dataset.appEstado = '';
  } else {
    elemento.dataset.appEstado = nombre;
    elemento.dataset.appTono = normalizar(tono);
  }
  return elemento;
}

function renderizarHistorial() {
  if (!dom.tablaPedidosCuerpo) return;
  const columnas = 10;
  base.limpiarElemento(dom.tablaPedidosCuerpo);

  if (estado.pedidos.length === 0) {
    dom.tablaPedidosCuerpo.append(crearFilaVacia(
      columnas,
      'No hay pedidos para mostrar',
      'Use la búsqueda y los filtros para consultar los pedidos registrados por el backend.'
    ));
    return;
  }

  estado.pedidos.forEach((pedido) => {
    const idPedido = identificadorDe(pedido, CLAVES_ID_PEDIDO);
    const fila = crearElemento('tr', { clases: 'app-tabla__fila' });
    if (idPedido !== null) fila.dataset.appIdPedido = idPedido;
    const tonoFila = valorDe(pedido, ['tonoEstado', 'estadoTono', 'colorEstado'], '');
    if (normalizar(tonoFila) !== '') fila.dataset.appTonoFila = normalizar(tonoFila);

    const departamento = valorDe(pedido, ['departamento', 'departamentoSolicitante'], '');
    const servicio = valorDe(pedido, ['servicio', 'servicioSolicitante'], '');
    const usuario = valorDe(pedido, ['usuarioResponsable', 'solicitante', 'usuario'], '');
    const lineas = extraerLista(pedido, ['lineas', 'insumos']);
    const despacho = valorDe(pedido, [
      'referenciaDespacho', 'despacho', 'numeroDespacho', 'idDespacho',
    ], '');

    const celdaEstado = crearCelda('', { clase: 'app-tabla__celda--estado' });
    celdaEstado.append(crearEstado(
      valorDe(pedido, CLAVES_ESTADO, ''),
      valorDe(pedido, ['tonoEstado', 'estadoTono', 'colorEstado'], '')
    ));

    const botonDetalle = crearElemento('button', {
      texto: 'Ver detalle',
      clases: 'app-btn app-btn--sm app-btn--secundario',
      atributos: {
        type: 'button',
        'data-app-accion-tabla': 'ver-detalle',
        'data-app-id-pedido': idPedido === null ? '' : idPedido,
        'aria-label': `Consultar detalle del pedido ${idPedido === null ? '' : idPedido}`.trim(),
      },
    });

    fila.append(
      crearCelda(idPedido === null ? '—' : idPedido, { clase: 'app-tabla__celda--codigo' }),
      crearCelda(base.formatearFecha(valorDe(pedido, ['fechaEfectiva', 'fechaPedido'], ''))),
      crearCelda(base.formatearFechaHora(valorDe(pedido, [
        'fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro',
      ], ''))),
      crearCelda(mostrarValor(departamento)),
      crearCelda(mostrarValor(servicio)),
      crearCelda(mostrarValor(usuario)),
      crearCelda(base.formatearNumero(lineas.length, { decimales: 0 }), { numero: true }),
      celdaEstado,
      crearCelda(mostrarValor(despacho)),
      (() => {
        const celda = crearElemento('td', { clases: 'app-tabla__celda' });
        celda.append(botonDetalle);
        return celda;
      })()
    );
    dom.tablaPedidosCuerpo.append(fila);
  });
}

function renderizarPaginacion() {
  if (!dom.paginacion) return;
  base.limpiarElemento(dom.paginacion);
  const { pagina, totalPaginas, totalRegistros } = estado.pedidos.length === 0
    ? { pagina: 1, totalPaginas: 1, totalRegistros: 0 }
    : estado.paginacion;

  dom.paginacion.append(crearElemento('span', {
    texto: totalRegistros === 0
      ? 'Sin registros'
      : `Página ${pagina} de ${totalPaginas} · ${totalRegistros} pedido(s)`,
    clases: 'app-almacen-pedidos-nota',
  }));

  const crearBoton = (etiqueta, destino, deshabilitado, actual) => crearElemento('button', {
    texto: etiqueta,
    clases: 'app-btn app-btn--sm app-btn--secundario',
    atributos: {
      type: 'button',
      'data-app-paginacion': 'pedidos',
      'data-app-pagina': String(destino),
      disabled: deshabilitado ? '' : null,
      'aria-current': actual ? 'page' : null,
    },
  });

  dom.paginacion.append(crearBoton('Anterior', pagina - 1, pagina <= 1, false));
  for (let numero = 1; numero <= totalPaginas; numero += 1) {
    dom.paginacion.append(crearBoton(String(numero), numero, false, numero === pagina));
  }
  dom.paginacion.append(crearBoton('Siguiente', pagina + 1, pagina >= totalPaginas, false));
}

function renderizarResumen(respuesta) {
  const objeto = esObjeto(respuesta)
    ? extraerObjeto(respuesta, ['resumen', 'indicadores', 'resultado']) || respuesta
    : {};
  const estadosDeclarados = extraerLista(objeto, ['estados', 'estadosDefinidos'])
    .map((item) => normalizar(estadoDe(item)))
    .filter(Boolean);
  const valores = {
    total: valorDe(objeto, ['total', 'totalPedidos'], undefined),
    pendiente: valorDe(objeto, ['pendientes', 'pedidosPendientes'], undefined),
    atendido: valorDe(objeto, ['atendidos', 'pedidosAtendidos'], undefined),
    despachado: valorDe(objeto, ['despachados', 'pedidosDespachados'], undefined),
    finalizado: valorDe(objeto, ['finalizados', 'pedidosFinalizados'], undefined),
    anulado: valorDe(objeto, ['anulados', 'pedidosAnulados'], undefined),
  };
  const nombresEstado = {
    pendiente: 'pendiente',
    atendido: 'atendido',
    despachado: 'despachado',
    finalizado: 'finalizado',
    anulado: 'anulado',
  };
  const idsValor = {
    total: 'resumenTotal',
    pendiente: 'resumenPendientes',
    atendido: 'resumenAtendidos',
    despachado: 'resumenDespachados',
    finalizado: 'resumenFinalizados',
    anulado: 'resumenAnulados',
  };

  Object.entries(valores).forEach(([clave, valor]) => {
    const tarjeta = dom.tarjetas?.[clave];
    const definido = clave === 'total'
      ? valor !== undefined
      : valor !== undefined || estadosDeclarados.some((estado) =>
          normalizar(estado).toLocaleLowerCase('es-MX') === nombresEstado[clave]
        );
    if (tarjeta) {
      tarjeta.hidden = !definido;
      tarjeta.setAttribute('aria-hidden', definido ? 'false' : 'true');
      tarjeta.dataset.appEstadoDefinido = definido ? 'true' : 'false';
    }
    const destino = dom[idsValor[clave]];
    base.establecerTexto(destino, definido && valor !== undefined
      ? base.formatearNumero(valor, { decimales: 0 })
      : '—');
  });

  const actualizado = valorDe(objeto, ['actualizado', 'fechaActualizacion'], '');
  establecerTexto(
    IDS.resumenActualizado,
    normalizar(actualizado) !== '' ? actualizado : 'Indicadores consultados del backend'
  );
}

function renderizarPanelDetalle(pedido) {
  if (!esObjeto(pedido)) return;
  const departamento = valorDe(pedido, ['departamento', 'departamentoSolicitante'], '');
  const servicio = valorDe(pedido, ['servicio', 'servicioSolicitante'], '');
  const solicitante = valorDe(pedido, ['usuarioResponsable', 'solicitante', 'usuario'], '');
  const lineas = extraerLista(pedido, ['lineas', 'insumos']);
  const despacho = valorDe(pedido, [
    'referenciaDespacho', 'despacho', 'despachos', 'salidas',
  ], '');

  establecerTexto('panelId', identificadorDe(pedido, CLAVES_ID_PEDIDO));
  establecerTexto('panelDepartamento', mostrarValor(departamento));
  establecerTexto('panelServicio', mostrarValor(servicio));
  establecerTexto('panelSolicitante', mostrarValor(solicitante));
  establecerTexto('panelFecha', valorDe(pedido, ['fechaEfectiva', 'fechaPedido'], ''));
  establecerTexto('panelFechaRegistro', valorDe(pedido, [
    'fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro',
  ], ''));
  establecerTexto('panelLineas', base.formatearNumero(lineas.length, { decimales: 0 }));
  establecerTexto('panelDespacho', mostrarValor(despacho));

  if (dom.panelEstado) {
    const nombre = normalizar(valorDe(pedido, CLAVES_ESTADO, ''));
    base.establecerTexto(dom.panelEstado, nombre === '' ? '—' : nombre);
    dom.panelEstado.dataset.appEstado = nombre;
    dom.panelEstado.dataset.appTono = normalizar(valorDe(pedido, ['tonoEstado', 'estadoTono'], ''));
  }
}

function renderizarLineasModal(lineas) {
  if (!dom.modalTablaLineas || !dom.tablaLineasCuerpo) return;

  const tieneDespacho = lineas.some((linea) =>
    valorDe(linea, ['cantidadDespachada', 'cantidadAtendida', 'cantidadEfectivamenteDespachada'], undefined) !== undefined
  );
  const encabezado = dom.modalTablaLineas.querySelector('thead tr');
  if (encabezado) {
    encabezado.querySelectorAll('[data-app-columna-despacho="true"]').forEach((nodo) => nodo.remove());
    if (tieneDespacho) {
      encabezado.append(crearElemento('th', {
        texto: 'Cantidad despachada',
        clases: 'app-tabla__celda app-tabla__celda--encabezado app-tabla__celda--numero',
        atributos: { scope: 'col', 'data-app-columna-despacho': 'true' },
      }));
    }
  }

  const columnas = tieneDespacho ? 6 : 5;
  base.limpiarElemento(dom.tablaLineasCuerpo);
  if (lineas.length === 0) {
    dom.tablaLineasCuerpo.append(crearFilaVacia(
      columnas,
      'Sin líneas cargadas',
      'El backend no informó líneas para este pedido.'
    ));
    return;
  }

  lineas.forEach((linea) => {
    const fila = crearElemento('tr', { clases: 'app-tabla__fila' });
    fila.append(
      crearCelda(mostrarValor(valorDe(linea, ['descripcion', 'nombre', 'insumo', 'label'], ''))),
      crearCelda(mostrarValor(valorDe(linea, ['codigoInsumo', 'codigoProducto', 'codigo'], ''))),
      crearCelda(mostrarValor(valorDe(linea, ['unidadMedida', 'unidad'], ''))),
      crearCelda(base.formatearCantidad(valorDe(linea, ['cantidadSolicitada', 'cantidad'], '')), { numero: true }),
      crearCelda(mostrarValor(valorDe(linea, ['observacion', 'observaciones'], '')))
    );
    if (tieneDespacho) {
      fila.append(crearCelda(
        base.formatearCantidad(valorDe(linea, [
          'cantidadDespachada', 'cantidadAtendida', 'cantidadEfectivamenteDespachada',
        ], '')),
        { numero: true }
      ));
    }
    dom.tablaLineasCuerpo.append(fila);
  });
}

function renderizarModalDetalle(detalle) {
  if (!esObjeto(detalle)) return;
  const departamento = valorDe(detalle, ['departamento', 'departamentoSolicitante'], '');
  const servicio = valorDe(detalle, ['servicio', 'servicioSolicitante'], '');
  const solicitante = valorDe(detalle, ['usuarioResponsable', 'solicitante', 'usuario'], '');
  const despacho = valorDe(detalle, [
    'referenciaDespacho', 'despacho', 'despachos', 'salidas', 'atencion',
  ], '');

  establecerTexto('modalId', identificadorDe(detalle, CLAVES_ID_PEDIDO));
  establecerTexto('modalDepartamento', mostrarValor(departamento));
  establecerTexto('modalServicio', mostrarValor(servicio));
  establecerTexto('modalSolicitante', mostrarValor(solicitante));
  establecerTexto('modalFecha', valorDe(detalle, ['fechaEfectiva', 'fechaPedido'], ''));
  establecerTexto('modalFechaRegistro', valorDe(detalle, [
    'fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro',
  ], ''));
  establecerTexto('modalObservaciones', valorDe(detalle, ['observaciones', 'observacion'], ''));
  establecerTexto('modalDespacho', mostrarValor(despacho));

  if (dom.modalEstado) {
    const nombre = normalizar(valorDe(detalle, CLAVES_ESTADO, ''));
    base.establecerTexto(dom.modalEstado, nombre === '' ? '—' : nombre);
    dom.modalEstado.dataset.appEstado = nombre;
    dom.modalEstado.dataset.appTono = normalizar(valorDe(detalle, ['tonoEstado', 'estadoTono'], ''));
  }

  renderizarLineasModal(extraerLista(detalle, ['lineas', 'insumos', 'detalleLineas']));
  establecerTexto(IDS.modalEstadoCarga, 'Datos consultados del backend');
}

function abrirModalDetalle() {
  if (!dom.modal) return;
  dom.modal.hidden = false;
  dom.modal.setAttribute('aria-hidden', 'false');
  dom.modalCerrar?.focus();
}

function cerrarModalDetalle() {
  if (!dom.modal) return;
  dom.modal.hidden = true;
  dom.modal.setAttribute('aria-hidden', 'true');
}

/* -------------------------------------------------------------------------- */
/* Reinicio y eventos                                                         */
/* -------------------------------------------------------------------------- */

function formularioTieneDatos() {
  if (estado.lineas.some((linea) => linea.insumo !== null)) return true;
  if (!dom.formPedido) return false;
  return Array.from(dom.formPedido.elements || []).some((elemento) => {
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(elemento.tagName)) return false;
    return normalizar(elemento.value) !== '';
  });
}

async function reiniciarFormulario(opciones = {}) {
  if (!opciones.forzar && formularioTieneDatos()) {
    const confirmado = await formularios.solicitarConfirmacion({
      titulo: 'Iniciar nuevo pedido',
      mensaje: '¿Desea limpiar la captura actual?',
      detalle: 'Esta acción no modifica pedidos registrados; sólo prepara el formulario para una nueva solicitud.',
      textoConfirmar: 'Limpiar formulario',
      textoCancelar: 'Conservar captura',
      tipo: 'advertencia',
    });
    if (!confirmado) return false;
  }

  estado.lineas.filter((linea) => linea.numero > 1).forEach((linea) => linea.elemento.remove());
  estado.lineas = estado.lineas.filter((linea) => linea.numero === 1);
  estado.numeroLinea = 1;
  estado.seleccion = { departamento: null, servicio: null };
  estado.operacion = {
    enviando: false,
    guardado: null,
    claveIdempotencia: '',
    pendiente: false,
  };

  dom.formPedido?.reset();
  estado.lineas.forEach(limpiarLinea);
  estado.listas.departamento?.limpiar?.();
  limpiarSeleccionServicio();
  base.establecerTexto(dom.errorFecha, '');
  actualizarSolicitante();
  actualizarDependenciaServicio(false);
  limpiarValidacionesPedido();
  establecerEstadoFormulario(formularios.ESTADOS_FORMULARIO.LIMPIO);
  aplicarPermisosUI();
  await recargarCatalogoInsumos();
  return true;
}

function vincularEventos() {
  // El botón Guardar es type="submit": el evento submit del formulario es el
  // único punto de entrada, de modo que no se registra dos veces un pedido.
  dom.formPedido?.addEventListener('submit', (evento) => guardarPedido(evento));
  dom.btnNuevo?.addEventListener('click', () => reiniciarFormulario());
  dom.btnCancelar?.addEventListener('click', () => reiniciarFormulario());
  dom.btnAgregarLinea?.addEventListener('click', () => crearLineaPedido());
  // La creación autorizada de insumos se atiende por delegación para cubrir
  // tanto la línea inicial como las líneas incorporadas dinámicamente.
  dom.accesoDespachos?.addEventListener('click', () => abrirAccesoDespachos());

  dom.contenedorLineas?.addEventListener('click', (evento) => {
    if (!(evento.target instanceof Element)) return;
    const botonInsumo = evento.target.closest('[data-app-accion="crear-insumo-autorizado"]');
    if (botonInsumo) {
      abrirCreacionInsumo();
      return;
    }
    const botonQuitar = evento.target.closest('[data-app-accion="quitar-linea"]');
    if (botonQuitar) {
      const linea = botonQuitar.closest('[data-app-linea]');
      const numero = Number(linea?.dataset.appLinea);
      if (Number.isFinite(numero)) quitarLineaPedido(numero);
    }
  });

  dom.formFiltros?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    consultarHistorial({ pagina: 1 });
  });
  dom.btnLimpiarFiltros?.addEventListener('click', (evento) => {
    evento.preventDefault();
    dom.formFiltros?.reset();
    actualizarFiltrosServicio();
    consultarHistorial({ pagina: 1, omitirFiltros: true });
  });
  dom.btnActualizar?.addEventListener('click', () => {
    consultarHistorial({ pagina: 1, omitirFiltros: true });
    consultarResumen({ silencioso: true });
  });
  dom.filtroDepartamento?.addEventListener('change', () => actualizarFiltrosServicio());

  dom.tablaPedidosCuerpo?.addEventListener('click', (evento) => {
    if (!(evento.target instanceof Element)) return;
    const boton = evento.target.closest('[data-app-accion-tabla="ver-detalle"]');
    if (!boton) return;
    const id = normalizar(boton.dataset.appIdPedido);
    const pedido = estado.pedidos.find((item) =>
      identificadorDe(item, CLAVES_ID_PEDIDO) === id
    ) || { idPedido: id };
    consultarDetallePedido(pedido);
  });

  dom.paginacion?.addEventListener('click', (evento) => {
    if (!(evento.target instanceof Element)) return;
    const boton = evento.target.closest('button[data-app-paginacion]');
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
  const claveValida = CONTRATO_CONEXION[claveError] ? claveError : 'guardarPedido';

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
    DEPARTAMENTO_NO_EXISTENTE: 'El departamento indicado no existe o no está registrado.',
    DEPARTAMENTO_INEXISTENTE: 'El departamento indicado no existe o no está registrado.',
    SERVICIO_NO_RELACIONADO: 'El servicio indicado no está relacionado con el departamento seleccionado.',
    SERVICIO_NO_EXISTENTE: 'El servicio indicado no existe o no está registrado.',
    INSUMO_NO_EXISTENTE: 'El insumo indicado no existe o no está registrado en Almacén.',
    INSUMO_INEXISTENTE: 'El insumo indicado no existe o no está registrado en Almacén.',
    CANTIDAD_INVALIDA: 'La cantidad debe ser numérica, positiva y compatible con la unidad de medida del insumo.',
    CANTIDAD_CERO: 'La cantidad solicitada debe ser mayor que cero.',
    CANTIDAD_NEGATIVA: 'La cantidad solicitada no puede ser negativa.',
    FECHA_INVALIDA: 'La fecha efectiva del pedido no es válida.',
    'FECHA_EFECTIVA_INVALIDA': 'La fecha efectiva del pedido no es válida.',
    PERIODO_INVALIDO: 'El período consultado no es válido.',
    'PERÍODO_INVALIDO': 'El período consultado no es válido.',
    PEDIDO_DUPLICADO: 'El pedido ya fue registrado. El backend impidió un duplicado; no se creó otro pedido.',
    OPERACION_DUPLICADA: 'La operación ya fue registrada. El backend impidió un duplicado.',
    'OPERACIÓN_DUPLICADA': 'La operación ya fue registrada. El backend impidió un duplicado.',
    IDEMPOTENCIA_REQUERIDA: 'La operación requiere verificación de idempotencia antes de reintentarse.',
    OPERACION_NO_CONFIRMADA: 'El backend no confirmó el pedido. No se mostrará como guardado.',
    INFORMACION_INCOMPLETA: 'La información devuelta por el backend está incompleta. No se muestran datos estimados.',
    ERROR_CONEXION: 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.',
    FALLO_CONEXION: 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.',
    NETWORK_ERROR: 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.',
    TIMEOUT: 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.',
    ERROR_SERVIDOR: 'Error del servidor. La operación no fue completada.',
    MODIFICACION_SIMULTANEA: 'Otro usuario modificó el registro de forma simultánea. Actualice la información antes de continuar.',
    'MODIFICACIÓN_SIMULTÁNEA': 'Otro usuario modificó el registro de forma simultánea. Actualice la información antes de continuar.',
    CONFLICTO_CONCURRENCIA: 'Otro usuario modificó el registro de forma simultánea. Actualice la información antes de continuar.',
    VERSION_OBSOLETA: 'Otro usuario modificó el registro de forma simultánea. Actualice la información antes de continuar.',
  };
  if (codigo && mapa[codigo]) return mapa[codigo];

  if (/sesion|sesión|expirad/i.test(mensaje)) return 'La sesión expiró o no es válida. Inicie sesión nuevamente.';
  if (/permiso|autoriz|acceso|denegad/i.test(mensaje)) return 'El usuario no cuenta con permisos para realizar esta operación de Almacén.';
  if (/departamento/i.test(mensaje) && /existen|no encontr|inexistent/i.test(mensaje)) return 'El departamento indicado no existe o no está registrado.';
  if (/servicio/i.test(mensaje) && /relacion|departamento/i.test(mensaje)) return 'El servicio indicado no está relacionado con el departamento seleccionado.';
  if (/insumo/i.test(mensaje) && /existen|no encontr|inexistent/i.test(mensaje)) return 'El insumo indicado no existe o no está registrado en Almacén.';
  if (/cantidad/i.test(mensaje) && /invalid|positiv|mayor que cero|unidad/i.test(mensaje)) return 'La cantidad debe ser numérica, positiva y compatible con la unidad de medida del insumo.';
  if (/fecha/i.test(mensaje) && /invalid|no válid/i.test(mensaje)) return 'La fecha efectiva del pedido no es válida.';
  if (/duplicad|ya registrad|idempotenc/i.test(mensaje)) return 'El pedido ya fue registrado. El backend impidió un duplicado; no se creó otro pedido.';
  if (/simultan|concurren|version|versión|obsolet/i.test(mensaje)) return 'Otro usuario modificó el registro de forma simultánea. Actualice la información antes de continuar.';
  if (/conex|red|network|fetch/i.test(mensaje)) return 'Error de conexión. Verifique la disponibilidad del servicio antes de volver a intentar.';
  if (/servidor|500|intern/i.test(mensaje)) return 'Error del servidor. La operación no fue completada.';
  return mensaje || 'No se pudo completar la operación solicitada.';
}

/* -------------------------------------------------------------------------- */
/* Inicialización y API mínima de integración                                 */
/* -------------------------------------------------------------------------- */

async function inicializar() {
  cacheDom();
  if (!dom.formPedido) return;

  vincularEventos();
  renderizarHistorial();
  renderizarPaginacion();
  renderizarLineasModal([]);
  base.establecerTexto(dom.resumenActualizado, 'Sin datos cargados');
  establecerTexto(IDS.solicitante, '—');
  bloquearInterfaz(true);

  const conexionOk = await cargarConexion();
  if (!conexionOk) {
    mostrarAdvertencia(`No se encontró la conexión centralizada de Almacén (${MODULO_CONEXION}). Configure las conexiones para consultar datos reales.`);
  }

  const accesoOk = await verificarAcceso();
  if (!accesoOk) return;

  bloquearInterfaz(false);
  actualizarSolicitante();

  try {
    await cargarCatalogos();
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
  }

  const lineaInicial = dom.lineaInicial
    ? configurarLinea(1, dom.lineaInicial, false)
    : null;
  if (lineaInicial) {
    inicializarListaInsumoLinea(lineaInicial);
    limpiarLinea(lineaInicial);
  }
  inicializarListasPrincipales();
  aplicarPermisosUI();

  await consultarHistorial({ pagina: 1, omitirFiltros: true, silencioso: true });
  await consultarResumen({ silencioso: true });
  aplicarPermisosUI();
}

if (typeof base.alCargarDOM === 'function') {
  base.alCargarDOM(() => { inicializar(); });
} else if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { inicializar(); });
} else {
  inicializar();
}

/** Exposición mínima para integración; sin registros simulados ni caché oficial. */
window.appPedidosAlmacen = Object.freeze({
  guardarPedido: (evento) => guardarPedido(evento),
  consultarHistorial: (opciones = {}) => consultarHistorial(opciones),
  consultarResumen: (opciones = {}) => consultarResumen(opciones),
  consultarDetalle: (pedido) => consultarDetallePedido(pedido),
  consultarInsumos: (termino = '') => estado.lineas[0]?.lista?.ejecutarBusqueda(texto(termino)),
  abrirCreacionInsumo: () => abrirCreacionInsumo(),
  abrirAccesoDespachos: () => abrirAccesoDespachos(),
  agregarLinea: () => crearLineaPedido(),
  reiniciarFormulario: (opciones = {}) => reiniciarFormulario(opciones),
  obtenerEstado: () => ({
    accesoAutorizado: estado.accesoAutorizado,
    rol: estado.rol,
    departamento: estado.departamento,
    permisos: { ...estado.permisos },
    seleccion: {
      departamento: estado.seleccion.departamento ? { ...estado.seleccion.departamento } : null,
      servicio: estado.seleccion.servicio ? { ...estado.seleccion.servicio } : null,
    },
    lineas: estado.lineas.map((linea) => ({
      numero: linea.numero,
      idInsumo: identificadorDe(linea.insumo, CLAVES_ID_INSUMO),
      cantidad: normalizar(linea.cantidad?.value),
    })),
    operacion: { ...estado.operacion },
    paginacion: { ...estado.paginacion },
    ultimoError: estado.ultimoError
      ? { codigo: estado.ultimoError.codigo || null, mensaje: mensajeDeError(estado.ultimoError) }
      : null,
  }),
});
