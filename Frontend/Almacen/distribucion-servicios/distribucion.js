/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Almacen/distribucion-servicios/distribucion.js
 * ----------------------------------------------------------------------------
 * Lógica funcional del módulo Distribución por Servicios de Almacén.
 *
 * RESPONSABILIDADES
 * - Verificar sesión válida, departamento Almacén, rol y permisos de consulta/
 *   exportación. SuperAdmin solo accede con contexto autorizado por backend.
 *   Jefe de Almacén puede supervisar; trabajadores solo consultan información
 *   autorizada. Farmacia no tiene acceso. La autorización definitiva la aplica
 *   Java/Spring Boot.
 * - Consultar departamentos, servicios, insumos, resumen, distribución general,
 *   distribución por servicio, historial y exportaciones mediante la conexión
 *   centralizada de Almacén. No hay MySQL directo, HTTP duplicado, endpoints
 *   inventados ni datos ficticios/simulados.
 * - Mostrar distribución como consulta de salidas F-15-6C CONFIRMADAS.
 *   Esta pantalla NO genera salidas, NO descuenta existencias, NO modifica
 *   lotes, NO crea movimientos de inventario y NO altera fechas/historial.
 * - Conservar trazabilidad de movimientos originales. Los totales diarios son
 *   solo agrupación visual; no se fusionan ni eliminan registros originales.
 * - Totales oficiales provienen del backend. Cualquier agregación en frontend
 *   es solo presentación de datos recibidos y no sustituye cálculos oficiales.
 *
 * CONTRATO DE INTEGRACIÓN (única fuente)
 *   ../../../conexiones/frontend/almacen.conexion.js
 *
 * Se resuelve el primer método disponible por operación (nombres candidatos).
 * Si una operación no existe, se informa la dependencia con mensaje claro y
 * NO se simulan datos. No se inventan rutas/endpoints.
 * ============================================================================
 */

import * as base from '../../compartidos/js/base.js';
import * as validaciones from '../../compartidos/js/validaciones.js';
import * as listasBuscables from '../../compartidos/js/listas-buscables.js';
import * as controlSesion from '../../compartidos/js/control-sesion.js';

const MODULO_CONEXION = '../../../conexiones/frontend/almacen.conexion.js';
const RUTA_AUTORIZACION = '/Frontend/Almacen/index.html';
const RUTA_MODULO = '/Frontend/Almacen/distribucion-servicios/distribucion.js';
const TAMANO_PAGINA_HISTORIAL = 20;
const DEBOUNCE_BUSQUEDA_MS = 350;

const OPERACIONES = Object.freeze({
  PERMISOS: 'CONSULTAR_PERMISOS_DISTRIBUCION_SERVICIOS',
  DEPARTAMENTOS: 'CONSULTAR_DEPARTAMENTOS_DISTRIBUCION',
  SERVICIOS: 'CONSULTAR_SERVICIOS_DISTRIBUCION',
  INSUMOS: 'BUSCAR_INSUMOS_DISTRIBUCION',
  RESUMEN: 'CONSULTAR_RESUMEN_DISTRIBUCION_SERVICIOS',
  GENERAL: 'CONSULTAR_DISTRIBUCION_GENERAL_SERVICIOS',
  SERVICIO: 'CONSULTAR_DISTRIBUCION_INDIVIDUAL_SERVICIO',
  HISTORIAL: 'CONSULTAR_HISTORIAL_SUMINISTROS_DISTRIBUCION',
  DETALLE: 'CONSULTAR_DETALLE_SUMINISTRO_DISTRIBUCION',
  EXPORTAR: 'EXPORTAR_DISTRIBUCION_SERVICIOS',
});

const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosDistribucionServicios',
    'verificarPermisosDistribucionServicios',
    'obtenerPermisosDistribucion',
    'consultarPermisosAlmacen',
    'obtenerPermisosAlmacen',
  ],
  departamentos: [
    'consultarDepartamentosDistribucion',
    'consultarDepartamentosSalidas',
    'consultarDepartamentosAlmacen',
    'listarDepartamentosHospital',
    'listarDepartamentos',
  ],
  servicios: [
    'consultarServiciosDistribucion',
    'consultarServiciosPorDepartamento',
    'consultarServiciosHospitalarios',
    'listarServiciosAlmacen',
    'listarServicios',
  ],
  insumos: [
    'buscarInsumosDistribucion',
    'buscarInsumosAlmacen',
    'consultarInsumosAlmacen',
    'consultarInsumosDistribuidos',
    'listarInsumos',
  ],
  resumen: [
    'consultarResumenDistribucionServicios',
    'consultarResumenDistribucion',
    'obtenerResumenDistribucionServicios',
    'consultarIndicadoresDistribucionServicios',
  ],
  general: [
    'consultarDistribucionGeneralServicios',
    'consultarDistribucionGeneral',
    'consultarDistribucionServiciosDesdeSalidas',
    'consultarMovimientosDistribucionGeneral',
  ],
  servicio: [
    'consultarDistribucionIndividualServicio',
    'consultarDistribucionPorServicio',
    'consultarSuministrosServicio',
    'consultarDistribucionServicioPeriodo',
  ],
  historial: [
    'consultarHistorialSuministrosDistribucion',
    'consultarHistorialDistribucionServicios',
    'consultarMovimientosSuministroDistribucion',
    'consultarHistorialSalidasDistribucion',
  ],
  detalle: [
    'consultarDetalleSuministroDistribucion',
    'consultarDetalleMovimientoDistribucion',
    'obtenerDetalleSuministroDistribucion',
  ],
  exportar: [
    'exportarDistribucionServicios',
    'exportarDistribucionGeneralServicios',
    'exportarDistribucionServicio',
    'exportarDistribucion',
  ],
});

const IDS = Object.freeze({
  mensaje: 'mensaje-distribucion',
  resumen: 'distribucion-resumen',
  resumenActualizado: 'resumen-distribucion-actualizado',
  totalDepartamentos: 'distribucion-total-departamentos',
  totalServicios: 'distribucion-total-servicios',
  totalInsumos: 'distribucion-total-insumos',
  cantidadTotal: 'distribucion-cantidad-total',
  totalMovimientos: 'distribucion-total-movimientos',
  serviciosPeriodo: 'distribucion-servicios-periodo',
  formFiltros: 'form-filtros-distribucion',
  departamento: 'campo-departamento-distribucion',
  servicio: 'campo-servicio-distribucion',
  busquedaInsumo: 'campo-busqueda-insumo-distribucion',
  fechaInicio: 'campo-fecha-inicio-distribucion',
  fechaFin: 'campo-fecha-fin-distribucion',
  fechaDia: 'campo-fecha-dia-distribucion',
  periodo: 'filtro-periodo-distribucion',
  tablaGeneral: 'tabla-distribucion-general',
  tablaServicio: 'tabla-distribucion-servicio',
  encabezadoServicio: 'tabla-distribucion-servicio-encabezado',
  totalesServicio: 'tabla-distribucion-servicio-totales',
  servicioSeleccionado: 'distribucion-servicio-seleccionado',
  periodoSeleccionado: 'distribucion-periodo-seleccionado',
  tablaHistorial: 'tabla-historial-suministros',
  detalle: 'detalle-suministro',
  btnBuscar: 'btn-buscar-distribucion',
  btnLimpiar: 'btn-limpiar-distribucion',
  btnExportar: 'btn-exportar-distribucion',
  btnExportarServicio: 'btn-exportar-servicio',
});

