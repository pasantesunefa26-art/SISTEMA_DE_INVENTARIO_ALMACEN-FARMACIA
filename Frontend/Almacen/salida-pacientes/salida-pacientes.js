/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Almacen/salida-pacientes/salida-pacientes.js
 * ----------------------------------------------------------------------------
 * Lógica funcional del módulo Salida a pacientes de Almacén.
 *
 * RESPONSABILIDADES
 * - Verificar sesión válida y contexto de Almacén. SuperAdmin requiere contexto
 *   autorizado; Farmacia no tiene acceso. La autorización definitiva siempre la
 *   aplica Java/Spring Boot.
 * - Cargar insumos, lotes, estados, permisos, historial y detalle desde la
 *   conexión centralizada de Almacén. No hay MySQL directo, HTTP duplicado,
 *   endpoints inventados, datos ficticios ni respuestas simuladas.
 * - El insumo y el lote se seleccionan manualmente. No se aplica FEFO, no se
 *   ordenan lotes para sugerir uno y no se selecciona ningún lote de forma
 *   automática. El lote depende del insumo elegido.
 * - La cantidad se compara contra la existencia informada del lote. El
 *   descuento real de existencias solo ocurre en el backend al confirmar la
 *   operación; el navegador nunca modifica saldos.
 * - La fecha efectiva puede ser retroactiva y se envía separada de la fecha y
 *   hora real de registro, que genera el servidor. La interfaz nunca inventa la
 *   fecha de registro.
 * - Una salida confirmada no se edita ni se elimina desde esta pantalla. Las
 *   correcciones, si existen, deben pasar por el mecanismo autorizado del
 *   backend conservando la trazabilidad.
 * - No se capturan ni se inventan datos clínicos, diagnósticos, dosis,
 *   indicaciones, estados ni pasos de autorización.
 *
 * CONTRATO DE INTEGRACIÓN (única fuente)
 *   ../../../conexiones/frontend/almacen.conexion.js
 *
 * OPERACIONES REQUERIDAS SI NO EXISTEN EN LA CONEXIÓN
 *   - registrarSalidaPaciente (o un alias declarado en CONTRATO_CONEXION):
 *     registra la salida. Debe validar permisos, insumo, lote, pertenencia,
 *     existencia, fecha efectiva y período; descontar solo el lote elegido en
 *     una transacción; generar la fecha/hora de registro en el servidor;
 *     conservar la fecha efectiva original; evitar duplicados y devolver la
 *     salida confirmada. Sin este método el botón Confirmar no registra nada.
 *   - consultarCamposFormularioSalidaPaciente: contrato pendiente para conocer
 *     los campos específicos del formato institucional. Mientras no exista, el
 *     contenedor #contenedor-campos-autorizados-salida-paciente permanece
 *     neutral y no se agregan campos no respaldados.
 *
 * Si una operación no está disponible se informa con un mensaje claro y no se
 * sustituye con datos ni rutas alternativas.
 * ============================================================================
 */

import * as base from '../../Compartidos/JS/base.js';
import * as validaciones from '../../Compartidos/JS/validaciones.js';
import * as listasBuscables from '../../Compartidos/JS/listas-buscables.js';
import * as controlSesion from '../../Compartidos/JS/control-sesion.js';
import * as formularios from '../../Compartidos/JS/formularios.js';

const MODULO_CONEXION = '../../../conexiones/frontend/almacen.conexion.js';
const RUTA_AUTORIZACION = '/Frontend/Almacen/index.html';
const RUTA_MODULO = '/Frontend/Almacen/salida-pacientes/salida-pacientes.js';
const TAMANO_PAGINA_HISTORIAL = 20;
const TIPO_SALIDA = 'PACIENTE';

const OPERACIONES = Object.freeze({
  permisos: 'CONSULTAR_PERMISOS_SALIDA_PACIENTES',
  estados: 'CONSULTAR_ESTADOS_SALIDA_PACIENTE',
  insumos: 'BUSCAR_INSUMOS_SALIDA_PACIENTE',
  lotes: 'CONSULTAR_LOTES_INSUMO_SALIDA_PACIENTE',
  registrar: 'REGISTRAR_SALIDA_PACIENTE',
  estadoOperacion: 'CONSULTAR_ESTADO_OPERACION_SALIDA_PACIENTE',
  historial: 'CONSULTAR_HISTORIAL_SALIDAS_PACIENTE',
  detalle: 'CONSULTAR_DETALLE_SALIDA_PACIENTE',
});

const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosSalidaPaciente',
    'consultarPermisosSalidaPacientes',
    'consultarPermisosSalidasPaciente',
    'consultarPermisosSalidas',
    'consultarPermisosAlmacen',
    'obtenerPermisosAlmacen',
  ],
  estados: [
    'consultarEstadosSalidaPaciente',
    'consultarEstadosSalidaPacientes',
    'consultarEstadosSalidasPaciente',
    'consultarEstadosSalida',
    'obtenerEstadosSalida',
  ],
  insumos: [
    'buscarInsumosSalidaPaciente',
    'buscarInsumosSalidaPacientes',
    'buscarInsumosAlmacen',
    'consultarInsumosAlmacen',
    'listarInsumos',
  ],
  lotes: [
    'consultarLotesInsumoParaSalidaPaciente',
    'consultarLotesInsumoSalidaPaciente',
    'consultarLotesInsumoParaSalida',
    'consultarLotesInsumo',
    'consultarLotesDisponibles',
    'listarLotesInsumo',
  ],
  registrar: [
    'registrarSalidaPaciente',
    'registrarSalidaAPaciente',
    'confirmarSalidaPaciente',
    'guardarSalidaPaciente',
  ],
  estadoOperacion: [
    'consultarEstadoOperacionSalidaPaciente',
    'consultarResultadoOperacionSalidaPaciente',
    'verificarSalidaPacientePorIdempotencia',
    'consultarEstadoOperacionSalida',
  ],
  historial: [
    'consultarHistorialSalidasPaciente',
    'consultarHistorialSalidaPacientes',
    'consultarSalidasPaciente',
    'listarSalidasPaciente',
    'consultarHistorialSalidas',
  ],
  detalle: [
    'consultarDetalleSalidaPaciente',
    'obtenerDetalleSalidaPaciente',
    'consultarSalidaPacientePorId',
    'consultarDetalleSalida',
  ],
});

const IDS = Object.freeze({
  mensaje: 'mensaje-salida-paciente',
  formSalida: 'form-salida-paciente',
  camposAutorizados: 'contenedor-campos-autorizados-salida-paciente',
  insumo: 'campo-insumo-salida-paciente',
  lote: 'campo-lote-salida-paciente',
  cantidad: 'campo-cantidad-salida-paciente',
  fechaEfectiva: 'campo-fecha-efectiva-salida-paciente',
  documento: 'campo-documento-salida-paciente',
  observaciones: 'campo-observaciones-salida-paciente',
  detalleCodigoInsumo: 'detalle-codigo-insumo-salida-paciente',
  detalleUnidadInsumo: 'detalle-unidad-insumo-salida-paciente',
  detalleExistenciaLote: 'detalle-existencia-lote-salida-paciente',
  detalleFechaRegistro: 'detalle-fecha-registro-salida-paciente',
  grupoInsumo: 'grupo-insumo-salida-paciente',
  grupoLote: 'grupo-lote-salida-paciente',
  grupoCantidad: 'grupo-cantidad-salida-paciente',
  grupoFecha: 'grupo-fecha-efectiva-salida-paciente',
  errorInsumo: 'error-insumo-salida-paciente',
  errorLote: 'error-lote-salida-paciente',
  errorCantidad: 'error-cantidad-salida-paciente',
  errorFecha: 'error-fecha-efectiva-salida-paciente',
  btnNuevaSalida: 'btn-nueva-salida-paciente',
  btnActualizarHistorial: 'btn-actualizar-historial-salida-paciente',
  btnBuscar: 'btn-buscar-salidas-paciente',
  btnLimpiarFiltros: 'btn-limpiar-filtros-salida-paciente',
  btnCancelar: 'btn-cancelar-salida-paciente',
  btnConfirmar: 'btn-confirmar-salida-paciente',
  formFiltros: 'form-filtros-salida-paciente',
  filtroBusqueda: 'filtro-busqueda-salida-paciente',
  filtroFechaInicial: 'filtro-fecha-inicial-salida-paciente',
  filtroFechaFinal: 'filtro-fecha-final-salida-paciente',
  filtroEstado: 'filtro-estado-salida-paciente',
  tabla: 'tabla-salidas-paciente',
  paginacion: 'paginacion-salidas-paciente',
  detalleInsumo: 'detalle-salida-paciente-insumo',
  detalleCodigo: 'detalle-salida-paciente-codigo',
  detalleLote: 'detalle-salida-paciente-lote',
  detalleCantidad: 'detalle-salida-paciente-cantidad',
  detalleUnidad: 'detalle-salida-paciente-unidad',
  detalleFechaEfectiva: 'detalle-salida-paciente-fecha-efectiva',
  detalleFechaRegistroSalida: 'detalle-salida-paciente-fecha-registro',
  detalleDocumento: 'detalle-salida-paciente-documento',
  detalleUsuario: 'detalle-salida-paciente-usuario',
  detalleEstado: 'detalle-salida-paciente-estado',
  detalleObservaciones: 'detalle-salida-paciente-observaciones',
});

const COLUMNAS_HISTORIAL = 11;

const estado = {
  conexion: null,
  conexionNoDisponible: false,
  cargaConexionFallida: false,
  sesion: null,
  acceso: {
    autorizado: false,
    rol: '',
    departamento: '',
    esAlmacen: false,
    esSuperAdmin: false,
    permisos: { consultar: false, registrar: false },
  },
  permisosContratoDisponible: false,
  catalogos: { estados: [] },
  seleccion: { insumo: null, lote: null },
  lotes: [],
  listas: { insumo: null, lote: null },
  listasInicializadas: false,
  operacion: {
    enviando: false,
    confirmada: false,
    pendiente: false,
    claveIdempotencia: '',
    ultimaConfirmacion: null,
  },
  historial: [],
  paginacion: { pagina: 1, tamano: TAMANO_PAGINA_HISTORIAL, total: 0, totalPaginas: 1 },
  cargando: { historial: false, lotes: false, estados: false },
  ultimoDetalle: null,
  ultimoError: null,
  operacionesAvisadas: new Set(),
  detalleSinContratoAvisado: false,
};

/* -------------------------------------------------------------------------- */
/* Utilidades DOM, texto y datos                                              */
/* -------------------------------------------------------------------------- */

