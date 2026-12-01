/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Farmacia/Donaciones/donaciones.js
 * ----------------------------------------------------------------------------
 * Lógica funcional del módulo de Donaciones de Farmacia.
 *
 * RESPONSABILIDADES
 * - Verificar sesión válida, departamento Farmacia, rol y permisos antes de
 *   consultar o registrar. Se rechaza explícitamente el contexto de Almacén.
 *   SuperAdmin solo opera cuando usa el contexto de Farmacia autorizado.
 * - Consultar medicamentos y lotes REALES (MySQL) a través de la conexión
 *   centralizada, con búsqueda por nombre/código y selección manual.
 * - Consultar catálogos reales de procedencias y estados. Ninguna opción es
 *   estática: solo se conservan las opciones vacías del HTML.
 * - Registrar donaciones con lote existente o lote nuevo validado por el
 *   backend, cantidad efectivamente recibida, fecha efectiva (retroactiva),
 *   procedencia, entidad donante, referencia documental y observaciones.
 * - Diferenciar la fecha efectiva de recepción de la fecha/hora REAL de
 *   registro, que siempre procede del servidor.
 * - Consultar resumen, sumatoria separada (otras procedencias / donaciones /
 *   total sin duplicar), historial con búsqueda, filtros, paginación y detalle.
 * - Gestionar correcciones únicamente mediante el procedimiento autorizado del
 *   backend, vinculado al registro original. Nunca editar ni eliminar una
 *   donación confirmada desde el frontend.
 *
 * REGLAS DE NEGOCIO RESPETADAS
 * - La donación se identifica como tal. Solo el backend confirma y genera, en
 *   una transacción, el movimiento de entrada a Inventario Mayor vinculado de
 *   forma única a la donación. Este módulo no crea existencias en Detal.
 * - Donaciones pendientes o rechazadas NO se contabilizan como recibidas.
 * - No se combinan cantidades de lotes diferentes, no se generan lotes
 *   artificiales ni se aplica FEFO o selección automática de lote.
 * - No se contabiliza dos veces la misma donación: donación y movimiento de
 *   entrada asociado representan UNA sola cantidad recibida. Las transferencias
 *   Mayor → Detal no incrementan la sumatoria.
 * - Las operaciones retroactivas y las correcciones se informan al backend
 *   para su registro en la bitácora; el frontend no simula auditoría.
 *
 * DEPENDENCIAS / CONTRATO DE INTEGRACIÓN
 * - Utilidades compartidas: ../../compartidos/js/base.js
 * - Validaciones:           ../../compartidos/js/validaciones.js
 * - Formularios:            ../../compartidos/js/formularios.js
 * - Listas buscables:       ../../compartidos/js/listas-buscables.js
 * - Control de sesión:      ../../compartidos/js/control-sesion.js
 *   (En el repositorio las carpetas se denominan `Compartidos/JS`; se mantienen
 *   las rutas indicadas en el contrato del módulo, que resuelven al mismo
 *   archivo en el entorno de desarrollo.)
 * - Conexión centralizada (obligatoria para datos y operaciones reales):
 *     ../../../conexiones/frontend/farmacia.conexion.js
 *
 * CONTRATO ESPERADO DE LA CONEXIÓN CENTRALIZADA
 * El módulo resuelve el primer método disponible de cada lista de candidatos
 * (CONTRATO_CONEXION). No inventa endpoints ni realiza solicitudes HTTP
 * propias. Si falta la conexión o una operación, se informa al usuario y se
 * muestran guiones; nunca se muestran datos simulados.
 *
 *   consultarMedicamentos({ busqueda, nombre, codigo, soloExistentes, modulo })
 *       → Medicamento[] | { items|data|registros: Medicamento[] }
 *   consultarLotesPorMedicamento({ medicamentoId, busqueda, inventario:'MAYOR' })
 *       → Lote[] | { items|data|registros: Lote[] }
 *   consultarProcedencias({ modulo:'FARMACIA', tipoOperacion:'DONACION' })
 *       → Procedencia[] | { items|data: Procedencia[] }
 *   consultarEstadosDonacion({ modulo:'FARMACIA', operacion:'DONACION' })
 *       → Estado[] | { items|data: Estado[] }
 *   consultarPermisosDonacion({ modulo, operacion:'DONACION', usuario, rol,
 *       departamento }) → { puedeConsultar, puedeRegistrar,
 *       puedeCrearMedicamento, puedeCorregir, contextoFarmacia }
 *   registrarDonacion(payload) → { idDonacion|identificador, exito|confirmada,
 *       estado, movimientoEntradaId|idMovimientoEntrada, loteId,
 *       fechaRegistro|fechaHoraRegistro, mensaje }
 *       Contrato del backend: valida permisos, medicamento, lote, cantidad,
 *       procedencia y documento; impide duplicados por claveIdempotencia;
 *       crea/valida el lote indicado; registra la fecha real del servidor;
 *       asienta la bitácora (especialmente si la fecha es retroactiva); y en
 *       UNA transacción genera la única entrada de Mayor vinculada a la
 *       donación. El frontend NO actualiza existencias directamente.
 *   consultarResumenDonaciones(filtros) → { totalDonaciones,
 *       cantidadRecibidaDonacion, lotesRelacionados, donacionesPeriodo,
 *       donacionesConfirmadas, donacionesPendientes }
 *   consultarTotalesMedicamentosDonaciones(filtros) → {
 *       medicamentosOtrasProcedencias, medicamentosDonacion,
 *       sumatoriaMedicamentosDonaciones }
 *   consultarHistorialDonaciones({ ...filtros, pagina, tamano }) → {
 *       items|donaciones|registros, total, totalPaginas }
 *   consultarDetalleDonacion({ id }) → Donacion (incluye fechaRegistro del
 *       servidor y movimientoEntradaId cuando esté disponible)
 *   obtenerFechaServidor() → { fechaHora|fecha|timestamp } (sololectura)
 *   registrarCorreccionDonacion({ donacionId, movimientoEntradaId, motivo,
 *       cambios, responsable, fechaServidor, vincularRegistroOriginal:true })
 *       → corrección vinculada al registro original; backend registra motivo,
 *       responsable, fecha real y bitácora.
 *   consultarExistenciasMayor({ loteId, medicamentoId }) → existencias reales
 *   consultarPermisoCrearMedicamento / abrirRegistroMedicamento → operación
 *       autorizada de catálogos; tras crear se recarga la lista buscable.
 *
 * La autorización definitiva y la consistencia transaccional corresponden al
 * backend Java/Spring Boot.
 * ============================================================================
 */

import * as base from '../../compartidos/js/base.js';
import * as validaciones from '../../compartidos/js/validaciones.js';
import * as formularios from '../../compartidos/js/formularios.js';
import * as listasBuscables from '../../compartidos/js/listas-buscables.js';
import * as controlSesion from '../../compartidos/js/control-sesion.js';

/** Única puerta de acceso a datos del módulo (sin conexiones alternativas). */
const MODULO_CONEXION = '../../../conexiones/frontend/farmacia.conexion.js';

/**
 * Nombres candidatos de la conexión centralizada. Se usa el primero disponible.
 * Ninguno de estos nombres se traduce a una URL: la conexión decide el endpoint.
 */
const CONTRATO_CONEXION = Object.freeze({
  medicamentos: [
    'consultarMedicamentos', 'buscarMedicamentos', 'listarMedicamentos',
    'obtenerMedicamentos', 'consultarMedicamentosFarmacia',
    'obtenerMedicamentosFarmacia', 'obtenerMedicamentosMayor',
  ],
  lotesPorMedicamento: [
    'consultarLotesPorMedicamento', 'consultarLotesMedicamento',
    'obtenerLotesPorMedicamento', 'listarLotesPorMedicamento',
    'consultarLotesFarmacia', 'obtenerLotesFarmacia',
  ],
  procedencias: [
    'consultarProcedenciasDonacion', 'obtenerProcedenciasDonacion',
    'consultarProcedencias', 'obtenerProcedencias', 'listarProcedencias',
  ],
  estados: [
    'consultarEstadosDonacion', 'obtenerEstadosDonacion',
    'consultarEstadosDonaciones',
  ],
  registrar: [
    'registrarDonacion', 'registrarDonacionFarmacia',
    'registrarDonacionConEntradaMayor', 'confirmarDonacion',
    'crearDonacion', 'guardarDonacion',
  ],
  resumen: [
    'consultarResumenDonaciones', 'obtenerResumenDonaciones',
    'obtenerResumenDonacionesMayor', 'consultarResumenDonacionesMayor',
  ],
  totales: [
    'consultarTotalesMedicamentosDonaciones',
    'obtenerTotalesMedicamentosDonaciones',
    'consultarSumatoriaMedicamentosDonaciones',
  ],
  historial: [
    'consultarHistorialDonaciones', 'obtenerHistorialDonaciones',
    'listarDonaciones', 'consultarDonaciones', 'obtenerDonaciones',
    'consultarDonacionesMayor', 'listarDonacionesMayor',
  ],
  detalle: ['consultarDetalleDonacion', 'obtenerDetalleDonacion'],
  fechaServidor: ['obtenerFechaServidor', 'consultarFechaServidor', 'obtenerHoraServidor'],
  permisosOperacion: [
    'consultarPermisosDonacion', 'obtenerPermisosDonacion',
    'verificarPermisosOperacion',
  ],
  permisoCrearMedicamento: [
    'consultarPermisoCrearMedicamento', 'puedeCrearMedicamento',
    'verificarPermisoCrearMedicamento',
  ],
  abrirCrearMedicamento: [
    'abrirRegistroMedicamento', 'iniciarCreacionMedicamento',
    'solicitarCreacionMedicamento',
  ],
  correccion: [
    'registrarCorreccionDonacion', 'solicitarCorreccionDonacion',
    'registrarCorreccionMovimiento', 'registrarCorreccion',
  ],
  existenciasMayor: [
    'consultarExistenciasMayor', 'obtenerExistenciasMayor',
    'consultarExistenciaLoteMayor',
  ],
});