const estado = {
  conexion: null,
  sesion: null,
  acceso: { autorizado: false, rol: '', permisos: Object.freeze({}) },
  filtros: {
    departamentoId: '',
    servicioId: '',
    insumo: '',
    periodo: '',
    fechaInicio: '',
    fechaFin: '',
    fechaDia: '',
  },
  paginacionHistorial: { pagina: 1, tamano: TAMANO_PAGINA_HISTORIAL, total: 0, totalPaginas: 1 },
  cargando: { general: false, servicio: false, historial: false, exportacion: false },
  ultimoDetalle: null,
  historial: [],
};

/* -------------------------------------------------------------------------- */
/* Utilidades DOM / texto / datos                                              */
/* -------------------------------------------------------------------------- */

function porId(id) { return document.getElementById(id); }
function normalizar(valor) { return String(valor ?? '').trim(); }
function normalizarClave(valor) { return normalizar(valor).toUpperCase().replace(/[\s-]+/g, '_'); }
function esObjeto(valor) { return valor !== null && typeof valor === 'object' && !Array.isArray(valor); }

function escaparHtml(valor) {
  if (typeof base.escaparHTML === 'function') return base.escaparHTML(valor);
  return String(valor ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function mostrarMensaje(tipo, texto) {
  const contenedor = porId(IDS.mensaje);
  if (!contenedor) return;
  const limpio = normalizar(texto);
  if (!limpio) {
    if (typeof base.limpiarMensajes === 'function') base.limpiarMensajes(contenedor);
    else contenedor.innerHTML = '';
    return;
  }
  const fn = {
    exito: base.mostrarMensajeExito,
    error: base.mostrarMensajeError,
    advertencia: base.mostrarMensajeAdvertencia,
    info: base.mostrarMensajeInfo,
  }[tipo] || base.mostrarMensaje;
  if (typeof fn === 'function') {
    try { fn(limpio, { contenedor, limpiarPrevios: true }); return; } catch { /* fallback */ }
  }
  const clase = { exito: 'app-alerta--exito', error: 'app-alerta--error', advertencia: 'app-alerta--advertencia', info: 'app-alerta--info' }[tipo] || 'app-alerta--info';
  contenedor.innerHTML = `<div class="app-alerta ${clase}" role="${tipo === 'error' ? 'alert' : 'status'}"><p>${escaparHtml(limpio)}</p></div>`;
}

function extraerObjeto(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta.find(esObjeto) || null;
  if (!esObjeto(respuesta)) return null;
  for (const clave of claves) { if (esObjeto(respuesta[clave])) return respuesta[clave]; }
  if (esObjeto(respuesta.data)) {
    for (const clave of claves) { if (esObjeto(respuesta.data[clave])) return respuesta.data[clave]; }
    if (!Array.isArray(respuesta.data)) return respuesta.data;
  }
  return respuesta;
}

function extraerArray(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta;
  if (!esObjeto(respuesta)) return [];
  for (const clave of claves) { if (Array.isArray(respuesta[clave])) return respuesta[clave]; }
  if (esObjeto(respuesta.data)) {
    for (const clave of claves) { if (Array.isArray(respuesta.data[clave])) return respuesta.data[clave]; }
    if (Array.isArray(respuesta.data)) return respuesta.data;
  }
  if (Array.isArray(respuesta.items)) return respuesta.items;
  if (Array.isArray(respuesta.rows)) return respuesta.rows;
  if (Array.isArray(respuesta.contenido)) return respuesta.contenido;
  if (Array.isArray(respuesta.content)) return respuesta.content;
  return [];
}

function extraerPaginacion(respuesta) {
  const fuente = extraerObjeto(respuesta, ['paginacion', 'page', 'pagina']) || {};
  const total = Number(fuente.total ?? fuente.totalElementos ?? fuente.totalElements ?? fuente.count ?? estado.paginacionHistorial.total ?? 0);
  const pagina = Number(fuente.pagina ?? fuente.page ?? fuente.currentPage ?? fuente.number ?? estado.paginacionHistorial.pagina ?? 1);
  const tamano = Number(fuente.tamano ?? fuente.size ?? fuente.pageSize ?? fuente.limit ?? estado.paginacionHistorial.tamano ?? TAMANO_PAGINA_HISTORIAL);
  const totalPaginas = Number(fuente.totalPaginas ?? fuente.totalPages ?? fuente.pages ?? (tamano > 0 ? Math.max(1, Math.ceil(total / tamano)) : 1));
  return {
    pagina: Number.isFinite(pagina) && pagina > 0 ? pagina : 1,
    tamano: Number.isFinite(tamano) && tamano > 0 ? tamano : TAMANO_PAGINA_HISTORIAL,
    total: Number.isFinite(total) && total >= 0 ? total : 0,
    totalPaginas: Number.isFinite(totalPaginas) && totalPaginas > 0 ? totalPaginas : 1,
  };
}

function valorId(obj, claves = ['id', 'codigo', 'clave']) {
  if (!esObjeto(obj)) return '';
  for (const clave of claves) {
    const v = obj[clave];
    if (v !== undefined && v !== null && normalizar(v) !== '') return String(v);
  }
  return '';
}

function formatearCantidad(valor) {
  if (valor === null || valor === undefined || valor === '') return '—';
  const num = Number(valor);
  if (Number.isFinite(num)) {
    if (typeof base.formatearCantidad === 'function') {
      try { return base.formatearCantidad(num); } catch { /* fallback */ }
    }
    return new Intl.NumberFormat('es-VE', { maximumFractionDigits: 3 }).format(num);
  }
  return String(valor);
}

function formatearFecha(valor) {
  if (!valor) return '—';
  if (typeof base.formatearFecha === 'function') {
    try { const f = base.formatearFecha(valor); if (f) return f; } catch { /* fallback */ }
  }
  const texto = normalizar(valor);
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    const [y, m, d] = texto.split('-');
    return `${d}/${m}/${y}`;
  }
  return texto || '—';
}

function formatearFechaHora(valor) {
  if (!valor) return '—';
  if (typeof base.formatearFechaHora === 'function') {
    try { const f = base.formatearFechaHora(valor); if (f) return f; } catch { /* fallback */ }
  }
  return normalizar(valor) || '—';
}

function textoO(valor, fallback = '—') {
  const t = normalizar(valor);
  return t || fallback;
}

function idMovimiento(item) {
  return valorId(item, ['idMovimiento', 'movimientoId', 'idSalida', 'salidaId', 'id', 'idDetalle', 'detalleId', 'folio']);
}

function idDocumento(item) {
  return textoO(item?.numeroDocumento ?? item?.documento ?? item?.numeroSalida ?? item?.folio ?? item?.codigoDocumento ?? item?.documentoF156C ?? item?.f156c ?? item?.referenciaDocumento);
}

function estadoMovimiento(item) {
  return textoO(item?.estado ?? item?.estadoMovimiento ?? item?.estatus ?? item?.estadoSalida ?? item?.situacion);
}

/* -------------------------------------------------------------------------- */
/* Conexión centralizada                                                      */
/* -------------------------------------------------------------------------- */

async function cargarConexion() {
  if (estado.conexion) return estado.conexion;
  try {
    const modulo = await import(MODULO_CONEXION);
    estado.conexion = modulo?.default && typeof modulo.default === 'object' ? modulo.default : modulo;
    return estado.conexion;
  } catch (error) {
    console.warn('[distribucion] No se pudo cargar la conexión centralizada de Almacén.', error);
    estado.conexion = null;
    return null;
  }
}

function resolverMetodo(conexion, candidatos = []) {
  if (!conexion) return null;
  for (const nombre of candidatos) {
    const fn = conexion[nombre];
    if (typeof fn === 'function') return fn.bind(conexion);
  }
  return null;
}

function mensajeContratoNoDisponible(operacion) {
  return `La operación ${operacion} no está disponible en la conexión centralizada de Almacén. Verifique el contrato con backend/Java Spring Boot; no se usarán datos simulados ni endpoints alternos.`;
}

async function ejecutarOperacion(clave, args = [], { obligatorio = false, silencioso = false } = {}) {
  const conexion = await cargarConexion();
  const candidatos = CONTRATO_CONEXION[clave] || [];
  const metodo = resolverMetodo(conexion, candidatos);
  const operacion = OPERACIONES[clave.toUpperCase()] || clave;
  if (!metodo) {
    if (obligatorio && !silencioso) mostrarMensaje('advertencia', mensajeContratoNoDisponible(operacion));
    return { ok: false, noDisponible: true, operacion, candidatos };
  }
  try {
    const respuesta = await metodo(...args);
    return { ok: true, respuesta, operacion };
  } catch (error) {
    console.error(`[distribucion] Error en ${operacion}:`, error);
    return { ok: false, error, operacion };
  }
}

function mensajeError(error, fallback) {
  const texto = normalizar(error?.message || error?.mensaje || error?.detalle || error?.error);
  if (!texto) return fallback;
  if (/sesion|sesión|expirad|token/i.test(texto)) return 'La sesión expiró o no es válida. Vuelva a iniciar sesión.';
  if (/permiso|autoriz|acceso|forbidden|denegad/i.test(texto)) return 'Acceso denegado. No cuenta con permisos autorizados para esta consulta.';
  if (/conex|red|network|fetch|servidor|timeout/i.test(texto)) return 'Error de conexión con el servidor. Intente nuevamente.';
  return texto;
}

/* -------------------------------------------------------------------------- */
/* Sesión y acceso                                                            */
/* -------------------------------------------------------------------------- */

async function validarAcceso() {
  try {
    if (typeof controlSesion?.requerirSesion === 'function') {
      const sesion = await controlSesion.requerirSesion();
      if (!sesion) return false;
      estado.sesion = sesion;
    } else if (typeof controlSesion?.obtenerSesion === 'function') {
      estado.sesion = await controlSesion.obtenerSesion();
    }
  } catch (error) {
    console.warn('[distribucion] Error validando sesión.', error);
  }

  const sesion = estado.sesion || {};
  const rol = normalizarClave(sesion.rol || sesion.role || sesion.nombreRol || sesion?.usuario?.rol);
  const depto = normalizarClave(sesion.departamento || sesion.department || sesion.area || sesion?.usuario?.departamento || sesion.modulo);
  const esSuperAdmin = rol.includes('SUPERADMIN') || rol.includes('SUPER_ADMIN');
  const esAlmacen = depto.includes('ALMACEN') || depto === 'ALMACÉN';
  const esFarmacia = depto.includes('FARMACIA') || depto === 'FARMACIA';

  if (esFarmacia) {
    mostrarMensaje('error', 'Acceso denegado. Este módulo no está disponible para Farmacia.');
    bloquearPantalla();
    return false;
  }

  const permisosLocales = esSuperAdmin || esAlmacen;
  if (!permisosLocales) {
    mostrarMensaje('error', 'Acceso denegado. Debe pertenecer a Almacén o contar con contexto autorizado de SuperAdmin.');
    bloquearPantalla();
    return false;
  }

  const permisosRes = await ejecutarOperacion('permisos', [{ modulo: 'distribucion-servicios', ruta: RUTA_MODULO }], { obligatorio: false, silencioso: true });
  let permisos = { consultar: true, exportar: false };
  if (permisosRes.ok) {
    const p = extraerObjeto(permisosRes.respuesta, ['permisos', 'permiso', 'data']) || permisosRes.respuesta || {};
    permisos = {
      consultar: p.consultar !== false && p.puedeConsultar !== false && p.ver !== false,
      exportar: p.exportar === true || p.puedeExportar === true || p.export === true,
      supervisar: p.supervisar === true || p.puedeSupervisar === true || rol.includes('JEFE'),
    };
    if (p.autorizado === false || p.acceso === false) {
      mostrarMensaje('error', 'El backend no autorizó el acceso a Distribución por Servicios.');
      bloquearPantalla();
      return false;
    }
  } else if (permisosRes.noDisponible) {
    // Contrato no disponible: no simular autorización extra; mantener validación local mínima y advertir.
    mostrarMensaje('advertencia', mensajeContratoNoDisponible(OPERACIONES.PERMISOS));
  }

  if (!permisos.consultar) {
    mostrarMensaje('error', 'No cuenta con permisos de consulta para este módulo.');
    bloquearPantalla();
    return false;
  }

  estado.acceso = { autorizado: true, rol, permisos: Object.freeze(permisos), esSuperAdmin, esAlmacen };
  aplicarPermisosUI();
  return true;
}

function bloquearPantalla() {
  ['btnBuscar', 'btnLimpiar', 'btnExportar', 'btnExportarServicio'].forEach((k) => {
    const el = porId(IDS[k]); if (el) el.disabled = true;
  });
  ['departamento', 'servicio', 'busquedaInsumo', 'fechaInicio', 'fechaFin', 'fechaDia', 'periodo'].forEach((k) => {
    const el = porId(IDS[k]); if (el) el.disabled = true;
  });
}

function aplicarPermisosUI() {
  const puedeExportar = Boolean(estado.acceso.permisos?.exportar);
  const btnExp = porId(IDS.btnExportar);
  const btnExpSrv = porId(IDS.btnExportarServicio);
  if (btnExp) { btnExp.disabled = !puedeExportar; btnExp.title = puedeExportar ? '' : 'Exportación no autorizada por permisos.'; }
  if (btnExpSrv) { btnExpSrv.disabled = !puedeExportar; btnExpSrv.title = puedeExportar ? '' : 'Exportación no autorizada por permisos.'; }
}

/* -------------------------------------------------------------------------- */
/* Carga de catálogos                                                         */
/* -------------------------------------------------------------------------- */

async function cargarDepartamentos() {
  const res = await ejecutarOperacion('departamentos', [{ soloHabilitados: true }], { obligatorio: true });
  if (!res.ok) {
    if (!res.noDisponible) mostrarMensaje('error', mensajeError(res.error, 'No se pudieron consultar los departamentos.'));
    return [];
  }
  const lista = extraerArray(res.respuesta, ['departamentos', 'items', 'data']).filter(esObjeto);
  return lista.filter((d) => d.habilitado !== false && d.activo !== false && d.enabled !== false);
}

async function cargarServicios(departamentoId = '') {
  const args = departamentoId ? [{ departamentoId, soloHabilitados: true }] : [{ soloHabilitados: true }];
  const res = await ejecutarOperacion('servicios', args, { obligatorio: true });
  if (!res.ok) {
    if (!res.noDisponible) mostrarMensaje('error', mensajeError(res.error, 'No se pudieron consultar los servicios.'));
    return [];
  }
  let lista = extraerArray(res.respuesta, ['servicios', 'items', 'data']).filter(esObjeto);
  lista = lista.filter((s) => s.habilitado !== false && s.activo !== false && s.enabled !== false);
  if (departamentoId) {
    lista = lista.filter((s) => {
      const dep = valorId(s, ['departamentoId', 'idDepartamento', 'departamento_id', 'id_departamento']) || valorId(s.departamento, ['id', 'departamentoId']);
      return !dep || String(dep) === String(departamentoId);
    });
  }
  return lista;
}

function configurarSelect(select, items, { placeholder, getValue, getLabel }) {
  if (!select) return;
  const actual = normalizar(select.value);
  select.innerHTML = '';
  const opt0 = document.createElement('option');
  opt0.value = '';
  opt0.textContent = placeholder;
  select.appendChild(opt0);
  items.forEach((item) => {
    const opt = document.createElement('option');
    opt.value = getValue(item);
    opt.textContent = getLabel(item);
    select.appendChild(opt);
  });
  if (actual && items.some((i) => String(getValue(i)) === actual)) select.value = actual;
}

function nombreDepartamento(d) { return textoO(d?.nombre ?? d?.descripcion ?? d?.departamento ?? d?.label, 'Departamento'); }
function nombreServicio(s) { return textoO(s?.nombre ?? s?.descripcion ?? s?.servicio ?? s?.label, 'Servicio'); }

async function inicializarListas() {
  const depSelect = porId(IDS.departamento);
  const srvSelect = porId(IDS.servicio);

  const departamentos = await cargarDepartamentos();
  configurarSelect(depSelect, departamentos, {
    placeholder: 'Todos los departamentos registrados',
    getValue: (d) => valorId(d, ['id', 'departamentoId', 'idDepartamento']),
    getLabel: nombreDepartamento,
  });

  const cargarServiciosUI = async (departamentoId = '') => {
    if (srvSelect) {
      srvSelect.disabled = true;
      srvSelect.innerHTML = '<option value="">Cargando servicios...</option>';
    }
    const servicios = await cargarServicios(departamentoId);
    configurarSelect(srvSelect, servicios, {
      placeholder: 'Todos los servicios registrados',
      getValue: (s) => valorId(s, ['id', 'servicioId', 'idServicio']),
      getLabel: nombreServicio,
    });
    if (srvSelect) srvSelect.disabled = false;
  };

  await cargarServiciosUI('');

  depSelect?.addEventListener('change', async () => {
    if (srvSelect) srvSelect.value = '';
    estado.filtros.departamentoId = normalizar(depSelect.value);
    estado.filtros.servicioId = '';
    await cargarServiciosUI(estado.filtros.departamentoId);
  });

  srvSelect?.addEventListener('change', () => {
    estado.filtros.servicioId = normalizar(srvSelect.value);
  });

  // Integración opcional con componente listas-buscables si expone API; sin romper selects nativos.
  try {
    if (listasBuscables && typeof listasBuscables.inicializarListaBuscable === 'function') {
      listasBuscables.inicializarListaBuscable(depSelect, { tipo: 'departamento', origen: 'backend' });
      listasBuscables.inicializarListaBuscable(srvSelect, { tipo: 'servicio', origen: 'backend', dependeDe: depSelect });
    }
  } catch (error) {
    console.warn('[distribucion] No se pudo inicializar listas-buscables; se usan selectores nativos.', error);
  }
}

/* -------------------------------------------------------------------------- */
/* Filtros y validación                                                       */
/* -------------------------------------------------------------------------- */

function leerFiltros() {
  const periodo = normalizar(porId(IDS.periodo)?.value);
  const fechaDia = normalizar(porId(IDS.fechaDia)?.value);
  let fechaInicio = normalizar(porId(IDS.fechaInicio)?.value);
  let fechaFin = normalizar(porId(IDS.fechaFin)?.value);
  if (periodo === 'dia' && fechaDia) {
    fechaInicio = fechaDia;
    fechaFin = fechaDia;
  }
  return {
    departamentoId: normalizar(porId(IDS.departamento)?.value),
    servicioId: normalizar(porId(IDS.servicio)?.value),
    insumo: normalizar(porId(IDS.busquedaInsumo)?.value),
    periodo,
    fechaInicio,
    fechaFin,
    fechaDia,
  };
}

function validarFiltros(filtros) {
  if (filtros.fechaInicio && filtros.fechaFin && filtros.fechaInicio > filtros.fechaFin) {
    return 'La fecha inicial no puede ser mayor que la fecha final.';
  }
  const validarFecha = (valor) => {
    if (!valor) return true;
    if (typeof validaciones?.esFechaValida === 'function') return validaciones.esFechaValida(valor);
    return /^\d{4}-\d{2}-\d{2}$/.test(valor);
  };
  if (filtros.fechaInicio && !validarFecha(filtros.fechaInicio)) return 'La fecha inicial no es válida.';
  if (filtros.fechaFin && !validarFecha(filtros.fechaFin)) return 'La fecha final no es válida.';
  if (filtros.fechaDia && !validarFecha(filtros.fechaDia)) return 'El día específico no es válido.';
  if (filtros.periodo === 'dia' && !filtros.fechaDia && !filtros.fechaInicio) return 'Seleccione un día específico para consultar el período.';
  return '';
}

function descripcionPeriodo(filtros) {
  if (filtros.fechaInicio && filtros.fechaFin) {
    if (filtros.fechaInicio === filtros.fechaFin) return `Día ${formatearFecha(filtros.fechaInicio)}`;
    return `${formatearFecha(filtros.fechaInicio)} al ${formatearFecha(filtros.fechaFin)}`;
  }
  if (filtros.fechaInicio) return `Desde ${formatearFecha(filtros.fechaInicio)}`;
  if (filtros.fechaFin) return `Hasta ${formatearFecha(filtros.fechaFin)}`;
  return 'Sin período consultado';
}

function payloadFiltros(filtros) {
  return {
    departamentoId: filtros.departamentoId || undefined,
    servicioId: filtros.servicioId || undefined,
    insumo: filtros.insumo || undefined,
    busqueda: filtros.insumo || undefined,
    periodo: filtros.periodo || undefined,
    fechaInicio: filtros.fechaInicio || undefined,
    fechaFin: filtros.fechaFin || undefined,
    fechaDia: filtros.fechaDia || undefined,
    incluirPrimerYUltimoDia: true,
    soloSalidasF156CConfirmadas: true,
  };
}

/* -------------------------------------------------------------------------- */
/* Render resumen / tablas                                                    */
/* -------------------------------------------------------------------------- */

function setTexto(id, valor) {
  const el = porId(id);
  if (el) el.textContent = valor;
}

function renderResumen(resumen) {
  const r = esObjeto(resumen) ? resumen : {};
  setTexto(IDS.totalDepartamentos, formatearCantidad(r.totalDepartamentos ?? r.departamentos ?? r.total_departamentos));
  setTexto(IDS.totalServicios, formatearCantidad(r.totalServicios ?? r.servicios ?? r.total_servicios));
  setTexto(IDS.totalInsumos, formatearCantidad(r.totalInsumos ?? r.insumos ?? r.total_insumos));
  setTexto(IDS.cantidadTotal, formatearCantidad(r.cantidadTotal ?? r.totalCantidad ?? r.cantidad ?? r.cantidad_total));
  setTexto(IDS.totalMovimientos, formatearCantidad(r.totalMovimientos ?? r.movimientos ?? r.numeroMovimientos ?? r.total_movimientos));
  setTexto(IDS.serviciosPeriodo, formatearCantidad(r.serviciosConMovimientos ?? r.serviciosPeriodo ?? r.servicios_con_movimientos));
  const actualizado = r.actualizadoEn ?? r.fechaActualizacion ?? r.fechaConsulta ?? null;
  setTexto(IDS.resumenActualizado, actualizado ? `Actualizado: ${formatearFechaHora(actualizado)}` : 'Datos cargados');
}

function limpiarTabla(tbody, colspan, titulo, texto) {
  tbody.innerHTML = `<tr class="app-tabla__fila"><td colspan="${colspan}" class="app-tabla__celda app-tabla__celda--estado"><div class="app-tabla__estado-vacio"><p class="app-tabla__estado-vacio-titulo">${escaparHtml(titulo)}</p><p class="app-tabla__estado-vacio-texto">${escaparHtml(texto)}</p></div></td></tr>`;
}

function obtenerTbody(tabla) {
  if (!tabla) return null;
  return tabla.tBodies?.[0] || tabla.querySelector('tbody');
}

function renderGeneral(items) {
  const tabla = porId(IDS.tablaGeneral);
  const tbody = obtenerTbody(tabla);
  if (!tbody) return;
  if (!Array.isArray(items) || items.length === 0) {
    limpiarTabla(tbody, 9, 'No hay datos de distribución para mostrar', 'No se encontraron movimientos reales para los filtros seleccionados.');
    return;
  }
  tbody.innerHTML = items.map((item) => {
    const departamento = textoO(item.departamento ?? item.nombreDepartamento ?? item?.departamento?.nombre);
    const servicio = textoO(item.servicio ?? item.nombreServicio ?? item?.servicio?.nombre);
    const insumo = textoO(item.insumo ?? item.nombreInsumo ?? item.descripcionInsumo ?? item?.insumo?.nombre);
    const codigo = textoO(item.codigo ?? item.codigoInsumo ?? item?.insumo?.codigo);
    const unidad = textoO(item.unidad ?? item.unidadMedida ?? item.unidad_medida ?? item?.insumo?.unidad);
    const cantidad = formatearCantidad(item.cantidad ?? item.cantidadSuministrada ?? item.cantidad_suministrada);
    const fecha = formatearFecha(item.fechaEfectiva ?? item.fecha ?? item.fechaSuministro ?? item.fecha_suministro);
    const documento = idDocumento(item);
    const lote = textoO(item.lote ?? item.numeroLote ?? item.codigoLote ?? item?.lote?.codigo ?? item?.lote?.numero);
    return `<tr class="app-tabla__fila">
      <td class="app-tabla__celda">${escaparHtml(departamento)}</td>
      <td class="app-tabla__celda">${escaparHtml(servicio)}</td>
      <td class="app-tabla__celda">${escaparHtml(insumo)}</td>
      <td class="app-tabla__celda" data-app-tipo="codigo">${escaparHtml(codigo)}</td>
      <td class="app-tabla__celda">${escaparHtml(unidad)}</td>
      <td class="app-tabla__celda app-tabla__celda--numero">${escaparHtml(cantidad)}</td>
      <td class="app-tabla__celda">${escaparHtml(fecha)}</td>
      <td class="app-tabla__celda">${escaparHtml(documento)}</td>
      <td class="app-tabla__celda" data-app-tipo="lote">${escaparHtml(lote)}</td>
    </tr>`;
  }).join('');
}

/* Vista individual por servicio */
function normalizarFechaClave(valor) {
  const t = normalizar(valor);
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  return t;
}

function construirVistaServicio(items, respuesta) {
  // Acepta estructura del backend: { columnasFechas:[], filas:[{insumo,codigo,unidad,fechas:{},total}], totales:{} }
  // o una lista plana de movimientos. En ambos casos conserva trazabilidad original en historial aparte.
  const obj = extraerObjeto(respuesta, ['servicio', 'distribucion', 'data']) || {};
  const filasBackend = Array.isArray(obj.filas) ? obj.filas : Array.isArray(obj.rows) ? obj.rows : null;
  const fechasBackend = Array.isArray(obj.fechas) ? obj.fechas : Array.isArray(obj.columnasFechas) ? obj.columnasFechas : Array.isArray(obj.columnas) ? obj.columnas : null;

  if (filasBackend && fechasBackend) {
    const fechas = fechasBackend.map(normalizarFechaClave).filter(Boolean);
    const filas = filasBackend.map((f) => {
      const valores = {};
      fechas.forEach((fecha) => {
        const fuente = f.fechas || f.cantidadesPorFecha || f.cantidades || {};
        valores[fecha] = fuente[fecha] ?? fuente[fecha.replaceAll('-', '')] ?? 0;
      });
      return {
        insumo: textoO(f.insumo ?? f.nombreInsumo ?? f.descripcion ?? f?.insumo?.nombre),
        codigo: textoO(f.codigo ?? f.codigoInsumo ?? f?.insumo?.codigo),
        unidad: textoO(f.unidad ?? f.unidadMedida ?? f?.insumo?.unidad),
        valores,
        total: f.total ?? f.totalPeriodo ?? f.cantidadTotal ?? Object.values(valores).reduce((a, b) => a + (Number(b) || 0), 0),
      };
    });
    const totales = obj.totales || obj.totalPorFecha || {};
    return { fechas, filas, totales, totalPeriodo: obj.totalPeriodo ?? obj.total ?? filas.reduce((a, f) => a + (Number(f.total) || 0), 0) };
  }

  const mapa = new Map();
  const fechasSet = new Set();
  (Array.isArray(items) ? items : []).forEach((item) => {
    const insumoId = valorId(item, ['insumoId', 'idInsumo', 'id_insumo']) || valorId(item.insumo, ['id', 'insumoId']) || textoO(item.codigoInsumo ?? item.insumo ?? item.nombreInsumo, 'insumo');
    const fecha = normalizarFechaClave(item.fechaEfectiva ?? item.fecha ?? item.fechaSuministro ?? item.fecha_suministro);
    const cantidad = Number(item.cantidad ?? item.cantidadSuministrada ?? item.cantidad_suministrada ?? 0) || 0;
    if (fecha) fechasSet.add(fecha);
    if (!mapa.has(insumoId)) {
      mapa.set(insumoId, {
        insumo: textoO(item.insumo ?? item.nombreInsumo ?? item.descripcionInsumo ?? item?.insumo?.nombre),
        codigo: textoO(item.codigo ?? item.codigoInsumo ?? item?.insumo?.codigo),
        unidad: textoO(item.unidad ?? item.unidadMedida ?? item?.insumo?.unidad),
        valores: {},
        total: 0,
      });
    }
    const fila = mapa.get(insumoId);
    if (fecha) fila.valores[fecha] = (Number(fila.valores[fecha]) || 0) + cantidad;
    fila.total += cantidad;
  });
  const fechas = Array.from(fechasSet).sort();
  const filas = Array.from(mapa.values());
  const totales = {};
  fechas.forEach((f) => { totales[f] = filas.reduce((a, row) => a + (Number(row.valores[f]) || 0), 0); });
  return { fechas, filas, totales, totalPeriodo: filas.reduce((a, f) => a + (Number(f.total) || 0), 0) };
}

function renderServicio(respuesta, items) {
  const tabla = porId(IDS.tablaServicio);
  const tbody = obtenerTbody(tabla);
  const theadRow = porId(IDS.encabezadoServicio);
  const tfoot = porId(IDS.totalesServicio);
  if (!tbody || !theadRow || !tfoot) return;

  const { fechas, filas, totales, totalPeriodo } = construirVistaServicio(items, respuesta);
  const columnasFijas = 3;
  const colspanVacio = columnasFijas + Math.max(fechas.length, 1) + 1;

  if (!filas.length) {
    theadRow.innerHTML = `
      <th scope="col" class="app-tabla__celda app-tabla__celda--encabezado" data-app-columna="insumo">Insumo</th>
      <th scope="col" class="app-tabla__celda app-tabla__celda--encabezado">Código</th>
      <th scope="col" class="app-tabla__celda app-tabla__celda--encabezado">Unidad</th>
      <th scope="col" class="app-tabla__celda app-tabla__celda--encabezado" data-app-columna="fecha">Cantidades por fecha</th>
      <th scope="col" class="app-tabla__celda app-tabla__celda--encabezado app-tabla__celda--numero" data-app-columna="total">Total del período</th>`;
    limpiarTabla(tbody, 5, 'Sin datos para el servicio seleccionado', 'No se encontraron suministros reales en el período consultado.');
    tfoot.innerHTML = '<tr class="app-tabla__fila"><td colspan="5" class="app-tabla__celda app-tabla__celda--estado">Los totales del período se muestran cuando el backend devuelve datos reales.</td></tr>';
    return;
  }

  theadRow.innerHTML = [
    '<th scope="col" class="app-tabla__celda app-tabla__celda--encabezado" data-app-columna="insumo">Insumo</th>',
    '<th scope="col" class="app-tabla__celda app-tabla__celda--encabezado">Código</th>',
    '<th scope="col" class="app-tabla__celda app-tabla__celda--encabezado">Unidad</th>',
    ...fechas.map((f) => `<th scope="col" class="app-tabla__celda app-tabla__celda--encabezado app-tabla__celda--numero" data-app-columna="fecha">${escaparHtml(formatearFecha(f))}</th>`),
    '<th scope="col" class="app-tabla__celda app-tabla__celda--encabezado app-tabla__celda--numero" data-app-columna="total">Total del período</th>',
  ].join('');

  tbody.innerHTML = filas.map((fila) => {
    const celdasFecha = fechas.map((f) => `<td class="app-tabla__celda app-tabla__celda--numero" data-app-columna="fecha">${escaparHtml(formatearCantidad(fila.valores[f] ?? 0))}</td>`).join('');
    return `<tr class="app-tabla__fila">
      <td class="app-tabla__celda" data-app-columna="insumo">${escaparHtml(fila.insumo)}</td>
      <td class="app-tabla__celda" data-app-tipo="codigo">${escaparHtml(fila.codigo)}</td>
      <td class="app-tabla__celda">${escaparHtml(fila.unidad)}</td>
      ${celdasFecha}
      <td class="app-tabla__celda app-tabla__celda--numero" data-app-columna="total">${escaparHtml(formatearCantidad(fila.total))}</td>
    </tr>`;
  }).join('');

  const totalesFecha = fechas.map((f) => `<td class="app-tabla__celda app-tabla__celda--numero" data-app-columna="fecha">${escaparHtml(formatearCantidad(totales[f] ?? 0))}</td>`).join('');
  tfoot.innerHTML = `<tr class="app-tabla__fila">
    <td class="app-tabla__celda" data-app-columna="insumo"><strong>Total</strong></td>
    <td class="app-tabla__celda">—</td>
    <td class="app-tabla__celda">—</td>
    ${totalesFecha}
    <td class="app-tabla__celda app-tabla__celda--numero" data-app-columna="total"><strong>${escaparHtml(formatearCantidad(totalPeriodo))}</strong></td>
  </tr>`;

  // colspanVacio reservado si en futuro se necesita estado vacío dinámico; tabla ya renderizada.
  void colspanVacio;
}

function renderHistorial(items) {
  const tabla = porId(IDS.tablaHistorial);
  const tbody = obtenerTbody(tabla);
  if (!tbody) return;
  if (!Array.isArray(items) || items.length === 0) {
    limpiarTabla(tbody, 13, 'No hay suministros para mostrar', 'No se encontraron movimientos reales para los filtros seleccionados.');
    return;
  }
  tbody.innerHTML = items.map((item, idx) => {
    const id = idMovimiento(item) || `idx-${idx}`;
    const fechaEfectiva = formatearFecha(item.fechaEfectiva ?? item.fecha ?? item.fechaSuministro);
    const fechaRegistro = formatearFechaHora(item.fechaRegistro ?? item.fechaHoraRegistro ?? item.creadoEn ?? item.createdAt);
    const departamento = textoO(item.departamento ?? item.nombreDepartamento ?? item?.departamento?.nombre);
    const servicio = textoO(item.servicio ?? item.nombreServicio ?? item?.servicio?.nombre);
    const insumo = textoO(item.insumo ?? item.nombreInsumo ?? item.descripcionInsumo ?? item?.insumo?.nombre);
    const codigo = textoO(item.codigo ?? item.codigoInsumo ?? item?.insumo?.codigo);
    const lote = textoO(item.lote ?? item.numeroLote ?? item.codigoLote ?? item?.lote?.codigo);
    const cantidad = formatearCantidad(item.cantidad ?? item.cantidadSuministrada);
    const unidad = textoO(item.unidad ?? item.unidadMedida ?? item?.insumo?.unidad);
    const documento = idDocumento(item);
    const usuario = textoO(item.usuarioResponsable ?? item.responsable ?? item.usuario ?? item?.usuario?.nombre);
    const estadoMov = estadoMovimiento(item);
    return `<tr class="app-tabla__fila">
      <td class="app-tabla__celda">${escaparHtml(fechaEfectiva)}</td>
      <td class="app-tabla__celda">${escaparHtml(fechaRegistro)}</td>
      <td class="app-tabla__celda">${escaparHtml(departamento)}</td>
      <td class="app-tabla__celda">${escaparHtml(servicio)}</td>
      <td class="app-tabla__celda">${escaparHtml(insumo)}</td>
      <td class="app-tabla__celda" data-app-tipo="codigo">${escaparHtml(codigo)}</td>
      <td class="app-tabla__celda" data-app-tipo="lote">${escaparHtml(lote)}</td>
      <td class="app-tabla__celda app-tabla__celda--numero">${escaparHtml(cantidad)}</td>
      <td class="app-tabla__celda">${escaparHtml(unidad)}</td>
      <td class="app-tabla__celda">${escaparHtml(documento)}</td>
      <td class="app-tabla__celda">${escaparHtml(usuario)}</td>
      <td class="app-tabla__celda">${escaparHtml(estadoMov)}</td>
      <td class="app-tabla__celda"><button type="button" class="app-btn app-btn--secundario app-btn--compacto" data-app-accion="ver-detalle-suministro" data-app-id="${escaparHtml(id)}">Ver</button></td>
    </tr>`;
  }).join('');
}

function renderDetalle(item) {
  const d = esObjeto(item) ? item : {};
  setTexto('detalle-suministro-insumo', textoO(d.insumo ?? d.nombreInsumo ?? d?.insumo?.nombre));
  setTexto('detalle-suministro-codigo', textoO(d.codigo ?? d.codigoInsumo ?? d?.insumo?.codigo));
  setTexto('detalle-suministro-lote', textoO(d.lote ?? d.numeroLote ?? d.codigoLote ?? d?.lote?.codigo));
  setTexto('detalle-suministro-cantidad', formatearCantidad(d.cantidad ?? d.cantidadSuministrada));
  setTexto('detalle-suministro-unidad', textoO(d.unidad ?? d.unidadMedida ?? d?.insumo?.unidad));
  setTexto('detalle-suministro-servicio', textoO(d.servicio ?? d.nombreServicio ?? d?.servicio?.nombre));
  setTexto('detalle-suministro-fecha-efectiva', formatearFecha(d.fechaEfectiva ?? d.fecha ?? d.fechaSuministro));
  setTexto('detalle-suministro-fecha-registro', formatearFechaHora(d.fechaRegistro ?? d.fechaHoraRegistro ?? d.creadoEn));
  setTexto('detalle-suministro-documento', idDocumento(d));
  setTexto('detalle-suministro-usuario', textoO(d.usuarioResponsable ?? d.responsable ?? d.usuario ?? d?.usuario?.nombre));
  setTexto('detalle-suministro-estado', estadoMovimiento(d));
}

function renderPaginacionHistorial() {
  const cont = porId('paginacion-historial-distribucion');
  if (!cont) return;
  const { pagina, totalPaginas, total } = estado.paginacionHistorial;
  cont.innerHTML = `
    <div class="app-almacen-distribucion-paginacion" aria-label="Paginación de historial">
      <span class="app-almacen-distribucion-paginacion-info">${total} movimiento(s)</span>
      <div class="app-almacen-distribucion-paginacion-controles">
        <button type="button" class="app-btn app-btn--secundario app-btn--compacto" data-app-pagina="prev" ${pagina <= 1 ? 'disabled' : ''}>Anterior</button>
        <span class="app-almacen-distribucion-paginacion-actual">Página ${pagina} de ${totalPaginas}</span>
        <button type="button" class="app-btn app-btn--secundario app-btn--compacto" data-app-pagina="next" ${pagina >= totalPaginas ? 'disabled' : ''}>Siguiente</button>
      </div>
    </div>`;
}

async function cargarDetalleSuministro(id) {
  if (!id) return;
  const local = estado.historial.find((i) => String(idMovimiento(i)) === String(id));
  if (local) { renderDetalle(local); estado.ultimoDetalle = local; return; }

  const res = await ejecutarOperacion('detalle', [{ id, movimientoId: id }], { obligatorio: false });
  if (!res.ok) {
    if (!res.noDisponible) mostrarMensaje('error', mensajeError(res.error, 'No se pudo consultar el detalle del suministro.'));
    else mostrarMensaje('advertencia', mensajeContratoNoDisponible(OPERACIONES.DETALLE));
    return;
  }
  const detalle = extraerObjeto(res.respuesta, ['detalle', 'suministro', 'movimiento', 'data']) || {};
  estado.ultimoDetalle = detalle;
  renderDetalle(detalle);
}

/* -------------------------------------------------------------------------- */
/* Consultas principales                                                      */
/* -------------------------------------------------------------------------- */

async function consultarResumen(filtros) {
  const res = await ejecutarOperacion('resumen', [payloadFiltros(filtros)], { obligatorio: false, silencioso: true });
  if (res.ok) {
    renderResumen(extraerObjeto(res.respuesta, ['resumen', 'indicadores', 'data']) || res.respuesta);
  } else if (res.noDisponible) {
    setTexto(IDS.resumenActualizado, 'Resumen no disponible: contrato pendiente');
    ['totalDepartamentos','totalServicios','totalInsumos','cantidadTotal','totalMovimientos','serviciosPeriodo'].forEach((k) => setTexto(IDS[k], '—'));
  } else {
    mostrarMensaje('advertencia', mensajeError(res.error, 'No se pudo consultar el resumen de distribución.'));
  }
}

async function consultarGeneral(filtros) {
  estado.cargando.general = true;
  const res = await ejecutarOperacion('general', [payloadFiltros(filtros)], { obligatorio: true });
  estado.cargando.general = false;
  if (!res.ok) {
    if (!res.noDisponible) mostrarMensaje('error', mensajeError(res.error, 'No se pudo consultar la distribución general.'));
    renderGeneral([]);
    return [];
  }
  const items = extraerArray(res.respuesta, ['distribucion', 'movimientos', 'items', 'registros', 'data', 'rows', 'contenido']);
  renderGeneral(items);
  return items;
}

async function consultarServicio(filtros) {
  const tabla = porId(IDS.tablaServicio);
  const tbody = obtenerTbody(tabla);
  const servicioNombre = porId(IDS.servicio)?.selectedOptions?.[0]?.textContent || 'Sin servicio seleccionado';
  setTexto(IDS.servicioSeleccionado, filtros.servicioId ? servicioNombre : 'Sin servicio seleccionado');
  setTexto(IDS.periodoSeleccionado, descripcionPeriodo(filtros));

  if (!filtros.servicioId) {
    const theadRow = porId(IDS.encabezadoServicio);
    const tfoot = porId(IDS.totalesServicio);
    if (theadRow) theadRow.innerHTML = `
      <th scope="col" class="app-tabla__celda app-tabla__celda--encabezado" data-app-columna="insumo">Insumo</th>
      <th scope="col" class="app-tabla__celda app-tabla__celda--encabezado">Código</th>
      <th scope="col" class="app-tabla__celda app-tabla__celda--encabezado">Unidad</th>
      <th scope="col" class="app-tabla__celda app-tabla__celda--encabezado" data-app-columna="fecha">Cantidades por fecha</th>
      <th scope="col" class="app-tabla__celda app-tabla__celda--encabezado app-tabla__celda--numero" data-app-columna="total">Total del período</th>`;
    if (tbody) limpiarTabla(tbody, 5, 'Seleccione un servicio para consultar su distribución', 'La vista mostrará insumos, cantidades por fecha, totales y trazabilidad de movimientos originales.');
    if (tfoot) tfoot.innerHTML = '<tr class="app-tabla__fila"><td colspan="5" class="app-tabla__celda app-tabla__celda--estado">Los totales del período se muestran cuando el backend devuelve datos reales.</td></tr>';
    return [];
  }

  estado.cargando.servicio = true;
  const res = await ejecutarOperacion('servicio', [payloadFiltros(filtros)], { obligatorio: true });
  estado.cargando.servicio = false;
  if (!res.ok) {
    if (!res.noDisponible) mostrarMensaje('error', mensajeError(res.error, 'No se pudo consultar la distribución del servicio.'));
    renderServicio({}, []);
    return [];
  }
  const items = extraerArray(res.respuesta, ['movimientos', 'items', 'registros', 'distribucion', 'data', 'rows', 'suministros']);
  renderServicio(res.respuesta, items);
  return items;
}

async function consultarHistorial(filtros, pagina = 1) {
  estado.cargando.historial = true;
  const payload = { ...payloadFiltros(filtros), pagina, tamano: estado.paginacionHistorial.tamano, limit: estado.paginacionHistorial.tamano };
  const res = await ejecutarOperacion('historial', [payload], { obligatorio: true });
  estado.cargando.historial = false;
  if (!res.ok) {
    if (!res.noDisponible) mostrarMensaje('error', mensajeError(res.error, 'No se pudo consultar el historial de suministros.'));
    estado.historial = [];
    renderHistorial([]);
    estado.paginacionHistorial = { ...estado.paginacionHistorial, pagina: 1, total: 0, totalPaginas: 1 };
    renderPaginacionHistorial();
    return [];
  }
  const items = extraerArray(res.respuesta, ['historial', 'movimientos', 'items', 'registros', 'data', 'rows', 'contenido', 'suministros']);
  estado.historial = items;
  estado.paginacionHistorial = extraerPaginacion(res.respuesta);
  renderHistorial(items);
  renderPaginacionHistorial();
  return items;
}

async function buscarDistribucion() {
  if (!estado.acceso.autorizado) return;
  const filtros = leerFiltros();
  const errorValidacion = validarFiltros(filtros);
  if (errorValidacion) { mostrarMensaje('error', errorValidacion); return; }
  estado.filtros = filtros;
  estado.paginacionHistorial.pagina = 1;
  mostrarMensaje('info', 'Consultando distribución real desde el backend...');
  await Promise.all([
    consultarResumen(filtros),
    consultarGeneral(filtros),
    consultarServicio(filtros),
    consultarHistorial(filtros, 1),
  ]);
  if (!estado.cargando.general && !estado.cargando.servicio && !estado.cargando.historial) {
    mostrarMensaje('exito', 'Consulta de distribución actualizada.');
  }
}

function limpiarFiltros() {
  const form = porId(IDS.formFiltros);
  if (form) form.reset();
  estado.filtros = { departamentoId: '', servicioId: '', insumo: '', periodo: '', fechaInicio: '', fechaFin: '', fechaDia: '' };
  estado.paginacionHistorial = { pagina: 1, tamano: TAMANO_PAGINA_HISTORIAL, total: 0, totalPaginas: 1 };
  estado.historial = [];
  renderDetalle(null);
  setTexto(IDS.servicioSeleccionado, 'Sin servicio seleccionado');
  setTexto(IDS.periodoSeleccionado, 'Sin período consultado');
  setTexto(IDS.resumenActualizado, 'Sin datos cargados');
  ['totalDepartamentos','totalServicios','totalInsumos','cantidadTotal','totalMovimientos','serviciosPeriodo'].forEach((k) => setTexto(IDS[k], '—'));
  renderGeneral([]);
  renderServicio({}, []);
  renderHistorial([]);
  renderPaginacionHistorial();
  mostrarMensaje('info', 'Filtros limpiados. Seleccione criterios y presione Buscar.');
}

/* -------------------------------------------------------------------------- */
/* Exportación                                                                */
/* -------------------------------------------------------------------------- */

function normalizarFormatoExportacion(formato) {
  const f = normalizarClave(formato);
  if (['PDF', 'EXCEL', 'XLSX', 'CSV'].includes(f)) return f === 'XLSX' ? 'EXCEL' : f;
  return 'PDF';
}

async function exportar(tipo) {
  if (!estado.acceso.permisos?.exportar) {
    mostrarMensaje('error', 'No cuenta con permisos de exportación autorizados para este módulo.');
    return;
  }
  const filtros = leerFiltros();
  const errorValidacion = validarFiltros(filtros);
  if (errorValidacion) { mostrarMensaje('error', errorValidacion); return; }
  if (tipo === 'servicio' && !filtros.servicioId) {
    mostrarMensaje('advertencia', 'Seleccione un servicio para exportar su distribución individual.');
    return;
  }

  const formato = normalizarFormatoExportacion(porId('formato-exportacion-distribucion')?.value || 'PDF');
  const payload = {
    ...payloadFiltros(filtros),
    tipo: tipo === 'servicio' ? 'servicio' : 'general',
    formato,
    vista: tipo === 'servicio' ? 'INDIVIDUAL_SERVICIO' : 'GENERAL',
  };

  const res = await ejecutarOperacion('exportar', [payload], { obligatorio: true });
  if (!res.ok) {
    if (res.noDisponible) mostrarMensaje('advertencia', mensajeContratoNoDisponible(OPERACIONES.EXPORTAR));
    else mostrarMensaje('error', mensajeError(res.error, 'No se pudo exportar la distribución solicitada.'));
    return;
  }

  const respuesta = res.respuesta || {};
  const url = respuesta.url || respuesta.urlDescarga || respuesta.downloadUrl || respuesta.archivoUrl;
  const blob = respuesta instanceof Blob ? respuesta : respuesta.blob instanceof Blob ? respuesta.blob : null;
  if (url) {
    window.open(url, '_blank', 'noopener');
    mostrarMensaje('exito', 'Exportación generada por el backend.');
    return;
  }
  if (blob) {
    const a = document.createElement('a');
    const href = URL.createObjectURL(blob);
    a.href = href;
    a.download = respuesta.nombreArchivo || `distribucion-${tipo}.${formato.toLowerCase() === 'excel' ? 'xlsx' : formato.toLowerCase()}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
    mostrarMensaje('exito', 'Exportación generada por el backend.');
    return;
  }
  mostrarMensaje('info', 'Solicitud de exportación enviada. El backend no devolvió un archivo descargable en esta respuesta.');
}

/* -------------------------------------------------------------------------- */
/* Eventos e inicialización                                                   */
/* -------------------------------------------------------------------------- */

function registrarEventos() {
  porId(IDS.btnBuscar)?.addEventListener('click', () => { buscarDistribucion().catch((e) => mostrarMensaje('error', mensajeError(e, 'Error al consultar la distribución.'))); });
  porId(IDS.btnLimpiar)?.addEventListener('click', limpiarFiltros);
  porId(IDS.btnExportar)?.addEventListener('click', () => { exportar('general').catch((e) => mostrarMensaje('error', mensajeError(e, 'Error al exportar la distribución.'))); });
  porId(IDS.btnExportarServicio)?.addEventListener('click', () => { exportar('servicio').catch((e) => mostrarMensaje('error', mensajeError(e, 'Error al exportar el servicio.'))); });

  porId(IDS.formFiltros)?.addEventListener('submit', (e) => {
    e.preventDefault();
    buscarDistribucion().catch((err) => mostrarMensaje('error', mensajeError(err, 'Error al consultar la distribución.')));
  });

  porId(IDS.tablaHistorial)?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-app-accion="ver-detalle-suministro"]');
    if (!btn) return;
    cargarDetalleSuministro(btn.getAttribute('data-app-id')).catch((err) => mostrarMensaje('error', mensajeError(err, 'No se pudo cargar el detalle.')));
  });

  document.addEventListener('click', (e) => {
    const pagBtn = e.target.closest('[data-app-pagina]');
    if (!pagBtn || !pagBtn.closest('#paginacion-historial-distribucion')) return;
    const dir = pagBtn.getAttribute('data-app-pagina');
    const { pagina, totalPaginas } = estado.paginacionHistorial;
    const siguiente = dir === 'next' ? pagina + 1 : pagina - 1;
    if (siguiente < 1 || siguiente > totalPaginas) return;
    consultarHistorial(leerFiltros(), siguiente).catch((err) => mostrarMensaje('error', mensajeError(err, 'No se pudo cargar la página solicitada.')));
  });

  let debounceTimer = null;
  porId(IDS.busquedaInsumo)?.addEventListener('input', () => {
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      // Búsqueda opcional automática solo si ya hay consulta previa; no simula datos.
      if (estado.acceso.autorizado) buscarDistribucion().catch(() => {});
    }, DEBOUNCE_BUSQUEDA_MS);
  });

  porId(IDS.periodo)?.addEventListener('change', () => {
    const periodo = normalizar(porId(IDS.periodo)?.value);
    const dia = porId(IDS.fechaDia);
    const inicio = porId(IDS.fechaInicio);
    const fin = porId(IDS.fechaFin);
    if (dia) dia.disabled = periodo !== 'dia' && periodo !== '';
    if (inicio) inicio.disabled = periodo === 'dia';
    if (fin) fin.disabled = periodo === 'dia';
  });
}

function asegurarContenedorPaginacion() {
  if (porId('paginacion-historial-distribucion')) return;
  const tabla = porId(IDS.tablaHistorial);
  const marco = tabla?.closest('.app-almacen-distribucion-tabla-marco');
  if (!marco || !marco.parentElement) return;
  const div = document.createElement('div');
  div.id = 'paginacion-historial-distribucion';
  div.className = 'app-almacen-distribucion-paginacion-contenedor';
  marco.parentElement.appendChild(div);
}

async function inicializar() {
  asegurarContenedorPaginacion();
  renderPaginacionHistorial();
  registrarEventos();
  const ok = await validarAcceso();
  if (!ok) return;
  await inicializarListas();
  mostrarMensaje('info', 'Seleccione filtros y presione Buscar para consultar la distribución real desde el backend.');
}

document.addEventListener('DOMContentLoaded', () => {
  inicializar().catch((error) => {
    console.error('[distribucion] Error al inicializar el módulo.', error);
    mostrarMensaje('error', mensajeError(error, 'No se pudo inicializar el módulo de distribución por servicios.'));
  });
});
