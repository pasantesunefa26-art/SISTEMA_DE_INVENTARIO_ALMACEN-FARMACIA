/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Almacen/reportes/reportes.js
 * ----------------------------------------------------------------------------
 * Lógica del módulo Reportes de Almacén (consulta y análisis).
 *
 * RESPONSABILIDADES
 * - Verificar sesión, departamento Almacén, rol y permisos antes de habilitar
 *   la consulta. SuperAdmin solo opera con contexto de Almacén confirmado por
 *   el backend. Farmacia queda rechazada. La autorización definitiva siempre
 *   la aplica Java/Spring Boot.
 * - Cargar desde el backend los tipos de reportes disponibles, catálogos de
 *   filtros (insumos, lotes, servicios, tipos de movimiento, procedencias) y
 *   los resultados del reporte seleccionado. No hay MySQL directo, HTTP
 *   duplicado, rutas inventadas, datos ficticios ni respuestas simuladas.
 * - Mostrar únicamente resultados, totales, subtotales, resúmenes, paginación,
 *   período y filtros devueltos por el backend. No se calculan saldos ni se
 *   reconstruyen totales en el navegador.
 * - Mantener separadas la fecha efectiva y la fecha/hora real de registro.
 * - Respetar separación por lotes y cantidades remanentes. No aplica FEFO.
 * - Impresión/exportación solo cuando el backend confirma soporte y permisos.
 *   No se generan archivos locales ni reportes ficticios.
 *
 * REGLAS DE CONSISTENCIA (el backend debe cumplirlas; la UI las exige)
 * - Las entradas, salidas y existencias se diferencian por el movimiento real.
 * - Los despachos relacionados con una salida F-15-6C no se contabilizan como
 *   segunda salida de inventario.
 * - La distribución por servicios consulta salidas F-15-6C existentes; no
 *   genera movimientos nuevos.
 * - Los pedidos no aparecen como salidas ni descuentos mientras no exista la
 *   operación real correspondiente.
 * - Las transferencias internas no se tratan como entradas externas/donaciones.
 * - Este módulo NO registra, edita, elimina ni corrige movimientos.
 *
 * CONTRATO DE INTEGRACIÓN (única fuente)
 *   ../../../conexiones/frontend/almacen.conexion.js
 *
 * La conexión puede exportar por `default`, `almacenConexion`,
 * `conexionAlmacen` o el propio módulo. Cada operación se resuelve por nombre
 * entre los candidatos declarados en CONTRATO_CONEXION.
 *
 * OPERACIONES REQUERIDAS / OPCIONALES
 * - permisos (consultarPermisosReportesAlmacen / alias):
 *   Devuelve autorización y contexto. Debe confirmar al menos { autorizado,
 *   consultar, contextoAlmacen } para SuperAdmin. Puede incluir banderas por
 *   reporte y por alertas (alertasInventario: solo Jefe de Departamento y
 *   SuperAdmin). Sin esta operación, Almacén conserva acceso visual y
 *   SuperAdmin sin contexto es rechazado; la validación real es del backend.
 * - tiposReporte (consultarTiposReporteAlmacen / alias):
 *   Devuelve {tipos|reportes|items:[{codigo,nombre,disponible,motivo?}]}.
 *   Códigos: INVENTARIO_GENERAL, EXISTENCIAS_POR_INSUMO,
 *   EXISTENCIAS_POR_LOTE, ENTRADAS_F15, SALIDAS_F15_6C, SALIDAS_PACIENTES,
 *   MOVIMIENTOS_KARDEX, DISTRIBUCION_SERVICIOS, PEDIDOS_DESPACHOS,
 *   RESUMEN_PERIODO. Si falta, se mantienen las opciones HTML y solo se
 *   consultan reportes con servicio de generación disponible.
 * - insumos / lotes / servicios / tiposMovimiento / procedencias: catálogos
 *   reales del backend, sin datos de ejemplo.
 * - generar (consultarReporteAlmacen / alias): recibe el contexto completo de
 *   consulta y banderas de seguridad; devuelve filas, resumen/totales
 *   respaldados, paginación y metadatos de período/filtros/fecha de generación.
 * - soporte / imprimir / exportar: solo cuando el backend confirma soporte.
 *
 * NOTAS DE DATOS / SERVICIOS FALTANTES
 * - PEDIDOS_DESPACHOS: el esquema SQL actual no define tablas de pedidos ni
 *   despachos. Solo se habilita si el backend expone este reporte/servicio.
 *   Cuando exista, debe relacionar pedido-despacho-movimiento sin duplicar el
 *   descuento de inventario ya registrado por la salida F-15-6C.
 * - SALIDAS_PACIENTES: solo se muestra si el backend expone un tipo/reporte
 *   real que identifique salidas a pacientes. No se inventan datos clínicos.
 * - Alertas de inventario: solo para Jefes de Departamento y SuperAdmin; la
 *   visibilidad final depende del permiso backend (este módulo no expone
 *   acciones de alerta).
 * ============================================================================
 */

import * as base from '../../Compartidos/JS/base.js';
import * as validaciones from '../../Compartidos/JS/validaciones.js';
import * as listasBuscables from '../../Compartidos/JS/listas-buscables.js';
import * as controlSesion from '../../Compartidos/JS/control-sesion.js';

const MODULO_CONEXION = '../../../conexiones/frontend/almacen.conexion.js';
const RUTA_AUTORIZACION = '/Frontend/Almacen/index.html';
const TAMANO_PAGINA = 25;

const OPERACIONES = Object.freeze({
  permisos: 'CONSULTAR_PERMISOS_REPORTES_ALMACEN',
  tiposReporte: 'CONSULTAR_TIPOS_REPORTE_ALMACEN',
  insumos: 'BUSCAR_INSUMOS_REPORTES_ALMACEN',
  lotes: 'CONSULTAR_LOTES_INSUMO_REPORTES_ALMACEN',
  servicios: 'CONSULTAR_SERVICIOS_REPORTES_ALMACEN',
  tiposMovimiento: 'CONSULTAR_TIPOS_MOVIMIENTO_REPORTES_ALMACEN',
  procedencias: 'CONSULTAR_PROCEDENCIAS_REPORTES_ALMACEN',
  generar: 'CONSULTAR_REPORTE_ALMACEN',
  soporte: 'CONSULTAR_SOPORTE_REPORTES_ALMACEN',
  imprimir: 'IMPRIMIR_REPORTE_ALMACEN',
  exportar: 'EXPORTAR_REPORTE_ALMACEN',
});

const CONTRATO_CONEXION = Object.freeze({
  permisos: ['consultarPermisosReportesAlmacen', 'consultarPermisosReportes', 'obtenerPermisosReportesAlmacen', 'consultarPermisosAlmacen', 'obtenerPermisosAlmacen'],
  tiposReporte: ['consultarTiposReporteAlmacen', 'consultarTiposReportesAlmacen', 'obtenerTiposReporteAlmacen', 'consultarCatalogoReportesAlmacen', 'listarTiposReporteAlmacen'],
  insumos: ['buscarInsumosReportesAlmacen', 'buscarInsumosAlmacen', 'consultarInsumosAlmacen', 'listarInsumos', 'buscarInsumosKardex'],
  lotes: ['consultarLotesInsumoReportesAlmacen', 'consultarLotesInsumo', 'consultarLotesInsumoKardex', 'listarLotesInsumo', 'consultarLotesDisponibles'],
  servicios: ['consultarServiciosReportesAlmacen', 'consultarServiciosAlmacen', 'listarServiciosAlmacen', 'consultarServiciosHospitalarios', 'listarServicios'],
  tiposMovimiento: ['consultarTiposMovimientoReportesAlmacen', 'consultarTiposMovimientoKardex', 'consultarTiposMovimiento', 'obtenerTiposMovimiento', 'listarTiposMovimiento'],
  procedencias: ['consultarProcedenciasReportesAlmacen', 'consultarProcedenciasAlmacen', 'listarProcedencias', 'obtenerProcedencias'],
  generar: ['consultarReporteAlmacen', 'generarReporteAlmacen', 'obtenerReporteAlmacen', 'consultarReportesAlmacen', 'generarReporte'],
  soporte: ['consultarSoporteReportesAlmacen', 'obtenerSoporteReportesAlmacen', 'consultarCapacidadesReportesAlmacen'],
  imprimir: ['imprimirReporteAlmacen', 'generarImpresionReporteAlmacen', 'imprimirReporte'],
  exportar: ['exportarReporteAlmacen', 'generarExportacionReporteAlmacen', 'descargarReporteAlmacen', 'exportarReporte'],
});