function porId(id) {
  return document.getElementById(id);
}

function normalizar(valor) {
  return String(valor ?? '').trim();
}

function normalizarClave(valor) {
  return normalizar(valor)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');
}

function esObjeto(valor) {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}

function textoO(valor, fallback = '—') {
  const limpio = normalizar(valor);
  return limpio || fallback;
}

function valorDe(objeto, claves = [], fallback = null) {
  if (!esObjeto(objeto)) return fallback;
  for (const clave of claves) {
    const valor = objeto[clave];
    if (valor !== undefined && valor !== null && normalizar(valor) !== '') {
      return valor;
    }
  }
  return fallback;
}

function escaparHtml(valor) {
  if (typeof base.escaparHTML === 'function') return base.escaparHTML(valor);
  return String(valor ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function establecerTexto(id, valor) {
  const elemento = typeof id === 'string' ? porId(id) : id;
  if (!elemento) return null;
  if (typeof base.establecerTexto === 'function') {
    return base.establecerTexto(elemento, valor);
  }
  elemento.textContent = valor === null || valor === undefined ? '' : String(valor);
  return elemento;
}

function mostrarMensaje(tipo, texto) {
  const contenedor = porId(IDS.mensaje);
  const limpio = normalizar(texto);
  if (!contenedor || !limpio) return;

  const funcion = {
    exito: base.mostrarMensajeExito,
    error: base.mostrarMensajeError,
    advertencia: base.mostrarMensajeAdvertencia,
    info: base.mostrarMensajeInfo,
  }[tipo] || base.mostrarMensaje;

  if (typeof funcion === 'function') {
    try {
      funcion(limpio, { contenedor, reemplazar: true, duracion: 0 });
      return;
    } catch (error) {
      console.warn('[salida-pacientes] No se pudo renderizar el mensaje con base.js.', error);
    }
  }

  const clase = {
    exito: 'app-alerta--exito',
    error: 'app-alerta--error',
    advertencia: 'app-alerta--advertencia',
    info: 'app-alerta--info',
  }[tipo] || 'app-alerta--info';

  contenedor.innerHTML = `<div class="app-alerta ${clase}" role="${tipo === 'error' ? 'alert' : 'status'}"><p>${escaparHtml(limpio)}</p></div>`;
}

function extraerObjeto(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta.find(esObjeto) || null;
  if (!esObjeto(respuesta)) return null;

  for (const clave of claves) {
    if (esObjeto(respuesta[clave])) return respuesta[clave];
  }
  if (esObjeto(respuesta.data)) {
    for (const clave of claves) {
      if (esObjeto(respuesta.data[clave])) return respuesta.data[clave];
    }
    return respuesta.data;
  }
  return respuesta;
}

function extraerArray(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta;
  if (!esObjeto(respuesta)) return [];

  for (const clave of claves) {
    if (Array.isArray(respuesta[clave])) return respuesta[clave];
  }
  if (esObjeto(respuesta.data)) {
    for (const clave of claves) {
      if (Array.isArray(respuesta.data[clave])) return respuesta.data[clave];
    }
    if (Array.isArray(respuesta.data)) return respuesta.data;
  }
  if (Array.isArray(respuesta.items)) return respuesta.items;
  if (Array.isArray(respuesta.rows)) return respuesta.rows;
  if (Array.isArray(respuesta.contenido)) return respuesta.contenido;
  if (Array.isArray(respuesta.content)) return respuesta.content;
  return [];
}

function extraerLista(respuesta, claves = []) {
  return extraerArray(respuesta, [
    ...claves,
    'items',
    'data',
    'contenido',
    'content',
    'resultados',
    'registros',
    'rows',
  ]).filter(esObjeto);
}

function registroHabilitado(item) {
  if (!esObjeto(item)) return false;
  return item.habilitado !== false
    && item.activo !== false
    && item.enabled !== false
    && item.disponible !== false
    && item.eliminado !== true
    && item.anulado !== true;
}

function formatearCantidad(valor) {
  if (valor === null || valor === undefined || valor === '') return '—';
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return String(valor);
  if (typeof base.formatearCantidad === 'function') {
    try {
      return base.formatearCantidad(numero);
    } catch (error) {
      /* Se usa el formateador local. */
    }
  }
  return new Intl.NumberFormat('es-VE', { maximumFractionDigits: 3 }).format(numero);
}

function formatearFecha(valor) {
  if (!valor) return '—';
  if (typeof base.formatearFecha === 'function') {
    try {
      const formateada = base.formatearFecha(valor);
      if (formateada) return formateada;
    } catch (error) {
      /* Se usa el formateador local. */
    }
  }
  const limpio = normalizar(valor);
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpio)) {
    const [anio, mes, dia] = limpio.split('-');
    return `${dia}/${mes}/${anio}`;
  }
  return limpio || '—';
}

function formatearFechaHora(valor) {
  if (!valor) return '—';
  if (typeof base.formatearFechaHora === 'function') {
    try {
      const formateada = base.formatearFechaHora(valor);
      if (formateada) return formateada;
    } catch (error) {
      /* Se usa el formateador local. */
    }
  }
  return normalizar(valor) || '—';
}

function mensajeError(error, fallback) {
  const texto = normalizar(
    error?.message || error?.mensaje || error?.detalle || error?.error
  );
  if (!texto) return fallback;
  if (/sesion|sesión|expirad|token/i.test(texto)) {
    return 'La sesión expiró o no es válida. Vuelva a iniciar sesión.';
  }
  if (/permiso|autoriz|acceso|forbidden|denegad/i.test(texto)) {
    return texto;
  }
  if (/conex|red|network|fetch|servidor|timeout/i.test(texto)) {
    return 'Error de conexión con el servidor. Intente nuevamente.';
  }
  return texto;
}

function esErrorDeConexion(error) {
  const codigo = normalizarClave(error?.codigo || error?.code || error?.respuesta?.codigo);
  if ([
    'ERROR_CONEXION',
    'FALLO_CONEXION',
    'NETWORK_ERROR',
    'TIMEOUT',
    'TIEMPO_AGOTADO',
    'CONEXION_PERDIDA',
  ].includes(codigo)) {
    return true;
  }
  return /conex|red|network|fetch|servidor|timeout|tiempo agotado/i.test(
    normalizar(error?.message || error?.mensaje)
  );
}

/* -------------------------------------------------------------------------- */
/* Conexión centralizada                                                      */
/* -------------------------------------------------------------------------- */

async function cargarConexion() {
  if (estado.conexion) return estado.conexion;
  if (estado.cargaConexionFallida) return null;
  try {
    const modulo = await import(MODULO_CONEXION);
    estado.conexion = modulo?.default && typeof modulo.default === 'object'
      ? modulo.default
      : modulo;
    return estado.conexion;
  } catch (error) {
    console.warn('[salida-pacientes] No se pudo cargar la conexión centralizada de Almacén.', error);
    estado.conexion = null;
    estado.conexionNoDisponible = true;
    estado.cargaConexionFallida = true;
    return null;
  }
}

function resolverMetodo(conexion, candidatos = []) {
  if (!conexion) return null;
  for (const nombre of candidatos) {
    const metodo = conexion[nombre];
    if (typeof metodo === 'function') return metodo.bind(conexion);
  }
  return null;
}

function mensajeContratoNoDisponible(operacion) {
  return `La operación ${operacion} no está disponible en la conexión centralizada de Almacén. Verifique el contrato con backend/Java Spring Boot; no se usarán datos simulados ni rutas alternativas.`;
}

function avisarOperacionNoDisponible(clave) {
  if (estado.operacionesAvisadas.has(clave)) return;
  estado.operacionesAvisadas.add(clave);
  mostrarMensaje('advertencia', mensajeContratoNoDisponible(OPERACIONES[clave] || clave));
}

async function ejecutarOperacion(clave, args = [], opciones = {}) {
  const { silencioso = false } = opciones;
  const conexion = await cargarConexion();
  const candidatos = CONTRATO_CONEXION[clave] || [];
  const metodo = resolverMetodo(conexion, candidatos);
  const operacion = OPERACIONES[clave] || clave;

  if (!metodo) {
    if (!silencioso) avisarOperacionNoDisponible(clave);
    return {
      ok: false,
      noDisponible: true,
      operacion,
      candidatos,
    };
  }

  try {
    const respuesta = await metodo(...args);
    return { ok: true, respuesta, operacion };
  } catch (error) {
    console.error(`[salida-pacientes] Error en ${operacion}:`, error);
    return { ok: false, error, operacion };
  }
}

/* -------------------------------------------------------------------------- */
/* Sesión, rol y permisos                                                     */
/* -------------------------------------------------------------------------- */

function esAlmacen() {
  return estado.acceso.esAlmacen;
}

function esSuperAdmin() {
  return estado.acceso.esSuperAdmin;
}

