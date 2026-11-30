/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Farmacia/Tratamientos/tratamientos.js
 * -----------------------------------------------------------------------------
 * Lógica funcional del módulo de Tratamientos de Farmacia.
 *
 * RESPONSABILIDADES
 * - Verificar sesión, departamento, rol y permisos antes de habilitar la
 *   interfaz; la autorización definitiva siempre corresponde al backend.
 * - Consultar medicamentos, lotes, pacientes autorizados, estados, formatos,
 *   resumen, historial, detalle, seguimiento y alertas mediante la conexión
 *   centralizada de Farmacia. No se crean catálogos estáticos.
 * - Registrar únicamente los datos contemplados por el formato devuelto por
 *   el backend, con selección manual de medicamento, lote y paciente.
 * - Permitir fechas efectivas retroactivas sin reemplazarlas: la fecha y hora
 *   real de registro la conserva el servidor.
 * - Mostrar seguimiento y alertas solamente cuando el backend los devuelve
 *   para el registro consultado y una regla aprobada así lo permite.
 *
 * REGLAS RESPETADAS
 * - No se prescriben tratamientos, no se calculan dosis, no se inventan
 *   pautas de administración, estados clínicos ni reglas de seguimiento.
 * - No se asume que todos los tratamientos duran diez días: el indicador del
 *   día 10 permanece oculto salvo configuración aprobada y alerta real.
 * - No se almacenan datos de pacientes en localStorage/sessionStorage.
 * - No se generan eventos de bitácora desde JavaScript: las operaciones y
 *   correcciones las registran los procesos autorizados del backend.
 * - No se editan ni eliminan registros confirmados desde esta pantalla.
 * - No se implementa FEFO ni selección automática de lotes.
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
 *   medicamentos(...), lotesPorMedicamento(...), pacientes(...),
 *   estados(...), formatos(...), registrar(...), resumen(...),
 *   historial(...), detalle(...), seguimientoConfig(...),
 *   seguimiento(...), alertas(...).
 *
 * Si un método aún no existe, se informa la dependencia con un mensaje claro
 * y NO se simulan registros, pacientes, lotes, alertas ni resultados.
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
    'consultarPermisosTratamiento',
    'consultarPermisosTratamientos',
    'obtenerPermisosTratamientos',
  ],
  permisoCrearMedicamento: [
    'puedeCrearMedicamento',
    'consultarPermisoCrearMedicamento',
    'verificarPermisoCrearMedicamento',
  ],
  abrirCrearMedicamento: [
    'abrirCrearMedicamento',
    'iniciarCreacionMedicamento',
    'consultarFormularioCrearMedicamento',
  ],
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
  pacientes: [
    'consultarPacientesAutorizados',
    'consultarIdentificadoresPacientes',
    'consultarPacientes',
    'obtenerPacientesAutorizados',
  ],
  estados: [
    'consultarEstadosTratamiento',
    'consultarEstadosTratamientos',
    'obtenerEstadosTratamientos',
  ],
  formatos: [
    'consultarFormatosTratamiento',
    'consultarCamposTratamiento',
    'obtenerFormatosTratamientos',
    'consultarConfiguracionTratamientos',
  ],
  registrar: [
    'registrarTratamiento',
    'guardarTratamiento',
    'crearTratamiento',
    'registrarTratamientoFarmacia',
  ],
  resumen: [
    'consultarResumenTratamientos',
    'obtenerResumenTratamientos',
    'consultarEstadisticasTratamientos',
  ],
  historial: [
    'consultarHistorialTratamientos',
    'obtenerHistorialTratamientos',
    'listarTratamientos',
    'consultarTratamientos',
  ],
  detalle: [
    'consultarDetalleTratamiento',
    'obtenerDetalleTratamiento',
    'consultarTratamiento',
  ],
  seguimientoConfig: [
    'consultarConfiguracionSeguimientoTratamiento',
    'consultarReglasSeguimientoTratamientos',
    'obtenerConfiguracionSeguimiento',
  ],
  seguimiento: [
    'consultarSeguimientoTratamiento',
    'obtenerSeguimientoTratamiento',
    'consultarEvolucionTratamiento',
  ],
  alertas: [
    'consultarAlertasTratamiento',
    'obtenerAlertasTratamientos',
    'consultarAlertas',
  ],
});

const IDS = Object.freeze({
  form: 'form-tratamiento',
  formFiltros: 'form-filtros-tratamientos',
  mensaje: 'mensaje-tratamiento',
  identificador: 'campo-identificador-tratamiento',
  paciente: 'campo-identificador-paciente',
  medicamento: 'campo-medicamento-tratamiento',
  btnAgregarMedicamento: 'btn-agregar-medicamento-tratamiento',
  lote: 'campo-lote-tratamiento',
  camposFormato: 'campos-formatos-tratamiento',
  fechaInicio: 'campo-fecha-inicio-tratamiento',
  fechaFin: 'campo-fecha-fin-tratamiento',
  fechaRegistro: 'campo-fecha-registro-tratamiento',
  estado: 'campo-estado-tratamiento',
  observaciones: 'campo-observaciones-tratamiento',
  tabla: 'tabla-tratamientos',
  busqueda: 'busqueda-tratamientos',
  filtroIdentificador: 'filtro-identificador-tratamiento',
  filtroMedicamento: 'filtro-medicamento-tratamiento',
  filtroCodigo: 'filtro-codigo-tratamiento',
  filtroFechaInicial: 'filtro-fecha-inicio-tratamiento',
  filtroFechaFinal: 'filtro-fecha-fin-tratamiento',
  filtroEstado: 'filtro-estado-tratamiento',
  paginacion: 'paginacion-tratamientos',
  resumenTotal: 'tratamientos-total-registros',
  resumenActivos: 'tratamientos-registros-activos',
  resumenFinalizados: 'tratamientos-registros-finalizados',
  resumenPendientes: 'tratamientos-pendientes-seguimiento',
  resumenAlertas: 'tratamientos-alertas',
  resumenActividad: 'tratamientos-actividad-periodo',
  btnNuevo: 'btn-nuevo-tratamiento',
  btnGuardar: 'btn-guardar-tratamiento',
  btnCancelar: 'btn-cancelar-tratamiento',
  btnBuscar: 'btn-buscar-tratamientos',
  btnLimpiar: 'btn-limpiar-filtros-tratamientos',
  seguimiento: 'seguimiento-tratamientos',
  indicadorDia10: 'indicador-alerta-dia-10-tratamiento',
  indicadorDia10Detalle: 'indicador-alerta-dia-10-detalle',
  modal: 'modal-detalle-tratamiento',
  modalCerrar: 'modal-detalle-tratamiento-cerrar',
  modalAceptar: 'modal-detalle-tratamiento-aceptar',
  modalEstado: 'modal-detalle-tratamiento-estado-carga',
});

const DETALLE_IDS = Object.freeze({
  identificador: 'detalle-tratamiento-identificador',
  medicamento: 'detalle-tratamiento-medicamento',
  lote: 'detalle-tratamiento-lote',
  formato: 'detalle-tratamiento-formato',
  fechaInicio: 'detalle-tratamiento-fecha-inicio',
  fechaFin: 'detalle-tratamiento-fecha-fin',
  estado: 'detalle-tratamiento-estado',
  responsable: 'detalle-tratamiento-responsable',
  seguimiento: 'detalle-tratamiento-seguimiento',
  paciente: 'detalle-tratamiento-paciente',
  pacienteReferencia: 'detalle-tratamiento-paciente-referencia',
});