const IDS = Object.freeze({
  mensaje: 'mensaje-reportes', form: 'form-reportes', tipo: 'selector-tipo-reporte', errorTipo: 'error-tipo-reporte',
  fechaInicial: 'filtro-fecha-inicio-reportes', fechaFinal: 'filtro-fecha-fin-reportes',
  servicio: 'filtro-servicio-reportes', tipoMovimiento: 'filtro-tipo-movimiento-reportes', procedencia: 'filtro-procedencia-reportes',
  insumo: 'campo-insumo-reportes', lote: 'campo-lote-reportes',
  grupoInsumo: 'grupo-insumo-reportes', grupoLote: 'grupo-lote-reportes', grupoServicio: 'grupo-servicio-reportes',
  grupoTipoMovimiento: 'grupo-tipo-movimiento-reportes', grupoProcedencia: 'grupo-procedencia-reportes',
  btnLimpiar: 'btn-limpiar-reportes', btnConsultar: 'btn-consultar-reportes',
  btnImprimir: 'btn-imprimir-reporte', btnExportar: 'btn-exportar-reporte',
  areaResultados: 'area-resultados-reportes', estadoResultados: 'estado-resultados-reportes',
  reporteTitulo: 'reporte-titulo', reporteTipo: 'reporte-tipo', reportePeriodo: 'reporte-periodo',
  reporteFiltros: 'reporte-filtros', reporteFechaGeneracion: 'reporte-fecha-generacion',
  resumen: 'resumen-reportes', resumenExistenciaInicial: 'resumen-existencia-inicial-reportes',
  resumenEntradas: 'resumen-total-entradas-reportes', resumenSalidas: 'resumen-total-salidas-reportes',
  resumenExistenciaFinal: 'resumen-existencia-final-reportes', resumenMovimientos: 'resumen-total-movimientos-reportes',
  paginacion: 'paginacion-reportes',
});

const REPORTES = Object.freeze({
  INVENTARIO_GENERAL: { etiqueta: 'Inventario general', operacion: 'GENERAR_REPORTE_INVENTARIO_GENERAL_ALMACEN', seccion: 'resultado-inventario-reportes', cuerpo: 'cuerpo-tabla-inventario-reportes', columnas: 8, filtros: { fechas: false, insumo: true, lote: false, servicio: false, tipoMovimiento: false, procedencia: false } },
  EXISTENCIAS_POR_INSUMO: { etiqueta: 'Existencias por insumo', operacion: 'GENERAR_REPORTE_EXISTENCIAS_POR_INSUMO_ALMACEN', seccion: 'resultado-inventario-reportes', cuerpo: 'cuerpo-tabla-inventario-reportes', columnas: 8, filtros: { fechas: false, insumo: true, lote: false, servicio: false, tipoMovimiento: false, procedencia: false } },
  EXISTENCIAS_POR_LOTE: { etiqueta: 'Existencias individuales por lote', operacion: 'GENERAR_REPORTE_EXISTENCIAS_POR_LOTE_ALMACEN', seccion: 'resultado-lotes-reportes', cuerpo: 'cuerpo-tabla-lotes-reportes', columnas: 8, filtros: { fechas: false, insumo: true, lote: true, servicio: false, tipoMovimiento: false, procedencia: false } },
  ENTRADAS_F15: { etiqueta: 'Entradas registradas mediante F-15', operacion: 'GENERAR_REPORTE_ENTRADAS_F15_ALMACEN', seccion: 'resultado-entradas-reportes', cuerpo: 'cuerpo-tabla-entradas-reportes', columnas: 9, filtros: { fechas: true, insumo: true, lote: true, servicio: false, tipoMovimiento: false, procedencia: true } },
  SALIDAS_F15_6C: { etiqueta: 'Salidas registradas mediante F-15-6C', operacion: 'GENERAR_REPORTE_SALIDAS_F15_6C_ALMACEN', seccion: 'resultado-salidas-reportes', cuerpo: 'cuerpo-tabla-salidas-reportes', columnas: 9, filtros: { fechas: true, insumo: true, lote: true, servicio: true, tipoMovimiento: false, procedencia: false } },
  SALIDAS_PACIENTES: { etiqueta: 'Salidas a pacientes', operacion: 'GENERAR_REPORTE_SALIDAS_PACIENTES_ALMACEN', seccion: 'resultado-salidas-reportes', cuerpo: 'cuerpo-tabla-salidas-reportes', columnas: 9, filtros: { fechas: true, insumo: true, lote: true, servicio: true, tipoMovimiento: false, procedencia: false }, requiereBackend: 'No se confirmó un tipo/reporte backend de salidas a pacientes. No se inventarán datos clínicos.' },
  MOVIMIENTOS_KARDEX: { etiqueta: 'Movimientos de Kardex', operacion: 'GENERAR_REPORTE_MOVIMIENTOS_KARDEX_ALMACEN', seccion: 'resultado-movimientos-reportes', cuerpo: 'cuerpo-tabla-movimientos-reportes', columnas: 11, filtros: { fechas: true, insumo: true, lote: true, servicio: false, tipoMovimiento: true, procedencia: false } },
  DISTRIBUCION_SERVICIOS: { etiqueta: 'Distribución de insumos por servicios', operacion: 'GENERAR_REPORTE_DISTRIBUCION_SERVICIOS_ALMACEN', seccion: 'resultado-distribucion-reportes', cuerpo: 'cuerpo-tabla-distribucion-reportes', columnas: 9, filtros: { fechas: true, insumo: true, lote: true, servicio: true, tipoMovimiento: false, procedencia: false } },
  PEDIDOS_DESPACHOS: { etiqueta: 'Pedidos y despachos', operacion: 'GENERAR_REPORTE_PEDIDOS_DESPACHOS_ALMACEN', seccion: 'resultado-pedidos-despachos-reportes', cuerpo: 'cuerpo-tabla-pedidos-despachos-reportes', columnas: 9, filtros: { fechas: true, insumo: true, lote: true, servicio: true, tipoMovimiento: false, procedencia: false }, requiereBackend: 'No hay tablas/servicio confirmado de pedidos y despachos. Se requiere operación backend que relacione pedido-despacho-movimiento sin duplicar descuentos.' },
  RESUMEN_PERIODO: { etiqueta: 'Resumen de entradas, salidas y existencias por período', operacion: 'GENERAR_REPORTE_RESUMEN_PERIODO_ALMACEN', seccion: 'resultado-resumen-reportes', cuerpo: 'cuerpo-tabla-resumen-reportes', columnas: 7, filtros: { fechas: true, insumo: true, lote: false, servicio: false, tipoMovimiento: false, procedencia: false } },
});