async function verificarAcceso() {
  try {
    let resultado = null;

    if (typeof controlSesion.verificarSesionAntesDeAcceder === 'function') {
      resultado = await controlSesion.verificarSesionAntesDeAcceder({
        redirigir: false,
        ruta: RUTA_AUTORIZACION,
      });
    }

    const datosSeguros = typeof controlSesion.obtenerDatosSesionSegura === 'function'
      ? controlSesion.obtenerDatosSesionSegura()
      : null;

    const usuario = resultado?.usuario
      || (typeof controlSesion.obtenerUsuarioActual === 'function'
        ? controlSesion.obtenerUsuarioActual()
        : null)
      || datosSeguros?.usuario
      || null;

    const rol = normalizarClave(
      resultado?.rol
      || (typeof controlSesion.obtenerRolUsuario === 'function'
        ? controlSesion.obtenerRolUsuario(usuario)
        : '')
      || usuario?.rol
      || usuario?.nombreRol
    );

    const departamento = normalizarClave(
      resultado?.departamento
      || (typeof controlSesion.obtenerDepartamentoUsuario === 'function'
        ? controlSesion.obtenerDepartamentoUsuario(usuario)
        : '')
      || usuario?.departamento
      || usuario?.area
    );

    estado.sesion = resultado || datosSeguros || null;
    estado.acceso.rol = rol;
    estado.acceso.departamento = departamento;
    estado.acceso.esAlmacen = rol.includes('ALMACEN') || departamento.includes('ALMACEN');
    estado.acceso.esSuperAdmin = rol.includes('SUPERADMIN') || rol.includes('SUPER_ADMIN');

    if (!usuario || !rol) {
      throw Object.assign(new Error('La sesión no es válida.'), { codigo: 'ACCESO_DENEGADO' });
    }

    if (departamento.includes('FARMACIA') || rol.includes('FARMACIA')) {
      throw Object.assign(
        new Error('El acceso desde Farmacia no está autorizado para salidas a pacientes de Almacén.'),
        { codigo: 'ACCESO_DENEGADO' }
      );
    }

    if (!esAlmacen() && !esSuperAdmin()) {
      throw Object.assign(
        new Error('Acceso denegado. Debe pertenecer a Almacén o contar con contexto autorizado de SuperAdmin.'),
        { codigo: 'ACCESO_DENEGADO' }
      );
    }

    const permisoVisual = typeof controlSesion.verificarPermisoVisual === 'function'
      ? controlSesion.verificarPermisoVisual(estado.acceso.rol, estado.acceso.departamento, RUTA_AUTORIZACION)
      : (esAlmacen() || esSuperAdmin());

    if (!esAlmacen() && !(esSuperAdmin() && permisoVisual)) {
      throw Object.assign(new Error('Acceso denegado.'), { codigo: 'ACCESO_DENEGADO' });
    }

    await consultarPermisos();

    estado.acceso.permisos = {
      consultar: estado.acceso.permisos.consultar !== false,
      registrar: estado.acceso.permisos.registrar !== false,
    };

    if (estado.acceso.permisos.consultar !== true) {
      throw Object.assign(
        new Error('El backend no autoriza la consulta de salidas a pacientes.'),
        { codigo: 'ACCESO_DENEGADO' }
      );
    }

    estado.acceso.autorizado = true;
    aplicarPermisosUI();
    return true;
  } catch (error) {
    estado.ultimoError = error;
    estado.acceso.autorizado = false;
    console.error('[salida-pacientes] Error de sesión/acceso:', error);
    mostrarMensaje('error', mensajeError(error, 'No fue posible validar el acceso al módulo.'));
    bloquearPantalla();
    return false;
  }
}

async function consultarPermisos() {
  const resultado = await ejecutarOperacion('permisos', [{
    modulo: 'salida-pacientes',
    ruta: RUTA_MODULO,
    tipoSalida: TIPO_SALIDA,
  }], { silencioso: true });

  if (resultado.noDisponible) {
    estado.permisosContratoDisponible = false;
    avisarOperacionNoDisponible('permisos');

    if (esSuperAdmin() && !esAlmacen()) {
      throw Object.assign(
        new Error('El usuario SuperAdmin no cuenta con contexto autorizado de Almacén confirmado por el backend.'),
        { codigo: 'ACCESO_DENEGADO' }
      );
    }

    estado.acceso.permisos = { consultar: true, registrar: true };
    return;
  }

  if (!resultado.ok) {
    estado.permisosContratoDisponible = false;
    throw resultado.error;
  }

  const permisos = extraerObjeto(resultado.respuesta, [
    'permisos',
    'permiso',
    'autorizacion',
    'data',
  ]) || {};

  if (permisos.autorizado === false || permisos.acceso === false) {
    throw Object.assign(
      new Error('El backend no autorizó el acceso a Salida a pacientes.'),
      { codigo: 'ACCESO_DENEGADO' }
    );
  }

  const bandera = (claves) => {
    for (const clave of claves) {
      if (permisos[clave] !== undefined) return Boolean(permisos[clave]);
    }
    return undefined;
  };

  const consultar = bandera([
    'consultar',
    'puedeConsultar',
    'puedeVer',
    'puedeConsultarSalidaPaciente',
    'puedeConsultarSalidasPaciente',
  ]);

  const registrar = bandera([
    'registrar',
    'puedeRegistrar',
    'puedeRegistrarSalida',
    'puedeRegistrarSalidaPaciente',
    'puedeRegistrarSalidasPaciente',
    'puedeCrearSalidaPaciente',
  ]);

  const contexto = bandera([
    'contextoAlmacen',
    'contextoAutorizadoAlmacen',
    'accesoAlmacenAutorizado',
  ]);

  estado.permisosContratoDisponible = true;

  if (esSuperAdmin() && contexto === false) {
    throw Object.assign(
      new Error('El usuario SuperAdmin no cuenta con contexto autorizado de Almacén confirmado por el backend.'),
      { codigo: 'ACCESO_DENEGADO' }
    );
  }

  estado.acceso.permisos = {
    consultar: consultar !== false,
    registrar: registrar !== false,
  };
}

function aplicarPermisosUI() {
  const autorizado = estado.acceso.autorizado;
  const puedeConsultar = autorizado && estado.acceso.permisos.consultar !== false;
  const puedeRegistrar = autorizado && estado.acceso.permisos.registrar !== false;
  const enviando = estado.operacion.enviando;
  const confirmada = estado.operacion.confirmada;
  const pendiente = estado.operacion.pendiente;

  const btnNueva = porId(IDS.btnNuevaSalida);
  const btnActualizar = porId(IDS.btnActualizarHistorial);
  const btnBuscar = porId(IDS.btnBuscar);
  const btnLimpiar = porId(IDS.btnLimpiarFiltros);
  const btnCancelar = porId(IDS.btnCancelar);
  const btnConfirmar = porId(IDS.btnConfirmar);

  if (btnNueva) {
    btnNueva.disabled = !puedeRegistrar;
    btnNueva.title = puedeRegistrar ? '' : 'El backend no autoriza el registro de salidas a pacientes.';
  }
  if (btnActualizar) btnActualizar.disabled = !puedeConsultar;
  if (btnBuscar) btnBuscar.disabled = !puedeConsultar;
  if (btnLimpiar) btnLimpiar.disabled = !puedeConsultar;
  if (btnCancelar) btnCancelar.disabled = enviando;

  if (btnConfirmar) {
    btnConfirmar.disabled = !puedeRegistrar || enviando || confirmada || pendiente;
    btnConfirmar.title = !puedeRegistrar
      ? 'El backend no autoriza el registro de salidas a pacientes.'
      : confirmada
        ? 'La salida ya fue confirmada. Use Nueva salida para registrar otra.'
        : pendiente
          ? 'La operación anterior quedó pendiente de verificación. Consulte el historial o use Nueva salida.'
          : '';
    establecerTexto(
      btnConfirmar,
      confirmada ? 'Salida confirmada' : enviando ? 'Confirmando…' : 'Confirmar salida'
    );
  }

  ['filtroBusqueda', 'filtroFechaInicial', 'filtroFechaFinal', 'filtroEstado'].forEach((clave) => {
    const elemento = porId(IDS[clave]);
    if (elemento) elemento.disabled = !puedeConsultar;
  });

  establecerFormularioHabilitado(
    puedeRegistrar && !enviando && !confirmada
  );
}

function establecerFormularioHabilitado(habilitado) {
  ['cantidad', 'fechaEfectiva', 'documento', 'observaciones'].forEach((clave) => {
    const elemento = porId(IDS[clave]);
    if (elemento) elemento.disabled = !habilitado;
  });

  estado.listas.insumo?.setDisabled?.(!habilitado);

  const loteDisponible = Boolean(
    habilitado
    && estado.seleccion.insumo
    && estado.lotes.length > 0
  );
  estado.listas.lote?.setDisabled?.(!loteDisponible);
}

function bloquearPantalla() {
  [
    IDS.btnNuevaSalida,
    IDS.btnActualizarHistorial,
    IDS.btnBuscar,
    IDS.btnLimpiarFiltros,
    IDS.btnCancelar,
    IDS.btnConfirmar,
  ].forEach((id) => {
    const elemento = porId(id);
    if (elemento) {
      elemento.disabled = true;
      elemento.setAttribute('aria-disabled', 'true');
    }
  });

  ['cantidad', 'fechaEfectiva', 'documento', 'observaciones'].forEach((clave) => {
    const elemento = porId(IDS[clave]);
    if (elemento) elemento.disabled = true;
  });

  ['filtroBusqueda', 'filtroFechaInicial', 'filtroFechaFinal', 'filtroEstado'].forEach((clave) => {
    const elemento = porId(IDS[clave]);
    if (elemento) elemento.disabled = true;
  });

  estado.listas.insumo?.setDisabled?.(true);
  estado.listas.lote?.setDisabled?.(true);
}

/* -------------------------------------------------------------------------- */
/* Catálogos reales: estados del historial                                    */
/* -------------------------------------------------------------------------- */

async function cargarEstados() {
  if (!estado.acceso.autorizado) return [];

  estado.cargando.estados = true;
  try {
    const resultado = await ejecutarOperacion('estados', [{
      tipoSalida: TIPO_SALIDA,
      soloHabilitados: true,
    }], { silencioso: true });

    if (!resultado.ok) {
      if (resultado.noDisponible) {
        avisarOperacionNoDisponible('estados');
      } else {
        mostrarMensaje('error', mensajeError(resultado.error, 'No se pudieron consultar los estados de salida.'));
      }
      return [];
    }

    const estados = extraerLista(resultado.respuesta, ['estados', 'estadosSalida'])
      .filter(registroHabilitado);

    estado.catalogos.estados = estados;
    poblarSelectEstados(estados);
    return estados;
  } catch (error) {
    estado.ultimoError = error;
    mostrarMensaje('error', mensajeError(error, 'No se pudieron consultar los estados de salida.'));
    return [];
  } finally {
    estado.cargando.estados = false;
  }
}

function etiquetaEstado(item) {
  return textoO(valorDe(item, [
    'nombre',
    'descripcion',
    'etiqueta',
    'valor',
    'estado',
    'codigo',
    'id',
  ], ''), '');
}

function valorEstado(item) {
  return normalizar(valorDe(item, [
    'id',
    'valor',
    'codigo',
    'clave',
    'estado',
  ], etiquetaEstado(item)));
}

function poblarSelectEstados(estados) {
  const select = porId(IDS.filtroEstado);
  if (!select) return;

  const vistos = new Set();
  const opciones = [document.createElement('option')];
  opciones[0].value = '';
  opciones[0].textContent = 'Todos los estados disponibles';

  estados.forEach((item) => {
    const valor = valorEstado(item);
    const etiqueta = etiquetaEstado(item);
    if (!valor || !etiqueta || vistos.has(valor)) return;
    vistos.add(valor);
    const opcion = document.createElement('option');
    opcion.value = valor;
    opcion.textContent = etiqueta;
    opciones.push(opcion);
  });

  select.replaceChildren(...opciones);
}

/* -------------------------------------------------------------------------- */
/* Listas buscables reales                                                    */
/* -------------------------------------------------------------------------- */