/** Identificadores del HTML. No se modifica el marcado: la paginación se crea aquí. */
const IDS = Object.freeze({
  form: 'form-donacion',
  formFiltros: 'form-filtros-donaciones',
  mensaje: 'mensaje-donacion',
  medicamento: 'campo-medicamento-donacion',
  btnAgregarMedicamento: 'btn-agregar-medicamento-donacion',
  lote: 'campo-lote-donacion',
  cantidad: 'campo-cantidad-donacion',
  fecha: 'campo-fecha-donacion',
  procedencia: 'campo-procedencia-donacion',
  entidadDonante: 'campo-entidad-donante-donacion',
  identificacionOrigen: 'campo-identificacion-origen-donacion',
  documento: 'campo-documento-donacion',
  numeroDocumento: 'campo-numero-documento-donacion',
  observaciones: 'campo-observaciones-donacion',
  tabla: 'tabla-donaciones',
  busqueda: 'busqueda-donaciones',
  filtroMedicamento: 'filtro-medicamento-donaciones',
  filtroCodigo: 'filtro-codigo-donaciones',
  filtroLote: 'filtro-lote-donaciones',
  filtroProcedencia: 'filtro-procedencia-donaciones',
  filtroEntidadDonante: 'filtro-entidad-donante-donaciones',
  filtroFechaInicial: 'filtro-fecha-inicial-donaciones',
  filtroFechaFinal: 'filtro-fecha-final-donaciones',
  filtroEstado: 'filtro-estado-donaciones',
  btnNueva: 'btn-nueva-donacion',
  btnGuardar: 'btn-guardar-donacion',
  btnCancelar: 'btn-cancelar-donacion',
  btnBuscar: 'btn-buscar-donaciones',
  btnLimpiar: 'btn-limpiar-filtros-donaciones',
  modal: 'modal-detalle-donacion',
  modalCerrar: 'modal-detalle-donacion-cerrar',
  modalAceptar: 'modal-detalle-donacion-aceptar',
  modalEstado: 'modal-detalle-donacion-estado-carga',
  modalContenido: 'modal-detalle-donacion-contenido',
  tipoLoteExistente: 'tipo-lote-existente-donacion',
  tipoLoteNuevo: 'tipo-lote-nuevo-donacion',
  bloqueLoteExistente: 'contenedor-lote-existente-donacion',
  bloqueLoteNuevo: 'contenedor-lote-nuevo-donacion',
  numeroLoteNuevo: 'campo-numero-lote-donacion',
  fechaEntradaLote: 'campo-fecha-entrada-lote-donacion',
  fechaVencimientoLote: 'campo-fecha-vencimiento-lote-donacion',
  identificacionLote: 'campo-identificacion-lote-donacion',
  resumenTotal: 'donaciones-total-registros',
  resumenCantidad: 'donaciones-total-cantidad',
  resumenLotes: 'donaciones-total-lotes',
  resumenPeriodo: 'donaciones-periodo',
  resumenConfirmadas: 'donaciones-confirmadas',
  resumenPendientes: 'donaciones-pendientes',
  otrasProcedencias: 'donaciones-otras-procedencias',
  soloDonaciones: 'donaciones-solo-donaciones',
  sumatoria: 'donaciones-sumatoria',
});

const estado = {
  conexion: null,
  conexionDisponible: false,
  usuario: null,
  rol: '',
  departamento: '',
  contextoFarmacia: false,
  permisos: {
    puedeConsultar: null,
    puedeRegistrar: null,
    puedeCrearMedicamento: null,
    puedeCorregir: null,
    contextoFarmacia: null,
  },
  listaMedicamentos: null,
  listaLotes: null,
  medicamentoSeleccionado: null,
  loteSeleccionado: null,
  procedencias: [],
  estados: [],
  fechaServidor: null,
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
    entidadDonante: '',
    fechaInicial: '',
    fechaFinal: '',
    estado: '',
  },
  donacionDetalleActual: null,
  ultimoError: null,
};

let idempotenciaActual = null;
const dom = {};

/* -------------------------------------------------------------------------- */
/* Utilidades DOM y formato                                                    */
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
  dom.paginacion = $('paginacion-donaciones');
  asegurarColumnaFechaRegistro();
}

/** El historial debe mostrar la fecha real de registro, separada de la efectiva. */
function asegurarColumnaFechaRegistro() {
  const cabeceras = dom[IDS.tabla]?.querySelector('thead tr');
  if (!cabeceras || $('th-fecha-registro-donaciones')) return;
  const fechaEfectiva = cabeceras.querySelectorAll('th')[1];
  const columna = document.createElement('th');
  columna.id = 'th-fecha-registro-donaciones';
  columna.className = 'app-tabla__celda app-tabla__celda--encabezado';
  columna.scope = 'col';
  columna.textContent = 'Fecha de registro';
  if (fechaEfectiva?.nextSibling) cabeceras.insertBefore(columna, fechaEfectiva.nextSibling);
  else cabeceras.appendChild(columna);
}

function numeroColumnasHistorial() {
  return dom[IDS.tabla]?.querySelectorAll('thead th').length || 10;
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
  const texto = normalizarTexto(valor);
  return texto === '' ? '—' : texto;
}

function formatearNumero(valor) {
  const numero = aNumero(valor);
  if (numero === null) return formatearTexto(valor);
  if (typeof base.formatearCantidad === 'function') {
    try {
      const formateado = base.formatearCantidad(numero, Number.isInteger(numero) ? 0 : 2);
      if (formateado) return formateado;
    } catch (_) { /* conservar representación simple */ }
  }
  return String(numero);
}

function formatearFecha(valor) {
  if (!normalizarTexto(valor)) return '—';
  if (typeof base.formatearFecha === 'function') {
    try {
      const formateada = base.formatearFecha(valor);
      if (formateada) return formateada;
    } catch (_) { /* conservar valor original del backend */ }
  }
  return normalizarTexto(valor);
}

function formatearFechaHora(valor) {
  if (!normalizarTexto(valor)) return '—';
  if (typeof base.formatearFechaHora === 'function') {
    try {
      const formateada = base.formatearFechaHora(valor);
      if (formateada) return formateada;
    } catch (_) { /* conservar valor original del backend */ }
  }
  return normalizarTexto(valor);
}

function limpiarContenedorMensajes() {
  const contenedor = dom[IDS.mensaje];
  if (!contenedor) return;
  if (typeof base.limpiarMensajes === 'function') base.limpiarMensajes(contenedor);
  else contenedor.innerHTML = '';
}

function mostrarMensaje(tipo, texto, opciones = {}) {
  const contenedor = dom[IDS.mensaje];
  if (!contenedor) return;
  if (opciones.reemplazar !== false) limpiarContenedorMensajes();
  if (typeof base.mostrarMensaje === 'function') {
    base.mostrarMensaje(texto, { tipo, contenedor, reemplazar: false, duracion: 0 });
    return;
  }
  const alerta = document.createElement('div');
  alerta.className = `app-alerta app-alerta--${tipo || 'info'} app-farmacia-donaciones-mensaje`;
  alerta.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  alerta.textContent = texto;
  contenedor.appendChild(alerta);
}

function mostrarError(texto, opciones = {}) { mostrarMensaje('error', texto, opciones); }
function mostrarExito(texto, opciones = {}) { mostrarMensaje('exito', texto, opciones); }
function mostrarInfo(texto, opciones = {}) { mostrarMensaje('info', texto, opciones); }
function mostrarAdvertencia(texto, opciones = {}) { mostrarMensaje('advertencia', texto, opciones); }

function establecerTexto(id, valor) {
  const elemento = $(id);
  if (!elemento) return;
  const texto = valor === undefined || valor === null || valor === '' ? '—' : String(valor);
  // base.establecerTexto espera un elemento o selector CSS, no un id sin '#'.
  if (typeof base.establecerTexto === 'function') base.establecerTexto(elemento, texto);
  else elemento.textContent = texto;
}

function limpiarTabla(tbody, columnas, titulo, texto) {
  if (!tbody) return;
  tbody.innerHTML = '';
  const fila = document.createElement('tr');
  fila.className = 'app-tabla__fila';
  const celda = document.createElement('td');
  celda.colSpan = columnas;
  celda.className = 'app-tabla__celda app-tabla__celda--estado';
  const contenedor = document.createElement('div');
  contenedor.className = 'app-tabla__estado-vacio';
  const tituloP = document.createElement('p');
  tituloP.className = 'app-tabla__estado-vacio-titulo';
  tituloP.textContent = titulo;
  const textoP = document.createElement('p');
  textoP.className = 'app-tabla__estado-vacio-texto';
  textoP.textContent = texto;
  contenedor.append(tituloP, textoP);
  celda.appendChild(contenedor);
  fila.appendChild(celda);
  tbody.appendChild(fila);
}