const estado = {
  conexion: null, conexionDisponible: false, sesion: null,
  acceso: { autorizado: false, rol: '', departamento: '', esAlmacen: false, esSuperAdmin: false, contextoAlmacen: false, permisos: { consultar: false, alertasInventario: false } },
  permisosContratoDisponible: false, tiposDisponibles: null,
  catalogos: { servicios: [], tiposMovimiento: [], procedencias: [] },
  seleccion: { insumo: null, lote: null }, lotes: [],
  listas: { insumo: null, lote: null }, listasInicializadas: false,
  cargando: { catalogos: false, reporte: false, lotes: false },
  reporteActual: null, pagina: 1, totalPaginas: 1,
  soporte: { impresion: false, exportacion: false, evaluado: false },
  solicitudActual: 0, solicitudLotes: 0, operacionesAvisadas: new Set(),
};

/* -------------------------------------------------------------------------- */
/* Utilidades                                                                 */
/* -------------------------------------------------------------------------- */

function porId(id) { return document.getElementById(id); }
function normalizar(valor) { return String(valor ?? '').trim(); }
function normalizarClave(valor) { return normalizar(valor).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, ''); }
function esObjeto(valor) { return valor !== null && typeof valor === 'object' && !Array.isArray(valor); }
function aNumero(valor) { if (typeof validaciones.aNumero === 'function') return validaciones.aNumero(valor); const n = Number(String(valor ?? '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; }
function enteroPositivo(valor, fallback) { const n = Math.trunc(aNumero(valor)); return Number.isFinite(n) && n > 0 ? n : fallback; }
function valorDe(obj, claves, fallback) {
  if (!esObjeto(obj)) return fallback;
  for (const clave of claves) if (obj[clave] !== undefined && obj[clave] !== null && String(obj[clave]).trim() !== '') return obj[clave];
  const mapa = new Map(Object.keys(obj).map((k) => [normalizarClave(k), k]));
  for (const clave of claves) { const real = mapa.get(normalizarClave(clave)); if (real && obj[real] !== undefined && obj[real] !== null && String(obj[real]).trim() !== '') return obj[real]; }
  return fallback;
}
function textoO(valor, fallback = '—') { return normalizar(valor) || fallback; }
function formatearFecha(valor) { if (typeof base.formatearFecha === 'function') return base.formatearFecha(valor, { valorVacio: '—' }); return textoO(valor); }
function formatearFechaHora(valor) { if (typeof base.formatearFechaHora === 'function') return base.formatearFechaHora(valor, { valorVacio: '—' }); return textoO(valor); }
function formatearCantidad(valor) { if (typeof base.formatearCantidad === 'function') return base.formatearCantidad(valor, { valorVacio: '—' }); if (valor === null || valor === undefined || valor === '') return '—'; const n = aNumero(valor); return Number.isFinite(n) ? String(n) : textoO(valor); }
function limpiarNodo(nodo) { if (!nodo) return; while (nodo.firstChild) nodo.removeChild(nodo.firstChild); }
function mostrarMensaje(tipo, texto) {
  const contenedor = porId(IDS.mensaje); if (!contenedor) return;
  const t = normalizar(texto); if (!t) { limpiarNodo(contenedor); return; }
  const fn = tipo === 'exito' ? base.mostrarMensajeExito : tipo === 'advertencia' ? base.mostrarMensajeAdvertencia : tipo === 'info' ? base.mostrarMensajeInfo : base.mostrarMensajeError;
  if (typeof fn === 'function') fn(contenedor, t, { limpiar: true }); else contenedor.textContent = t;
}
function mensajeError(error, fallback) { const m = normalizar(error?.message || error?.mensaje || error); return m && !/failed to fetch|networkerror|load failed/i.test(m) ? m : fallback; }
function establecerTexto(id, valor, fallback = '—') { const el = porId(id); if (el) el.textContent = textoO(valor, fallback); }
function listaDe(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta;
  if (!esObjeto(respuesta)) return [];
  for (const clave of ['items', 'datos', 'data', 'registros', 'resultados', 'filas', 'rows', 'contenido', ...claves]) {
    const valor = valorDe(respuesta, [clave], undefined);
    if (Array.isArray(valor)) return valor;
  }
  return [];
}
function objetoDe(respuesta) { if (!esObjeto(respuesta)) return null; return esObjeto(respuesta.reporte) ? respuesta.reporte : esObjeto(respuesta.datos) ? respuesta.datos : esObjeto(respuesta.data) ? respuesta.data : respuesta; }
function crearCelda(texto, clase = '') { const td = document.createElement('td'); td.className = `app-tabla__celda${clase ? ` ${clase}` : ''}`; td.textContent = textoO(texto); return td; }
function crearFilaVacia(colspan, titulo, detalle) {
  const tr = document.createElement('tr'); tr.className = 'app-tabla__fila';
  const td = document.createElement('td'); td.colSpan = colspan; td.className = 'app-tabla__celda app-tabla__celda--estado';
  const wrap = document.createElement('div'); wrap.className = 'app-tabla__estado-vacio';
  const h = document.createElement('p'); h.className = 'app-tabla__estado-vacio-titulo'; h.textContent = titulo;
  const p = document.createElement('p'); p.className = 'app-tabla__estado-vacio-texto'; p.textContent = detalle;
  wrap.append(h, p); td.appendChild(wrap); tr.appendChild(td); return tr;
}
function avisarOperacion(clave) {
  if (estado.operacionesAvisadas.has(clave)) return;
  estado.operacionesAvisadas.add(clave);
  const texto = `Operación backend requerida: ${OPERACIONES[clave] || clave}.`;
  if (clave !== 'tiposReporte') mostrarMensaje('advertencia', texto);
}
function banderaSoporte(origen, nombres) { for (const nombre of nombres) { const v = valorDe(origen || {}, [nombre], undefined); if (v !== undefined && v !== null) return Boolean(v); } return false; }

/* -------------------------------------------------------------------------- */
/* Conexión centralizada y permisos                                           */
/* -------------------------------------------------------------------------- */

async function cargarConexion() {
  if (estado.conexion) return estado.conexion;
  try {
    const modulo = await import(MODULO_CONEXION);
    estado.conexion = modulo?.default || modulo?.almacenConexion || modulo?.conexionAlmacen || modulo;
    estado.conexionDisponible = Boolean(estado.conexion);
  } catch (error) {
    estado.conexionDisponible = false;
    mostrarMensaje('advertencia', `No se encontró la conexión centralizada de Almacén (${MODULO_CONEXION}). Configure el módulo antes de consultar reportes reales.`);
  }
  return estado.conexion;
}
function resolverMetodo(nombre) {
  if (!estado.conexion || !nombre) return null;
  if (typeof estado.conexion[nombre] === 'function') return estado.conexion[nombre];
  const mapa = new Map(Object.keys(estado.conexion).map((k) => [normalizarClave(k), k]));
  const real = mapa.get(normalizarClave(nombre));
  return real && typeof estado.conexion[real] === 'function' ? estado.conexion[real] : null;
}
async function ejecutarOperacion(clave, argumentos, opciones = {}) {
  const metodo = (CONTRATO_CONEXION[clave] || []).map(resolverMetodo).find(Boolean);
  if (!metodo) { avisarOperacion(clave); return { ok: false, noDisponible: true, respuesta: null, error: new Error(`Falta ${OPERACIONES[clave] || clave}`) }; }
  try { return { ok: true, respuesta: await metodo(argumentos), error: null }; }
  catch (error) {
    if (!opciones.silencioso) mostrarMensaje('error', mensajeError(error, 'No se pudo completar la consulta con el backend.'));
    return { ok: false, respuesta: null, error };
  }
}
async function consultarPermisosBackend() {
  const r = await ejecutarOperacion('permisos', {
    operacion: OPERACIONES.permisos, modulo: 'almacen', vista: 'reportes', ruta: RUTA_AUTORIZACION,
  }, { silencioso: true });
  if (!r.ok) return false;
  estado.permisosContratoDisponible = true;
  const p = r.respuesta || {};
  estado.acceso.contextoAlmacen = banderaSoporte(p, ['contextoAlmacen', 'esAlmacen', 'moduloAlmacen']);
  estado.acceso.permisos.consultar = banderaSoporte(p, ['consultar', 'puedeConsultar', 'verReportes', 'reportes']) || banderaSoporte(valorDe(p, ['permisos'], {}), ['consultar', 'puedeConsultar', 'reportes']);
  estado.acceso.permisos.alertasInventario = banderaSoporte(p, ['alertasInventario', 'verAlertasInventario']) || banderaSoporte(valorDe(p, ['permisos'], {}), ['alertasInventario']);
  if (banderaSoporte(p, ['autorizado', 'accesoAutorizado']) === false) estado.acceso.autorizado = false;
  return true;
}
async function verificarAcceso() {
  const proceso = controlSesion.verificarSesionAntesDeAcceder({ rutaActual: window.location.pathname, rutaAutorizacion: RUTA_AUTORIZACION });
  const valido = await Promise.resolve(proceso).then((r) => esObjeto(r) ? banderaSoporte(r, ['valido', 'autorizado', 'ok']) !== false : r !== false).catch(() => false);
  if (!valido) { mostrarMensaje('error', 'La sesión no es válida o ha expirado.'); return false; }
  estado.sesion = await Promise.resolve(controlSesion.obtenerDatosSesionSegura?.()).catch(() => null);
  estado.acceso.rol = normalizar(controlSesion.obtenerRolUsuario?.() || valorDe(estado.sesion || {}, ['rol', 'nombreRol'], '')).toUpperCase();
  estado.acceso.departamento = normalizar(controlSesion.obtenerDepartamentoUsuario?.() || valorDe(estado.sesion || {}, ['departamento', 'area'], '')).toUpperCase();
  estado.acceso.esSuperAdmin = estado.acceso.rol === 'SUPERADMIN';
  estado.acceso.esAlmacen = estado.acceso.departamento === 'ALMACEN' || ['JEFE_ALMACEN', 'TRABAJADOR_ALMACEN'].includes(estado.acceso.rol);
  if (estado.acceso.departamento === 'FARMACIA' || estado.acceso.rol.includes('FARMACIA')) { mostrarMensaje('error', 'Este módulo pertenece a Almacén; su rol no tiene acceso.'); return false; }
  await consultarPermisosBackend();
  if (estado.acceso.esSuperAdmin && !estado.acceso.contextoAlmacen) { mostrarMensaje('error', 'SuperAdmin requiere contexto de Almacén confirmado por el backend.'); return false; }
  estado.acceso.autorizado = estado.acceso.esAlmacen || (estado.acceso.esSuperAdmin && estado.acceso.contextoAlmacen);
  if (!estado.acceso.autorizado) { mostrarMensaje('error', 'No tiene permisos visuales para consultar Reportes de Almacén.'); return false; }
  return true;
}
function puedeConsultar() { return estado.acceso.autorizado && estado.acceso.permisos.consultar !== false; }

/* -------------------------------------------------------------------------- */
/* CatÃ¡logos y listas buscables                                               */
/* -------------------------------------------------------------------------- */

async function cargarTiposReporte() {
  const r = await ejecutarOperacion('tiposReporte', { operacion: OPERACIONES.tiposReporte, modulo: 'almacen', vista: 'reportes' }, { silencioso: true });
  if (!r.ok) { avisarOperacion('tiposReporte'); estado.tiposDisponibles = null; return; }
  const tipos = listaDe(r.respuesta, ['tipos', 'reportes', 'catalogo']).filter((t) => esObjeto(t) || typeof t === 'string');
  estado.tiposDisponibles = new Map();
  for (const item of tipos) {
    const codigo = normalizar(typeof item === 'string' ? item : valorDe(item, ['codigo', 'codigoReporte', 'clave', 'id'], '')).toUpperCase();
    if (!codigo) continue;
    const disponible = typeof item === 'string' ? true : banderaSoporte(item, ['disponible', 'activo', 'habilitado', 'permitido']);
    const motivo = typeof item === 'string' ? '' : textoO(valorDe(item, ['motivo', 'razon', 'mensaje'], ''), '');
    estado.tiposDisponibles.set(codigo, { disponible: disponible !== false, motivo });
  }
  aplicarDisponibilidadTipos();
}

function aplicarDisponibilidadTipos() {
  const selector = porId(IDS.tipo);
  const tarjetas = Array.from(document.querySelectorAll('[data-app-reportes-tipo]'));
  for (const tarjeta of tarjetas) {
    const codigo = normalizar(tarjeta.dataset.appReportesTipo).toUpperCase();
    const info = estado.tiposDisponibles?.get(codigo);
    const disponible = !info || info.disponible;
    tarjeta.disabled = !disponible;
    tarjeta.setAttribute('aria-disabled', String(!disponible));
    if (info?.motivo && info.motivo !== 'â€”') tarjeta.title = info.motivo;
  }
  for (const option of selector?.querySelectorAll('option[value]') || []) {
    const codigo = normalizar(option.value).toUpperCase();
    if (!REPORTES[codigo]) continue;
    const info = estado.tiposDisponibles?.get(codigo);
    const disponible = !info || info.disponible;
    option.disabled = !disponible;
    if (info?.motivo && info.motivo !== 'â€”') option.title = info.motivo;
  }
  if (selector && !selector.value) {
    const primera = Array.from(selector.options).find((o) => o.value && !o.disabled);
    if (primera) selector.value = primera.value;
  }
  actualizarSeleccionTipo();
}

async function cargarCatalogos() {
  if (!puedeConsultar()) return;
  estado.cargando.catalogos = true;
  const [servicios, tiposMovimiento, procedencias] = await Promise.all([
    ejecutarOperacion('servicios', { operacion: OPERACIONES.servicios, modulo: 'almacen', soloDatosReales: true }),
    ejecutarOperacion('tiposMovimiento', { operacion: OPERACIONES.tiposMovimiento, modulo: 'almacen', soloDatosReales: true }),
    ejecutarOperacion('procedencias', { operacion: OPERACIONES.procedencias, modulo: 'almacen', soloDatosReales: true }),
  ]);
  if (servicios.ok) estado.catalogos.servicios = listaDe(servicios.respuesta, ['servicios']);
  if (tiposMovimiento.ok) estado.catalogos.tiposMovimiento = listaDe(tiposMovimiento.respuesta, ['tiposMovimiento', 'tipos']);
  if (procedencias.ok) estado.catalogos.procedencias = listaDe(procedencias.respuesta, ['procedencias']);
  llenarSelector(porId(IDS.servicio), estado.catalogos.servicios, ['nombre', 'nombreServicio', 'descripcion', 'label'], 'Todos los servicios registrados');
  llenarSelector(porId(IDS.tipoMovimiento), estado.catalogos.tiposMovimiento, ['nombre', 'nombreMovimiento', 'descripcion', 'label'], 'Todos los tipos registrados');
  llenarSelector(porId(IDS.procedencia), estado.catalogos.procedencias, ['nombre', 'nombreProcedencia', 'descripcion', 'label'], 'Todas las procedencias registradas');
  estado.cargando.catalogos = false;
  actualizarFiltrosPorReporte();
}

function llenarSelector(selector, items, clavesEtiqueta, textoVacio) {
  if (!selector) return;
  limpiarNodo(selector);
  const vacia = document.createElement('option'); vacia.value = ''; vacia.textContent = textoVacio; selector.appendChild(vacia);
  for (const item of items || []) {
    const valor = esObjeto(item) ? valorDe(item, ['id', 'idServicio', 'idTipoMovimiento', 'idProcedencia', 'codigo', 'nombre'], '') : item;
    const etiqueta = esObjeto(item) ? valorDe(item, clavesEtiqueta, valor) : item;
    if (valor === undefined || valor === null || normalizar(valor) === '') continue;
    const option = document.createElement('option'); option.value = String(valor); option.textContent = textoO(etiqueta, String(valor)); selector.appendChild(option);
  }
}

function idInsumo(item) { return esObjeto(item) ? valorDe(item, ['idInsumo', 'idProducto', 'id_producto', 'id'], null) : item; }
function etiquetaInsumo(item) { return esObjeto(item) ? valorDe(item, ['nombreInsumo', 'nombreProducto', 'nombre', 'descripcion'], '') : item; }
function codigoInsumo(item) { return esObjeto(item) ? valorDe(item, ['codigoInsumo', 'codigoProducto', 'codigo'], '') : ''; }
function idLote(item) { return esObjeto(item) ? valorDe(item, ['idLote', 'id_lote', 'id'], null) : item; }
function etiquetaLote(item) { return esObjeto(item) ? valorDe(item, ['numeroLote', 'numero_lote', 'lote', 'numero', 'codigoLote'], '') : item; }

function inicializarListas() {
  if (estado.listasInicializadas) return;
  const contenedorInsumo = porId(IDS.insumo);
  const contenedorLote = porId(IDS.lote);
  if (contenedorInsumo && typeof listasBuscables.crearListaInsumos === 'function') {
    estado.listas.insumo = listasBuscables.crearListaInsumos({
      elemento: contenedorInsumo, tipo: 'insumos-reportes-almacen', placeholder: 'Buscar insumo registradoâ€¦', mostrarBotonAgregar: false,
      getId: idInsumo, getLabel: etiquetaInsumo, getCodigo: codigoInsumo,
      getDetalle: (item) => [valorDe(item, ['unidadMedida', 'unidad', 'presentacion'], ''), valorDe(item, ['descripcion'], '')].filter(Boolean).join(' Â· '),
      buscarProvider: async ({ query }) => {
        if (!puedeConsultar()) return [];
        const termino = normalizar(query);
        const r = await ejecutarOperacion('insumos', {
          operacion: OPERACIONES.insumos, modulo: 'almacen', busqueda: termino, buscarPor: ['nombre', 'descripcion', 'codigo'],
          soloInsumosExistentes: false, incluirInactivos: true, incluirHistoricos: true, pagina: 1, tamano: 50,
        }, { silencioso: true });
        return r.ok ? listaDe(r.respuesta, ['insumos']) : (avisarOperacion('insumos'), []);
      },
      onSeleccion: (item) => { estado.seleccion.insumo = item; estado.seleccion.lote = null; estado.listas.lote?.setDisabled?.(false); estado.listas.lote?.limpiar?.(); },
    });
  }
  if (contenedorLote && typeof listasBuscables.crearListaLotes === 'function') {
    estado.listas.lote = listasBuscables.crearListaLotes({
      elemento: contenedorLote, tipo: 'lotes-reportes-almacen', placeholder: 'Buscar lote registradoâ€¦', mostrarBotonAgregar: false, disabled: true,
      getId: idLote, getLabel: etiquetaLote, getCodigo: (item) => valorDe(item, ['codigoBarras', 'codigoLote', 'codigo'], ''),
      getDetalle: (item) => [valorDe(item, ['fechaVencimiento', 'vencimiento'], '') ? `Vence: ${formatearFecha(valorDe(item, ['fechaVencimiento', 'vencimiento'], ''))}` : '', valorDe(item, ['existenciaActual', 'existencia', 'cantidad'], '') !== '' ? `Existencia: ${formatearCantidad(valorDe(item, ['existenciaActual', 'existencia', 'cantidad'], ''))}` : ''].filter(Boolean).join(' Â· '),
      buscarProvider: async ({ query }) => {
        if (!puedeConsultar()) return [];
        const id = idInsumo(estado.seleccion.insumo);
        const r = await ejecutarOperacion('lotes', {
          operacion: OPERACIONES.lotes, modulo: 'almacen', idInsumo: id || undefined, busqueda: normalizar(query),
          incluirInactivos: true, incluirHistoricos: true, soloLotesConExistencia: false, aplicarFEFO: false, seleccionAutomaticaLotes: false, pagina: 1, tamano: 50,
        }, { silencioso: true });
        return r.ok ? listaDe(r.respuesta, ['lotes']) : (avisarOperacion('lotes'), []);
      },
      onSeleccion: (item) => { estado.seleccion.lote = item; },
    });
    estado.listas.lote.setDisabled?.(true);
  }
  estado.listasInicializadas = true;
}

/* -------------------------------------------------------------------------- */
/* SelecciÃ³n, filtros y validaciÃ³n                                            */
/* -------------------------------------------------------------------------- */

function reporteSeleccionado() { const codigo = normalizar(porId(IDS.tipo)?.value).toUpperCase(); return REPORTES[codigo] ? codigo : null; }
function activarTarjetas(codigo) {
  document.querySelectorAll('[data-app-reportes-tipo]').forEach((tarjeta) => tarjeta.setAttribute('aria-pressed', String(normalizar(tarjeta.dataset.appReportesTipo).toUpperCase() === codigo)));
}
function actualizarSeleccionTipo() {
  const codigo = reporteSeleccionado();
  activarTarjetas(codigo || '');
  const error = porId(IDS.errorTipo); if (error) error.textContent = '';
  actualizarFiltrosPorReporte();
  actualizarBotonesAccion();
}
function deshabilitarGrupo(id, deshabilitado) {
  const grupo = porId(id); if (!grupo) return;
  grupo.classList.toggle('is-deshabilitado', deshabilitado);
  if (deshabilitado) grupo.setAttribute('aria-disabled', 'true'); else grupo.removeAttribute('aria-disabled');
  grupo.querySelectorAll('input, select, button').forEach((control) => { control.disabled = deshabilitado; });
}
function actualizarFiltrosPorReporte() {
  const codigo = reporteSeleccionado(); const def = codigo ? REPORTES[codigo] : null;
  const f = def?.filtros || { fechas: false, insumo: false, lote: false, servicio: false, tipoMovimiento: false, procedencia: false };
  deshabilitarGrupo('grupo-fecha-inicio-reportes', !f.fechas);
  deshabilitarGrupo('grupo-fecha-fin-reportes', !f.fechas);
  deshabilitarGrupo(IDS.grupoInsumo, !f.insumo);
  deshabilitarGrupo(IDS.grupoLote, !f.lote || !idInsumo(estado.seleccion.insumo));
  deshabilitarGrupo(IDS.grupoServicio, !f.servicio);
  deshabilitarGrupo(IDS.grupoTipoMovimiento, !f.tipoMovimiento);
  deshabilitarGrupo(IDS.grupoProcedencia, !f.procedencia);
  if (estado.listas.insumo?.setDisabled) estado.listas.insumo.setDisabled(!f.insumo);
  if (estado.listas.lote?.setDisabled) estado.listas.lote.setDisabled(!f.lote || !idInsumo(estado.seleccion.insumo));
}
function validarCriterios() {
  const codigo = reporteSeleccionado();
  if (!codigo) { const e = porId(IDS.errorTipo); if (e) e.textContent = 'Seleccione un tipo de reporte.'; return null; }
  const def = REPORTES[codigo];
  const info = estado.tiposDisponibles?.get(codigo);
  if (info && !info.disponible) { mostrarMensaje('advertencia', info.motivo || 'El backend no habilitÃ³ este reporte.'); return null; }
  if (def.requiereBackend && (!estado.tiposDisponibles || !estado.tiposDisponibles.has(codigo))) {
    mostrarMensaje('advertencia', def.requiereBackend); return null;
  }
  const inicio = normalizar(porId(IDS.fechaInicial)?.value);
  const fin = normalizar(porId(IDS.fechaFinal)?.value);
  if (inicio && fin && inicio > fin) { mostrarMensaje('error', 'La fecha inicial no puede ser posterior a la fecha final.'); return null; }
  return { tipoReporte: codigo, operacion: def.operacion, fechaInicial: inicio || undefined, fechaFinal: fin || undefined,
    idInsumo: idInsumo(estado.seleccion.insumo) || undefined, idLote: idLote(estado.seleccion.lote) || undefined,
    idServicio: normalizar(porId(IDS.servicio)?.value) || undefined,
    idTipoMovimiento: normalizar(porId(IDS.tipoMovimiento)?.value) || undefined,
    idProcedencia: normalizar(porId(IDS.procedencia)?.value) || undefined,
    soloDatosReales: true, noDuplicarMovimientos: true, noRecalcularSaldo: true,
    noContabilizarDespachosComoSalida: true, noGenerarMovimientos: true,
    excluirTransferenciasInternasComoEntradaExterna: true, respetarExistenciasPorLote: true,
    aplicarFEFO: false, seleccionAutomaticaLotes: false,
    incluirFechaEfectivaSeparada: true, incluirFechaRegistroSeparada: true,
    pagina: estado.pagina, tamano: TAMANO_PAGINA };
}


/* -------------------------------------------------------------------------- */
/* Consulta, render y estados                                                 */
/* -------------------------------------------------------------------------- */

function ocultarTablas() { document.querySelectorAll('[data-app-reportes-tabla]').forEach((seccion) => { seccion.hidden = true; }); }
function establecerEstado(tipo, texto) {
  const area = porId(IDS.areaResultados); if (area) { area.dataset.appEstado = tipo; area.setAttribute('aria-busy', String(tipo === 'cargando')); }
  if (porId(IDS.estadoResultados)) porId(IDS.estadoResultados).textContent = texto;
}
function limpiarMetadatos() {
  establecerTexto(IDS.reporteTitulo, 'Sin reporte consultado');
  establecerTexto(IDS.reporteTipo, 'â€”'); establecerTexto(IDS.reportePeriodo, 'â€”');
  establecerTexto(IDS.reporteFiltros, 'â€”'); establecerTexto(IDS.reporteFechaGeneracion, 'â€”');
}
function limpiarResumen() {
  [IDS.resumenExistenciaInicial, IDS.resumenEntradas, IDS.resumenSalidas, IDS.resumenExistenciaFinal, IDS.resumenMovimientos].forEach((id) => establecerTexto(id, 'â€”'));
}
function aplicarResumen(resumen) {
  limpiarResumen();
  const r = objetoDe(resumen) || {};
  const cantidad = (claves) => { const v = valorDe(r, claves, undefined); return v === undefined ? 'â€”' : formatearCantidad(v); };
  establecerTexto(IDS.resumenExistenciaInicial, cantidad(['existenciaInicial', 'saldoInicial', 'inventarioInicial']));
  establecerTexto(IDS.resumenEntradas, cantidad(['totalEntradas', 'entradas', 'totalIngresos']));
  establecerTexto(IDS.resumenSalidas, cantidad(['totalSalidas', 'salidas', 'totalEgresos']));
  establecerTexto(IDS.resumenExistenciaFinal, cantidad(['existenciaFinal', 'saldoFinal', 'inventarioFinal']));
  establecerTexto(IDS.resumenMovimientos, cantidad(['totalMovimientos', 'movimientos', 'cantidadMovimientos']));
}
function aplicarMetadatos(def, contexto, respuesta) {
  const r = objetoDe(respuesta) || {};
  establecerTexto(IDS.reporteTitulo, valorDe(r, ['titulo', 'nombreReporte'], def.etiqueta));
  establecerTexto(IDS.reporteTipo, def.etiqueta);
  establecerTexto(IDS.reportePeriodo, valorDe(r, ['periodoConsultado', 'periodo', 'rangoFechas'], formatearPeriodo(contexto)));
  const filtrosBackend = valorDe(r, ['filtrosAplicados', 'filtros'], null);
  establecerTexto(IDS.reporteFiltros, esObjeto(filtrosBackend) ? Object.entries(filtrosBackend).map(([k, v]) => `${k}: ${v}`).join(' Â· ') : formatearFiltros(contexto));
  establecerTexto(IDS.reporteFechaGeneracion, valorDe(r, ['fechaGeneracion', 'fechaGenerado', 'generadoEn'], ''), 'â€”');
}
function formatearPeriodo(c) {
  const a = c.fechaInicial ? formatearFecha(c.fechaInicial) : 'inicio';
  const b = c.fechaFinal ? formatearFecha(c.fechaFinal) : 'fin';
  return `${a} â€” ${b}`;
}
function formatearFiltros(c) {
  const p = [];
  if (c.idInsumo) p.push(`Insumo: ${etiquetaInsumo(estado.seleccion.insumo) || c.idInsumo}`);
  if (c.idLote) p.push(`Lote: ${etiquetaLote(estado.seleccion.lote) || c.idLote}`);
  if (c.idServicio) p.push(`Servicio: ${c.idServicio}`);
  if (c.idTipoMovimiento) p.push(`Tipo movimiento: ${c.idTipoMovimiento}`);
  if (c.idProcedencia) p.push(`Procedencia: ${c.idProcedencia}`);
  return p.length ? p.join(' Â· ') : 'Sin filtros adicionales';
}
function renderFilas(cuerpo, filas, columnas, renderFila, vacioTitulo, vacioTexto) {
  if (!cuerpo) return;
  limpiarNodo(cuerpo);
  if (!Array.isArray(filas) || filas.length === 0) { cuerpo.appendChild(crearFilaVacia(columnas, vacioTitulo, vacioTexto)); return; }
  for (const fila of filas) cuerpo.appendChild(renderFila(fila || {}));
}
function campo(fila, claves, cantidad = false) {
  const v = valorDe(fila, claves, undefined);
  if (v === undefined || v === null || normalizar(v) === '') return 'â€”';
  return cantidad ? formatearCantidad(v) : (/fecha/i.test(claves[0] || '') ? formatearFecha(v) : textoO(v));
}
function celdaNum(fila, claves, tipo) { return crearCelda(campo(fila, claves, true), `app-tabla__celda--numero app-almacen-reportes-cantidad--${tipo}`); }
function celdaFecha(fila, claves) { return crearCelda(campo(fila, claves, false), 'app-tabla__celda--fecha'); }
function celdaLote(fila, claves) { return crearCelda(campo(fila, claves), 'app-tabla__celda--lote'); }
function filaGenerica(fila, columnas) {
  const tr = document.createElement('tr'); tr.className = 'app-tabla__fila';
  const valores = Array.isArray(fila) ? fila : Object.values(fila);
  for (let i = 0; i < columnas; i += 1) tr.appendChild(crearCelda(valores[i]));
  return tr;
}
function renderSegunReporte(codigo, filas, columnas) {
  const cuerpo = porId(REPORTES[codigo].cuerpo);
  const vacio = 'No hay registros reales para los filtros seleccionados.';
  const detalle = 'Ajuste el perÃ­odo, el insumo, el lote, el servicio o la procedencia y vuelva a consultar.';
  const render = (fn) => renderFilas(cuerpo, filas, columnas, fn, vacio, detalle);
  switch (codigo) {
    case 'INVENTARIO_GENERAL':
    case 'EXISTENCIAS_POR_INSUMO':
      render((f) => { const tr = document.createElement('tr'); tr.className = 'app-tabla__fila';
        tr.append(crearCelda(campo(f, ['insumo', 'nombreInsumo', 'nombreProducto', 'producto'])), crearCelda(campo(f, ['codigo', 'codigoInsumo', 'codigoProducto'])), crearCelda(campo(f, ['categoria', 'categoriaProducto'])), crearCelda(campo(f, ['unidad', 'unidadMedida'])), crearCelda(campo(f, ['numeroLotes', 'lotes', 'cantidadLotes'], true), 'app-tabla__celda--numero'), celdaNum(f, ['existencia', 'existenciaActual', 'cantidadExistencia'], 'existencia'), crearCelda(campo(f, ['estado'])), crearCelda(campo(f, ['observaciones']))); return tr; });
      break;
    case 'EXISTENCIAS_POR_LOTE':
      render((f) => { const tr = document.createElement('tr'); tr.className = 'app-tabla__fila';
        tr.append(crearCelda(campo(f, ['insumo', 'nombreInsumo', 'nombreProducto'])), celdaLote(f, ['lote', 'numeroLote', 'codigoLote']), crearCelda(campo(f, ['codigoBarras'])), celdaFecha(f, ['fechaVencimiento', 'vencimiento']), crearCelda(campo(f, ['ubicacion'])), celdaNum(f, ['existencia', 'existenciaActual', 'cantidadRemanente', 'cantidad'], 'existencia'), crearCelda(campo(f, ['estado', 'estadoLote'])), crearCelda(campo(f, ['observaciones']))); return tr; });
      break;
    case 'ENTRADAS_F15':
      render((f) => { const tr = document.createElement('tr'); tr.className = 'app-tabla__fila';
        tr.append(celdaFecha(f, ['fechaEfectiva', 'fecha']), crearCelda(campo(f, ['documento', 'numeroDocumento', 'numeroF15'])), crearCelda(campo(f, ['procedencia'])), crearCelda(campo(f, ['insumo', 'nombreInsumo'])), celdaLote(f, ['lote', 'numeroLote']), celdaNum(f, ['cantidadEntrada', 'entrada', 'cantidad'], 'entrada'), crearCelda(campo(f, ['unidad', 'unidadMedida'])), crearCelda(campo(f, ['responsable', 'usuario', 'nombreUsuario'])), crearCelda(campo(f, ['observaciones']))); return tr; });
      break;
    case 'SALIDAS_F15_6C':
    case 'SALIDAS_PACIENTES':
      render((f) => { const tr = document.createElement('tr'); tr.className = 'app-tabla__fila';
        tr.append(celdaFecha(f, ['fechaEfectiva', 'fecha']), crearCelda(campo(f, ['documento', 'numeroDocumento', 'referencia'])), crearCelda(campo(f, ['destino', 'servicioDestino', 'servicio'])), crearCelda(campo(f, ['insumo', 'nombreInsumo'])), celdaLote(f, ['lote', 'numeroLote']), celdaNum(f, ['cantidadSalida', 'salida', 'cantidad'], 'salida'), crearCelda(campo(f, ['unidad', 'unidadMedida'])), crearCelda(campo(f, ['responsable', 'usuario', 'nombreUsuario'])), crearCelda(campo(f, ['observaciones']))); return tr; });
      break;
    case 'MOVIMIENTOS_KARDEX':
      render((f) => { const tr = document.createElement('tr'); tr.className = 'app-tabla__fila';
        tr.append(celdaFecha(f, ['fechaEfectiva', 'fecha']), crearCelda(formatearFechaHora(valorDe(f, ['fechaRegistro', 'fechaHoraRegistro'], '')), 'app-tabla__celda--fecha'), crearCelda(campo(f, ['documento', 'numeroDocumento', 'referencia'])), crearCelda(campo(f, ['tipoMovimiento', 'tipo'])), crearCelda(campo(f, ['insumo', 'nombreInsumo'])), celdaLote(f, ['lote', 'numeroLote']), celdaNum(f, ['entrada', 'cantidadEntrada'], 'entrada'), celdaNum(f, ['salida', 'cantidadSalida'], 'salida'), celdaNum(f, ['saldoResultante', 'saldo', 'existenciaFinal'], 'existencia'), crearCelda(campo(f, ['responsable', 'usuario', 'nombreUsuario'])), crearCelda(campo(f, ['observaciones']))); return tr; });
      break;
    case 'DISTRIBUCION_SERVICIOS':
      render((f) => { const tr = document.createElement('tr'); tr.className = 'app-tabla__fila';
        tr.append(celdaFecha(f, ['fechaEfectiva', 'fecha']), crearCelda(campo(f, ['servicioDestino', 'servicio'])), crearCelda(campo(f, ['documento', 'numeroDocumento', 'requisicion'])), crearCelda(campo(f, ['insumo', 'nombreInsumo'])), crearCelda(campo(f, ['codigo', 'codigoProducto'])), celdaLote(f, ['lote', 'numeroLote']), celdaNum(f, ['cantidadDistribuida', 'cantidadSalida', 'cantidad'], 'salida'), crearCelda(campo(f, ['unidad', 'unidadMedida'])), crearCelda(campo(f, ['responsable', 'usuario', 'nombreUsuario']))); return tr; });
      break;
    case 'PEDIDOS_DESPACHOS':
      render((f) => { const tr = document.createElement('tr'); tr.className = 'app-tabla__fila';
        tr.append(celdaFecha(f, ['fecha', 'fechaEfectiva']), crearCelda(campo(f, ['pedido', 'numeroPedido', 'requisicion'])), crearCelda(campo(f, ['despacho', 'numeroDespacho'])), crearCelda(campo(f, ['movimientoRelacionado', 'movimiento', 'documentoMovimiento'])), crearCelda(campo(f, ['servicioDestino', 'servicio'])), crearCelda(campo(f, ['insumo', 'nombreInsumo'])), celdaLote(f, ['lote', 'numeroLote']), crearCelda(campo(f, ['cantidad', 'cantidadDespachada'], true), 'app-tabla__celda--numero'), crearCelda(campo(f, ['estado', 'observaciones']))); return tr; });
      break;
    case 'RESUMEN_PERIODO':
      render((f) => { const tr = document.createElement('tr'); tr.className = 'app-tabla__fila';
        tr.append(crearCelda(campo(f, ['insumo', 'nombreInsumo'])), crearCelda(campo(f, ['unidad', 'unidadMedida'])), celdaNum(f, ['existenciaInicial'], 'existencia'), celdaNum(f, ['entradas', 'totalEntradas'], 'entrada'), celdaNum(f, ['salidas', 'totalSalidas'], 'salida'), celdaNum(f, ['existenciaFinal'], 'existencia'), crearCelda(campo(f, ['movimientos', 'totalMovimientos'], true), 'app-tabla__celda--numero')); return tr; });
      break;
    default:
      render((f) => filaGenerica(f, columnas));
  }
}
function renderPaginacion(paginacion) {
  const nodo = porId(IDS.paginacion); if (!nodo) return; limpiarNodo(nodo);
  const p = objetoDe(paginacion) || {};
  const pagina = enteroPositivo(valorDe(p, ['pagina', 'paginaActual'], estado.pagina), estado.pagina);
  const totalPaginas = enteroPositivo(valorDe(p, ['totalPaginas', 'paginas'], estado.totalPaginas), estado.totalPaginas);
  estado.pagina = pagina; estado.totalPaginas = totalPaginas;
  if (totalPaginas <= 1) return;
  const anterior = document.createElement('button'); anterior.type = 'button'; anterior.className = 'app-btn app-btn--secundario'; anterior.textContent = 'Anterior'; anterior.disabled = pagina <= 1;
  anterior.addEventListener('click', () => { estado.pagina = Math.max(1, pagina - 1); consultarReporte(); });
  const siguiente = document.createElement('button'); siguiente.type = 'button'; siguiente.className = 'app-btn app-btn--secundario'; siguiente.textContent = 'Siguiente'; siguiente.disabled = pagina >= totalPaginas;
  siguiente.addEventListener('click', () => { estado.pagina = Math.min(totalPaginas, pagina + 1); consultarReporte(); });
  const etiqueta = document.createElement('span'); etiqueta.textContent = `PÃ¡gina ${pagina} de ${totalPaginas}`;
  nodo.append(anterior, etiqueta, siguiente);
}
async function consultarReporte(opciones = {}) {
  if (!puedeConsultar()) { mostrarMensaje('error', 'No tiene permisos para consultar reportes de AlmacÃ©n.'); return; }
  const contexto = validarCriterios(); if (!contexto) return;
  const codigo = contexto.tipoReporte; const def = REPORTES[codigo];
  const id = ++estado.solicitudActual;
  estado.cargando.reporte = true; estado.reporteActual = contexto;
  establecerEstado('cargando', 'Consultando reporte con datos reales del backendâ€¦');
  actualizarBotonesAccion(); ocultarTablas(); limpiarResumen();
  const seccion = porId(def.seccion); if (seccion) seccion.hidden = false;
  const r = await ejecutarOperacion('generar', contexto);
  if (id !== estado.solicitudActual) return;
  estado.cargando.reporte = false;
  if (!r.ok) { establecerEstado('error', mensajeError(r.error, 'No se pudo consultar el reporte.')); actualizarBotonesAccion(); return; }
  const respuesta = r.respuesta || {};
  const filas = listaDe(respuesta, ['reporte', 'datos', 'resultados', 'filas']);
  const rObj = objetoDe(respuesta);
  aplicarMetadatos(def, contexto, respuesta);
  aplicarResumen(valorDe(rObj, ['resumen', 'totales'], valorDe(respuesta, ['resumen', 'totales'], null)));
  renderSegunReporte(codigo, filas, def.columnas);
  renderPaginacion(valorDe(rObj, ['paginacion'], valorDe(respuesta, ['paginacion'], null)));
  establecerEstado(filas.length ? 'ok' : 'vacio', filas.length ? `Se consultaron ${filas.length} registro(s) reales.` : 'No se encontraron registros para los criterios seleccionados.');
  await evaluarSoporte(); actualizarBotonesAccion();
}


/* -------------------------------------------------------------------------- */
/* ImpresiÃ³n/exportaciÃ³n solo si backend confirma soporte                     */
/* -------------------------------------------------------------------------- */

async function evaluarSoporte() {
  const r = await ejecutarOperacion('soporte', { operacion: OPERACIONES.soporte, modulo: 'almacen', tipoReporte: estado.reporteActual?.tipoReporte }, { silencioso: true });
  let impresion = false; let exportacion = false;
  if (r.ok) {
    const s = r.respuesta || {};
    impresion = banderaSoporte(s, ['impresion', 'puedeImprimir', 'print']);
    exportacion = banderaSoporte(s, ['exportacion', 'puedeExportar', 'export']);
    const acciones = valorDe(s, ['acciones', 'operaciones'], {});
    impresion = impresion || banderaSoporte(acciones, ['impresion', 'imprimir']);
    exportacion = exportacion || banderaSoporte(acciones, ['exportacion', 'exportar']);
  }
  impresion = impresion || (CONTRATO_CONEXION.imprimir || []).some((n) => Boolean(resolverMetodo(n)));
  exportacion = exportacion || (CONTRATO_CONEXION.exportar || []).some((n) => Boolean(resolverMetodo(n)));
  estado.soporte = { impresion, exportacion, evaluado: true };
}
function actualizarBotonesAccion() {
  const listo = Boolean(estado.reporteActual) && !estado.cargando.reporte && estado.acceso.permisos.consultar !== false;
  if (porId(IDS.btnConsultar)) porId(IDS.btnConsultar).disabled = !puedeConsultar() || estado.cargando.reporte;
  if (porId(IDS.btnImprimir)) porId(IDS.btnImprimir).hidden = !(listo && estado.soporte.impresion);
  if (porId(IDS.btnExportar)) porId(IDS.btnExportar).hidden = !(listo && estado.soporte.exportacion);
}
async function ejecutarAccionBackend(clave, etiqueta) {
  if (!estado.reporteActual) return;
  const contexto = { ...estado.reporteActual, formato: clave === 'exportar' ? 'backend' : undefined };
  const r = await ejecutarOperacion(clave, contexto);
  if (!r.ok) { mostrarMensaje('error', mensajeError(r.error, `No se pudo completar la ${etiqueta}.`)); return; }
  const resultado = r.respuesta;
  const url = typeof resultado === 'string' ? resultado : valorDe(resultado || {}, ['url', 'urlDocumento', 'enlace'], '');
  if (url) { window.open(url, '_blank', 'noopener,noreferrer'); return; }
  mostrarMensaje('info', `El backend procesÃ³ la ${etiqueta} con los mismos filtros y resultados autorizados. No se generÃ³ ningÃºn archivo local sin documento confirmado por el servidor.`);
}

/* -------------------------------------------------------------------------- */
/* Eventos e inicializaciÃ³n                                                   */
/* -------------------------------------------------------------------------- */

function vincularEventos() {
  porId(IDS.form)?.addEventListener('submit', (evento) => { evento.preventDefault(); estado.pagina = 1; consultarReporte(); });
  porId(IDS.form)?.addEventListener('reset', () => {
    window.setTimeout(() => {
      estado.seleccion = { insumo: null, lote: null }; estado.lotes = [];
      estado.listas.insumo?.limpiar?.(); estado.listas.lote?.limpiar?.(); estado.listas.lote?.setDisabled?.(true);
      estado.pagina = 1; estado.reporteActual = null; limpiarMetadatos(); limpiarResumen(); ocultarTablas();
      porId(IDS.areaResultados).dataset.appEstado = 'vacio'; porId(IDS.areaResultados).setAttribute('aria-busy', 'false');
      if (porId(IDS.estadoResultados)) porId(IDS.estadoResultados).textContent = 'Seleccione un tipo de reporte, ajuste los filtros y consulte el reporte.';
      limpiarNodo(porId(IDS.paginacion)); actualizarSeleccionTipo(); actualizarBotonesAccion();
    }, 0);
  });
  porId(IDS.tipo)?.addEventListener('change', actualizarSeleccionTipo);
  document.querySelectorAll('[data-app-reportes-tipo]').forEach((tarjeta) => {
    tarjeta.addEventListener('click', () => {
      if (tarjeta.disabled) return;
      const codigo = normalizar(tarjeta.dataset.appReportesTipo).toUpperCase();
      if (!REPORTES[codigo] || !porId(IDS.tipo)) return;
      porId(IDS.tipo).value = codigo; actualizarSeleccionTipo();
    });
  });
  porId(IDS.btnImprimir)?.addEventListener('click', () => ejecutarAccionBackend('imprimir', 'impresiÃ³n'));
  porId(IDS.btnExportar)?.addEventListener('click', () => ejecutarAccionBackend('exportar', 'exportaciÃ³n'));
}
async function inicializar() {
  vincularEventos(); ocultarTablas(); limpiarMetadatos(); limpiarResumen(); actualizarBotonesAccion();
  await cargarConexion();
  if (!await verificarAcceso()) { actualizarBotonesAccion(); return; }
  await cargarTiposReporte();
  inicializarListas();
  await cargarCatalogos();
  actualizarSeleccionTipo();
  await evaluarSoporte();
  actualizarBotonesAccion();
}
if (typeof base.alCargarDOM === 'function') base.alCargarDOM(() => { inicializar(); });
else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { inicializar(); });
else inicializar();

window.appReportesAlmacen = Object.freeze({
  consultar: (opciones = {}) => { if (opciones.pagina) estado.pagina = enteroPositivo(opciones.pagina, 1); return consultarReporte(); },
  limpiar: () => porId(IDS.form)?.reset(),
  recargarCatalogos: () => cargarCatalogos(),
  obtenerEstado: () => ({ autorizado: estado.acceso.autorizado, rol: estado.acceso.rol, departamento: estado.acceso.departamento, permisos: { ...estado.acceso.permisos }, tipoReporte: reporteSeleccionado(), consultando: estado.cargando.reporte, soporte: { ...estado.soporte } }),
});