const MODAL_IDS = Object.freeze({
  identificador: 'modal-detalle-tratamiento-identificador',
  medicamento: 'modal-detalle-tratamiento-medicamento',
  lote: 'modal-detalle-tratamiento-lote',
  formato: 'modal-detalle-tratamiento-formato',
  fechaInicio: 'modal-detalle-tratamiento-fecha-inicio',
  fechaFin: 'modal-detalle-tratamiento-fecha-fin',
  fechaRegistro: 'modal-detalle-tratamiento-fecha-registro',
  estado: 'modal-detalle-tratamiento-estado',
  responsable: 'modal-detalle-tratamiento-responsable',
  seguimiento: 'modal-detalle-tratamiento-seguimiento',
  observaciones: 'modal-detalle-tratamiento-observaciones',
  paciente: 'modal-detalle-tratamiento-paciente',
  pacienteReferencia: 'modal-detalle-tratamiento-paciente-referencia',
  historial: 'modal-detalle-tratamiento-historial',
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
    puedeConsultarPacientes: null,
    contextoFarmacia: null,
  },
  accesoAutorizado: false,
  listas: {
    medicamento: null,
    lote: null,
    paciente: null,
  },
  seleccion: {
    medicamento: null,
    lote: null,
    paciente: null,
  },
  formatos: [],
  estados: [],
  seguimientoConfig: null,
  dia10Aprobado: false,
  detalleId: null,
  ultimoRegistro: null,
  historial: {
    items: [],
    pagina: 1,
    tamano: 20,
    total: 0,
    totalPaginas: 1,
  },
  filtros: {
    busqueda: '',
    identificador: '',
    medicamento: '',
    codigo: '',
    fechaInicial: '',
    fechaFinal: '',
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
  [...Object.values(IDS), ...Object.values(DETALLE_IDS), ...Object.values(MODAL_IDS)].forEach((id) => {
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
  const alerta = document.createElement('div');
  alerta.className = `app-alerta app-alerta--${tipo || 'info'} app-farmacia-tratamientos-mensaje`;
  alerta.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  alerta.textContent = texto;
  contenedor.appendChild(alerta);
}

function mostrarError(texto, opciones = {}) { mostrarMensaje('error', texto, opciones); }
function mostrarExito(texto, opciones = {}) { mostrarMensaje('exito', texto, opciones); }
function mostrarInfo(texto, opciones = {}) { mostrarMensaje('info', texto, opciones); }
function mostrarAdvertencia(texto, opciones = {}) { mostrarMensaje('advertencia', texto, opciones); }

function establecerTexto(id, valor) {
  const elemento = typeof id === 'string' ? $(id) : id;
  if (!elemento) return;
  const texto = formatearTexto(valor);
  if (typeof base.establecerTexto === 'function') base.establecerTexto(elemento, texto);
  else elemento.textContent = texto;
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

function limpiarTabla(columnas = 9, titulo = 'No hay tratamientos para mostrar', texto = 'Aplique los filtros y consulte los registros reales del sistema.') {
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
    console.warn('[tratamientos] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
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
    if (esObjeto(valor) && Array.isArray(valor.items)) return valor.items;
    if (esObjeto(valor) && Array.isArray(valor.content)) return valor.content;
    if (esObjeto(valor) && Array.isArray(valor.registros)) return valor.registros;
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

function extraerRegistro(respuesta) {
  const objeto = extraerObjeto(respuesta);
  if (!esObjeto(objeto)) return null;
  if (esObjeto(objeto.registro)) return objeto.registro;
  if (esObjeto(objeto.detalle)) return objeto.detalle;
  if (esObjeto(objeto.tratamiento)) return objeto.tratamiento;
  if (esObjeto(objeto.data?.registro)) return objeto.data.registro;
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

function contextoBackend(adicional = {}) {
  return {
    modulo: 'FARMACIA',
    operacion: 'TRATAMIENTOS',
    usuario: estado.usuario,
    rol: estado.rol,
    departamento: estado.departamento,
    superadmin: esSuperAdmin(),
    contextoFarmacia: esFarmacia() || estado.permisos.contextoFarmacia === true,
    ruta: '/Frontend/Farmacia/Tratamientos/tratamientos.html',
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
      // La ruta de Tratamientos no está en NAVEGACION_VISUAL: se valida el
      // contexto de Farmacia y no se redirige automáticamente desde aquí.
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

    if (esAlmacen() || (!rolFarmacia() && !(esSuperAdmin() && permisoVisualFarmacia))) {
      mostrarError('Acceso no autorizado. Este módulo es exclusivo de Farmacia o de SuperAdmin en contexto autorizado de Farmacia.');
      bloquearInterfaz(true);
      return false;
    }

    const permisosOk = await consultarPermisos();
    if (!permisosOk) return false;

    estado.accesoAutorizado = true;
    return true;
  } catch (error) {
    console.error('[tratamientos] Error de sesión/acceso:', error);
    estado.ultimoError = error;
    mostrarError('No se pudo validar la sesión o los permisos. Inicie sesión nuevamente y vuelva a intentar.');
    bloquearInterfaz(true);
    return false;
  }
}

async function consultarPermisos() {
  try {
    const respuesta = await invocarConexion('permisos', contextoBackend({
      operacion: 'CONSULTA_TRATAMIENTOS',
    }));
    const objeto = extraerObjeto(respuesta) || {};

    if (objeto.puedeConsultar !== undefined) estado.permisos.puedeConsultar = Boolean(objeto.puedeConsultar);
    if (objeto.puedeRegistrar !== undefined) estado.permisos.puedeRegistrar = Boolean(objeto.puedeRegistrar);
    if (objeto.puedeCrearMedicamento !== undefined) estado.permisos.puedeCrearMedicamento = Boolean(objeto.puedeCrearMedicamento);
    if (objeto.puedeConsultarPacientes !== undefined) estado.permisos.puedeConsultarPacientes = Boolean(objeto.puedeConsultarPacientes);
    if (objeto.contextoFarmacia !== undefined) estado.permisos.contextoFarmacia = Boolean(objeto.contextoFarmacia);

    if (esSuperAdmin() && estado.permisos.contextoFarmacia === false) {
      mostrarError('El usuario SuperAdmin no cuenta con contexto autorizado de Farmacia para este módulo.');
      bloquearInterfaz(true);
      return false;
    }

    if (estado.permisos.puedeConsultar === false) {
      mostrarError('El backend no autoriza la consulta de tratamientos para este usuario.');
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
    mostrarAdvertencia(`No se pudieron consultar los permisos de Tratamientos. La interfaz no asume autorizaciones. ${error?.message || ''}`.trim(), { reemplazar: false });
    estado.permisos.puedeConsultar = null;
    estado.permisos.puedeRegistrar = null;
    estado.permisos.puedeCrearMedicamento = null;
    estado.permisos.puedeConsultarPacientes = null;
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
  [IDS.btnNuevo, IDS.btnGuardar, IDS.btnBuscar, IDS.btnAgregarMedicamento].forEach((id) => {
    if (!dom[id]) return;
    dom[id].disabled = bloquear;
    if (bloquear) dom[id].setAttribute('aria-disabled', 'true');
    else dom[id].removeAttribute('aria-disabled');
  });
}

function aplicarPermisosUI() {
  if (!estado.accesoAutorizado) return;

  if (estado.permisos.puedeRegistrar !== true) {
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

  estado.listas.paciente?.setDisabled(estado.permisos.puedeConsultarPacientes !== true);
  if (estado.permisos.puedeConsultarPacientes !== true && estado.permisos.puedeConsultarPacientes === false) {
    const errorPaciente = $('error-paciente-tratamiento');
    if (errorPaciente) {
      errorPaciente.textContent = 'La consulta de identificadores de pacientes no está autorizada para este usuario.';
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Identificadores autorizados                                                */
/* -------------------------------------------------------------------------- */

function obtenerIdMedicamento(item) {
  return valorDe(item, ['id', 'idMedicamento', 'medicamentoId', 'codigo', 'codigoMedicamento', 'uuid'], null);
}

function obtenerIdLote(item) {
  return valorDe(item, ['id', 'idLote', 'loteId', 'numeroLote', 'lote', 'numero', 'codigoLote'], null);
}

function obtenerIdTratamiento(item) {
  return valorDe(item, [
    'id', 'identificador', 'tratamientoId', 'idTratamiento',
    'codigoTratamiento', 'folio', 'numeroRegistro',
  ], null);
}

/**
 * Devuelve solo la referencia autorizada del paciente. Nunca se construyen
 * nombres ni datos clínicos a partir de otros campos del objeto.
 */
function obtenerReferenciaPaciente(item) {
  if (!item || typeof item !== 'object') return normalizarTexto(item);
  return normalizarTexto(valorDe(item, [
    'referencia', 'referenciaPaciente', 'identificador', 'identificadorPaciente',
    'codigo', 'codigoPaciente', 'numeroIdentificador',
  ], ''));
}

function etiquetaMedicamento(item) {
  if (!esObjeto(item)) return normalizarTexto(item) || 'Medicamento registrado';
  const nombre = valorDe(item, ['nombre', 'nombreMedicamento', 'descripcion', 'medicamento'], '');
  const codigo = valorDe(item, ['codigo', 'codigoMedicamento'], '');
  if (nombre && codigo) return `${nombre} (${codigo})`;
  return normalizarTexto(nombre || codigo) || 'Medicamento registrado';
}

function datosMedicamentoSeleccionado() {
  const item = estado.seleccion.medicamento;
  if (!item) return null;
  return {
    id: obtenerIdMedicamento(item),
    codigo: valorDe(item, ['codigo', 'codigoMedicamento'], null),
    nombre: valorDe(item, ['nombre', 'nombreMedicamento', 'descripcion'], null),
  };
}

function datosLoteSeleccionado() {
  const item = estado.seleccion.lote;
  if (!item) return null;
  return {
    id: obtenerIdLote(item),
    numeroLote: valorDe(item, ['numeroLote', 'lote', 'numero', 'codigoLote'], null),
    fechaVencimiento: valorDe(item, ['fechaVencimiento', 'vencimiento'], null),
    existenciaDisponible: valorDe(item, ['existenciaDisponible', 'existencia', 'saldo'], null),
  };
}

function datosPacienteSeleccionado() {
  const item = estado.seleccion.paciente;
  if (!item || estado.permisos.puedeConsultarPacientes !== true) return null;
  return {
    identificador: obtenerReferenciaPaciente(item) || null,
    id: valorDe(item, ['id', 'idPaciente', 'pacienteId'], null),
  };
}

/* -------------------------------------------------------------------------- */
/* Listas buscables (proveedores reales, sin catálogos locales)               */
/* -------------------------------------------------------------------------- */

async function proveedorMedicamentos({ query } = {}) {
  try {
    const respuesta = await invocarConexion('medicamentos', contextoBackend({
      operacion: 'CONSULTA_MEDICAMENTOS',
      busqueda: normalizarTexto(query),
      nombre: normalizarTexto(query),
      codigo: normalizarTexto(query),
      soloExistentes: true,
    }));
    return extraerLista(respuesta, ['medicamentos', 'productos', 'items']);
  } catch (error) {
    console.warn('[tratamientos] No se pudieron consultar medicamentos:', error);
    mostrarAdvertencia('No se pudo consultar el catálogo real de medicamentos. Verifique la conexión centralizada.', { reemplazar: false });
    return [];
  }
}

async function proveedorLotes({ query, contexto } = {}) {
  const medicamento = datosMedicamentoSeleccionado();
  if (!medicamento || medicamento.id === null || medicamento.id === undefined) return [];

  try {
    const respuesta = await invocarConexion('lotesPorMedicamento', contextoBackend({
      operacion: 'CONSULTA_LOTES_TRATAMIENTO',
      medicamento,
      medicamentoId: medicamento.id,
      busqueda: normalizarTexto(query),
      soloRelacionados: true,
      seleccionManual: true,
      contexto: contexto || {},
    }));
    return extraerLista(respuesta, ['lotes', 'items']);
  } catch (error) {
    console.warn('[tratamientos] No se pudieron consultar lotes:', error);
    mostrarAdvertencia('No se pudieron consultar los lotes relacionados con el medicamento seleccionado.', { reemplazar: false });
    return [];
  }
}

async function proveedorPacientes({ query } = {}) {
  if (estado.permisos.puedeConsultarPacientes !== true) return [];

  try {
    const respuesta = await invocarConexion('pacientes', contextoBackend({
      operacion: 'CONSULTA_IDENTIFICADORES_PACIENTE',
      busqueda: normalizarTexto(query),
      soloIdentificadores: true,
      datosMinimos: true,
    }));
    return extraerLista(respuesta, ['pacientes', 'identificadores', 'items']);
  } catch (error) {
    console.warn('[tratamientos] No se pudieron consultar pacientes autorizados:', error);
    mostrarAdvertencia('No se pudieron consultar los identificadores de pacientes autorizados.', { reemplazar: false });
    return [];
  }
}

function alSeleccionarMedicamento(item) {
  estado.seleccion.medicamento = item || null;
  estado.seleccion.lote = null;

  if (estado.listas.lote) {
    estado.listas.lote.limpiar();
    estado.listas.lote.setDisabled(!estado.seleccion.medicamento);
    estado.listas.lote.setContexto({ medicamento: datosMedicamentoSeleccionado() });
  }
  const errorLote = $('error-lote-tratamiento');
  if (errorLote) errorLote.textContent = '';

  if (estado.seleccion.medicamento && estado.listas.lote) {
    estado.listas.lote.ejecutarBusqueda('');
  }
}

function alSeleccionarLote(item) {
  estado.seleccion.lote = item || null;
  const errorLote = $('error-lote-tratamiento');
  if (errorLote) errorLote.textContent = '';
}

function alSeleccionarPaciente(item) {
  estado.seleccion.paciente = item || null;
  const errorPaciente = $('error-paciente-tratamiento');
  if (errorPaciente) errorPaciente.textContent = '';
}

function inicializarListas() {
  estado.listas.medicamento = listasBuscables.crearListaBuscable({
    elemento: dom[IDS.medicamento],
    tipo: 'medicamento',
    placeholder: 'Buscar medicamento por nombre o código…',
    buscarProvider: proveedorMedicamentos,
    getId: (item) => obtenerIdMedicamento(item),
    getLabel: (item) => etiquetaMedicamento(item),
    getCodigo: (item) => valorDe(item, ['codigo', 'codigoMedicamento'], ''),
    getDetalle: (item) => valorDe(item, ['presentacion', 'descripcion', 'nombreGenerico'], ''),
    onSeleccion: (item) => alSeleccionarMedicamento(item),
  });

  estado.listas.lote = listasBuscables.crearListaBuscable({
    elemento: dom[IDS.lote],
    tipo: 'lote',
    placeholder: 'Seleccione primero un medicamento…',
    disabled: true,
    buscarProvider: proveedorLotes,
    getId: (item) => obtenerIdLote(item),
    getLabel: (item) => normalizarTexto(valorDe(item, ['numeroLote', 'lote', 'numero', 'codigoLote'], 'Lote')),
    getCodigo: (item) => valorDe(item, ['codigoLote', 'codigoBarras', 'codigo'], ''),
    getDetalle: (item) => {
      const partes = [];
      const vencimiento = valorDe(item, ['fechaVencimiento', 'vencimiento'], '');
      if (vencimiento) partes.push(`Vence: ${formatearFecha(vencimiento)}`);
      const existencia = valorDe(item, ['existenciaDisponible', 'existencia', 'saldo'], '');
      if (existencia !== '' && existencia !== null && existencia !== undefined) {
        partes.push(`Disponible: ${normalizarTexto(existencia)}`);
      }
      return partes.join(' · ');
    },
    onSeleccion: (item) => alSeleccionarLote(item),
  });

  estado.listas.paciente = listasBuscables.crearListaBuscable({
    elemento: dom[IDS.paciente],
    tipo: 'pacientes',
    placeholder: 'Buscar identificador autorizado…',
    disabled: estado.permisos.puedeConsultarPacientes !== true,
    buscarProvider: proveedorPacientes,
    getId: (item) => valorDe(item, ['id', 'idPaciente', 'pacienteId', 'identificador', 'codigo'], null),
    getLabel: (item) => obtenerReferenciaPaciente(item) || 'Identificador autorizado',
    getCodigo: (item) => valorDe(item, ['codigo', 'codigoPaciente'], ''),
    getDetalle: () => '',
    onSeleccion: (item) => alSeleccionarPaciente(item),
  });
}

async function abrirCrearMedicamento() {
  if (estado.permisos.puedeCrearMedicamento !== true) {
    mostrarAdvertencia('No cuenta con permiso para crear medicamentos. El botón permanecerá disponible solo si el backend autoriza la operación.');
    return;
  }

  try {
    await invocarConexion('abrirCrearMedicamento', contextoBackend({
      operacion: 'CREACION_MEDICAMENTO',
      origen: 'TRATAMIENTOS_FARMACIA',
    }));
    await estado.listas.medicamento?.ejecutarBusqueda('');
    mostrarInfo('El proceso autorizado de creación de medicamentos finalizó. Se actualizó el catálogo real.', { reemplazar: false });
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(mensajeDeError(error));
  }
}

/* -------------------------------------------------------------------------- */
/* Catálogos reales: estados, formatos y configuración de seguimiento         */
/* -------------------------------------------------------------------------- */

function extraerEstados(respuesta) {
  const lista = extraerLista(respuesta, ['estados', 'items']);
  return lista.map((item) => {
    if (!esObjeto(item)) {
      const texto = normalizarTexto(item);
      return texto ? { valor: texto, etiqueta: texto } : null;
    }
    return {
      valor: valorDe(item, ['valor', 'id', 'codigo', 'clave', 'estado'], null),
      etiqueta: normalizarTexto(valorDe(item, ['etiqueta', 'nombre', 'descripcion', 'estado'], '')),
    };
  }).filter((item) => item && item.valor !== null && item.valor !== '' && item.etiqueta !== '');
}

function aplicarEstados(items) {
  estado.estados = Array.isArray(items) ? items : [];
  [dom[IDS.estado], dom[IDS.filtroEstado]].forEach((select) => {
    if (!select) return;
    const valorActual = select.value;
    select.replaceChildren();
    const opcionBase = crearElemento('option', { texto: select === dom[IDS.filtroEstado] ? 'Todos' : 'Seleccione un estado' });
    opcionBase.value = '';
    select.appendChild(opcionBase);
    estado.estados.forEach((estadoItem) => {
      const opcion = crearElemento('option', { texto: estadoItem.etiqueta });
      opcion.value = String(estadoItem.valor);
      select.appendChild(opcion);
    });
    if (estado.estados.some((item) => String(item.valor) === valorActual)) select.value = valorActual;
  });
}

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
    const opciones = descriptor.opciones.filter((opcion) =>
      opcion !== null && opcion !== undefined && (esObjeto(opcion) || typeof opcion !== 'object')
    );
    const vacia = crearElemento('option', { texto: 'Seleccione…' });
    vacia.value = '';
    control.appendChild(vacia);
    opciones.forEach((opcion) => {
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
    if (descriptor.tipo === 'date') control.setAttribute('aria-describedby', 'ayuda-fechas-tratamiento');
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
      clases: 'app-farmacia-tratamientos-nota',
      texto: normalizarTexto(valorDe(extraerObjeto(respuesta), ['mensaje', 'descripcion'], '')) ||
        'El backend no informó campos adicionales del formato; no se generan campos clínicos por esta pantalla.',
    });
    contenedor.replaceChildren(nota);
    return;
  }

  const fragmento = document.createDocumentFragment();
  estado.formatos.forEach((descriptor) => {
    const campo = crearElemento('div', { clases: 'app-campo' });
    const etiqueta = crearElemento('label', {
      clases: 'app-campo__etiqueta',
      texto: descriptor.etiqueta,
      atributos: { for: descriptor.nombre },
    });
    campo.appendChild(etiqueta);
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

/**
 * Una regla del día 10 solo se considera aprobada si el backend la declara
 * explícitamente y la marca como aprobada/activa. Nunca se calcula a partir
 * de fechas ni se asume para todos los tratamientos.
 */
function configuracionDia10(config) {
  if (!config) return null;
  if (Array.isArray(config)) {
    return config.find((regla) => esObjeto(regla) &&
      aEntero(valorDe(regla, ['dia', 'numeroDia', 'dias'], 0), 0) === 10 &&
      (valorDe(regla, ['aprobada', 'aprobado', 'autorizada'], false) === true) &&
      valorDe(regla, ['activa', 'activo', 'vigente'], true) !== false
    ) || null;
  }
  if (!esObjeto(config)) return null;

  const candidatos = [config];
  ['reglaDia10', 'seguimientoDia10', 'reglaSeguimientoDia10', 'dia10'].forEach((clave) => {
    if (esObjeto(config[clave])) candidatos.push(config[clave]);
  });

  return candidatos.find((regla) => {
    const aprobada = valorDe(regla, ['aprobada', 'aprobado', 'autorizada', 'autorizado'], false) === true;
    if (!aprobada) return false;
    if (valorDe(regla, ['activa', 'activo', 'vigente'], true) === false) return false;
    const dia = valorDe(regla, ['dia', 'numeroDia', 'dias'], null);
    return dia === null || aEntero(dia, 0) === 10;
  }) || null;
}

function ocultarIndicadorDia10() {
  if (!dom[IDS.indicadorDia10]) return;
  dom[IDS.indicadorDia10].hidden = true;
  dom[IDS.indicadorDia10].setAttribute('aria-hidden', 'true');
  if (dom[IDS.indicadorDia10Detalle]) dom[IDS.indicadorDia10Detalle].textContent = '—';
}

async function cargarCatalogos() {
  const contexto = contextoBackend({ operacion: 'CATALOGOS_TRATAMIENTOS' });
  const resultados = await Promise.allSettled([
    invocarConexion('estados', contexto),
    invocarConexion('formatos', contexto),
    invocarConexion('seguimientoConfig', contexto),
  ]);

  const [estadosResultado, formatosResultado, configuracionResultado] = resultados;

  if (estadosResultado.status === 'fulfilled') {
    aplicarEstados(extraerEstados(estadosResultado.value));
    if (estado.estados.length === 0) {
      mostrarInfo('El backend no informó estados de tratamiento; no se han inventado categorías propias.', { reemplazar: false });
    }
  } else {
    estado.ultimoError = estadosResultado.reason;
    mostrarAdvertencia(mensajeConexion('estados'), { reemplazar: false });
  }

  if (formatosResultado.status === 'fulfilled') {
    aplicarFormatos(extraerFormatos(formatosResultado.value), formatosResultado.value);
  } else {
    estado.ultimoError = formatosResultado.reason;
    aplicarFormatos([], null);
    mostrarAdvertencia(mensajeConexion('formatos'), { reemplazar: false });
  }

  if (configuracionResultado.status === 'fulfilled') {
    estado.seguimientoConfig = extraerObjeto(configuracionResultado.value);
    estado.dia10Aprobado = Boolean(configuracionDia10(configuracionResultado.value));
  } else {
    estado.seguimientoConfig = null;
    estado.dia10Aprobado = false;
  }
  ocultarIndicadorDia10();
}

/* -------------------------------------------------------------------------- */
/* Formulario de registro                                                     */
/* -------------------------------------------------------------------------- */

function validacionAdicional(datos) {
  const errores = [];

  if (estado.seleccion.lote && !estado.seleccion.medicamento) {
    errores.push(validaciones.resultadoInvalido(
      'lote',
      'LOTE_SIN_MEDICAMENTO',
      'Debe seleccionar un medicamento antes de seleccionar un lote.'
    ));
  }

  const inicio = normalizarTexto(datos.fechaInicioTratamiento);
  const fin = normalizarTexto(datos.fechaFinTratamiento);
  if (inicio && fin) {
    const periodo = validaciones.validarPeriodo(inicio, fin, {
      campoInicio: 'fechaInicioTratamiento',
      campoFin: 'fechaFinTratamiento',
      etiquetaInicio: 'fecha de inicio',
      etiquetaFin: 'fecha de finalización',
      obligatorio: true,
    });
    if (!periodo.valido) errores.push(periodo);
  }

  estado.formatos.forEach((descriptor) => {
    if (!descriptor.requerido) return;
    if (normalizarTexto(datos[descriptor.nombre]) === '') {
      errores.push(validaciones.resultadoInvalido(
        descriptor.nombre,
        'CAMPO_FORMATO_REQUERIDO',
        `Debe completar "${descriptor.etiqueta}" según el formato informado por el backend.`
      ));
    }
  });

  if (valorDe(estado.seguimientoConfig, ['pacienteRequerido', 'requierePaciente'], false) === true &&
      !estado.seleccion.paciente) {
    errores.push(validaciones.resultadoInvalido(
      'paciente',
      'PACIENTE_REQUERIDO',
      'El formato autorizado requiere la identificación del paciente.'
    ));
  }

  if (errores.length === 0) return true;
  return { valido: false, errores };
}

function construirPayloadTratamiento(datos) {
  return {
    ...contextoBackend({ operacion: 'REGISTRO_TRATAMIENTO' }),
    identificadorTratamiento: normalizarTexto(datos.identificadorTratamiento) || null,
    fechaInicio: normalizarTexto(datos.fechaInicioTratamiento) || null,
    fechaFin: normalizarTexto(datos.fechaFinTratamiento) || null,
    estado: normalizarTexto(datos.estadoTratamiento) || null,
    observaciones: normalizarTexto(datos.observaciones) || null,
    camposFormato: leerCamposFormato(),
    medicamento: datosMedicamentoSeleccionado(),
    lote: datosLoteSeleccionado(),
    paciente: datosPacienteSeleccionado(),
    fechaRegistroDeterminadaPorServidor: true,
    datosOriginales: { ...datos },
  };
}

async function enviarTratamiento(datos) {
  if (!estado.accesoAutorizado || estado.permisos.puedeRegistrar !== true) {
    throw new Error('El backend no ha autorizado el registro de tratamientos para este usuario.');
  }

  const respuesta = await invocarConexion('registrar', construirPayloadTratamiento(datos));
  const objeto = extraerObjeto(respuesta);

  if (respuesta === false || objeto?.exito === false || objeto?.ok === false ||
      objeto?.success === false || objeto?.error === true || objeto?.confirmado === false ||
      objeto?.registrado === false) {
    const mensaje = normalizarTexto(valorDe(objeto, ['mensaje', 'error', 'detalle'], '')) ||
      'El backend no confirmó el registro del tratamiento.';
    const error = new Error(mensaje);
    error.respuesta = respuesta;
    throw error;
  }

  const registro = extraerRegistro(respuesta) || objeto || {};
  return {
    exito: true,
    registro,
    respuesta: respuesta ?? null,
  };
}

async function alGuardarExito(respuesta) {
  const registro = extraerRegistro(respuesta) || extraerObjeto(respuesta) || {};
  estado.ultimoRegistro = esObjeto(registro) ? registro : null;

  if (esObjeto(registro)) {
    establecerTexto(dom[IDS.identificador], valorDe(registro, [
      'identificador', 'id', 'tratamientoId', 'idTratamiento', 'folio',
    ], ''));
    establecerTexto(dom[IDS.fechaRegistro], formatearFechaHora(valorDe(registro, [
      'fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro', 'creadoEn',
    ], '')));
  }

  await Promise.allSettled([
    consultarResumen(),
    consultarHistorial({ pagina: 1 }),
  ]);
}

function inicializarFormularioTratamiento() {
  if (typeof formularios.inicializarFormulario !== 'function') return null;

  controladorFormulario = formularios.inicializarFormulario(dom[IDS.form], {
    nombre: 'tratamiento-farmacia',
    modo: 'registro',
    reglas: [],
    validar: validacionAdicional,
    enviar: enviarTratamiento,
    alExito: alGuardarExito,
    contenedorMensajes: dom[IDS.mensaje],
    crearContenedorMensajes: false,
    crearEstadoEnvio: false,
    fechasEfectivas: ['fechaInicioTratamiento', 'fechaFinTratamiento'],
    permitirFechaFutura: true,
    limpiarAlGuardar: true,
    confirmarGuardar: true,
    textos: {
      guardarRegistro: '¿Confirmar el registro del tratamiento con los datos del formato autorizado?',
      fechaRetroactiva: 'La fecha efectiva introducida es anterior a la fecha actual. El servidor conservará la fecha real de registro.',
    },
  });

  return controladorFormulario;
}

function reiniciarFormulario() {
  estado.seleccion.medicamento = null;
  estado.seleccion.lote = null;
  estado.seleccion.paciente = null;
  estado.detalleId = null;

  estado.listas.medicamento?.limpiar();
  if (estado.listas.lote) {
    estado.listas.lote.limpiar();
    estado.listas.lote.setDisabled(true);
  }
  estado.listas.paciente?.limpiar();

  ['error-medicamento-tratamiento', 'error-lote-tratamiento', 'error-paciente-tratamiento', 'error-fechas-tratamiento'].forEach((id) => {
    const elemento = $(id);
    if (elemento) elemento.textContent = '';
  });

  establecerTexto(dom[IDS.identificador], '');
  establecerTexto(dom[IDS.fechaRegistro], '');
  limpiarDetalle();
  ocultarIndicadorDia10();

  if (controladorFormulario?.limpiar) {
    controladorFormulario.limpiar({ confirmar: false }).catch(() => {});
  } else {
    dom[IDS.form]?.reset();
  }
}

/* -------------------------------------------------------------------------- */
/* Resumen, historial, filtros y paginación                                   */
/* -------------------------------------------------------------------------- */

function limpiarResumen() {
  [
    IDS.resumenTotal, IDS.resumenActivos, IDS.resumenFinalizados,
    IDS.resumenPendientes, IDS.resumenAlertas, IDS.resumenActividad,
  ].forEach((id) => establecerTexto(id, ''));
}

async function consultarResumen() {
  if (!estado.accesoAutorizado) return;

  try {
    const respuesta = await invocarConexion('resumen', contextoBackend({
      operacion: 'RESUMEN_TRATAMIENTOS',
      filtros: { ...estado.filtros },
    }));
    const objeto = extraerObjeto(respuesta) || {};

    const valores = {
      [IDS.resumenTotal]: valorDe(objeto, ['total', 'totalRegistros', 'registrosTotales'], null),
      [IDS.resumenActivos]: valorDe(objeto, ['activos', 'registrosActivos', 'totalActivos'], null),
      [IDS.resumenFinalizados]: valorDe(objeto, ['finalizados', 'registrosFinalizados', 'totalFinalizados'], null),
      [IDS.resumenPendientes]: valorDe(objeto, ['pendientesSeguimiento', 'registrosPendientesSeguimiento', 'pendientes'], null),
      [IDS.resumenAlertas]: valorDe(objeto, ['conAlertas', 'registrosConAlerta', 'totalAlertas'], null),
      [IDS.resumenActividad]: valorDe(objeto, ['actividadPeriodo', 'registrosPeriodo', 'actividad'], null),
    };

    Object.entries(valores).forEach(([id, valor]) => {
      establecerTexto(id, valor === null ? '' : valor);
    });
  } catch (error) {
    estado.ultimoError = error;
    // Los resúmenes no se calculan localmente a partir de datos parciales.
    limpiarResumen();
    mostrarAdvertencia(`No se pudo consultar el resumen autorizado de tratamientos. ${error?.message || ''}`.trim(), { reemplazar: false });
  }
}

function capturarFiltros() {
  estado.filtros = {
    busqueda: normalizarTexto(dom[IDS.busqueda]?.value),
    identificador: normalizarTexto(dom[IDS.filtroIdentificador]?.value),
    medicamento: normalizarTexto(dom[IDS.filtroMedicamento]?.value),
    codigo: normalizarTexto(dom[IDS.filtroCodigo]?.value),
    fechaInicial: normalizarTexto(dom[IDS.filtroFechaInicial]?.value),
    fechaFinal: normalizarTexto(dom[IDS.filtroFechaFinal]?.value),
    estado: normalizarTexto(dom[IDS.filtroEstado]?.value),
  };
  return estado.filtros;
}

function claseEstado(valor) {
  const normalizado = normalizarTexto(valor).toLowerCase().replace(/[\s_]+/g, '-');
  const mapa = Object.freeze({
    activo: 'app-farmacia-tratamientos-estado--activo',
    finalizado: 'app-farmacia-tratamientos-estado--finalizado',
    pendiente: 'app-farmacia-tratamientos-estado--pendiente',
    'pendiente-seguimiento': 'app-farmacia-tratamientos-estado--pendiente-seguimiento',
    'pendiente-de-seguimiento': 'app-farmacia-tratamientos-estado--pendiente-seguimiento',
    alerta: 'app-farmacia-tratamientos-estado--alerta',
    'con-alerta': 'app-farmacia-tratamientos-estado--con-alerta',
    anulado: 'app-farmacia-tratamientos-estado--anulado',
  });
  const clase = mapa[normalizado] || '';
  return `app-farmacia-tratamientos-estado${clase ? ` ${clase}` : ''}`;
}

function crearCelda(texto, clase = '') {
  return crearElemento('td', {
    clases: `app-tabla__celda${clase ? ` ${clase}` : ''}`,
    texto: formatearTexto(texto),
  });
}

function referenciaPacienteDeFila(item) {
  if (!esObjeto(item)) return '';
  if (estado.permisos.puedeConsultarPacientes !== true) return '';
  const valor = valorDe(item, [
    'referenciaPaciente', 'pacienteReferencia', 'pacienteIdentificador',
    'paciente', 'identificadorPaciente',
  ], '');
  return obtenerReferenciaPaciente(valor);
}

function textoFormatoDeFila(item) {
  const valor = valorDe(item, [
    'informacionTratamiento', 'datosFormato', 'formato',
    'descripcionTratamiento', 'camposFormato',
  ], '');
  if (esObjeto(valor)) {
    return Object.values(valor)
      .filter((dato) => dato !== null && dato !== undefined && dato !== '')
      .map((dato) => formatearTexto(dato))
      .join(' · ');
  }
  return normalizarTexto(valor);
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
    const id = obtenerIdTratamiento(registro);
    const fila = crearElemento('tr', { clases: 'app-tabla__fila' });

    const celdaId = crearElemento('td', { clases: 'app-tabla__celda' });
    const botonId = crearBoton(formatearTexto(id), 'app-btn app-btn--secundario app-btn--sm', () => consultarDetalle(registro));
    botonId.setAttribute('aria-label', `Consultar detalle del tratamiento ${formatearTexto(id)}`);
    celdaId.appendChild(botonId);
    fila.appendChild(celdaId);

    fila.appendChild(crearCelda(referenciaPacienteDeFila(registro)));
    fila.appendChild(crearCelda(etiquetaMedicamento(valorDe(registro, ['medicamento', 'nombreMedicamento', 'producto'], null))));
    fila.appendChild(crearCelda(textoFormatoDeFila(registro)));
    fila.appendChild(crearCelda(formatearFecha(valorDe(registro, ['fechaInicio', 'fechaEfectiva', 'fechaInicioTratamiento'], ''))));
    fila.appendChild(crearCelda(formatearFecha(valorDe(registro, ['fechaFin', 'fechaFinalizacion', 'fechaFinTratamiento'], ''))));

    const estadoValor = valorDe(registro, ['estado', 'estatus', 'estadoTratamiento'], '');
    const celdaEstado = crearElemento('td', { clases: 'app-tabla__celda app-tabla__celda--estado' });
    celdaEstado.appendChild(crearElemento('span', {
      clases: claseEstado(estadoValor),
      texto: formatearTexto(estadoValor),
    }));
    fila.appendChild(celdaEstado);

    fila.appendChild(crearCelda(valorDe(registro, ['usuarioResponsable', 'responsable', 'usuario', 'registradoPor'], '')));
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
    clases: 'app-farmacia-tratamientos-paginacion-info',
    texto: `Página ${pagina} de ${totalPaginas} · ${total} tratamientos`,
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
      operacion: 'HISTORIAL_TRATAMIENTOS',
      filtros: { ...estado.filtros },
      pagina,
      tamanoPagina: estado.historial.tamano,
    }));

    const items = extraerLista(respuesta, ['tratamientos', 'registros', 'items']);
    const paginacion = extraerPaginacion(respuesta, items);

    estado.historial.items = items;
    estado.historial.pagina = paginacion.pagina;
    estado.historial.total = paginacion.total;
    estado.historial.totalPaginas = paginacion.totalPaginas;

    renderizarTabla(items);
    renderizarPaginacion();
  } catch (error) {
    estado.ultimoError = error;
    estado.historial.items = [];
    estado.historial.total = 0;
    estado.historial.pagina = pagina;
    estado.historial.totalPaginas = 1;
    limpiarTabla(9, 'No fue posible consultar el historial', 'Verifique la conexión centralizada y los permisos autorizados.');
    if (dom[IDS.paginacion]) dom[IDS.paginacion].replaceChildren();
    mostrarError(mensajeDeError(error), { reemplazar: false });
  }
}

/* -------------------------------------------------------------------------- */
/* Detalle, seguimiento y alertas (solo datos devueltos por el backend)        */
/* -------------------------------------------------------------------------- */

function limpiarDetalle() {
  [...Object.values(DETALLE_IDS), ...Object.values(MODAL_IDS)].forEach((id) => {
    const elemento = $(id);
    if (elemento && elemento !== dom[IDS.indicadorDia10Detalle]) elemento.textContent = '—';
  });
  [DETALLE_IDS.paciente, MODAL_IDS.paciente].forEach((id) => {
    const bloque = $(id);
    if (!bloque) return;
    bloque.hidden = true;
    bloque.setAttribute('aria-hidden', 'true');
  });
  ocultarIndicadorDia10();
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

function renderizarHistorialModificaciones(items) {
  const contenedor = dom[MODAL_IDS.historial];
  if (!contenedor) return;

  if (!Array.isArray(items) || items.length === 0) {
    const nota = crearElemento('p', {
      clases: 'app-farmacia-tratamientos-nota',
      texto: 'El backend no informó modificaciones autorizadas para este registro.',
    });
    contenedor.replaceChildren(nota);
    return;
  }

  const fragmento = document.createDocumentFragment();
  items.filter(esObjeto).forEach((item) => {
    const bloque = crearElemento('div', { clases: 'app-farmacia-tratamientos-historial-item' });
    bloque.append(
      crearElemento('p', {
        clases: 'app-farmacia-tratamientos-historial-fecha',
        texto: formatearFechaHora(valorDe(item, ['fecha', 'fechaModificacion', 'fechaRegistro', 'creadoEn'], '')),
      }),
      crearElemento('p', {
        clases: 'app-farmacia-tratamientos-historial-usuario',
        texto: formatearTexto(valorDe(item, ['usuario', 'usuarioResponsable', 'responsable'], '')),
      }),
      crearElemento('p', {
        clases: 'app-farmacia-tratamientos-historial-detalle',
        texto: formatearTexto(valorDe(item, ['detalle', 'descripcion', 'accion', 'motivo'], '')),
      })
    );
    fragmento.appendChild(bloque);
  });
  contenedor.replaceChildren(fragmento);
}

function renderizarDetalle(registro) {
  const datos = esObjeto(registro) ? registro : {};
  const fechaRegistro = valorDe(datos, [
    'fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro', 'creadoEn', 'registradoEn',
  ], '');
  const seguimiento = valorDe(datos, ['seguimiento', 'estadoSeguimiento', 'resumenSeguimiento'], '');
  const observaciones = valorDe(datos, ['observaciones', 'notasAdministrativas'], '');
  const formato = valorDe(datos, ['datosFormato', 'formato', 'informacionTratamiento', 'camposFormato'], '');
  const responsable = valorDe(datos, ['usuarioResponsable', 'responsable', 'usuario', 'registradoPor'], '');
  const estadoValor = valorDe(datos, ['estado', 'estatus', 'estadoTratamiento'], '');
  const referenciaPaciente = obtenerReferenciaPaciente(valorDe(datos, [
    'paciente', 'referenciaPaciente', 'pacienteReferencia', 'identificadorPaciente',
  ], ''));
  const pacienteAutorizado = estado.permisos.puedeConsultarPacientes === true && referenciaPaciente !== '';

  establecerTexto(DETALLE_IDS.identificador, obtenerIdTratamiento(datos));
  establecerTexto(DETALLE_IDS.medicamento, etiquetaMedicamento(valorDe(datos, ['medicamento', 'nombreMedicamento', 'producto'], null)));
  establecerTexto(DETALLE_IDS.lote, valorDe(datos, ['numeroLote', 'lote', 'loteNumero'], ''));
  establecerTexto(DETALLE_IDS.formato, formato);
  establecerTexto(DETALLE_IDS.fechaInicio, formatearFecha(valorDe(datos, ['fechaInicio', 'fechaEfectiva', 'fechaInicioTratamiento'], '')));
  establecerTexto(DETALLE_IDS.fechaFin, formatearFecha(valorDe(datos, ['fechaFin', 'fechaFinalizacion', 'fechaFinTratamiento'], '')));
  establecerTexto(DETALLE_IDS.estado, estadoValor);
  establecerTexto(DETALLE_IDS.responsable, responsable);
  establecerTexto(DETALLE_IDS.seguimiento, seguimiento);

  establecerTexto(MODAL_IDS.identificador, obtenerIdTratamiento(datos));
  establecerTexto(MODAL_IDS.medicamento, etiquetaMedicamento(valorDe(datos, ['medicamento', 'nombreMedicamento', 'producto'], null)));
  establecerTexto(MODAL_IDS.lote, valorDe(datos, ['numeroLote', 'lote', 'loteNumero'], ''));
  establecerTexto(MODAL_IDS.formato, formato);
  establecerTexto(MODAL_IDS.fechaInicio, formatearFecha(valorDe(datos, ['fechaInicio', 'fechaEfectiva', 'fechaInicioTratamiento'], '')));
  establecerTexto(MODAL_IDS.fechaFin, formatearFecha(valorDe(datos, ['fechaFin', 'fechaFinalizacion', 'fechaFinTratamiento'], '')));
  establecerTexto(MODAL_IDS.fechaRegistro, formatearFechaHora(fechaRegistro));
  establecerTexto(MODAL_IDS.estado, estadoValor);
  establecerTexto(MODAL_IDS.responsable, responsable);
  establecerTexto(MODAL_IDS.seguimiento, seguimiento);
  establecerTexto(MODAL_IDS.observaciones, observaciones);

  [
    [DETALLE_IDS.paciente, DETALLE_IDS.pacienteReferencia],
    [MODAL_IDS.paciente, MODAL_IDS.pacienteReferencia],
  ].forEach(([bloqueId, referenciaId]) => {
    const bloque = $(bloqueId);
    if (!bloque) return;
    bloque.hidden = !pacienteAutorizado;
    if (pacienteAutorizado) {
      bloque.removeAttribute('aria-hidden');
      establecerTexto(referenciaId, referenciaPaciente);
    } else {
      bloque.setAttribute('aria-hidden', 'true');
    }
  });

  renderizarHistorialModificaciones(valorDe(datos, ['historial', 'modificaciones', 'historialModificaciones'], []));
}

function renderizarSeguimiento(items, resumen = '') {
  const contenedor = dom[IDS.seguimiento];
  if (!contenedor) return;

  if (!Array.isArray(items) || items.length === 0) {
    contenedor.replaceChildren(crearElemento('p', {
      clases: 'app-farmacia-tratamientos-nota',
      texto: normalizarTexto(resumen) ||
        'El backend no informó evolución de seguimiento para el registro consultado.',
    }));
    return;
  }

  const fragmento = document.createDocumentFragment();
  items.filter(esObjeto).forEach((item) => {
    const bloque = crearElemento('div', { clases: 'app-farmacia-tratamientos-seguimiento-item' });
    bloque.append(
      crearElemento('p', {
        clases: 'app-farmacia-tratamientos-seguimiento-titulo',
        texto: formatearTexto(valorDe(item, ['estado', 'titulo', 'descripcion', 'evento'], '')),
      }),
      crearElemento('p', {
        clases: 'app-farmacia-tratamientos-seguimiento-detalle',
        texto: formatearTexto(valorDe(item, ['detalle', 'descripcion', 'observacion', 'nota'], '')),
      }),
      crearElemento('p', {
        clases: 'app-farmacia-tratamientos-seguimiento-fecha',
        texto: formatearFechaHora(valorDe(item, ['fecha', 'fechaSeguimiento', 'fechaRegistro'], '')),
      })
    );
    fragmento.appendChild(bloque);
  });
  contenedor.replaceChildren(fragmento);
}

async function consultarSeguimiento(id) {
  try {
    const respuesta = await invocarConexion('seguimiento', contextoBackend({
      operacion: 'SEGUIMIENTO_TRATAMIENTO',
      tratamientoId: id,
      identificador: id,
    }));
    const objeto = extraerObjeto(respuesta) || {};
    const items = extraerLista(respuesta, ['seguimiento', 'evolucion', 'eventos', 'items', 'registros']);
    const resumen = valorDe(objeto, ['resumen', 'estadoSeguimiento', 'seguimiento'], '');
    renderizarSeguimiento(items, esObjeto(resumen) ? '' : normalizarTexto(resumen));

    if (typeof resumen === 'string' && normalizarTexto(resumen) !== '') {
      establecerTexto(DETALLE_IDS.seguimiento, resumen);
      establecerTexto(MODAL_IDS.seguimiento, resumen);
    }
  } catch (error) {
    estado.ultimoError = error;
    renderizarSeguimiento([], 'No se pudo consultar el seguimiento autorizado del tratamiento.');
  }
}

function alertaCorresponde(alerta, id) {
  if (!esObjeto(alerta)) return false;
  const idAlerta = valorDe(alerta, [
    'tratamientoId', 'idTratamiento', 'identificadorTratamiento', 'identificador', 'tratamiento',
  ], null);
  if (idAlerta === null || normalizarTexto(idAlerta) !== normalizarTexto(id)) return false;

  const dia = valorDe(alerta, ['dia', 'numeroDia', 'dias'], null);
  const regla = normalizarTexto(valorDe(alerta, ['regla', 'codigoRegla', 'codigo', 'tipo'], '')).toUpperCase();
  return aEntero(dia, 0) === 10 || regla === 'DIA_10' || regla === 'SEGUIMIENTO_DIA_10';
}

function mostrarAlertaDia10(alerta) {
  if (!dom[IDS.indicadorDia10] || !alertaCorresponde(alerta, estado.detalleId)) {
    ocultarIndicadorDia10();
    return;
  }

  const texto = normalizarTexto(valorDe(alerta, ['mensaje', 'detalle', 'descripcion', 'texto'], ''));
  if (!texto) {
    ocultarIndicadorDia10();
    return;
  }

  if (dom[IDS.indicadorDia10Detalle]) dom[IDS.indicadorDia10Detalle].textContent = texto;
  dom[IDS.indicadorDia10].hidden = false;
  dom[IDS.indicadorDia10].removeAttribute('aria-hidden');
}

async function consultarAlertas(id) {
  if (!estado.dia10Aprobado || !configuracionDia10(estado.seguimientoConfig)) {
    ocultarIndicadorDia10();
    return;
  }

  try {
    const respuesta = await invocarConexion('alertas', contextoBackend({
      operacion: 'ALERTAS_TRATAMIENTO',
      tratamientoId: id,
      identificador: id,
    }));
    const alertas = extraerLista(respuesta, ['alertas', 'items', 'registros']);
    const alertaDia10 = alertas.find((alerta) => alertaCorresponde(alerta, id)) || null;
    if (alertaDia10) mostrarAlertaDia10(alertaDia10);
    else ocultarIndicadorDia10();
  } catch (error) {
    estado.ultimoError = error;
    ocultarIndicadorDia10();
  }
}

async function consultarDetalle(item) {
  const id = esObjeto(item)
    ? obtenerIdTratamiento(item)
    : valorDe(item, ['id', 'identificador'], item);

  if (id === null || id === undefined || normalizarTexto(id) === '') {
    mostrarAdvertencia('No se pudo identificar el tratamiento consultado.');
    return;
  }

  estado.detalleId = id;
  ocultarIndicadorDia10();

  try {
    const respuesta = await invocarConexion('detalle', contextoBackend({
      operacion: 'DETALLE_TRATAMIENTO',
      tratamientoId: id,
      identificador: id,
    }));
    const registro = extraerRegistro(respuesta) || {};
    renderizarDetalle(registro);
    abrirModal();
    await Promise.allSettled([
      consultarSeguimiento(id),
      consultarAlertas(id),
    ]);
  } catch (error) {
    estado.ultimoError = error;
    limpiarDetalle();
    abrirModal();
    if (dom[IDS.modalEstado]) {
      dom[IDS.modalEstado].textContent = mensajeDeError(error);
    }
    mostrarError(mensajeDeError(error), { reemplazar: false });
  }
}

/* -------------------------------------------------------------------------- */
/* Errores                                                                    */
/* -------------------------------------------------------------------------- */

function mensajeDeError(error) {
  const mensaje = normalizarTexto(error?.message || error);
  const codigo = normalizarTexto(error?.codigo).toUpperCase();

  if (codigo === 'CONEXION_NO_DISPONIBLE' || codigo === 'METODO_NO_DISPONIBLE') {
    return mensaje;
  }
  if (/sesion|sesión|expirad/i.test(mensaje)) return 'La sesión expiró o no es válida. Inicie sesión nuevamente.';
  if (/permiso|autoriz|acceso|denegad/i.test(mensaje)) return 'Acceso denegado: el usuario no cuenta con permisos para esta operación.';
  if (/medicamento/i.test(mensaje)) return 'Medicamento inexistente o no autorizado en el catálogo real.';
  if (/lote/i.test(mensaje)) return 'El lote no existe o no está relacionado con el medicamento seleccionado.';
  if (/fecha|periodo|período/i.test(mensaje)) return 'La fecha o el período indicado no es válido.';
  if (/registro|tratamiento/i.test(mensaje) && /inexistente|no encontrad|no existe/i.test(mensaje)) {
    return 'El tratamiento consultado no existe o no está disponible para este usuario.';
  }
  if (/conex|red|network|fetch|import/i.test(mensaje)) {
    return `Error de conexión con la capa centralizada de Farmacia. Verifique ${MODULO_CONEXION}.`;
  }
  if (/servidor|500|interno/i.test(mensaje)) return 'Error del servidor. La operación no fue completada.';
  return mensaje || 'No se pudo completar la operación. Intente nuevamente.';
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
        campoInicio: 'filtroFechaInicial',
        campoFin: 'filtroFechaFinal',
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

async function inicializar() {
  cacheDom();
  vincularEventos();
  limpiarResumen();
  limpiarTabla();
  ocultarIndicadorDia10();

  const conexionOk = await cargarConexion();
  if (!conexionOk) {
    mostrarAdvertencia(`No se encontró la conexión centralizada de Farmacia (${MODULO_CONEXION}). Configure las conexiones para consultar datos reales de tratamientos.`, { reemplazar: false });
  }

  const accesoOk = await verificarAcceso();
  if (!accesoOk) return;

  inicializarFormularioTratamiento();
  inicializarListas();
  aplicarPermisosUI();

  await Promise.allSettled([
    cargarCatalogos(),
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
window.appTratamientosFarmacia = Object.freeze({
  consultar: () => consultarHistorial({ pagina: 1 }),
  consultarDetalle: (identificador) => consultarDetalle(identificador),
  recargarCatalogos: () => cargarCatalogos(),
  recargarMedicamentos: () => estado.listas.medicamento?.ejecutarBusqueda(''),
  obtenerEstado: () => ({
    ...estado,
    conexion: undefined,
    listas: undefined,
    seleccion: {
      medicamento: datosMedicamentoSeleccionado(),
      lote: datosLoteSeleccionado(),
      paciente: datosPacienteSeleccionado(),
    },
  }),
});