/* -------------------------------------------------------------------------- */
/* Conexión centralizada: único acceso a datos                                 */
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
    console.warn('[donaciones] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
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
  const candidatos = [...claves, 'data', 'items', 'contenido', 'content', 'resultados', 'registros', 'lista', 'rows', 'donaciones', 'historial'];
  for (const clave of candidatos) {
    const valor = respuesta[clave];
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

/* -------------------------------------------------------------------------- */
/* Sesión, acceso y permisos                                                   */
/* -------------------------------------------------------------------------- */

function esSuperAdmin() {
  return estado.rol === normalizarTexto(controlSesion.ROLES?.SUPERADMIN || 'SUPERADMIN').toUpperCase();
}

function esFarmacia() {
  return estado.departamento === normalizarTexto(controlSesion.DEPARTAMENTOS?.FARMACIA || 'FARMACIA').toUpperCase();
}

function esAlmacen() {
  const depto = normalizarTexto(controlSesion.DEPARTAMENTOS?.ALMACEN || 'ALMACEN').toUpperCase();
  const rolesAlmacen = [
    controlSesion.ROLES?.JEFE_ALMACEN,
    controlSesion.ROLES?.TRABAJADOR_ALMACEN,
  ].map((rol) => normalizarTexto(rol).toUpperCase()).filter(Boolean);
  return estado.departamento === depto || rolesAlmacen.includes(estado.rol);
}

function tieneContextoFarmacia(usuario) {
  if (esFarmacia()) return true;
  if (!usuario || typeof usuario !== 'object') return false;
  const contexto = valorDe(usuario, [
    'contexto', 'contextoFarmacia', 'contextoModulo', 'modulo', 'moduloActual', 'departamentoContexto',
  ], '');
  return normalizarTexto(contexto).toUpperCase() === 'FARMACIA';
}

async function verificarAcceso() {
  try {
    let usuario = null;
    let resultado = null;
    if (typeof controlSesion.verificarSesionAntesDeAcceder === 'function') {
      try {
        // Se valida la ruta base de Farmacia: el archivo del módulo no está en
        // el mapa visual de navegación y no debe provocar una redirección.
        resultado = await controlSesion.verificarSesionAntesDeAcceder({
          redirigir: false,
          ruta: '/Frontend/Farmacia/index.html',
        });
        usuario = resultado?.usuario || null;
      } catch (error) {
        // Sin conexión de login disponible se usan los getters de sesión,
        // como hacen otros módulos de Farmacia. El backend revalida la sesión.
        console.warn('[donaciones] Verificación visual de sesión no disponible:', error);
      }
    }
    usuario = usuario || controlSesion.obtenerUsuarioActual?.() ||
      controlSesion.obtenerDatosSesionSegura?.()?.usuario || null;
    if (!usuario) throw new Error('Sesión no válida.');

    estado.usuario = usuario;
    estado.rol = normalizarTexto(resultado?.rol || controlSesion.obtenerRolUsuario?.(usuario)).toUpperCase();
    estado.departamento = normalizarTexto(
      resultado?.departamento || controlSesion.obtenerDepartamentoUsuario?.(usuario)
    ).toUpperCase();
    if (!estado.rol) throw new Error('Sesión no válida.');
    estado.contextoFarmacia = resultado?.contextoFarmacia === true || tieneContextoFarmacia(usuario);

    if (esAlmacen() && !esSuperAdmin()) {
      mostrarError('Acceso denegado: el módulo de Donaciones pertenece a Farmacia. No se permite el acceso desde Almacén.');
      bloquearFormulario(true);
      return false;
    }
    if (!esFarmacia() && !esSuperAdmin()) {
      mostrarError('Acceso no autorizado. Se requiere una sesión autorizada de Farmacia o SuperAdmin en contexto de Farmacia.');
      bloquearFormulario(true);
      return false;
    }

    await consultarPermisos();

    if (esSuperAdmin() && estado.permisos.contextoFarmacia !== true) {
      mostrarError('El usuario SuperAdmin no cuenta con contexto autorizado de Farmacia confirmado por el backend para este módulo.');
      bloquearFormulario(true);
      return false;
    }
    return true;
  } catch (error) {
    console.error('[donaciones] Error de acceso/sesión:', error);
    mostrarError('No se pudo validar la sesión o los permisos. Inicie sesión nuevamente.');
    bloquearFormulario(true);
    return false;
  }
}

async function consultarPermisos() {
  try {
    const respuesta = await invocarConexion('permisosOperacion', {
      modulo: 'FARMACIA',
      operacion: 'DONACION',
      usuario: estado.usuario,
      rol: estado.rol,
      departamento: estado.departamento,
    });
    const objeto = extraerObjeto(respuesta) || {};
    if (objeto.puedeConsultar !== undefined) estado.permisos.puedeConsultar = Boolean(objeto.puedeConsultar);
    if (objeto.puedeRegistrar !== undefined) estado.permisos.puedeRegistrar = Boolean(objeto.puedeRegistrar);
    if (objeto.puedeCrearMedicamento !== undefined) estado.permisos.puedeCrearMedicamento = Boolean(objeto.puedeCrearMedicamento);
    if (objeto.puedeCorregir !== undefined) estado.permisos.puedeCorregir = Boolean(objeto.puedeCorregir);
    const contexto = valorDe(objeto, ['contextoFarmacia', 'contexto', 'contextoModulo'], null);
    if (contexto !== null) {
      estado.permisos.contextoFarmacia = typeof contexto === 'boolean'
        ? contexto
        : normalizarTexto(contexto).toUpperCase() === 'FARMACIA';
      estado.contextoFarmacia = estado.permisos.contextoFarmacia;
    }
  } catch (_) {
    // Permiso desconocido: la interfaz NO asume autorización; el backend decide.
    estado.permisos.puedeConsultar = null;
    estado.permisos.puedeRegistrar = null;
    estado.permisos.puedeCorregir = null;
    estado.permisos.contextoFarmacia = null;
  }
  aplicarPermisosUI();
}

function aplicarPermisosUI() {
  const sinConexion = !estado.conexionDisponible;
  if (estado.permisos.puedeRegistrar === false || sinConexion) {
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
  Array.from(form.elements || []).forEach((elemento) => {
    if (bloquear) {
      elemento.disabled = true;
      elemento.setAttribute('aria-disabled', 'true');
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Medicamentos: solo registros existentes, búsqueda por nombre/código         */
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
    const respuesta = await invocarConexion('medicamentos', {
      busqueda: normalizarTexto(query),
      nombre: normalizarTexto(query),
      codigo: normalizarTexto(query),
      soloExistentes: true,
      modulo: 'FARMACIA',
      contexto: 'FARMACIA',
    });
    return extraerLista(respuesta, ['medicamentos', 'productos', 'items']);
  } catch (error) {
    console.warn('[donaciones] No se pudieron consultar medicamentos:', error);
    mostrarAdvertencia('No se pudo consultar el catálogo de medicamentos. Verifique la conexión centralizada.', { reemplazar: false });
    return [];
  }
}

function onMedicamentoSeleccionado(item) {
  estado.medicamentoSeleccionado = item || null;
  // Cambiar de medicamento invalida cualquier lote/cantidad previa (sin autoselección).
  limpiarSeleccionLote();
  if (dom[IDS.cantidad]) dom[IDS.cantidad].value = '';
  actualizarDetalleDonacion();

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
  const boton = dom[IDS.btnAgregarMedicamento];
  if (!boton) return;
  let permitido = estado.permisos.puedeCrearMedicamento;
  if (permitido === null || permitido === undefined) {
    try {
      const respuesta = await invocarConexion('permisoCrearMedicamento', {
        usuario: estado.usuario,
        rol: estado.rol,
        departamento: estado.departamento,
      });
      if (typeof respuesta === 'boolean') permitido = respuesta;
      else {
        const objeto = extraerObjeto(respuesta) || respuesta || {};
        permitido = Boolean(valorDe(objeto, ['permitido', 'puede', 'puedeCrear', 'autorizado'], false));
      }
    } catch (_) {
      permitido = false;
    }
    estado.permisos.puedeCrearMedicamento = permitido;
  }
  // Oculto por defecto: únicamente se muestra con permiso explícito del backend.
  boton.hidden = permitido !== true;
  if (permitido === true) boton.removeAttribute('aria-hidden');
  else boton.setAttribute('aria-hidden', 'true');
}

async function manejarAgregarMedicamento() {
  if (estado.permisos.puedeCrearMedicamento !== true || !estado.conexionDisponible) {
    mostrarError('No tiene permiso para registrar medicamentos. Utilice el proceso autorizado de catálogos.');
    return;
  }
  try {
    const metodo = resolverMetodo('abrirCrearMedicamento');
    if (!metodo) {
      mostrarAdvertencia('No hay un mecanismo de creación de medicamentos configurado en la conexión centralizada. Utilice el proceso autorizado de catálogos.');
      return;
    }
    const resultado = await metodo.fn({
      usuario: estado.usuario,
      rol: estado.rol,
      departamento: estado.departamento,
      modulo: 'FARMACIA',
    });
    const exito = resultado === true ||
      valorDe(extraerObjeto(resultado) || {}, ['exito', 'ok', 'registrado', 'creado'], false) === true;
    if (exito) await recargarMedicamentos(resultado);
  } catch (error) {
    console.error('[donaciones] Error al crear medicamento:', error);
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
      (medicamento) => String(obtenerIdMedicamento(medicamento)) === String(idCreado)
    );
    if (encontrado) estado.listaMedicamentos.seleccionar(encontrado);
  }
}

/* -------------------------------------------------------------------------- */
/* Lotes: existente (selección manual) o nuevo (validado por el backend)       */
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
  const medicamento = estado.medicamentoSeleccionado;
  const medicamentoId = obtenerIdMedicamento(medicamento);
  if (!medicamento || !medicamentoId || esModoLoteNuevo()) return [];
  try {
    const respuesta = await invocarConexion('lotesPorMedicamento', {
      medicamentoId,
      idMedicamento: medicamentoId,
      medicamento,
      busqueda: normalizarTexto(query),
      numeroLote: normalizarTexto(query),
      inventario: 'MAYOR',
    });
    const lista = extraerLista(respuesta, ['lotes', 'items', 'registros']);
    // Se descartan lotes de otro medicamento; el backend revalida la pertenencia.
    return lista.filter((lote) => {
      const idMedLote = obtenerIdMedicamentoDeLote(lote);
      return idMedLote === undefined || idMedLote === null || String(idMedLote) === String(medicamentoId);
    });
  } catch (error) {
    console.warn('[donaciones] No se pudieron consultar lotes:', error);
    mostrarAdvertencia('No se pudieron consultar los lotes del medicamento seleccionado.', { reemplazar: false });
    return [];
  }
}

function onLoteSeleccionado(item) {
  estado.loteSeleccionado = item || null;
  actualizarDetalleDonacion();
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
  if (dom[IDS.bloqueLoteExistente]) {
    dom[IDS.bloqueLoteExistente].hidden = nuevo;
    dom[IDS.bloqueLoteExistente].setAttribute('aria-hidden', nuevo ? 'true' : 'false');
  }
  if (dom[IDS.bloqueLoteNuevo]) {
    dom[IDS.bloqueLoteNuevo].hidden = !nuevo;
    dom[IDS.bloqueLoteNuevo].setAttribute('aria-hidden', nuevo ? 'false' : 'true');
  }
  if (estado.listaLotes) {
    estado.listaLotes.setDisabled(nuevo || !estado.medicamentoSeleccionado);
    if (nuevo) limpiarSeleccionLote();
    else if (estado.medicamentoSeleccionado) estado.listaLotes.ejecutarBusqueda('');
  }
  if (nuevo) limpiarCamposLoteNuevo();
  actualizarDetalleDonacion();
  limpiarErroresCampos();
}

function limpiarCamposLoteNuevo() {
  [IDS.numeroLoteNuevo, IDS.fechaEntradaLote, IDS.fechaVencimientoLote, IDS.identificacionLote]
    .forEach((id) => { const elemento = dom[id]; if (elemento) elemento.value = ''; });
}

function leerLoteNuevo() {
  return {
    numeroLote: normalizarTexto(dom[IDS.numeroLoteNuevo]?.value),
    fechaEntrada: normalizarTexto(dom[IDS.fechaEntradaLote]?.value),
    fechaVencimiento: normalizarTexto(dom[IDS.fechaVencimientoLote]?.value),
    identificacionAdicional: normalizarTexto(dom[IDS.identificacionLote]?.value),
  };
}

function actualizarDetalleDonacion() {
  const medicamento = estado.medicamentoSeleccionado || {};
  const lote = estado.loteSeleccionado || null;
  const nuevo = esModoLoteNuevo() ? leerLoteNuevo() : null;
  const cantidad = normalizarTexto(dom[IDS.cantidad]?.value);
  const procedencia = normalizarTexto(dom[IDS.procedencia]?.value);
  const documento = [
    normalizarTexto(dom[IDS.documento]?.value),
    normalizarTexto(dom[IDS.numeroDocumento]?.value),
  ].filter(Boolean).join(' · ');

  establecerTexto('detalle-donacion-codigo-medicamento', valorDe(medicamento, ['codigo', 'codigoMedicamento']));
  establecerTexto('detalle-donacion-nombre-medicamento', valorDe(medicamento, ['nombre', 'nombreMedicamento', 'descripcion']));
  establecerTexto('detalle-donacion-numero-lote', lote ? etiquetaLote(lote) : nuevo?.numeroLote);
  establecerTexto('detalle-donacion-cantidad', cantidad || null);
  establecerTexto('detalle-donacion-fecha-vencimiento', lote
    ? valorDe(lote, ['fechaVencimiento', 'vencimiento', 'fechaCaducidad'])
    : nuevo?.fechaVencimiento);
  establecerTexto('detalle-donacion-existencia-lote', lote
    ? valorDe(lote, ['existencia', 'existenciaDisponible', 'cantidadDisponible', 'stock'])
    : null);
  establecerTexto('detalle-donacion-entidad', normalizarTexto(dom[IDS.entidadDonante]?.value) || null);
  establecerTexto('detalle-donacion-procedencia', procedencia || null);
  establecerTexto('detalle-donacion-documento', documento || null);
  establecerTexto('detalle-donacion-estado', lote
    ? valorDe(lote, ['estado', 'estadoLote', 'situacion'])
    : (nuevo ? 'Pendiente de validación del backend' : null));
}

/* -------------------------------------------------------------------------- */
/* Catálogos: procedencias y estados reales                                    */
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
  try {
    const respuesta = await invocarConexion('procedencias', {
      modulo: 'FARMACIA',
      tipoOperacion: 'DONACION',
    });
    estado.procedencias = extraerLista(respuesta, ['procedencias', 'items', 'registros'])
      .map(normalizarOpcionCatalogo)
      .filter(Boolean);
  } catch (error) {
    console.warn('[donaciones] No se pudo consultar procedencias:', error);
    estado.procedencias = [];
    mostrarAdvertencia('No se pudieron consultar las procedencias autorizadas. Verifique la conexión centralizada.', { reemplazar: false });
  }
  llenarSelect(dom[IDS.procedencia], estado.procedencias, 'Seleccione una procedencia');
  llenarSelect(dom[IDS.filtroProcedencia], estado.procedencias, 'Todas');

  try {
    const respuesta = await invocarConexion('estados', { modulo: 'FARMACIA', operacion: 'DONACION' });
    estado.estados = extraerLista(respuesta, ['estados', 'items', 'registros'])
      .map(normalizarOpcionCatalogo)
      .filter(Boolean);
    llenarSelect(dom[IDS.filtroEstado], estado.estados, 'Todos');
  } catch (_) {
    // Sin estados informados se conserva únicamente la opción "Todos" del HTML.
    estado.estados = [];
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
  opciones.forEach((opcion) => {
    const option = document.createElement('option');
    option.value = opcion.valor;
    option.textContent = opcion.etiqueta;
    select.appendChild(option);
  });
  if (opciones.some((opcion) => opcion.valor === anterior)) select.value = anterior;
}

/* -------------------------------------------------------------------------- */
/* Fecha del servidor (real de registro)                                       */
/* -------------------------------------------------------------------------- */

async function cargarFechaServidor() {
  try {
    const respuesta = await invocarConexion('fechaServidor');
    const objeto = extraerObjeto(respuesta) || {};
    const fecha = valorDe(objeto, ['fechaHora', 'fecha', 'timestamp', 'horaServidor', 'valor'], null);
    estado.fechaServidor = normalizarTexto(fecha) || null;
  } catch (_) {
    // Sin fecha del servidor NO se inventa marca de tiempo local como real.
    estado.fechaServidor = null;
  }
}

function esFechaEfectivaAnterior(fechaEfectiva) {
  if (!estado.fechaServidor || !normalizarTexto(fechaEfectiva)) return false;
  const efectiva = new Date(`${normalizarTexto(fechaEfectiva)}T00:00:00`);
  const servidor = new Date(estado.fechaServidor);
  if (Number.isNaN(efectiva.getTime()) || Number.isNaN(servidor.getTime())) return false;
  return efectiva < new Date(servidor.getFullYear(), servidor.getMonth(), servidor.getDate());
}

/* -------------------------------------------------------------------------- */
/* Validación frontend                                                         */
/* -------------------------------------------------------------------------- */

const CAMPOS_ERROR = Object.freeze({
  medicamento: ['grupo-medicamento-donacion', 'error-medicamento-donacion'],
  lote: ['grupo-lote-donacion', 'error-lote-donacion'],
  cantidad: ['grupo-cantidad-donacion', 'error-cantidad-donacion'],
  fecha: ['grupo-fecha-donacion', 'error-fecha-donacion'],
  procedencia: ['grupo-procedencia-donacion', 'error-procedencia-donacion'],
  documento: ['grupo-documento-donacion', 'error-documento-donacion'],
});

function limpiarErroresCampos() {
  Object.values(CAMPOS_ERROR).forEach(([grupo, mensaje]) => {
    $(grupo)?.classList.remove('app-campo--error');
    const elemento = $(mensaje);
    if (elemento) elemento.textContent = '';
  });
  [IDS.cantidad, IDS.fecha, IDS.procedencia, IDS.numeroLoteNuevo, IDS.fechaVencimientoLote]
    .forEach((id) => dom[id]?.removeAttribute('aria-invalid'));
}

function marcarError(tipo, mensaje) {
  const par = CAMPOS_ERROR[tipo];
  if (!par) return;
  $(par[0])?.classList.add('app-campo--error');
  const elemento = $(par[1]);
  if (elemento) elemento.textContent = mensaje;
}

function validarFechaConUtilidades(valor, campo, obligatorio = true) {
  if (typeof validaciones.validarFechaEfectiva !== 'function') return true;
  try {
    const resultado = validaciones.validarFechaEfectiva(valor, {
      campo,
      obligatorio,
      permitirRetroactiva: true,
      permitirFutura: true,
      fechaRegistro: estado.fechaServidor || undefined,
    });
    return !(resultado && resultado.valido === false);
  } catch (_) {
    return typeof validaciones.esFechaValida === 'function'
      ? validaciones.esFechaValida(valor)
      : true;
  }
}

function validarFormulario() {
  limpiarErroresCampos();
  const errores = [];

  const medicamento = estado.medicamentoSeleccionado;
  const medicamentoId = obtenerIdMedicamento(medicamento);
  if (!medicamento || !medicamentoId) {
    errores.push({ tipo: 'medicamento', mensaje: 'Debe seleccionar un medicamento registrado en el sistema.' });
    marcarError('medicamento', 'Medicamento obligatorio.');
  }

  if (esModoLoteNuevo()) {
    const nuevo = leerLoteNuevo();
    if (!nuevo.numeroLote || !nuevo.fechaVencimiento) {
      errores.push({ tipo: 'lote', mensaje: 'Indique el número de lote recibido y su fecha de vencimiento.' });
      marcarError('lote', 'Datos del lote nuevo incompletos.');
      dom[IDS.numeroLoteNuevo]?.setAttribute('aria-invalid', 'true');
      dom[IDS.fechaVencimientoLote]?.setAttribute('aria-invalid', 'true');
    } else {
      const validaVencimiento = typeof validaciones.esFechaValida === 'function'
        ? validaciones.esFechaValida(nuevo.fechaVencimiento)
        : true;
      const validaEntrada = !nuevo.fechaEntrada ||
        (typeof validaciones.esFechaValida === 'function' ? validaciones.esFechaValida(nuevo.fechaEntrada) : true);
      if (!validaVencimiento || !validaEntrada) {
        errores.push({ tipo: 'lote', mensaje: 'Las fechas del lote recibido no son válidas.' });
        marcarError('lote', 'Fechas del lote no válidas.');
        dom[IDS.fechaVencimientoLote]?.setAttribute('aria-invalid', 'true');
      }
    }
  } else {
    const lote = estado.loteSeleccionado;
    if (!lote || !obtenerIdLote(lote)) {
      errores.push({ tipo: 'lote', mensaje: 'Debe seleccionar un lote existente o registrar un lote nuevo.' });
      marcarError('lote', 'Lote obligatorio.');
    } else {
      const idMedLote = obtenerIdMedicamentoDeLote(lote);
      if (medicamentoId && idMedLote && String(medicamentoId) !== String(idMedLote)) {
        errores.push({ tipo: 'lote', mensaje: 'El lote seleccionado no pertenece al medicamento indicado.' });
        marcarError('lote', 'Lote no relacionado con el medicamento.');
      }
      const activo = lote.activo;
      const estadoLote = normalizarTexto(valorDe(lote, ['estado', 'estadoLote', 'situacion'], '')).toLowerCase();
      if (activo === false || /inactiv|anulad|rechazad/.test(estadoLote)) {
        errores.push({ tipo: 'lote', mensaje: 'El lote indicado no está disponible para recibir donaciones.' });
        marcarError('lote', 'Lote no disponible.');
      }
    }
  }

  const cantidad = aNumero(dom[IDS.cantidad]?.value);
  if (cantidad === null || cantidad <= 0 || !Number.isInteger(cantidad)) {
    errores.push({
      tipo: 'cantidad',
      mensaje: 'La cantidad recibida debe ser un número entero positivo. Registre la cantidad efectivamente recibida, no la ofrecida.',
    });
    marcarError('cantidad', 'Cantidad inválida.');
    dom[IDS.cantidad]?.setAttribute('aria-invalid', 'true');
  } else if (typeof validaciones.validarCantidadPositiva === 'function') {
    try {
      const resultado = validaciones.validarCantidadPositiva(cantidad, { campo: 'cantidadDonada' });
      if (resultado && resultado.valido === false) {
        errores.push({ tipo: 'cantidad', mensaje: 'Cantidad inválida. Verifique el valor recibido.' });
        marcarError('cantidad', 'Cantidad inválida.');
        dom[IDS.cantidad]?.setAttribute('aria-invalid', 'true');
      }
    } catch (_) { /* validación numérica básica ya aplicada */ }
  }

  const fechaEfectiva = normalizarTexto(dom[IDS.fecha]?.value);
  if (!fechaEfectiva || !validarFechaConUtilidades(fechaEfectiva, 'fechaEfectivaDonacion')) {
    errores.push({ tipo: 'fecha', mensaje: 'Debe indicar una fecha efectiva de recepción válida. Se permiten fechas anteriores.' });
    marcarError('fecha', 'Fecha efectiva no válida.');
    dom[IDS.fecha]?.setAttribute('aria-invalid', 'true');
  }

  const procedencia = normalizarTexto(dom[IDS.procedencia]?.value);
  if (!procedencia) {
    errores.push({ tipo: 'procedencia', mensaje: 'Debe indicar la procedencia autorizada de la donación.' });
    marcarError('procedencia', 'Procedencia obligatoria.');
    dom[IDS.procedencia]?.setAttribute('aria-invalid', 'true');
  } else if (estado.procedencias.length && !estado.procedencias.some((opcion) => opcion.valor === procedencia)) {
    errores.push({ tipo: 'procedencia', mensaje: 'La procedencia indicada no corresponde al catálogo autorizado.' });
    marcarError('procedencia', 'Procedencia no autorizada.');
    dom[IDS.procedencia]?.setAttribute('aria-invalid', 'true');
  }

  const referencia = normalizarTexto(dom[IDS.documento]?.value);
  const numeroDocumento = normalizarTexto(dom[IDS.numeroDocumento]?.value);
  if ((referencia && !numeroDocumento) || (!referencia && numeroDocumento)) {
    errores.push({ tipo: 'documento', mensaje: 'Documento incompleto: indique la referencia y el número, o deje ambos campos vacíos.' });
    marcarError('documento', 'Documento incompleto.');
  }

  return { valido: errores.length === 0, errores };
}

/* -------------------------------------------------------------------------- */
/* Registro de la donación                                                     */
/* -------------------------------------------------------------------------- */

function generarIdempotencia() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `don-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function construirPayloadDonacion() {
  const medicamento = estado.medicamentoSeleccionado || {};
  const medicamentoId = obtenerIdMedicamento(medicamento);
  const lote = esModoLoteNuevo() ? null : (estado.loteSeleccionado || {});
  const loteId = lote && Object.keys(lote).length ? obtenerIdLote(lote) : null;
  const idMedicamentoLote = lote && Object.keys(lote).length
    ? (obtenerIdMedicamentoDeLote(lote) || medicamentoId)
    : medicamentoId;
  const fechaEfectiva = normalizarTexto(dom[IDS.fecha]?.value) || null;
  const retroactiva = esFechaEfectivaAnterior(fechaEfectiva);

  return {
    // Medicamento existente (identidad, nunca texto libre como identificador).
    medicamentoId,
    idMedicamento: medicamentoId,
    codigoMedicamento: valorDe(medicamento, ['codigo', 'codigoMedicamento']),
    nombreMedicamento: valorDe(medicamento, ['nombre', 'nombreMedicamento', 'descripcion']),

    // Lote: existente (identidad conservada) o nuevo (lo valida/crea el backend).
    tipoLote: esModoLoteNuevo() ? 'NUEVO' : 'EXISTENTE',
    loteId,
    idLote: loteId,
    numeroLote: loteId
      ? valorDe(lote, ['numeroLote', 'lote', 'numero'])
      : leerLoteNuevo().numeroLote,
    loteNuevo: esModoLoteNuevo() ? leerLoteNuevo() : null,
    idMedicamentoLote,

    // Datos de la donación.
    cantidadRecibida: aNumero(dom[IDS.cantidad]?.value),
    cantidadDonada: aNumero(dom[IDS.cantidad]?.value),
    fechaEfectiva,
    procedencia: normalizarTexto(dom[IDS.procedencia]?.value) || null,
    entidadDonante: normalizarTexto(dom[IDS.entidadDonante]?.value) || null,
    identificacionOrigen: normalizarTexto(dom[IDS.identificacionOrigen]?.value) || null,
    referenciaDocumental: normalizarTexto(dom[IDS.documento]?.value) || null,
    numeroDocumento: normalizarTexto(dom[IDS.numeroDocumento]?.value) || null,
    documento: {
      referencia: normalizarTexto(dom[IDS.documento]?.value) || null,
      numero: normalizarTexto(dom[IDS.numeroDocumento]?.value) || null,
    },
    observaciones: normalizarTexto(dom[IDS.observaciones]?.value) || '',

    // Destino y reglas de incorporación (siempre Mayor, nunca Detal directo).
    destino: 'MAYOR',
    inventarioDestino: 'MAYOR',
    tipoMovimiento: 'DONACION_FARMACIA',
    esDonacion: true,
    moduloOrigen: 'DONACIONES',
    registrarEn: 'MAYOR',
    noIncorporarDetal: true,
    vincularEntradaMayorUnicaVez: true,
    duplicarDonacion: false,
    duplicarEntrada: false,
    duplicarEnRecepciones: false,
    contabilizarTransferenciasComoEntradaExterna: false,
    soloCantidadRecibidaConfirmada: true,

    // Trazabilidad: la fecha REAL de registro la fija el servidor.
    fechaRegistro: null,
    fechaRegistroServidor: null,
    fechaEfectivaAnterior: retroactiva,
    registrarBitacora: true,
    operacionBitacora: retroactiva ? 'DONACION_FECHA_RETROACTIVA' : 'REGISTRO_DONACION_FARMACIA',
    fechaServidorConsultada: estado.fechaServidor,

    // Control de duplicados y auditoría (backend valida usuario/rol/permisos).
    claveIdempotencia: idempotenciaActual,
    idempotencyKey: idempotenciaActual,
    usuario: estado.usuario,
    rol: estado.rol,
    departamento: estado.departamento,
  };
}

async function iniciarRegistroDonacion(evento) {
  if (evento) evento.preventDefault();
  if (estado.enviando) return;

  if (!estado.conexionDisponible) {
    mostrarError(`No se puede registrar la donación. ${mensajeConexion('registrar')}`);
    return;
  }
  if (estado.permisos.puedeRegistrar === false) {
    mostrarError('No tiene permisos para registrar donaciones.');
    return;
  }

  const { valido, errores } = validarFormulario();
  if (!valido) {
    if (errores.some((error) => error.tipo === 'medicamento')) {
      mostrarError('No se puede registrar la donación: seleccione un medicamento registrado.');
    } else {
      mostrarError('Revise los campos obligatorios antes de guardar la donación.');
    }
    return;
  }

  const detalle = [
    `Medicamento: ${formatearTexto(etiquetaMedicamento(estado.medicamentoSeleccionado))}`,
    `Lote: ${formatearTexto(esModoLoteNuevo() ? leerLoteNuevo().numeroLote : etiquetaLote(estado.loteSeleccionado))}`,
    `Cantidad recibida: ${formatearTexto(dom[IDS.cantidad]?.value)}`,
    `Fecha efectiva: ${formatearTexto(dom[IDS.fecha]?.value)}`,
    `Procedencia: ${formatearTexto(dom[IDS.procedencia]?.value)}`,
    'Destino: Inventario Mayor (no Detal). La fecha real de registro la determina el servidor.',
  ].join('\n');

  if (typeof formularios.solicitarConfirmacion === 'function') {
    try {
      const confirmado = await formularios.solicitarConfirmacion({
        titulo: 'Confirmar donación',
        mensaje: 'Se registrará la donación y su incorporación a Inventario Mayor conforme a las reglas y permisos verificados por el backend.',
        detalle,
        textoConfirmar: 'Confirmar y enviar',
        textoCancelar: 'Cancelar',
        tipo: 'info',
      });
      if (!confirmado) {
        mostrarInfo('Registro cancelado. No se realizó ninguna incorporación al inventario.');
        return;
      }
    } catch (_) { /* si el diálogo falla, el envío sigue sujeto a la confirmación del backend */ }
  }

  // Tras un error ambiguo se reutiliza la clave para evitar duplicar la donación.
  if (!idempotenciaActual) idempotenciaActual = generarIdempotencia();
  await enviarDonacion();
}

async function enviarDonacion() {
  if (estado.enviando) return;
  const boton = dom[IDS.btnGuardar];
  estado.enviando = true;
  if (boton) { boton.disabled = true; boton.setAttribute('aria-disabled', 'true'); }
  dom[IDS.form]?.classList.add('app-farmacia-donaciones--procesando');
  mostrarInfo('Registrando donación. Espere la confirmación del servidor antes de cerrar esta ventana.');

  try {
    const payload = construirPayloadDonacion();
    const respuesta = await invocarConexion('registrar', payload);
    const objeto = extraerObjeto(respuesta) || respuesta || {};

    if (valorDe(objeto, ['duplicada', 'duplicado'], false) === true) {
      throw Object.assign(new Error('Ya existe una donación registrada con estos datos.'), {
        codigo: 'DONACION_DUPLICADA', respuesta: objeto,
      });
    }

    const exito = respuesta === true ||
      valorDe(objeto, ['exito', 'ok', 'confirmada', 'confirmado', 'registrada', 'success'], false) === true ||
      (!valorDe(objeto, ['error', 'fallo'], false) &&
        valorDe(objeto, ['id', 'identificador', 'donacionId', 'idDonacion'], null) !== null);

    if (!exito) {
      const mensaje = normalizarTexto(valorDe(objeto, ['mensaje', 'message', 'detalle', 'error'], '')) ||
        'La donación no fue confirmada por el servidor.';
      throw Object.assign(new Error(mensaje), {
        respuesta: objeto,
        codigo: valorDe(objeto, ['codigo', 'code']),
      });
    }

    // Solo tras confirmación real se informa éxito y se recalculan los datos.
    const fechaReal = valorDe(objeto, ['fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro'], null);
    mostrarExito(normalizarTexto(valorDe(objeto, ['mensaje', 'message'],
      `Donación confirmada${fechaReal ? ` · Registro del servidor: ${formatearFechaHora(fechaReal)}` : ''}.`)));
    document.dispatchEvent(new CustomEvent('app:donacion:confirmada', { detail: { respuesta: objeto, payload } }));
    document.dispatchEvent(new CustomEvent('farmacia:donacion:confirmada', { detail: { respuesta: objeto } }));

    await Promise.allSettled([
      cargarResumen(),
      cargarHistorial({ pagina: 1 }),
      consultarExistenciasMayor(objeto),
    ]);
    resetFormulario();
  } catch (error) {
    console.error('[donaciones] Error al registrar donación:', error);
    estado.ultimoError = error;
    mostrarError(resolverMensajeError(error));
    // No asumir éxito parcial: reconsultar únicamente datos confirmados.
    await Promise.allSettled([
      cargarResumen(),
      cargarHistorial({ pagina: estado.historial.pagina }),
    ]);
  } finally {
    estado.enviando = false;
    dom[IDS.form]?.classList.remove('app-farmacia-donaciones--procesando');
    if (boton && estado.permisos.puedeRegistrar !== false && estado.conexionDisponible) {
      boton.disabled = false;
      boton.removeAttribute('aria-disabled');
    }
    // Si la respuesta fue ambigua (error de red/servidor) se conserva la clave
    // de idempotencia para que un reintento no genere una segunda donación.
  }
}

function resolverMensajeError(error) {
  const codigo = normalizarTexto(error?.codigo || error?.respuesta?.codigo || error?.code).toUpperCase();
  const mensaje = normalizarTexto(error?.message || error?.respuesta?.mensaje || error?.respuesta?.message || '');
  const mapa = {
    MEDICAMENTO_INEXISTENTE: 'Medicamento inexistente. Seleccione un medicamento registrado en el sistema.',
    LOTE_INCORRECTO: 'Lote incorrecto. Verifique su identificación y que pertenezca al medicamento seleccionado.',
    LOTE_INEXISTENTE: 'Lote inexistente. Seleccione un lote registrado o proporcione los datos del lote recibido.',
    LOTE_NO_CORRESPONDE: 'El lote indicado no pertenece al medicamento seleccionado.',
    LOTE_INVALIDO: 'Lote incorrecto. Verifique su número y fecha de vencimiento.',
    DONACION_DUPLICADA: 'Donación duplicada. No se incorporó ninguna cantidad al inventario.',
    MOVIMIENTO_DUPLICADO: 'Ya existe una entrada de Mayor vinculada a esta donación. No se creó una segunda entrada.',
    ENTRADA_DUPLICADA: 'Ya existe una entrada de Mayor vinculada a esta donación. No se creó una segunda entrada.',
    CANTIDAD_INVALIDA: 'Cantidad inválida. Registre únicamente la cantidad recibida y confirmada.',
    FECHA_INVALIDA: 'Fecha inválida. Verifique la fecha efectiva de recepción.',
    PROCEDENCIA_INEXISTENTE: 'Procedencia inexistente o no autorizada.',
    PROCEDENCIA_INCORRECTA: 'Procedencia inexistente o no autorizada.',
    DOCUMENTO_INCOMPLETO: 'Documento incompleto o no válido.',
    NO_AUTORIZADO: 'Usuario sin permisos para registrar la donación.',
    SIN_PERMISOS: 'Usuario sin permisos para registrar la donación.',
    SESION_EXPIRADA: 'Sesión expirada. Inicie sesión nuevamente.',
    CORRECCION_NO_AUTORIZADA: 'No tiene permisos para solicitar correcciones sobre donaciones confirmadas.',
    ERROR_CONEXION: 'Error de conexión. No se confirmó la donación; consulte nuevamente el historial.',
    ERROR_SERVIDOR: 'Error del servidor. La donación no fue confirmada.',
    CONFLICTO_CONCURRENCIA: 'Conflicto por actualización simultánea. Consulte nuevamente los datos.',
  };
  if (codigo && mapa[codigo]) return mapa[codigo];
  if (error?.codigo === 'CONEXION_NO_DISPONIBLE' || error?.codigo === 'METODO_NO_DISPONIBLE') {
    return `No se pudo registrar la donación. ${mensajeConexion('registrar')}`;
  }
  if (/sesion|sesión/i.test(mensaje)) return 'Sesión expirada o no válida. Inicie sesión nuevamente.';
  if (/permiso|autoriz/i.test(mensaje)) return 'Usuario sin permisos o donación no autorizada.';
  if (/duplicad/i.test(mensaje)) return 'Donación o entrada duplicada. No se incorporó ninguna cantidad adicional.';
  if (/lote/i.test(mensaje)) return 'No se pudo validar el lote indicado. Verifique su identificación y medicamento.';
  if (/cantidad/i.test(mensaje)) return 'Cantidad inválida. Verifique el valor recibido.';
  if (/fecha|periodo/i.test(mensaje)) return 'Fecha efectiva de donación no válida.';
  if (/procedencia/i.test(mensaje)) return 'Procedencia inexistente o no autorizada.';
  if (/documento/i.test(mensaje)) return 'Documento incompleto o no válido.';
  if (/conex|red|network|fetch/i.test(mensaje)) return 'Error de conexión. No se confirmó la donación; verifique los datos actuales.';
  if (/servidor|500|intern/i.test(mensaje)) return 'Error del servidor. No se confirmó la donación; consulte nuevamente el historial.';
  return mensaje || 'No se pudo registrar la donación. Consulte el historial antes de reintentar.';
}

async function consultarExistenciasMayor(respuesta) {
  const objeto = extraerObjeto(respuesta) || {};
  const loteId = valorDe(objeto, ['loteId', 'idLote'], estado.loteSeleccionado
    ? obtenerIdLote(estado.loteSeleccionado) : null);
  if (!loteId || !resolverMetodo('existenciasMayor')) return;
  try {
    // Solo consulta: la existencia la actualiza el backend al confirmar la entrada.
    await invocarConexion('existenciasMayor', {
      loteId,
      idLote: loteId,
      medicamentoId: valorDe(objeto, ['medicamentoId', 'idMedicamento'], null),
    });
  } catch (_) { /* la actualización de existencias depende exclusivamente del backend */ }
}

function resetFormulario() {
  if (estado.listaMedicamentos) estado.listaMedicamentos.limpiar();
  if (estado.listaLotes) { estado.listaLotes.limpiar(); estado.listaLotes.setDisabled(true); }
  estado.medicamentoSeleccionado = null;
  estado.loteSeleccionado = null;
  if (dom[IDS.tipoLoteExistente]) dom[IDS.tipoLoteExistente].checked = true;
  alternarModoLote();
  [
    IDS.cantidad, IDS.fecha, IDS.procedencia, IDS.entidadDonante,
    IDS.identificacionOrigen, IDS.documento, IDS.numeroDocumento, IDS.observaciones,
  ].forEach((id) => { const elemento = dom[id]; if (elemento) elemento.value = ''; });
  limpiarCamposLoteNuevo();
  limpiarErroresCampos();
  actualizarDetalleDonacion();
  // Una nueva intención de donación requiere una nueva clave de idempotencia.
  idempotenciaActual = null;
}

/* -------------------------------------------------------------------------- */
/* Resumen, sumatoria e historial                                              */
/* -------------------------------------------------------------------------- */

function leerFiltros() {
  estado.filtros.busqueda = normalizarTexto(dom[IDS.busqueda]?.value);
  estado.filtros.medicamento = normalizarTexto(dom[IDS.filtroMedicamento]?.value);
  estado.filtros.codigo = normalizarTexto(dom[IDS.filtroCodigo]?.value);
  estado.filtros.lote = normalizarTexto(dom[IDS.filtroLote]?.value);
  estado.filtros.procedencia = normalizarTexto(dom[IDS.filtroProcedencia]?.value);
  estado.filtros.entidadDonante = normalizarTexto(dom[IDS.filtroEntidadDonante]?.value);
  estado.filtros.fechaInicial = normalizarTexto(dom[IDS.filtroFechaInicial]?.value);
  estado.filtros.fechaFinal = normalizarTexto(dom[IDS.filtroFechaFinal]?.value);
  estado.filtros.estado = normalizarTexto(dom[IDS.filtroEstado]?.value);
}

function paramsFiltros() {
  return {
    busqueda: estado.filtros.busqueda,
    medicamento: estado.filtros.medicamento,
    codigo: estado.filtros.codigo,
    lote: estado.filtros.lote,
    procedencia: estado.filtros.procedencia || null,
    entidadDonante: estado.filtros.entidadDonante,
    fechaInicial: estado.filtros.fechaInicial || null,
    fechaFinal: estado.filtros.fechaFinal || null,
    estado: estado.filtros.estado || null,
    modulo: 'FARMACIA',
    tipoMovimiento: 'DONACION_FARMACIA',
    incluirDonaciones: true,
    excluirRecepcionesOrdinarias: true,
    noDuplicarDonacion: true,
    conservarVinculoUnicoConEntradaMayor: true,
    contabilizarTransferenciasComoEntradaExterna: false,
  };
}

async function cargarResumen() {
  leerFiltros();
  const parametros = {
    ...paramsFiltros(),
    pagina: estado.historial.pagina,
    tamano: estado.historial.tamano,
  };

  try {
    const respuesta = await invocarConexion('resumen', parametros);
    const objeto = extraerObjeto(respuesta) || {};
    establecerTexto(IDS.resumenTotal, valorDe(objeto, ['totalDonaciones', 'total', 'cantidadRegistros'], null));
    establecerTexto(IDS.resumenCantidad, formatearNumero(valorDe(objeto,
      ['cantidadRecibidaDonacion', 'cantidadDonada', 'medicamentosDonados'], null)));
    establecerTexto(IDS.resumenLotes, valorDe(objeto, ['lotesRelacionados', 'totalLotes', 'lotesDonacion'], null));
    establecerTexto(IDS.resumenPeriodo, valorDe(objeto, ['donacionesPeriodo', 'periodo', 'donacionesDelPeriodo'], null));
    establecerTexto(IDS.resumenConfirmadas, valorDe(objeto, ['donacionesConfirmadas', 'confirmadas'], null));
    establecerTexto(IDS.resumenPendientes, valorDe(objeto, ['donacionesPendientes', 'pendientes'], null));
  } catch (error) {
    console.warn('[donaciones] No se pudo cargar el resumen:', error);
    [IDS.resumenTotal, IDS.resumenCantidad, IDS.resumenLotes, IDS.resumenPeriodo,
      IDS.resumenConfirmadas, IDS.resumenPendientes].forEach((id) => establecerTexto(id, '—'));
  }

  // Sumatoria separada: solo totales calculados por el backend (evita doble conteo).
  try {
    const respuesta = await invocarConexion('totales', parametros);
    const objeto = extraerObjeto(respuesta) || {};
    establecerTexto(IDS.otrasProcedencias, formatearNumero(valorDe(objeto,
      ['medicamentosOtrasProcedencias', 'totalOtrasProcedencias', 'recepcionesOtrasProcedencias'], null)));
    establecerTexto(IDS.soloDonaciones, formatearNumero(valorDe(objeto,
      ['medicamentosDonacion', 'cantidadRecibidaDonacion', 'totalDonacionesCantidad'], null)));
    establecerTexto(IDS.sumatoria, formatearNumero(valorDe(objeto,
      ['sumatoriaMedicamentosDonaciones', 'totalMedicamentosMasDonaciones', 'totalGeneral'], null)));
  } catch (error) {
    console.warn('[donaciones] No se pudieron cargar los totales consolidados:', error);
    [IDS.otrasProcedencias, IDS.soloDonaciones, IDS.sumatoria].forEach((id) => establecerTexto(id, '—'));
  }
}

async function cargarHistorial({ pagina = 1 } = {}) {
  leerFiltros();
  estado.historial.pagina = pagina;
  try {
    const respuesta = await invocarConexion('historial', {
      ...paramsFiltros(),
      pagina,
      tamano: estado.historial.tamano,
      limite: estado.historial.tamano,
    });
    const objeto = extraerObjeto(respuesta) || {};
    const items = extraerLista(respuesta, ['donaciones', 'historial', 'items', 'registros']);
    estado.historial.items = items;
    estado.historial.total = aNumero(valorDe(objeto, ['total', 'totalRegistros', 'totalElementos'], items.length)) ?? items.length;
    estado.historial.totalPaginas = Math.max(1, Math.ceil(estado.historial.total / estado.historial.tamano));
    renderizarHistorial();
    renderizarPaginacion();
  } catch (error) {
    console.warn('[donaciones] No se pudo consultar el historial:', error);
    estado.historial.items = [];
    estado.historial.total = 0;
    estado.historial.totalPaginas = 1;
    limpiarTabla(dom.tbody, numeroColumnasHistorial(), 'No se pudo cargar el historial', mensajeConexion('historial'));
    renderizarPaginacion();
  }
}

function renderizarHistorial() {
  const tbody = dom.tbody;
  if (!tbody) return;
  const items = estado.historial.items || [];
  if (!items.length) {
    limpiarTabla(tbody, numeroColumnasHistorial(), 'No hay donaciones para mostrar',
      'Use la búsqueda y los filtros para consultar las donaciones registradas en el sistema.');
    return;
  }

  tbody.innerHTML = '';
  items.forEach((item) => {
    const fila = document.createElement('tr');
    fila.className = 'app-tabla__fila';
    const textoEstado = normalizarTexto(valorDe(item, ['estado', 'estatus'], ''));

    const celdas = [
      formatearTexto(valorDe(item, ['identificador', 'id', 'donacionId', 'idDonacion', 'codigo', 'folio'])),
      formatearFecha(valorDe(item, ['fechaEfectiva', 'fechaRecepcion', 'fecha'])),
      formatearFechaHora(valorDe(item, ['fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro'])),
      formatearTexto(valorDe(item, ['medicamento', 'nombreMedicamento', 'producto'])),
      formatearTexto(valorDe(item, ['numeroLote', 'lote', 'loteNumero'])),
      formatearNumero(valorDe(item, ['cantidad', 'cantidadRecibida', 'cantidadDonada'])),
      formatearTexto(valorDe(item, ['procedencia', 'origen'])),
      formatearTexto(valorDe(item, ['documento', 'referenciaDocumental', 'numeroDocumento'])),
      formatearTexto(valorDe(item, ['usuarioResponsable', 'usuario', 'responsable', 'registradoPor'])),
      textoEstado || '—',
    ];

    celdas.forEach((texto, indice) => {
      const celda = document.createElement('td');
      celda.className = 'app-tabla__celda' + (indice === 5 ? ' app-tabla__celda--numero' : '');
      if (indice === 9) {
        const etiqueta = document.createElement('span');
        etiqueta.className = `app-farmacia-donaciones-estado app-farmacia-donaciones-estado--${claseEstado(textoEstado)}`;
        etiqueta.textContent = texto;
        celda.appendChild(etiqueta);
      } else {
        celda.textContent = texto;
      }
      fila.appendChild(celda);
    });

    const celdaAccion = document.createElement('td');
    celdaAccion.className = 'app-tabla__celda app-tabla__celda--acciones';
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'app-btn app-btn--secundario app-btn--sm';
    boton.textContent = 'Ver detalle';
    boton.addEventListener('click', () => consultarDetalleDonacion(item));
    celdaAccion.appendChild(boton);
    fila.appendChild(celdaAccion);
    tbody.appendChild(fila);
  });
}

function claseEstado(texto) {
  const valor = normalizarTexto(texto).toLowerCase();
  if (/confirm/.test(valor)) return 'confirmada';
  if (/pendient/.test(valor)) return 'pendiente';
  if (/anul/.test(valor)) return 'anulada';
  if (/rechaz|error/.test(valor)) return 'rechazada';
  if (/proces|curso/.test(valor)) return 'en-proceso';
  return 'pendiente';
}

function renderizarPaginacion() {
  if (!dom.paginacion) return;
  dom.paginacion.innerHTML = '';
  const total = estado.historial.total || 0;
  if (!total) return;

  const pagina = estado.historial.pagina;
  const totalPaginas = estado.historial.totalPaginas || 1;
  const info = document.createElement('span');
  info.className = 'app-farmacia-donaciones-paginacion-info';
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
/* Detalle y correcciones autorizadas                                          */
/* -------------------------------------------------------------------------- */

function abrirModal() {
  const modal = dom[IDS.modal];
  if (!modal) return;
  modal.hidden = false;
  modal.removeAttribute('aria-hidden');
  if (dom[IDS.modalEstado]) dom[IDS.modalEstado].textContent = '';
  (dom[IDS.modalAceptar] || dom[IDS.modalCerrar])?.focus?.();
}

function cerrarModal() {
  const modal = dom[IDS.modal];
  if (!modal) return;
  modal.hidden = true;
  modal.setAttribute('aria-hidden', 'true');
  eliminarFormularioCorreccion();
  estado.donacionDetalleActual = null;
}

function crearFilaMovimientoSiFalta() {
  if ($('modal-detalle-donacion-movimiento')) return;
  const lista = dom[IDS.modalContenido]?.querySelector('dl');
  if (!lista) return;
  const item = document.createElement('div');
  item.className = 'app-farmacia-donaciones-resumen-item';
  item.id = 'modal-detalle-donacion-movimiento-item';
  item.hidden = true;
  const termino = document.createElement('dt');
  termino.textContent = 'Movimiento de entrada de Mayor relacionado';
  const descripcion = document.createElement('dd');
  descripcion.id = 'modal-detalle-donacion-movimiento';
  descripcion.textContent = '—';
  item.append(termino, descripcion);
  lista.appendChild(item);
}

function crearBotonCorreccionSiFalta() {
  if ($('btn-corregir-donacion')) return null;
  const pie = dom[IDS.modalAceptar]?.closest('.app-modal__acciones');
  if (!pie) return null;
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.id = 'btn-corregir-donacion';
  boton.className = 'app-btn app-btn--secundario';
  boton.textContent = 'Solicitar corrección';
  boton.hidden = true;
  pie.appendChild(boton);
  boton.addEventListener('click', () => abrirFormularioCorreccion(estado.donacionDetalleActual));
  return boton;
}

function esDonacionConfirmada(detalle) {
  const estadoTexto = normalizarTexto(valorDe(detalle, ['estado', 'estatus'], '')).toLowerCase();
  return /confirm/.test(estadoTexto);
}

async function consultarDetalleDonacion(item) {
  const id = valorDe(item, ['id', 'identificador', 'donacionId', 'idDonacion', 'codigo']);
  const botonCorreccion = crearBotonCorreccionSiFalta();
  if (botonCorreccion) botonCorreccion.hidden = true;
  abrirModal();
  crearFilaMovimientoSiFalta();
  if (dom[IDS.modalEstado]) dom[IDS.modalEstado].textContent = 'Consultando detalle de la donación…';

  try {
    const respuesta = id ? await invocarConexion('detalle', {
      id,
      donacionId: id,
      idDonacion: id,
      identificador: id,
    }) : null;
    const detalle = extraerObjeto(respuesta) || item || {};
    estado.donacionDetalleActual = detalle;

    establecerTexto('modal-detalle-donacion-id',
      valorDe(detalle, ['identificador', 'id', 'donacionId', 'idDonacion', 'codigo']));
    establecerTexto('modal-detalle-donacion-medicamento',
      valorDe(detalle, ['medicamento', 'nombreMedicamento', 'producto']));
    establecerTexto('modal-detalle-donacion-lote', valorDe(detalle, ['numeroLote', 'lote', 'loteNumero']));
    establecerTexto('modal-detalle-donacion-cantidad', formatearNumero(
      valorDe(detalle, ['cantidad', 'cantidadRecibida', 'cantidadDonada'])));
    establecerTexto('modal-detalle-donacion-fecha-efectiva', formatearFecha(
      valorDe(detalle, ['fechaEfectiva', 'fechaRecepcion', 'fecha'])));
    // Fecha REAL: solo la informada por el backend. Nunca fecha local del cliente.
    establecerTexto('modal-detalle-donacion-fecha-registro', formatearFechaHora(
      valorDe(detalle, ['fechaRegistro', 'fechaHoraRegistro', 'fechaRealRegistro'])));
    establecerTexto('modal-detalle-donacion-procedencia', valorDe(detalle, ['procedencia', 'origen']));
    establecerTexto('modal-detalle-donacion-entidad', valorDe(detalle, ['entidadDonante', 'entidad', 'institucion']));
    establecerTexto('modal-detalle-donacion-documento',
      valorDe(detalle, ['documento', 'referenciaDocumental', 'numeroDocumento']));
    establecerTexto('modal-detalle-donacion-responsable',
      valorDe(detalle, ['usuarioResponsable', 'usuario', 'responsable', 'registradoPor']));
    establecerTexto('modal-detalle-donacion-estado', valorDe(detalle, ['estado', 'estatus']));
    establecerTexto('modal-detalle-donacion-observaciones', valorDe(detalle, ['observaciones']));

    const movimientoId = valorDe(detalle, ['movimientoEntradaId', 'idMovimientoEntrada', 'movimientoId'], null);
    const filaMovimiento = $('modal-detalle-donacion-movimiento-item');
    if (filaMovimiento) filaMovimiento.hidden = movimientoId === null || movimientoId === undefined;
    establecerTexto('modal-detalle-donacion-movimiento', movimientoId);

    if (botonCorreccion) {
      botonCorreccion.hidden = !(
        esDonacionConfirmada(detalle) &&
        estado.permisos.puedeCorregir === true &&
        estado.conexionDisponible &&
        resolverMetodo('correccion') !== null
      );
    }
    if (dom[IDS.modalEstado]) dom[IDS.modalEstado].textContent = '';
  } catch (error) {
    console.warn('[donaciones] Error al consultar detalle:', error);
    if (dom[IDS.modalEstado]) dom[IDS.modalEstado].textContent =
      'No se pudo consultar el detalle. Verifique la conexión centralizada.';
  }
}

function eliminarFormularioCorreccion() {
  $('form-correccion-donacion')?.remove();
}

function abrirFormularioCorreccion(detalle) {
  if (!detalle || estado.permisos.puedeCorregir !== true) return;
  eliminarFormularioCorreccion();
  const cuerpo = dom[IDS.modal]?.querySelector('.app-modal__cuerpo');
  if (!cuerpo) return;

  const form = document.createElement('form');
  form.id = 'form-correccion-donacion';
  form.className = 'app-formulario';
  form.setAttribute('novalidate', '');

  const titulo = document.createElement('p');
  titulo.className = 'app-formulario__seccion-titulo';
  titulo.textContent = 'Solicitud de corrección autorizada (no edita ni elimina la donación original)';

  const motivo = document.createElement('textarea');
  motivo.id = 'correccion-donacion-motivo';
  motivo.className = 'app-campo__control app-campo__control--textarea';
  motivo.rows = 2;
  motivo.placeholder = 'Motivo de la corrección';

  const cambios = document.createElement('textarea');
  cambios.id = 'correccion-donacion-cambios';
  cambios.className = 'app-campo__control app-campo__control--textarea';
  cambios.rows = 2;
  cambios.placeholder = 'Cambios realizados o solicitados';

  const nota = document.createElement('p');
  nota.className = 'app-campo__ayuda';
  nota.textContent = `Responsable: ${formatearTexto(valorDe(estado.usuario, ['nombreCompleto', 'nombre', 'username', 'usuario']))}. La fecha real y la bitácora las registra el backend.`;

  const acciones = document.createElement('div');
  acciones.className = 'app-formulario__acciones';
  const cancelar = document.createElement('button');
  cancelar.type = 'button';
  cancelar.className = 'app-btn app-btn--secundario';
  cancelar.textContent = 'Cancelar';
  cancelar.addEventListener('click', eliminarFormularioCorreccion);
  const enviar = document.createElement('button');
  enviar.type = 'submit';
  enviar.className = 'app-btn app-btn--primario';
  enviar.textContent = 'Enviar corrección';
  acciones.append(cancelar, enviar);
  form.append(titulo, motivo, cambios, nota, acciones);
  cuerpo.appendChild(form);
  motivo.focus();

  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const textoMotivo = normalizarTexto(motivo.value);
    const textoCambios = normalizarTexto(cambios.value);
    if (!textoMotivo || !textoCambios) {
      mostrarError('La corrección requiere motivo y descripción de los cambios realizados.', { reemplazar: false });
      return;
    }
    enviar.disabled = true;
    try {
      const respuesta = await invocarConexion('correccion', {
        donacionId: valorDe(detalle, ['id', 'identificador', 'donacionId', 'idDonacion']),
        idDonacion: valorDe(detalle, ['id', 'identificador', 'donacionId', 'idDonacion']),
        movimientoEntradaId: valorDe(detalle, ['movimientoEntradaId', 'idMovimientoEntrada', 'movimientoId'], null),
        motivo: textoMotivo,
        cambios: textoCambios,
        responsable: estado.usuario,
        fechaServidor: estado.fechaServidor,
        vincularRegistroOriginal: true,
        modulo: 'FARMACIA',
        registrarBitacora: true,
      });
      const objeto = extraerObjeto(respuesta) || {};
      if (objeto.error === true || objeto.exito === false) {
        throw Object.assign(new Error(normalizarTexto(objeto.mensaje) || 'Corrección no autorizada.'), {
          codigo: objeto.codigo,
        });
      }
      mostrarExito('Corrección registrada y vinculada al registro original. El backend actualizó la bitácora.', { reemplazar: false });
      eliminarFormularioCorreccion();
      await Promise.allSettled([
        cargarHistorial({ pagina: estado.historial.pagina }),
        consultarDetalleDonacion(detalle),
      ]);
    } catch (error) {
      console.error('[donaciones] Error al registrar corrección:', error);
      mostrarError(resolverMensajeError(error), { reemplazar: false });
      enviar.disabled = false;
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Eventos e inicialización                                                    */
/* -------------------------------------------------------------------------- */

function crearPaginacionSiFalta() {
  if ($('paginacion-donaciones')) return;
  const marco = dom[IDS.tabla]?.closest('.app-farmacia-donaciones-tabla-marco');
  const destino = marco?.parentElement || dom[IDS.tabla]?.parentElement;
  if (!destino) return;
  const contenedor = document.createElement('div');
  contenedor.id = 'paginacion-donaciones';
  contenedor.className = 'app-formulario__acciones app-farmacia-donaciones-paginacion';
  contenedor.setAttribute('role', 'group');
  contenedor.setAttribute('aria-label', 'Paginación del historial de donaciones');
  destino.appendChild(contenedor);
  dom.paginacion = contenedor;
}

function vincularEventos() {
  dom[IDS.form]?.addEventListener('submit', iniciarRegistroDonacion);

  // Cualquier cambio en los datos invalida la clave de idempotencia anterior.
  [IDS.form, IDS.medicamento, IDS.lote].forEach((id) => {
    const elemento = dom[id];
    elemento?.addEventListener('input', () => { idempotenciaActual = null; });
    elemento?.addEventListener('change', () => { idempotenciaActual = null; });
  });

  dom[IDS.btnNueva]?.addEventListener('click', () => {
    resetFormulario();
    limpiarContenedorMensajes();
    dom[IDS.medicamento]?.querySelector('input')?.focus?.();
    dom[IDS.form]?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  });

  dom[IDS.btnCancelar]?.addEventListener('click', () => {
    resetFormulario();
    limpiarContenedorMensajes();
    mostrarInfo('Operación cancelada. No se registró ninguna donación.');
  });

  dom[IDS.btnAgregarMedicamento]?.addEventListener('click', manejarAgregarMedicamento);

  [IDS.tipoLoteExistente, IDS.tipoLoteNuevo].forEach((id) => {
    dom[id]?.addEventListener('change', alternarModoLote);
  });

  [
    IDS.numeroLoteNuevo, IDS.fechaEntradaLote, IDS.fechaVencimientoLote,
    IDS.identificacionLote, IDS.cantidad, IDS.documento, IDS.numeroDocumento,
    IDS.entidadDonante, IDS.procedencia,
  ].forEach((id) => dom[id]?.addEventListener('input', actualizarDetalleDonacion));
  dom[IDS.procedencia]?.addEventListener('change', actualizarDetalleDonacion);

  dom[IDS.formFiltros]?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    cargarResumen();
    cargarHistorial({ pagina: 1 });
  });
  dom[IDS.formFiltros]?.addEventListener('reset', () => {
    setTimeout(() => {
      cargarResumen();
      cargarHistorial({ pagina: 1 });
    }, 0);
  });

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
  const contenedorMedicamento = dom[IDS.medicamento];
  const contenedorLote = dom[IDS.lote];

  if (contenedorMedicamento && typeof listasBuscables.crearListaBuscable === 'function') {
    estado.listaMedicamentos = listasBuscables.crearListaBuscable({
      elemento: contenedorMedicamento,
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

  if (contenedorLote && typeof listasBuscables.crearListaBuscable === 'function') {
    estado.listaLotes = listasBuscables.crearListaBuscable({
      elemento: contenedorLote,
      tipo: 'lotes',
      placeholder: 'Seleccione un medicamento para ver sus lotes…',
      disabled: true,
      buscarProvider: proveedorLotes,
      getId: (item) => obtenerIdLote(item),
      getLabel: (item) => {
        const numero = valorDe(item, ['numeroLote', 'lote', 'numero'], 'Lote');
        const vencimiento = valorDe(item, ['fechaVencimiento', 'vencimiento'], '');
        return vencimiento ? `${numero} · Vence: ${formatearFecha(vencimiento)}` : String(numero);
      },
      getCodigo: (item) => valorDe(item, ['codigoLote', 'codigoBarras', 'codigo'], ''),
      getDetalle: (item) => {
        const partes = [];
        const existencia = valorDe(item, ['existencia', 'existenciaDisponible', 'cantidadDisponible'], null);
        if (existencia !== null && existencia !== undefined) partes.push(`Existencia: ${formatearNumero(existencia)}`);
        const vencimiento = valorDe(item, ['fechaVencimiento', 'vencimiento'], '');
        if (vencimiento) partes.push(`Vencimiento: ${formatearFecha(vencimiento)}`);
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
  crearFilaMovimientoSiFalta();
  crearBotonCorreccionSiFalta();
  vincularEventos();

  const conexionOk = await cargarConexion();
  if (!conexionOk) {
    mostrarAdvertencia(`No se encontró la conexión centralizada (${MODULO_CONEXION}). Configure las conexiones de frontend para consultar datos reales y registrar donaciones.`, { reemplazar: false });
  }

  const accesoOk = await verificarAcceso();
  if (!accesoOk) return;

  // Las listas se crean después de validar acceso para que su primera búsqueda
  // use la conexión centralizada y no muestre estados de error engañosos.
  inicializarListas();
  alternarModoLote();

  await Promise.allSettled([
    cargarFechaServidor(),
    cargarCatalogos(),
    cargarResumen(),
    cargarHistorial({ pagina: 1 }),
  ]);

  actualizarDetalleDonacion();
}

if (typeof base.alCargarDOM === 'function') {
  base.alCargarDOM(() => { inicializar(); });
} else if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { inicializar(); });
} else {
  inicializar();
}

// Exposición mínima para depuración/integración controlada (sin datos simulados).
window.appDonacionesFarmacia = Object.freeze({
  recargarHistorial: () => cargarHistorial({ pagina: 1 }),
  recargarResumen: () => cargarResumen(),
  recargarMedicamentos: () => recargarMedicamentos(null),
  obtenerEstado: () => ({ ...estado, conexion: undefined }),
});