async function inicializarListas() {
  if (!estado.acceso.autorizado || estado.listasInicializadas) return;

  const contenedorInsumo = porId(IDS.insumo);
  const contenedorLote = porId(IDS.lote);

  if (contenedorInsumo && typeof listasBuscables.crearListaInsumos === 'function') {
    estado.listas.insumo = listasBuscables.crearListaInsumos({
      elemento: contenedorInsumo,
      tipo: 'insumos',
      placeholder: 'Buscar insumo registrado…',
      mostrarBotonAgregar: false,
      getId: (item) => valorDe(item, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
      getLabel: (item) => textoO(valorDe(item, [
        'descripcion',
        'nombre',
        'nombreInsumo',
        'label',
      ], ''), ''),
      getCodigo: (item) => textoO(valorDe(item, [
        'codigoInsumo',
        'codigoProducto',
        'codigo',
      ], ''), ''),
      getDetalle: (item) => [
        textoO(valorDe(item, ['unidadMedida', 'unidad'], ''), ''),
        textoO(valorDe(item, ['presentacion', 'descripcion'], ''), ''),
      ].filter(Boolean).join(' · '),
      buscarProvider: async ({ query }) => {
        if (!estado.acceso.autorizado) return [];
        const termino = normalizar(query);
        const resultado = await ejecutarOperacion('insumos', [{
          operacion: OPERACIONES.insumos,
          tipoSalida: TIPO_SALIDA,
          busqueda: termino,
          nombre: termino,
          descripcion: termino,
          codigo: termino,
          buscarPor: ['nombre', 'descripcion', 'codigo'],
          soloInsumosExistentes: true,
          pagina: 1,
          tamano: 50,
        }], { silencioso: true });

        if (!resultado.ok) {
          if (resultado.noDisponible) {
            avisarOperacionNoDisponible('insumos');
          } else {
            mostrarMensaje('error', mensajeError(resultado.error, 'No se pudieron consultar los insumos.'));
          }
          return [];
        }

        return extraerLista(resultado.respuesta, ['insumos'])
          .filter(registroHabilitado);
      },
      onSeleccion: (item) => {
        seleccionarInsumo(item).catch((error) => {
          estado.ultimoError = error;
          mostrarMensaje('error', mensajeError(error, 'No se pudo cargar el insumo seleccionado.'));
        });
      },
      onError: (error) => {
        console.warn('[salida-pacientes] Error al buscar insumos.', error);
      },
    });
  }

  if (contenedorLote && typeof listasBuscables.crearListaLotes === 'function') {
    estado.listas.lote = listasBuscables.crearListaLotes({
      elemento: contenedorLote,
      tipo: 'lotes',
      placeholder: 'Seleccione primero un insumo…',
      mostrarBotonAgregar: false,
      disabled: true,
      getId: (item) => valorDe(item, ['idLote', 'id', 'numeroLote', 'lote'], null),
      getLabel: (item) => textoO(valorDe(item, ['numeroLote', 'lote', 'numero'], ''), ''),
      getCodigo: (item) => textoO(valorDe(item, [
        'codigoLote',
        'codigoBarras',
        'codigo',
      ], ''), ''),
      getDetalle: (item) => {
        const existencia = validaciones.obtenerExistenciaLote(item);
        return [
          normalizar(valorDe(item, ['fechaVencimiento', 'vencimiento'], ''))
            ? `Vence: ${formatearFecha(valorDe(item, ['fechaVencimiento', 'vencimiento']))}`
            : '',
          existencia !== null ? `Disponible: ${formatearCantidad(existencia)}` : '',
          normalizar(valorDe(item, ['estado', 'estadoLote'], ''))
            ? `Estado: ${textoO(valorDe(item, ['estado', 'estadoLote'], ''), '')}`
            : '',
        ].filter(Boolean).join(' · ');
      },
      buscarProvider: async () => {
        if (!estado.acceso.autorizado || !estado.seleccion.insumo) return [];
        return estado.lotes;
      },
      onSeleccion: (item) => seleccionarLote(item),
      onError: (error) => {
        console.warn('[salida-pacientes] Error al mostrar lotes.', error);
      },
    });
    estado.listas.lote.setDisabled?.(true);
  }

  estado.listasInicializadas = true;
}

function limpiarSeleccionLote() {
  estado.seleccion.lote = null;
  estado.lotes = [];
  estado.listas.lote?.limpiar?.();
  estado.listas.lote?.setItems?.([]);
  estado.listas.lote?.setDisabled?.(true);
  if (estado.listas.lote?.input) {
    estado.listas.lote.input.placeholder = 'Seleccione primero un insumo…';
  }
  const campoCantidad = porId(IDS.cantidad);
  if (campoCantidad) campoCantidad.value = '';
  establecerTexto(IDS.detalleExistenciaLote, '—');
  aplicarResultadoValidacion(IDS.grupoLote, IDS.errorLote, { valido: true, mensaje: '' });
  aplicarResultadoValidacion(IDS.grupoCantidad, IDS.errorCantidad, { valido: true, mensaje: '' });
}

async function seleccionarInsumo(insumo) {
  if (!insumo) return;

  estado.seleccion.insumo = insumo;
  limpiarSeleccionLote();

  establecerTexto(IDS.detalleCodigoInsumo, textoO(valorDe(insumo, [
    'codigoInsumo',
    'codigoProducto',
    'codigo',
  ], '')));
  establecerTexto(IDS.detalleUnidadInsumo, textoO(valorDe(insumo, [
    'unidadMedida',
    'unidad',
    'unidadMedidaDescripcion',
  ], '')));

  aplicarResultadoValidacion(IDS.grupoInsumo, IDS.errorInsumo, { valido: true, mensaje: '' });

  estado.listas.lote?.setContexto?.({
    idInsumo: valorDe(insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
  });

  await consultarLotes(insumo);
}

function seleccionarLote(lote) {
  if (!lote) return;

  estado.seleccion.lote = lote;
  const existencia = validaciones.obtenerExistenciaLote(lote);
  establecerTexto(
    IDS.detalleExistenciaLote,
    existencia === null ? 'No informada por el backend' : formatearCantidad(existencia)
  );

  aplicarResultadoValidacion(IDS.grupoLote, IDS.errorLote, { valido: true, mensaje: '' });
  aplicarResultadoValidacion(IDS.grupoCantidad, IDS.errorCantidad, { valido: true, mensaje: '' });
}

async function consultarLotes(insumo) {
  if (!estado.acceso.autorizado || !insumo) {
    limpiarSeleccionLote();
    return [];
  }

  estado.cargando.lotes = true;
  if (estado.listas.lote?.input) {
    estado.listas.lote.input.placeholder = 'Cargando lotes del insumo…';
    estado.listas.lote.input.setAttribute('aria-busy', 'true');
  }

  try {
    const idInsumo = valorDe(insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null);
    const resultado = await ejecutarOperacion('lotes', [{
      operacion: OPERACIONES.lotes,
      tipoSalida: TIPO_SALIDA,
      idInsumo,
      insumo,
      incluirCantidadDisponible: true,
      incluirFechaVencimiento: true,
      incluirEstado: true,
      seleccionAutomaticaLotes: false,
      aplicarFEFO: false,
      ordenarLotesParaSugerir: false,
    }], { silencioso: true });

    if (!resultado.ok) {
      estado.lotes = [];
      estado.listas.lote?.setItems?.([]);
      estado.listas.lote?.setDisabled?.(true);
      if (!resultado.noDisponible) {
        mostrarMensaje('error', mensajeError(resultado.error, 'No se pudieron consultar los lotes del insumo.'));
      } else {
        avisarOperacionNoDisponible('lotes');
      }
      return [];
    }

    const lotes = extraerLista(resultado.respuesta, ['lotes', 'lotesDisponibles'])
      .filter((lote) => {
        const existencia = validaciones.obtenerExistenciaLote(lote);
        return existencia === null || existencia > 0;
      });

    estado.lotes = lotes;
    estado.listas.lote?.setItems?.(lotes);

    if (lotes.length === 0) {
      estado.listas.lote?.setDisabled?.(true);
      if (estado.listas.lote?.input) {
        estado.listas.lote.input.placeholder = 'Sin lotes disponibles para el insumo';
      }
      mostrarMensaje('info', 'El insumo seleccionado no tiene lotes disponibles informados por el backend.');
      return [];
    }

    if (estado.listas.lote?.input) {
      estado.listas.lote.input.placeholder = 'Buscar lote del insumo seleccionado…';
    }
    estado.listas.lote?.setDisabled?.(false);
    return lotes;
  } catch (error) {
    estado.ultimoError = error;
    estado.lotes = [];
    estado.listas.lote?.setItems?.([]);
    estado.listas.lote?.setDisabled?.(true);
    mostrarMensaje('error', mensajeError(error, 'No se pudieron consultar los lotes del insumo.'));
    return [];
  } finally {
    estado.cargando.lotes = false;
    estado.listas.lote?.input?.removeAttribute?.('aria-busy');
  }
}

/* -------------------------------------------------------------------------- */
/* Validación del formulario                                                  */
/* -------------------------------------------------------------------------- */

function aplicarResultadoValidacion(grupoId, mensajeId, resultado) {
  const grupo = porId(grupoId);
  const mensaje = porId(mensajeId);
  const valido = Boolean(resultado && resultado.valido === true);

  if (mensaje) {
    establecerTexto(mensaje, valido ? '' : (resultado?.mensaje || 'Revise este campo.'));
  }

  if (grupo) {
    grupo.classList.toggle('app-campo--invalido', !valido);
    if (valido) {
      grupo.removeAttribute('data-app-invalido');
    } else {
      grupo.setAttribute('data-app-invalido', 'true');
    }
  }

  const controles = {
    [IDS.grupoInsumo]: () => estado.listas.insumo?.input,
    [IDS.grupoLote]: () => estado.listas.lote?.input,
    [IDS.grupoCantidad]: () => porId(IDS.cantidad),
    [IDS.grupoFecha]: () => porId(IDS.fechaEfectiva),
  };

  const control = controles[grupoId]?.();
  if (control) {
    if (valido) control.removeAttribute('aria-invalid');
    else control.setAttribute('aria-invalid', 'true');
  }

  return valido;
}

function limpiarValidacionesSalida() {
  [
    [IDS.grupoInsumo, IDS.errorInsumo],
    [IDS.grupoLote, IDS.errorLote],
    [IDS.grupoCantidad, IDS.errorCantidad],
    [IDS.grupoFecha, IDS.errorFecha],
  ].forEach(([grupoId, mensajeId]) => {
    aplicarResultadoValidacion(grupoId, mensajeId, { valido: true, mensaje: '' });
  });

  porId(IDS.cantidad)?.removeAttribute?.('aria-invalid');
  porId(IDS.fechaEfectiva)?.removeAttribute?.('aria-invalid');
}

function construirDatosSalida() {
  const insumo = estado.seleccion.insumo;
  const lote = estado.seleccion.lote;

  return {
    tipoSalida: TIPO_SALIDA,
    insumo,
    lote,
    idInsumo: valorDe(insumo, ['idInsumo', 'id', 'codigoInsumo', 'codigo'], null),
    nombreInsumo: textoO(valorDe(insumo, [
      'descripcion',
      'nombre',
      'nombreInsumo',
    ], ''), ''),
    codigoInsumo: textoO(valorDe(insumo, [
      'codigoInsumo',
      'codigoProducto',
      'codigo',
    ], ''), ''),
    unidadMedida: textoO(valorDe(insumo, [
      'unidadMedida',
      'unidad',
      'unidadMedidaDescripcion',
    ], ''), ''),
    idLote: valorDe(lote, ['idLote', 'id', 'numeroLote', 'lote'], null),
    numeroLote: textoO(valorDe(lote, ['numeroLote', 'lote', 'numero'], ''), ''),
    existenciaLote: validaciones.obtenerExistenciaLote(lote),
    cantidad: normalizar(porId(IDS.cantidad)?.value),
    fechaEfectiva: normalizar(porId(IDS.fechaEfectiva)?.value),
    documentoReferencia: normalizar(porId(IDS.documento)?.value),
    observaciones: normalizar(porId(IDS.observaciones)?.value),
  };
}

function validarPertenenciaLote(lote, insumo) {
  if (!lote || !insumo) {
    return validaciones.resultadoInvalido(
      'idLote',
      'LOTE_NO_RELACIONADO',
      'Seleccione un lote relacionado con el insumo elegido.',
      {}
    );
  }

  let productoDelLote = valorDe(lote, [
    'idInsumo',
    'productoId',
    'producto_id',
    'idProducto',
    'id_producto',
    'insumoId',
    'id_insumo',
  ], null);

  if (productoDelLote === null && esObjeto(lote.producto)) {
    productoDelLote = valorDe(lote.producto, ['id', 'productoId', 'idProducto'], null);
  }

  const productoElegido = valorDe(insumo, [
    'idInsumo',
    'id',
    'codigoInsumo',
    'codigo',
  ], null);

  /* Si el backend no informa la relación, no se inventa: el servidor la
     verificará al confirmar. Si la informa, debe coincidir con el insumo. */
  if (productoDelLote === null || productoElegido === null) {
    return validaciones.resultadoValido(null, { requiereVerificacionBackend: true });
  }

  if (normalizar(productoDelLote) !== normalizar(productoElegido)) {
    return validaciones.resultadoInvalido(
      'idLote',
      'LOTE_NO_RELACIONADO',
      'El lote seleccionado no está relacionado con el insumo elegido.',
      { lote, insumo }
    );
  }

  return validaciones.resultadoValido(null, { requiereVerificacionBackend: true });
}

function validarFormularioSalida() {
  limpiarValidacionesSalida();

  const datos = construirDatosSalida();
  const resultados = [];

  const resultadoInsumo = validaciones.validarProductoSeleccionado(datos.insumo, {
    campo: 'idInsumo',
    etiqueta: 'un insumo registrado',
    mensaje: 'Seleccione un insumo registrado en el catálogo real de Almacén.',
  });
  aplicarResultadoValidacion(IDS.grupoInsumo, IDS.errorInsumo, resultadoInsumo);
  resultados.push(resultadoInsumo);

  if (datos.insumo && datos.idInsumo === null) {
    const resultadoIdInsumo = validaciones.resultadoInvalido(
      'idInsumo',
      'IDENTIFICADOR_REQUERIDO',
      'El insumo seleccionado no informa un identificador válido. Vuelva a seleccionarlo.',
      {}
    );
    aplicarResultadoValidacion(IDS.grupoInsumo, IDS.errorInsumo, resultadoIdInsumo);
    resultados.push(resultadoIdInsumo);
  }

  const resultadoLote = validaciones.validarLoteSeleccionado(datos.lote, {
    campo: 'idLote',
    etiqueta: 'un lote registrado del insumo',
    mensaje: 'Seleccione manualmente un lote registrado del insumo.',
  });
  aplicarResultadoValidacion(IDS.grupoLote, IDS.errorLote, resultadoLote);
  resultados.push(resultadoLote);

  if (resultadoLote.valido) {
    const resultadoPertenencia = validarPertenenciaLote(datos.lote, datos.insumo);
    aplicarResultadoValidacion(IDS.grupoLote, IDS.errorLote, resultadoPertenencia);
    resultados.push(resultadoPertenencia);

    const resultadoExistencia = validaciones.validarExistenciaLote(datos.lote, {
      campo: 'idLote',
      mensaje: 'El lote seleccionado no informa existencia disponible utilizable para la salida.',
    });
    if (!resultadoExistencia.valido) {
      aplicarResultadoValidacion(IDS.grupoLote, IDS.errorLote, resultadoExistencia);
      resultados.push(resultadoExistencia);
    }
  }

  const existencia = validaciones.obtenerExistenciaLote(datos.lote);
  const resultadoCantidad = validaciones.validarCantidadContraExistencia(
    datos.cantidad,
    existencia,
    {
      campo: 'cantidad',
      etiqueta: `cantidad${datos.unidadMedida ? ` en ${datos.unidadMedida}` : ''}`,
      mensaje: 'La cantidad supera la existencia disponible del lote seleccionado.',
      mensajeExistencia: 'No se pudo comprobar la existencia disponible. Vuelva a seleccionar el lote.',
    }
  );
  aplicarResultadoValidacion(IDS.grupoCantidad, IDS.errorCantidad, resultadoCantidad);
  resultados.push(resultadoCantidad);

  const resultadoFecha = validaciones.validarFechaEfectiva(datos.fechaEfectiva, {
    campo: 'fechaEfectiva',
    etiqueta: 'fecha efectiva de salida',
    obligatorio: true,
    permitirRetroactiva: true,
    permitirFutura: true,
    mensaje: 'La fecha efectiva de salida no es válida.',
  });
  aplicarResultadoValidacion(IDS.grupoFecha, IDS.errorFecha, resultadoFecha);
  resultados.push(resultadoFecha);

  if (datos.documentoReferencia) {
    const resultadoDocumento = validaciones.validarTexto(datos.documentoReferencia, {
      campo: 'documentoReferencia',
      etiqueta: 'documento / referencia',
      obligatorio: false,
      maximo: 100,
      mensaje: 'El documento o referencia no es válido. Verifique el dato.',
    });
    if (!resultadoDocumento.valido) resultados.push(resultadoDocumento);
  }

  if (datos.observaciones) {
    const resultadoObservaciones = validaciones.validarTexto(datos.observaciones, {
      campo: 'observaciones',
      etiqueta: 'observaciones',
      obligatorio: false,
      maximo: 500,
    });
    if (!resultadoObservaciones.valido) resultados.push(resultadoObservaciones);
  }

  const errores = resultados.filter((resultado) => !resultado || resultado.valido !== true);
  const primerError = typeof validaciones.obtenerPrimerError === 'function'
    ? validaciones.obtenerPrimerError({ errores })
    : null;

  return {
    valido: errores.length === 0,
    datos,
    errores,
    primerError,
  };
}

function resumenParaConfirmacion(datos) {
  return [
    `Insumo: ${textoO(datos.nombreInsumo || datos.idInsumo)}`,
    `Código: ${textoO(datos.codigoInsumo)}`,
    `Lote elegido manualmente: ${textoO(datos.numeroLote || datos.idLote)}`,
    `Cantidad: ${textoO(datos.cantidad)}`,
    `Existencia informada del lote: ${datos.existenciaLote === null ? 'no informada' : formatearCantidad(datos.existenciaLote)}`,
    `Fecha efectiva: ${formatearFecha(datos.fechaEfectiva)}`,
    datos.documentoReferencia ? `Documento / referencia: ${datos.documentoReferencia}` : '',
    'El backend validará permisos, insumo, lote, existencia, fecha y período antes de descontar.',
    'La fecha y hora real de registro la genera el servidor.',
    'La salida confirmada no se edita ni se elimina desde esta pantalla.',
  ].filter(Boolean).join(' · ');
}

/* -------------------------------------------------------------------------- */
/* Registro de la salida                                                      */
/* -------------------------------------------------------------------------- */

function construirClaveIdempotencia(datos) {
  return [
    'SALIDA_PACIENTE',
    datos.idInsumo,
    datos.idLote,
    datos.cantidad,
    datos.fechaEfectiva,
    datos.documentoReferencia,
    datos.observaciones,
  ].map((valor) => normalizar(valor)).filter(Boolean).join('|');
}

function objetoIndicaFallo(objeto) {
  if (!esObjeto(objeto)) return false;
  return objeto.ok === false
    || objeto.exito === false
    || objeto.success === false
    || objeto.confirmada === false
    || objeto.registrada === false
    || objeto.autorizado === false
    || objeto.acceso === false
    || Boolean(objeto.error && objeto.error !== false);
}

function respuestaEsConfirmacion(respuesta) {
  /* Una respuesta con error explícito nunca se considera confirmada, incluso
     si incluye datos parciales de una salida. */
  if (objetoIndicaFallo(respuesta)) return false;

  const objeto = extraerObjeto(respuesta, ['salida', 'registro', 'resultado', 'data']) || {};

  if (objetoIndicaFallo(objeto)) return false;

  const id = valorDe(objeto, [
    'idSalida',
    'id',
    'numeroSalida',
    'idMovimiento',
    'folio',
  ], null);

  return id !== null
    || objeto.confirmada === true
    || objeto.registrada === true
    || objeto.exito === true
    || objeto.success === true;
}

function extraerSalidaConfirmada(respuesta) {
  return extraerObjeto(respuesta, ['salida', 'registro', 'resultado', 'data'])
    || extraerObjeto(respuesta)
    || {};
}

function fechaRegistroConfirmada(salida) {
  const valor = valorDe(salida, [
    'fechaRegistro',
    'fechaHoraRegistro',
    'fechaRegistroServidor',
    'creadoEn',
    'fechaCreacion',
    'timestamp',
  ], null);
  return valor ? formatearFechaHora(valor) : '';
}

async function procesarSalidaConfirmada(respuesta) {
  const salida = extraerSalidaConfirmada(respuesta);
  const idSalida = valorDe(salida, ['idSalida', 'id', 'numeroSalida', 'idMovimiento'], null);

  estado.operacion.confirmada = true;
  estado.operacion.pendiente = false;
  estado.operacion.ultimaConfirmacion = salida;

  const fechaRegistro = fechaRegistroConfirmada(salida);
  establecerTexto(
    IDS.detalleFechaRegistro,
    fechaRegistro || 'Registrada por el servidor; consulte el detalle del historial.'
  );

  renderDetalle(salida);
  aplicarPermisosUI();

  mostrarMensaje(
    'exito',
    'El backend confirmó la salida a paciente. El descuento definitivo y la bitácora quedaron registrados en el servidor.'
  );

  /* El refresco del historial y del detalle es informativo: si falla, la
     salida ya quedó confirmada por el backend y no debe reportarse como error
     de registro. */
  try {
    await consultarHistorial({ pagina: 1, silencioso: true });
  } catch (error) {
    console.warn('[salida-pacientes] No se pudo refrescar el historial tras confirmar.', error);
  }

  if (idSalida !== null) {
    try {
      await cargarDetalleSalida({ item: salida, id: idSalida, silencioso: true });
    } catch (error) {
      console.warn('[salida-pacientes] No se pudo refrescar el detalle confirmado.', error);
    }
  }
}

async function recuperarOperacionPendiente(claveIdempotencia) {
  estado.operacion.pendiente = true;

  const resultado = await ejecutarOperacion('estadoOperacion', [{
    tipoSalida: TIPO_SALIDA,
    claveIdempotencia,
    consultarAntesDeReintentar: true,
    reenviarSoloSiBackendAutoriza: false,
    duplicarMovimiento: false,
  }], { silencioso: true });

  if (resultado.noDisponible) {
    mostrarMensaje(
      'advertencia',
      'La conexión se interrumpió después del envío y no hay operación de verificación disponible. No se reenviará la salida; consulte el historial antes de intentarlo de nuevo.'
    );
    return false;
  }

  if (resultado.ok && respuestaEsConfirmacion(resultado.respuesta)) {
    await procesarSalidaConfirmada(resultado.respuesta);
    return true;
  }

  mostrarMensaje(
    'error',
    'La conexión se perdió después del envío. El backend no confirmó la salida; no se reenviará automáticamente para evitar un duplicado. Verifique el historial.'
  );
  return false;
}

async function confirmarSalida(evento) {
  if (evento) evento.preventDefault();

  if (!estado.acceso.autorizado) {
    mostrarMensaje('error', 'La sesión no permite registrar salidas a pacientes.');
    return false;
  }

  if (estado.acceso.permisos.registrar === false) {
    mostrarMensaje('error', 'El backend no autoriza el registro de salidas a pacientes para el usuario actual.');
    return false;
  }

  if (estado.operacion.enviando) return false;

  if (estado.operacion.confirmada) {
    mostrarMensaje('advertencia', 'La salida ya fue confirmada. Para registrar otra, use «Nueva salida».');
    return false;
  }

  if (estado.operacion.pendiente) {
    mostrarMensaje(
      'advertencia',
      'La operación anterior quedó pendiente de verificación. Consulte el historial o use «Nueva salida» antes de registrar otra.'
    );
    return false;
  }

  const conexion = await cargarConexion();
  const metodoRegistro = resolverMetodo(conexion, CONTRATO_CONEXION.registrar);

  if (!metodoRegistro) {
    mostrarMensaje('error', mensajeContratoNoDisponible(OPERACIONES.registrar));
    return false;
  }

  const validacion = validarFormularioSalida();

  if (!validacion.valido) {
    mostrarMensaje(
      'error',
      validacion.primerError?.mensaje || 'Revise los campos marcados antes de confirmar la salida.'
    );
    return false;
  }

  const datos = validacion.datos;

  let confirmado = false;
  try {
    if (typeof formularios.solicitarConfirmacion === 'function') {
      confirmado = await formularios.solicitarConfirmacion({
        titulo: 'Confirmar salida a paciente',
        mensaje: '¿Confirma el registro de esta salida con los datos revisados?',
        detalle: resumenParaConfirmacion(datos),
        textoConfirmar: 'Confirmar salida',
        textoCancelar: 'Revisar datos',
        tipo: 'advertencia',
      });
    } else {
      confirmado = window.confirm('¿Confirma el registro de esta salida a paciente?');
    }
  } catch (error) {
    console.warn('[salida-pacientes] No se pudo mostrar la confirmación.', error);
    mostrarMensaje('error', 'No fue posible solicitar la confirmación. Intente nuevamente.');
    return false;
  }

  if (!confirmado) return false;

  const claveIdempotencia = construirClaveIdempotencia(datos);

  estado.operacion.enviando = true;
  estado.operacion.claveIdempotencia = claveIdempotencia;
  aplicarPermisosUI();

  try {
    const resultado = await ejecutarOperacion('registrar', [{
      operacion: OPERACIONES.registrar,
      tipoSalida: TIPO_SALIDA,
      idInsumo: datos.idInsumo,
      idLote: datos.idLote,
      cantidad: datos.cantidad,
      fechaEfectiva: datos.fechaEfectiva,
      documentoReferencia: datos.documentoReferencia,
      observaciones: datos.observaciones,
      insumo: datos.insumo,
      lote: datos.lote,
      idempotencia: {
        claveNegocio: claveIdempotencia,
        claveIdempotencia,
        tipo: 'SALIDA_PACIENTE',
        consultarEstadoAntesDeReintentar: true,
        reutilizarSiExiste: true,
        reenviarSoloSiBackendAutoriza: false,
      },
      validarLoteAsociadoAInsumo: true,
      validarExistenciaDisponible: true,
      descontarSoloLoteSeleccionado: true,
      descuentoTransaccionalEnBackend: true,
      evitarDescuentoParcial: true,
      generarFechaRegistroEnServidor: true,
      conservarFechaEfectivaOriginal: true,
      permitirFechaRetroactiva: true,
      registrarBitacoraEnBackend: true,
      registrarUsuarioResponsableEnBackend: true,
      noEditarSalidasConfirmadas: true,
      noEliminarSalidasConfirmadas: true,
      correccionesVinculadasAlOriginal: true,
      confirmacionExplicitaUsuario: true,
      respuestaDebeIncluirSalidaConfirmada: true,
    }], { silencioso: true });

    if (resultado.noDisponible) {
      mostrarMensaje('error', mensajeContratoNoDisponible(OPERACIONES.registrar));
      return false;
    }

    if (!resultado.ok) {
      throw resultado.error || new Error('El backend no confirmó la salida.');
    }

    if (!respuestaEsConfirmacion(resultado.respuesta)) {
      throw Object.assign(
        new Error('El backend no confirmó la salida. No se mostrará como registrada.'),
        { codigo: 'OPERACION_NO_CONFIRMADA' }
      );
    }

    await procesarSalidaConfirmada(resultado.respuesta);
    return true;
  } catch (error) {
    estado.ultimoError = error;

    if (esErrorDeConexion(error)) {
      await recuperarOperacionPendiente(claveIdempotencia);
    } else {
      mostrarMensaje('error', mensajeError(error, 'No se pudo registrar la salida a paciente.'));
    }

    return false;
  } finally {
    estado.operacion.enviando = false;
    aplicarPermisosUI();
  }
}

/* -------------------------------------------------------------------------- */
/* Historial y filtros                                                        */
/* -------------------------------------------------------------------------- */

function leerFiltrosHistorial() {
  return {
    busqueda: normalizar(porId(IDS.filtroBusqueda)?.value),
    fechaInicial: normalizar(porId(IDS.filtroFechaInicial)?.value),
    fechaFinal: normalizar(porId(IDS.filtroFechaFinal)?.value),
    estado: normalizar(porId(IDS.filtroEstado)?.value),
  };
}

function validarFiltrosHistorial() {
  const filtros = leerFiltrosHistorial();

  if (filtros.fechaInicial) {
    const resultado = validaciones.validarFecha(filtros.fechaInicial, {
      campo: 'fechaInicial',
      etiqueta: 'fecha inicial',
      obligatorio: false,
    });
    if (!resultado.valido) {
      mostrarMensaje('error', resultado.mensaje || 'La fecha inicial no es válida.');
      return null;
    }
  }

  if (filtros.fechaFinal) {
    const resultado = validaciones.validarFecha(filtros.fechaFinal, {
      campo: 'fechaFinal',
      etiqueta: 'fecha final',
      obligatorio: false,
    });
    if (!resultado.valido) {
      mostrarMensaje('error', resultado.mensaje || 'La fecha final no es válida.');
      return null;
    }
  }

  if (filtros.fechaInicial && filtros.fechaFinal && filtros.fechaInicial > filtros.fechaFinal) {
    mostrarMensaje('error', 'La fecha inicial no puede ser posterior a la fecha final.');
    return null;
  }

  return filtros;
}

function extraerPaginacionHistorial(respuesta, cantidadItems, paginaSolicitada) {
  const fuente = extraerObjeto(respuesta, ['paginacion', 'page', 'pagina']) || {};
  const total = Number(
    fuente.total
    ?? fuente.totalElementos
    ?? fuente.totalElements
    ?? fuente.count
    ?? cantidadItems
  );
  const pagina = Number(
    fuente.pagina
    ?? fuente.page
    ?? fuente.currentPage
    ?? fuente.number
    ?? paginaSolicitada
  );
  const tamano = Number(
    fuente.tamano
    ?? fuente.size
    ?? fuente.pageSize
    ?? fuente.limit
    ?? estado.paginacion.tamano
  );
  const totalPaginas = Number(
    fuente.totalPaginas
    ?? fuente.totalPages
    ?? fuente.pages
    ?? (tamano > 0 ? Math.max(1, Math.ceil(total / tamano)) : 1)
  );

  return {
    pagina: Number.isFinite(pagina) && pagina > 0 ? pagina : 1,
    tamano: Number.isFinite(tamano) && tamano > 0 ? tamano : TAMANO_PAGINA_HISTORIAL,
    total: Number.isFinite(total) && total >= 0 ? total : cantidadItems,
    totalPaginas: Number.isFinite(totalPaginas) && totalPaginas > 0 ? totalPaginas : 1,
  };
}

async function consultarHistorial(opciones = {}) {
  if (!estado.acceso.autorizado) return [];

  const { silencioso = false } = opciones;

  if (estado.cargando.historial) {
    if (!silencioso) mostrarMensaje('info', 'Ya hay una consulta de historial en curso.');
    return estado.historial;
  }

  const filtros = opciones.omitirFiltros
    ? leerFiltrosHistorial()
    : validarFiltrosHistorial();

  if (!filtros) return estado.historial;

  const pagina = Number.isFinite(Number(opciones.pagina)) && Number(opciones.pagina) > 0
    ? Number(opciones.pagina)
    : 1;

  estado.cargando.historial = true;
  porId(IDS.tabla)?.setAttribute('aria-busy', 'true');

  try {
    const resultado = await ejecutarOperacion('historial', [{
      operacion: OPERACIONES.historial,
      tipoSalida: TIPO_SALIDA,
      ...filtros,
      pagina,
      tamano: estado.paginacion.tamano,
      incluirFechaEfectivaSeparada: true,
      incluirFechaRegistroSeparada: true,
      incluirReferenciasDocumentales: true,
      incluirResponsable: true,
      noModificarHistoricos: true,
      noDuplicarMovimientos: true,
    }], { silencioso: true });

    if (!resultado.ok) {
      estado.historial = [];
      estado.paginacion = {
        pagina: 1,
        tamano: TAMANO_PAGINA_HISTORIAL,
        total: 0,
        totalPaginas: 1,
      };
      renderHistorial([]);
      renderPaginacionHistorial();

      if (!resultado.noDisponible) {
        mostrarMensaje('error', mensajeError(resultado.error, 'No se pudo consultar el historial de salidas.'));
      } else {
        avisarOperacionNoDisponible('historial');
      }
      return [];
    }

    const items = extraerLista(resultado.respuesta, ['salidas', 'historial', 'movimientos'])
      .filter(esObjeto);

    estado.historial = items;
    estado.paginacion = extraerPaginacionHistorial(resultado.respuesta, items.length, pagina);

    renderHistorial(items);
    renderPaginacionHistorial();

    if (!silencioso && items.length === 0) {
      mostrarMensaje('info', 'No se encontraron salidas con los filtros seleccionados.');
    }

    return items;
  } catch (error) {
    estado.ultimoError = error;
    estado.historial = [];
    renderHistorial([]);
    renderPaginacionHistorial();
    if (!silencioso) {
      mostrarMensaje('error', mensajeError(error, 'No se pudo consultar el historial de salidas.'));
    }
    return [];
  } finally {
    estado.cargando.historial = false;
    porId(IDS.tabla)?.removeAttribute('aria-busy');
  }
}

function idSalida(item) {
  return valorDe(item, [
    'idSalida',
    'salidaId',
    'idMovimiento',
    'movimientoId',
    'numeroSalida',
    'folio',
    'id',
  ], null);
}

function idLoteSalida(item) {
  return valorDe(item, [
    'numeroLote',
    'lote',
    'codigoLote',
    'idLote',
  ], null);
}

function usuarioSalida(item) {
  return valorDe(item, [
    'usuarioResponsable',
    'responsable',
    'usuario',
    'nombreUsuario',
    'registradoPor',
    'creadoPor',
  ], null);
}

function estadoSalida(item) {
  return valorDe(item, [
    'estado',
    'estadoSalida',
    'estatus',
    'situacion',
  ], null);
}

function claseEstadoSalida(valor) {
  const clave = normalizarClave(valor);
  if (/CONFIRM|REGISTRAD|COMPLET|EXITOS|PROCESAD/.test(clave)) return 'app-badge--exito';
  if (/PENDIENTE|PROCESO|REVISION|BORRADOR/.test(clave)) return 'app-badge--advertencia';
  if (/ANULAD|CANCEL|RECHAZ|ERROR|FALLID/.test(clave)) return 'app-badge--error';
  return 'app-badge--neutro';
}

function crearCelda(texto, clases = []) {
  const celda = document.createElement('td');
  celda.className = ['app-tabla__celda', ...clases].join(' ');
  celda.textContent = texto === null || texto === undefined ? '—' : String(texto);
  return celda;
}

function crearCeldaEstado(valor) {
  const celda = document.createElement('td');
  celda.className = 'app-tabla__celda';
  const insignia = document.createElement('span');
  insignia.className = `app-badge ${claseEstadoSalida(valor)}`;
  insignia.textContent = textoO(valor, 'No informado');
  celda.appendChild(insignia);
  return celda;
}

function renderEstadoVacioHistorial(titulo, texto) {
  const tabla = porId(IDS.tabla);
  const tbody = tabla?.tBodies?.[0];
  if (!tbody) return;

  const fila = document.createElement('tr');
  fila.className = 'app-tabla__fila';

  const celda = document.createElement('td');
  celda.colSpan = COLUMNAS_HISTORIAL;
  celda.className = 'app-tabla__celda app-tabla__celda--estado';

  const contenedor = document.createElement('div');
  contenedor.className = 'app-tabla__estado-vacio';

  const tituloElemento = document.createElement('p');
  tituloElemento.className = 'app-tabla__estado-vacio-titulo';
  tituloElemento.textContent = titulo;

  const textoElemento = document.createElement('p');
  textoElemento.className = 'app-tabla__estado-vacio-texto';
  textoElemento.textContent = texto;

  contenedor.append(tituloElemento, textoElemento);
  celda.appendChild(contenedor);
  fila.appendChild(celda);
  tbody.replaceChildren(fila);
}

function renderHistorial(items) {
  const tabla = porId(IDS.tabla);
  const tbody = tabla?.tBodies?.[0];
  if (!tbody) return;

  if (!Array.isArray(items) || items.length === 0) {
    renderEstadoVacioHistorial(
      'No hay salidas para mostrar',
      'Use los filtros para consultar salidas a pacientes registradas en el sistema.'
    );
    return;
  }

  const filas = items.map((item, indice) => {
    const fila = document.createElement('tr');
    fila.className = 'app-tabla__fila';

    fila.appendChild(crearCelda(formatearFecha(valorDe(item, [
      'fechaEfectiva',
      'fechaSalida',
      'fecha',
    ], null))));

    fila.appendChild(crearCelda(formatearFechaHora(valorDe(item, [
      'fechaRegistro',
      'fechaHoraRegistro',
      'fechaRegistroServidor',
      'creadoEn',
      'fechaCreacion',
      'timestamp',
    ], null))));

    fila.appendChild(crearCelda(textoO(valorDe(item, [
      'nombreInsumo',
      'insumo',
      'descripcionInsumo',
      'descripcion',
      'nombre',
    ], null))));

    fila.appendChild(crearCelda(textoO(valorDe(item, [
      'codigoInsumo',
      'codigoProducto',
      'codigo',
    ], null))));

    fila.appendChild(crearCelda(textoO(idLoteSalida(item))));

    fila.appendChild(crearCelda(formatearCantidad(valorDe(item, [
      'cantidad',
      'cantidadSalida',
      'cantidadDespachada',
    ], null)), ['app-tabla__celda--numero']));

    fila.appendChild(crearCelda(textoO(valorDe(item, [
      'unidadMedida',
      'unidad',
    ], null))));

    fila.appendChild(crearCelda(textoO(valorDe(item, [
      'documentoReferencia',
      'documento',
      'referencia',
      'numeroDocumento',
    ], null))));

    fila.appendChild(crearCelda(textoO(usuarioSalida(item))));

    fila.appendChild(crearCeldaEstado(estadoSalida(item)));

    const celdaAcciones = document.createElement('td');
    celdaAcciones.className = 'app-tabla__celda';

    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'app-btn app-btn--secundario app-btn--sm';
    boton.setAttribute('data-app-accion', 'ver-detalle-salida-paciente');
    boton.setAttribute('data-app-indice', String(indice));
    const id = idSalida(item);
    if (id !== null) boton.setAttribute('data-app-id', String(id));
    boton.textContent = 'Ver detalle';
    celdaAcciones.appendChild(boton);

    fila.appendChild(celdaAcciones);
    return fila;
  });

  tbody.replaceChildren(...filas);
}

function renderPaginacionHistorial() {
  const contenedor = porId(IDS.paginacion);
  if (!contenedor) return;

  const { pagina, totalPaginas, total } = estado.paginacion;
  contenedor.replaceChildren();

  if (estado.historial.length === 0 && total === 0) return;

  const anterior = document.createElement('button');
  anterior.type = 'button';
  anterior.className = 'app-btn app-btn--secundario app-btn--sm';
  anterior.setAttribute('data-app-pagina', 'prev');
  anterior.textContent = 'Anterior';
  anterior.disabled = pagina <= 1 || estado.cargando.historial;

  const indicador = document.createElement('span');
  indicador.className = 'app-almacen-salida-pacientes-paginacion-indicador';
  indicador.textContent = `Página ${pagina} de ${totalPaginas}${total ? ` · ${total} registro${total === 1 ? '' : 's'}` : ''}`;

  const siguiente = document.createElement('button');
  siguiente.type = 'button';
  siguiente.className = 'app-btn app-btn--secundario app-btn--sm';
  siguiente.setAttribute('data-app-pagina', 'next');
  siguiente.textContent = 'Siguiente';
  siguiente.disabled = pagina >= totalPaginas || estado.cargando.historial;

  contenedor.append(anterior, indicador, siguiente);
}

/* -------------------------------------------------------------------------- */
/* Detalle de la salida                                                       */
/* -------------------------------------------------------------------------- */

function renderDetalle(item) {
  const campos = {
    [IDS.detalleInsumo]: valorDe(item, [
      'nombreInsumo',
      'insumo',
      'descripcionInsumo',
      'descripcion',
      'nombre',
    ], null),
    [IDS.detalleCodigo]: valorDe(item, [
      'codigoInsumo',
      'codigoProducto',
      'codigo',
    ], null),
    [IDS.detalleLote]: valorDe(item, [
      'numeroLote',
      'lote',
      'codigoLote',
    ], null),
    [IDS.detalleCantidad]: valorDe(item, [
      'cantidad',
      'cantidadSalida',
      'cantidadDespachada',
    ], null),
    [IDS.detalleUnidad]: valorDe(item, [
      'unidadMedida',
      'unidad',
    ], null),
    [IDS.detalleFechaEfectiva]: valorDe(item, [
      'fechaEfectiva',
      'fechaSalida',
      'fecha',
    ], null),
    [IDS.detalleFechaRegistroSalida]: valorDe(item, [
      'fechaRegistro',
      'fechaHoraRegistro',
      'fechaRegistroServidor',
      'creadoEn',
      'fechaCreacion',
      'timestamp',
    ], null),
    [IDS.detalleDocumento]: valorDe(item, [
      'documentoReferencia',
      'documento',
      'referencia',
      'numeroDocumento',
    ], null),
    [IDS.detalleUsuario]: usuarioSalida(item),
    [IDS.detalleEstado]: estadoSalida(item),
    [IDS.detalleObservaciones]: valorDe(item, ['observaciones', 'notas'], null),
  };

  Object.entries(campos).forEach(([id, valor]) => {
    let mostrado = textoO(valor);
    if (id === IDS.detalleCantidad) mostrado = formatearCantidad(valor);
    else if (id === IDS.detalleFechaEfectiva) mostrado = formatearFecha(valor);
    else if (id === IDS.detalleFechaRegistroSalida) mostrado = formatearFechaHora(valor);
    establecerTexto(id, mostrado);
  });

  estado.ultimoDetalle = item || null;
}

function buscarSalidaHistorial(referencia = {}) {
  const id = normalizar(referencia.id);
  const indice = Number(referencia.indice);

  if (id) {
    const encontrada = estado.historial.find((item) => normalizar(idSalida(item)) === id);
    if (encontrada) return encontrada;
  }

  if (referencia.item && esObjeto(referencia.item)) return referencia.item;

  if (Number.isInteger(indice) && indice >= 0 && estado.historial[indice]) {
    return estado.historial[indice];
  }

  return null;
}

async function cargarDetalleSalida(referencia = {}) {
  const silencioso = Boolean(referencia.silencioso);
  const item = buscarSalidaHistorial(referencia);
  const id = normalizar(referencia.id || idSalida(item));

  if (!id) {
    renderDetalle(item || {});
    if (!silencioso) {
      mostrarMensaje('advertencia', 'La salida seleccionada no informa un identificador; no se pudo consultar su detalle al backend.');
    }
    return;
  }

  const resultado = await ejecutarOperacion('detalle', [{
    operacion: OPERACIONES.detalle,
    tipoSalida: TIPO_SALIDA,
    idSalida: id,
    salidaId: id,
    soloLectura: true,
    noModificar: true,
    noEliminar: true,
  }], { silencioso: true });

  if (resultado.ok) {
    const detalle = extraerObjeto(resultado.respuesta, [
      'salida',
      'detalle',
      'registro',
      'data',
    ]) || item || {};
    renderDetalle(detalle);
    return;
  }

  renderDetalle(item || {});

  if (resultado.noDisponible) {
    if (!silencioso && !estado.detalleSinContratoAvisado) {
      estado.detalleSinContratoAvisado = true;
      mostrarMensaje(
        'info',
        'La operación de detalle no está disponible en la conexión. Se muestra la información real ya consultada en el historial.'
      );
    }
    return;
  }

  if (!silencioso) {
    mostrarMensaje(
      'advertencia',
      `${mensajeError(resultado.error, 'No se pudo consultar el detalle al backend.')} Se muestra la información del historial.`
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Formulario: limpieza y reinicio                                            */
/* -------------------------------------------------------------------------- */

function nuevaSalida() {
  if (estado.operacion.enviando) return;

  porId(IDS.formSalida)?.reset();
  limpiarValidacionesSalida();

  estado.seleccion.insumo = null;
  estado.seleccion.lote = null;
  estado.lotes = [];
  estado.operacion = {
    enviando: false,
    confirmada: false,
    pendiente: false,
    claveIdempotencia: '',
    ultimaConfirmacion: null,
  };

  estado.listas.insumo?.limpiar?.();
  estado.listas.lote?.limpiar?.();
  estado.listas.lote?.setItems?.([]);
  estado.listas.lote?.setDisabled?.(true);
  if (estado.listas.lote?.input) {
    estado.listas.lote.input.placeholder = 'Seleccione primero un insumo…';
  }

  establecerTexto(IDS.detalleCodigoInsumo, '—');
  establecerTexto(IDS.detalleUnidadInsumo, '—');
  establecerTexto(IDS.detalleExistenciaLote, '—');
  establecerTexto(IDS.detalleFechaRegistro, 'Generada por el servidor al confirmar');

  estado.ultimoDetalle = null;

  aplicarPermisosUI();

  if (estado.acceso.autorizado && estado.acceso.permisos.registrar !== false) {
    mostrarMensaje('info', 'Formulario listo. Seleccione un insumo y un lote de forma manual para registrar la salida.');
    estado.listas.insumo?.input?.focus?.();
  }
}

/* -------------------------------------------------------------------------- */
/* Eventos                                                                    */
/* -------------------------------------------------------------------------- */

let temporizadorCantidad = null;

function registrarEventos() {
  porId(IDS.formSalida)?.addEventListener('submit', (evento) => {
    confirmarSalida(evento).catch((error) => {
      estado.ultimoError = error;
      mostrarMensaje('error', mensajeError(error, 'No se pudo registrar la salida a paciente.'));
    });
  });

  porId(IDS.btnNuevaSalida)?.addEventListener('click', nuevaSalida);
  porId(IDS.btnCancelar)?.addEventListener('click', nuevaSalida);

  porId(IDS.btnActualizarHistorial)?.addEventListener('click', () => {
    consultarHistorial({ pagina: 1 }).catch((error) => {
      estado.ultimoError = error;
      mostrarMensaje('error', mensajeError(error, 'No se pudo actualizar el historial.'));
    });
  });

  porId(IDS.formFiltros)?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    consultarHistorial({ pagina: 1 }).catch((error) => {
      estado.ultimoError = error;
      mostrarMensaje('error', mensajeError(error, 'No se pudo consultar el historial.'));
    });
  });

  porId(IDS.formFiltros)?.addEventListener('reset', () => {
    window.setTimeout(() => {
      consultarHistorial({ pagina: 1, omitirFiltros: true }).catch((error) => {
        estado.ultimoError = error;
        mostrarMensaje('error', mensajeError(error, 'No se pudo consultar el historial.'));
      });
    }, 0);
  });

  porId(IDS.tabla)?.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-app-accion="ver-detalle-salida-paciente"]');
    if (!boton) return;

    cargarDetalleSalida({
      id: boton.getAttribute('data-app-id') || '',
      indice: boton.getAttribute('data-app-indice') || '',
    }).catch((error) => {
      estado.ultimoError = error;
      mostrarMensaje('error', mensajeError(error, 'No se pudo cargar el detalle de la salida.'));
    });
  });

  porId(IDS.paginacion)?.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-app-pagina]');
    if (!boton || boton.disabled) return;

    const direccion = boton.getAttribute('data-app-pagina');
    const { pagina, totalPaginas } = estado.paginacion;
    const siguiente = direccion === 'next' ? pagina + 1 : pagina - 1;

    if (siguiente < 1 || siguiente > totalPaginas) return;

    consultarHistorial({ pagina: siguiente }).catch((error) => {
      estado.ultimoError = error;
      mostrarMensaje('error', mensajeError(error, 'No se pudo cargar la página solicitada.'));
    });
  });

  porId(IDS.cantidad)?.addEventListener('input', () => {
    window.clearTimeout(temporizadorCantidad);
    temporizadorCantidad = window.setTimeout(() => {
      if (!estado.seleccion.lote) return;

      const existencia = validaciones.obtenerExistenciaLote(estado.seleccion.lote);
      const cantidad = normalizar(porId(IDS.cantidad)?.value);

      if (!cantidad) {
        aplicarResultadoValidacion(IDS.grupoCantidad, IDS.errorCantidad, {
          valido: true,
          mensaje: '',
        });
        return;
      }

      const resultado = validaciones.validarCantidadContraExistencia(cantidad, existencia, {
        campo: 'cantidad',
        etiqueta: `cantidad${estado.seleccion.insumo
          ? ` en ${textoO(valorDe(estado.seleccion.insumo, ['unidadMedida', 'unidad'], ''), '')}`
          : ''}`,
        mensaje: 'La cantidad supera la existencia disponible del lote seleccionado.',
        mensajeExistencia: 'No se pudo comprobar la existencia disponible. Vuelva a seleccionar el lote.',
      });

      aplicarResultadoValidacion(IDS.grupoCantidad, IDS.errorCantidad, resultado);
    }, 200);
  });

  porId(IDS.fechaEfectiva)?.addEventListener('change', () => {
    aplicarResultadoValidacion(IDS.grupoFecha, IDS.errorFecha, {
      valido: true,
      mensaje: '',
    });
  });

  porId(IDS.filtroFechaInicial)?.addEventListener('change', () => {
    const inicial = normalizar(porId(IDS.filtroFechaInicial)?.value);
    const final = normalizar(porId(IDS.filtroFechaFinal)?.value);
    if (inicial && final && inicial > final) {
      mostrarMensaje('advertencia', 'La fecha inicial es posterior a la fecha final. Revise los filtros.');
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Inicialización                                                             */
/* -------------------------------------------------------------------------- */

async function inicializar() {
  registrarEventos();
  bloquearPantalla();

  const acceso = await verificarAcceso();
  if (!acceso) return;

  const tareas = [inicializarListas()];
  if (CONTRATO_CONEXION.estados.length > 0) tareas.push(cargarEstados());

  await Promise.allSettled(tareas);

  /* Las listas se crean después de verificar el acceso; se reaplican los
     permisos para que un usuario sin registro no reciba controles activos. */
  aplicarPermisosUI();

  await consultarHistorial({ pagina: 1, omitirFiltros: true });

  if (estado.conexionNoDisponible) {
    mostrarMensaje(
      'advertencia',
      'No se encontró la conexión centralizada de Almacén en la ruta esperada. El módulo no usará datos simulados; solicite el contrato de conexión al backend antes de operar.'
    );
    return;
  }

  if (estado.operacionesAvisadas.size > 0) {
    const operaciones = Array.from(estado.operacionesAvisadas)
      .map((clave) => OPERACIONES[clave] || clave)
      .join(', ');
    mostrarMensaje(
      'advertencia',
      `El módulo no puede operar completamente porque faltan operaciones en la conexión centralizada: ${operaciones}. No se usarán datos simulados ni rutas alternativas.`
    );
    return;
  }

  mostrarMensaje(
    'info',
    'Seleccione un insumo y un lote de forma manual. La salida se confirma únicamente con la respuesta exitosa del backend.'
  );
}

document.addEventListener('DOMContentLoaded', () => {
  inicializar().catch((error) => {
    estado.ultimoError = error;
    console.error('[salida-pacientes] Error al inicializar el módulo.', error);
    mostrarMensaje('error', mensajeError(error, 'No se pudo inicializar el módulo Salida a pacientes.'));
    bloquearPantalla();
  });
});
