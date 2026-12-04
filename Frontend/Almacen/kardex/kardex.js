/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Almacen/kardex/kardex.js
 * ----------------------------------------------------------------------------
 * Lógica funcional del módulo Kardex de Almacén.
 *
 * RESPONSABILIDADES
 * - Verificar sesión, departamento Almacén, rol y permisos antes de habilitar
 *   la consulta. SuperAdmin solo opera con contexto de Almacén confirmado por
 *   el backend. Farmacia queda rechazada. La autorización definitiva siempre
 *   la aplica Java/Spring Boot.
 * - Consultar insumos, lotes, tipos de movimiento, movimientos, resumen y
 *   soporte de impresión/exportación exclusivamente mediante la conexión
 *   centralizada de Almacén. No hay MySQL directo, HTTP duplicado, rutas
 *   inventadas, datos ficticios ni respuestas simuladas.
 * - El insumo y el lote se seleccionan manualmente. No se aplica FEFO, no se
 *   ordenan lotes para sugerir uno y no se selecciona ningún lote de forma
 *   automática. La consulta corresponde a un único lote del insumo elegido y
 *   no mezcla movimientos de otros lotes.
 * - La fecha efectiva y la fecha/hora real de registro son campos distintos.
 *   La fecha de registro la genera el servidor; la interfaz nunca la inventa ni
 *   la sustituye.
 * - El saldo resultante, la existencia inicial, los totales y la existencia
 *   final se muestran solo cuando el backend los entrega. No se calculan ni se
 *   estiman en el navegador.
 * - Las correcciones se muestran como movimientos del backend. Si el backend
 *   informa el movimiento original, la interfaz muestra el vínculo; no se
 *   modifica ni se elimina ningún movimiento desde esta pantalla.
 * - Las transferencias se muestran únicamente cuando el backend las entrega
 *   como movimientos reconocidos.
 * - La impresión y la exportación permanecen ocultas hasta que la conexión
 *   exponga una operación aprobada. No se genera ningún archivo local ni se
 *   imprime el DOM como sustituto del reporte oficial.
 *
 * CONTRATO DE INTEGRACIÓN (única fuente)
 *   ../../../conexiones/frontend/almacen.conexion.js
 *
 * La conexión puede exportar por `default`, `almacenConexion`,
 * `conexionAlmacen` o el propio módulo. Cada operación se resuelve por nombre
 * entre los candidatos declarados en CONTRATO_CONEXION.
 *
 * OPERACIONES REQUERIDAS SI NO EXISTEN EN LA CONEXIÓN
 *   - permisos (consultarPermisosKardex o alias):
 *     devuelve autorización y contexto de Almacén. Debe confirmar al menos
 *     { autorizado, consultar, contextoAlmacen } para SuperAdmin. Sin esta
 *     operación, Almacén conserva acceso visual y SuperAdmin sin contexto es
 *     rechazado; la validación real sigue siendo del backend.
 *   - insumos (buscarInsumosKardex o alias):
 *     recibe { busqueda, buscarPor, incluirInactivos, incluirHistoricos,
 *     soloInsumosExistentes:false, pagina, tamano } y devuelve una lista de
 *     insumos. Debe incluir insumos con historial aunque su existencia actual
 *     sea cero; no debe filtrar por stock. La búsqueda es del backend.
 *   - lotes (consultarLotesInsumoKardex o alias):
 *     recibe { idInsumo, incluirInactivos, incluirHistoricos,
 *     soloLotesConExistencia:false, aplicarFEFO:false,
 *     seleccionAutomaticaLotes:false } y devuelve los lotes del insumo, con
 *     existencia actual, vencimiento, código de barras y ubicación cuando
 *     existan. No se filtra por existencia ni se ordena para sugerir FEFO.
 *   - tiposMovimiento (consultarTiposMovimientoKardex o alias):
 *     devuelve el catálogo real de tipos de movimiento del Kardex.
 *   - movimientos (consultarKardex o alias):
 *     recibe { idInsumo, idLote, fechaInicial, fechaFinal, tipoMovimiento,
 *     documento, pagina, tamano, orden, noModificarHistoricos,
 *     noDuplicarMovimientos, noRecalcularSaldo, incluirFechaEfectivaSeparada,
 *     incluirFechaRegistroSeparada, incluirReferenciasDocumentales,
 *     incluirResponsable, incluirMovimientoOriginal, excluirOtrosLotes }.
 *     Debe devolver los movimientos cronológicos del lote y, cuando los
 *     conozca, `paginacion` (total, pagina, tamano, totalPaginas), el
 *     `resumen` del período y los campos explícitos de entrada, salida y saldo
 *     resultante. El backend conserva el orden cronológico y el saldo oficial.
 *   - resumen (consultarResumenKardex o alias), opcional:
 *     si los totales no vienen con los movimientos, esta operación puede
 *     devolver existenciaInicial, totalEntradas, totalSalidas,
 *     existenciaFinal y totalMovimientos. Si no existe, los indicadores
 *     permanecen sin datos; nunca se reconstruyen en el navegador.
 *   - soporte (consultarSoporteKardex o alias), opcional:
 *     devuelve { impresion, exportacion } o banderas equivalentes. Si no
 *     existe, se comprueba la presencia de los métodos directos de impresión
 *     y exportación. Sin confirmación, los botones permanecen ocultos.
 *   - imprimir/exportar (imprimirKardex, exportarKardex o alias), opcional:
 *     recibe el mismo contexto de consulta y devuelve un documento, una URL o
 *     la confirmación del servidor. La interfaz no genera reportes locales.
 *
 * Si una operación no está disponible se informa con un mensaje claro y no se
 * sustituye con datos, rutas ni cálculos alternativos.
 * ============================================================================
 */

import * as base from '../../Compartidos/JS/base.js';
import * as validaciones from '../../Compartidos/JS/validaciones.js';
import * as listasBuscables from '../../Compartidos/JS/listas-buscables.js';
import * as controlSesion from '../../Compartidos/JS/control-sesion.js';

const MODULO_CONEXION = '../../../conexiones/frontend/almacen.conexion.js';
const RUTA_AUTORIZACION = '/Frontend/Almacen/index.html';
const RUTA_MODULO = '/Frontend/Almacen/kardex/kardex.js';
const TAMANO_PAGINA = 25;
const COLUMNAS_TABLA = 11;
const RETARDO_FILTROS_MS = 350;

const OPERACIONES = Object.freeze({
  permisos: 'CONSULTAR_PERMISOS_KARDEX',
  insumos: 'BUSCAR_INSUMOS_KARDEX',
  lotes: 'CONSULTAR_LOTES_INSUMO_KARDEX',
  tiposMovimiento: 'CONSULTAR_TIPOS_MOVIMIENTO_KARDEX',
  movimientos: 'CONSULTAR_KARDEX',
  resumen: 'CONSULTAR_RESUMEN_KARDEX',
  soporte: 'CONSULTAR_SOPORTE_KARDEX',
  imprimir: 'IMPRIMIR_KARDEX',
  exportar: 'EXPORTAR_KARDEX',
});

const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosKardex',
    'consultarPermisosKardexAlmacen',
    'obtenerPermisosKardex',
    'consultarPermisosAlmacen',
    'obtenerPermisosAlmacen',
  ],
  insumos: [
    'buscarInsumosKardex',
    'consultarInsumosKardex',
    'buscarInsumosAlmacen',
    'consultarInsumosAlmacen',
    'listarInsumos',
  ],
  lotes: [
    'consultarLotesInsumoKardex',
    'consultarLotesKardex',
    'consultarLotesInsumo',
    'listarLotesInsumo',
    'consultarLotesDisponibles',
  ],
  tiposMovimiento: [
    'consultarTiposMovimientoKardex',
    'consultarTiposMovimiento',
    'obtenerTiposMovimiento',
    'listarTiposMovimiento',
  ],
  movimientos: [
    'consultarKardex',
    'consultarMovimientosKardex',
    'consultarHistorialKardex',
    'consultarMovimientosLote',
    'listarMovimientosKardex',
  ],
  resumen: [
    'consultarResumenKardex',
    'obtenerResumenKardex',
    'consultarResumenMovimientosLote',
    'consultarSaldosKardex',
  ],
  soporte: [
    'consultarSoporteKardex',
    'obtenerSoporteKardex',
    'consultarCapacidadesKardex',
    'consultarCapacidadesExportacionKardex',
  ],
  imprimir: [
    'imprimirKardex',
    'generarImpresionKardex',
    'obtenerReporteKardex',
  ],
  exportar: [
    'exportarKardex',
    'generarExportacionKardex',
    'descargarKardex',
  ],
});

const IDS = Object.freeze({
  mensaje: 'mensaje-kardex',
  form: 'form-kardex',
  insumo: 'campo-insumo-kardex',
  lote: 'campo-lote-kardex',
  grupoInsumo: 'grupo-insumo-kardex',
  grupoLote: 'grupo-lote-kardex',
  errorInsumo: 'error-insumo-kardex',
  errorLote: 'error-lote-kardex',
  fechaInicial: 'filtro-fecha-inicio-kardex',
  fechaFinal: 'filtro-fecha-fin-kardex',
  tipoMovimiento: 'filtro-tipo-movimiento-kardex',
  documento: 'filtro-documento-kardex',
  btnLimpiar: 'btn-limpiar-kardex',
  btnConsultar: 'btn-consultar-kardex',
  btnExportar: 'btn-exportar-kardex',
  btnImprimir: 'btn-imprimir-kardex',
  infoInsumo: 'info-kardex-insumo',
  infoCodigo: 'info-kardex-codigo',
  infoUnidad: 'info-kardex-unidad',
  infoLote: 'info-kardex-lote',
  infoVencimiento: 'info-kardex-vencimiento',
  infoCodigoBarras: 'info-kardex-codigo-barras',
  infoUbicacion: 'info-kardex-ubicacion',
  infoExistencia: 'info-kardex-existencia',
  tabla: 'tabla-kardex',
  cuerpoTabla: 'cuerpo-tabla-kardex',
  estadoConsulta: 'estado-consulta-kardex',
  paginacion: 'paginacion-kardex',
  existenciaInicial: 'kardex-existencia-inicial',
  totalEntradas: 'kardex-total-entradas',
  totalSalidas: 'kardex-total-salidas',
  existenciaFinal: 'kardex-existencia-final',
  totalMovimientos: 'kardex-total-movimientos',
});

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
    permisos: { consultar: false },
  },
  permisosContratoDisponible: false,
  catalogos: { tiposMovimiento: [] },
  seleccion: { insumo: null, lote: null },
  lotes: [],
  listas: { insumo: null, lote: null },
  listasInicializadas: false,
  movimientos: [],
  resumen: null,
  paginacion: {
    pagina: 1,
    tamano: TAMANO_PAGINA,
    total: 0,
    totalPaginas: 1,
    totalInformado: false,
    tieneSiguiente: null,
  },
  soporte: { impresion: false, exportacion: false, evaluado: false },
  cargando: { movimientos: false, lotes: false, tipos: false },
  consultaRealizada: false,
  solicitudActual: 0,
  ultimoError: null,
  operacionesAvisadas: new Set(),
  temporizadorFiltros: null,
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
      console.warn('[kardex] No se pudo renderizar el mensaje con base.js.', error);
    }
  }

  contenedor.replaceChildren();
  const alerta = document.createElement('div');
  alerta.className = `app-alerta app-alerta--${tipo === 'error' ? 'error' : tipo}`;
  alerta.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  const parrafo = document.createElement('p');
  parrafo.textContent = limpio;
  alerta.appendChild(parrafo);
  contenedor.appendChild(alerta);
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

  const subclaves = ['items', 'content', 'contenido', 'rows', 'registros', 'data'];

  for (const clave of claves) {
    const valor = respuesta[clave];
    if (Array.isArray(valor)) return valor;
    if (esObjeto(valor)) {
      for (const subclave of subclaves) {
        if (Array.isArray(valor[subclave])) return valor[subclave];
      }
    }
  }

  if (esObjeto(respuesta.data)) {
    for (const clave of claves) {
      if (Array.isArray(respuesta.data[clave])) return respuesta.data[clave];
    }
    if (Array.isArray(respuesta.data)) return respuesta.data;
  }

  for (const clave of subclaves) {
    if (Array.isArray(respuesta[clave])) return respuesta[clave];
  }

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

function numeroDe(valor) {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'boolean' || typeof valor === 'object') return null;
  if (typeof valor === 'string' && valor.trim() === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

function formatearCantidad(valor) {
  const numero = numeroDe(valor);
  if (numero === null) return '—';
  if (typeof base.formatearCantidad === 'function') {
    try {
      return base.formatearCantidad(numero);
    } catch (error) {
      /* Se usa el formateador local. */
    }
  }
  return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 }).format(numero);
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
  if (/conex|red|network|fetch|servidor|timeout|tiempo agotado/i.test(texto)) {
    return 'Error de conexión con el servidor. Intente nuevamente.';
  }
  return texto;
}

/* -------------------------------------------------------------------------- */
/* Conexión centralizada                                                      */
/* -------------------------------------------------------------------------- */

async function cargarConexion() {
  if (estado.conexion) return estado.conexion;
  if (estado.cargaConexionFallida) return null;
  try {
    const modulo = await import(MODULO_CONEXION);
    const candidato = modulo?.default
      || modulo?.almacenConexion
      || modulo?.conexionAlmacen
      || modulo;

    estado.conexion = esObjeto(candidato) ? candidato : modulo;
    return estado.conexion;
  } catch (error) {
    console.warn('[kardex] No se pudo cargar la conexión centralizada de Almacén.', error);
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
  return `La operación ${operacion} no está disponible en la conexión centralizada de Almacén. Verifique el contrato con backend/Java Spring Boot; no se usarán datos simulados, rutas alternativas ni cálculos locales.`;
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
    console.error(`[kardex] Error en ${operacion}:`, error);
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

function puedeConsultar() {
  return estado.acceso.autorizado && estado.acceso.permisos.consultar !== false;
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
        new Error('El acceso desde Farmacia no está autorizado para el Kardex de Almacén.'),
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

    if (estado.acceso.permisos.consultar !== true) {
      throw Object.assign(
        new Error('El backend no autoriza la consulta del Kardex de Almacén.'),
        { codigo: 'ACCESO_DENEGADO' }
      );
    }

    estado.acceso.autorizado = true;
    aplicarPermisosUI();
    return true;
  } catch (error) {
    estado.ultimoError = error;
    estado.acceso.autorizado = false;
    console.error('[kardex] Error de sesión/acceso:', error);
    mostrarMensaje('error', mensajeError(error, 'No fue posible validar el acceso al Kardex de Almacén.'));
    bloquearPantalla();
    return false;
  }
}

async function consultarPermisos() {
  const resultado = await ejecutarOperacion('permisos', [{
    modulo: 'kardex',
    ruta: RUTA_MODULO,
    vista: 'KARDEX',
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

    estado.acceso.permisos = { consultar: true };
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
      new Error('El backend no autorizó el acceso al Kardex de Almacén.'),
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
    'puedeConsultarKardex',
    'puedeConsultarKardexAlmacen',
  ]);

  const contexto = bandera([
    'contextoAlmacen',
    'contextoAutorizadoAlmacen',
    'accesoAlmacenAutorizado',
  ]);

  estado.permisosContratoDisponible = true;

  if (esSuperAdmin() && !esAlmacen() && contexto !== true) {
    throw Object.assign(
      new Error('El usuario SuperAdmin no cuenta con contexto autorizado de Almacén confirmado por el backend.'),
      { codigo: 'ACCESO_DENEGADO' }
    );
  }

  estado.acceso.permisos = { consultar: consultar !== false };
}

function aplicarPermisosUI() {
  const habilitado = puedeConsultar();

  [IDS.btnConsultar, IDS.btnLimpiar, IDS.fechaInicial, IDS.fechaFinal,
    IDS.tipoMovimiento, IDS.documento].forEach((id) => {
    const elemento = porId(id);
    if (elemento) elemento.disabled = !habilitado;
  });

  estado.listas.insumo?.setDisabled?.(!habilitado);
  actualizarDisponibilidadLote();
  actualizarBotonesSoporte();
}

function actualizarDisponibilidadLote() {
  const habilitado = puedeConsultar()
    && Boolean(estado.seleccion.insumo)
    && estado.lotes.length > 0
    && !estado.cargando.lotes;

  estado.listas.lote?.setDisabled?.(!habilitado);
  actualizarBotonesSoporte();
}

function bloquearPantalla() {
  [
    IDS.btnConsultar,
    IDS.btnLimpiar,
    IDS.fechaInicial,
    IDS.fechaFinal,
    IDS.tipoMovimiento,
    IDS.documento,
    IDS.btnExportar,
    IDS.btnImprimir,
  ].forEach((id) => {
    const elemento = porId(id);
    if (elemento) {
      elemento.disabled = true;
      elemento.setAttribute('aria-disabled', 'true');
    }
  });

  estado.listas.insumo?.setDisabled?.(true);
  estado.listas.lote?.setDisabled?.(true);

  [IDS.btnExportar, IDS.btnImprimir].forEach((id) => {
    const elemento = porId(id);
    if (elemento) elemento.hidden = true;
  });
}

/* -------------------------------------------------------------------------- */
/* Catálogo real de tipos de movimiento                                       */
/* -------------------------------------------------------------------------- */

async function cargarTiposMovimiento() {
  if (!puedeConsultar()) return [];

  estado.cargando.tipos = true;
  try {
    const resultado = await ejecutarOperacion('tiposMovimiento', [{
      modulo: 'kardex',
      soloHabilitados: true,
    }], { silencioso: true });

    if (!resultado.ok) {
      if (resultado.noDisponible) {
        avisarOperacionNoDisponible('tiposMovimiento');
      } else {
        mostrarMensaje('error', mensajeError(
          resultado.error,
          'No se pudieron consultar los tipos de movimiento del Kardex.'
        ));
      }
      return [];
    }

    const tipos = extraerLista(resultado.respuesta, [
      'tiposMovimiento',
      'tipos',
      'catalogo',
    ]);

    estado.catalogos.tiposMovimiento = tipos;
    poblarSelectTipos(tipos);
    return tipos;
  } catch (error) {
    estado.ultimoError = error;
    mostrarMensaje('error', mensajeError(
      error,
      'No se pudieron consultar los tipos de movimiento del Kardex.'
    ));
    return [];
  } finally {
    estado.cargando.tipos = false;
  }
}

function etiquetaTipoMovimiento(item) {
  return textoO(valorDe(item, [
    'nombre',
    'descripcion',
    'etiqueta',
    'tipoMovimiento',
    'valor',
    'codigo',
    'id',
  ], ''), '');
}

function valorTipoMovimiento(item) {
  return normalizar(valorDe(item, [
    'id',
    'valor',
    'codigo',
    'clave',
    'tipoMovimiento',
  ], etiquetaTipoMovimiento(item)));
}

function poblarSelectTipos(tipos) {
  const select = porId(IDS.tipoMovimiento);
  if (!select) return;

  const valorActual = select.value;
  const vistos = new Set();
  const opciones = [document.createElement('option')];
  opciones[0].value = '';
  opciones[0].textContent = 'Todos los tipos registrados';

  (Array.isArray(tipos) ? tipos : []).forEach((item) => {
    const valor = valorTipoMovimiento(item);
    const etiqueta = etiquetaTipoMovimiento(item);
    if (!valor || !etiqueta || vistos.has(valor)) return;
    vistos.add(valor);
    const opcion = document.createElement('option');
    opcion.value = valor;
    opcion.textContent = etiqueta;
    opciones.push(opcion);
  });

  select.replaceChildren(...opciones);
  if (Array.from(select.options).some((opcion) => opcion.value === valorActual)) {
    select.value = valorActual;
  }
}

/* -------------------------------------------------------------------------- */
/* Listas buscables reales                                                    */
/* -------------------------------------------------------------------------- */

function idInsumoDe(insumo) {
  return valorDe(insumo, [
    'idInsumo',
    'insumoId',
    'id',
    'codigoInsumo',
    'codigo',
  ], null);
}

function etiquetaInsumo(insumo) {
  return textoO(valorDe(insumo, [
    'nombreInsumo',
    'nombre',
    'descripcionInsumo',
    'descripcion',
    'label',
  ], ''), '');
}

function idLoteDe(lote) {
  return valorDe(lote, [
    'idLote',
    'loteId',
    'id_lote',
    'id',
  ], null);
}

function etiquetaLote(lote) {
  return textoO(valorDe(lote, [
    'numeroLote',
    'lote',
    'numero',
    'codigoLote',
  ], ''), '');
}

async function inicializarListas() {
  if (!puedeConsultar() || estado.listasInicializadas) return;

  const contenedorInsumo = porId(IDS.insumo);
  const contenedorLote = porId(IDS.lote);

  if (contenedorInsumo && typeof listasBuscables.crearListaInsumos === 'function') {
    estado.listas.insumo = listasBuscables.crearListaInsumos({
      elemento: contenedorInsumo,
      tipo: 'insumos-kardex',
      placeholder: 'Buscar insumo registrado…',
      mostrarBotonAgregar: false,
      getId: (item) => idInsumoDe(item),
      getLabel: (item) => etiquetaInsumo(item),
      getCodigo: (item) => textoO(valorDe(item, [
        'codigoInsumo',
        'codigoProducto',
        'codigo',
      ], ''), ''),
      getDetalle: (item) => [
        textoO(valorDe(item, ['unidadMedida', 'unidad', 'unidadMedidaDescripcion'], ''), ''),
        textoO(valorDe(item, ['presentacion', 'descripcion'], ''), ''),
      ].filter(Boolean).join(' · '),
      buscarProvider: async ({ query }) => {
        if (!puedeConsultar()) return [];
        const termino = normalizar(query);
        const resultado = await ejecutarOperacion('insumos', [{
          operacion: OPERACIONES.insumos,
          modulo: 'kardex',
          busqueda: termino,
          nombre: termino,
          descripcion: termino,
          codigo: termino,
          buscarPor: ['nombre', 'descripcion', 'codigo'],
          soloInsumosExistentes: false,
          incluirInactivos: true,
          incluirHistoricos: true,
          pagina: 1,
          tamano: 50,
        }], { silencioso: true });

        if (!resultado.ok) {
          if (resultado.noDisponible) {
            avisarOperacionNoDisponible('insumos');
          } else {
            mostrarMensaje('error', mensajeError(
              resultado.error,
              'No se pudieron consultar los insumos para el Kardex.'
            ));
          }
          return [];
        }

        return extraerLista(resultado.respuesta, ['insumos']);
      },
      onSeleccion: (item) => {
        seleccionarInsumo(item).catch((error) => {
          estado.ultimoError = error;
          mostrarMensaje('error', mensajeError(
            error,
            'No se pudo cargar el insumo seleccionado.'
          ));
        });
      },
      onError: (error) => {
        console.warn('[kardex] Error al buscar insumos.', error);
      },
    });
  }

  if (contenedorLote && typeof listasBuscables.crearListaLotes === 'function') {
    estado.listas.lote = listasBuscables.crearListaLotes({
      elemento: contenedorLote,
      tipo: 'lotes-kardex',
      placeholder: 'Seleccione primero un insumo…',
      mostrarBotonAgregar: false,
      disabled: true,
      getId: (item) => idLoteDe(item),
      getLabel: (item) => etiquetaLote(item),
      getCodigo: (item) => textoO(valorDe(item, [
        'codigoLote',
        'codigoBarras',
        'codigo',
      ], ''), ''),
      getDetalle: (item) => {
        const existencia = validaciones.obtenerExistenciaLote(item);
        return [
          normalizar(valorDe(item, ['fechaVencimiento', 'vencimiento'], ''))
            ? `Vence: ${formatearFecha(valorDe(item, ['fechaVencimiento', 'vencimiento'], null))}`
            : '',
          existencia !== null ? `Existencia actual: ${formatearCantidad(existencia)}` : '',
          normalizar(valorDe(item, ['estado', 'estadoLote'], ''))
            ? `Estado: ${textoO(valorDe(item, ['estado', 'estadoLote'], ''), '')}`
            : '',
        ].filter(Boolean).join(' · ');
      },
      buscarProvider: async () => {
        if (!puedeConsultar() || !estado.seleccion.insumo) return [];
        return estado.lotes;
      },
      onSeleccion: (item) => seleccionarLote(item),
      onError: (error) => {
        console.warn('[kardex] Error al mostrar lotes.', error);
      },
    });
    estado.listas.lote.setDisabled?.(true);
  }

  estado.listasInicializadas = true;
}

function limpiarSeleccionLote() {
  estado.solicitudLotes = (estado.solicitudLotes || 0) + 1;
  estado.cargando.lotes = false;
  estado.seleccion.lote = null;
  estado.lotes = [];
  estado.listas.lote?.limpiar?.();
  estado.listas.lote?.setItems?.([]);
  estado.listas.lote?.cerrar?.();
  estado.listas.lote?.setDisabled?.(true);
  if (estado.listas.lote?.input) {
    estado.listas.lote.input.placeholder = 'Seleccione primero un insumo…';
    estado.listas.lote.input.removeAttribute('aria-busy');
  }
  renderInfoLote(null);
  aplicarResultadoValidacion(IDS.grupoLote, IDS.errorLote, { valido: true, mensaje: '' });
  actualizarDisponibilidadLote();
}

async function seleccionarInsumo(insumo) {
  if (!insumo) return;

  estado.seleccion.insumo = insumo;
  limpiarSeleccionLote();
  renderInfoInsumo(insumo);
  aplicarResultadoValidacion(IDS.grupoInsumo, IDS.errorInsumo, { valido: true, mensaje: '' });

  estado.listas.lote?.setContexto?.({
    idInsumo: idInsumoDe(insumo),
  });

  reiniciarConsulta(
    'Insumo seleccionado. Elija manualmente un lote para consultar su historial.'
  );

  await consultarLotes(insumo);
}

function seleccionarLote(lote) {
  if (!lote) return;

  estado.seleccion.lote = lote;
  renderInfoLote(lote);
  aplicarResultadoValidacion(IDS.grupoLote, IDS.errorLote, { valido: true, mensaje: '' });

  consultarKardex({ pagina: 1 }).catch((error) => {
    estado.ultimoError = error;
    mostrarMensaje('error', mensajeError(
      error,
      'No se pudo consultar el Kardex del lote seleccionado.'
    ));
  });
}

async function consultarLotes(insumo) {
  if (!puedeConsultar() || !insumo) {
    limpiarSeleccionLote();
    return [];
  }

  const solicitud = (estado.solicitudLotes || 0) + 1;
  estado.solicitudLotes = solicitud;
  estado.cargando.lotes = true;
  actualizarDisponibilidadLote();

  if (estado.listas.lote?.input) {
    estado.listas.lote.input.placeholder = 'Cargando lotes del insumo…';
    estado.listas.lote.input.setAttribute('aria-busy', 'true');
  }

  try {
    const resultado = await ejecutarOperacion('lotes', [{
      operacion: OPERACIONES.lotes,
      modulo: 'kardex',
      idInsumo: idInsumoDe(insumo),
      insumo,
      incluirInactivos: true,
      incluirHistoricos: true,
      incluirCantidadDisponible: true,
      incluirFechaVencimiento: true,
      incluirCodigoBarras: true,
      incluirUbicacion: true,
      soloLotesConExistencia: false,
      seleccionAutomaticaLotes: false,
      aplicarFEFO: false,
      ordenarLotesParaSugerir: false,
    }], { silencioso: true });

    if (solicitud !== estado.solicitudLotes) return [];

    if (!resultado.ok) {
      estado.lotes = [];
      estado.listas.lote?.setItems?.([]);
      estado.listas.lote?.setDisabled?.(true);
      const mensaje = resultado.noDisponible
        ? mensajeContratoNoDisponible(OPERACIONES.lotes)
        : mensajeError(resultado.error, 'No se pudieron consultar los lotes del insumo.');
      establecerEstadoConsulta(mensaje, 'error');
      if (resultado.noDisponible) avisarOperacionNoDisponible('lotes');
      else mostrarMensaje('error', mensaje);
      return [];
    }

    /* No se filtra por existencia: el Kardex es histórico y debe permitir
       consultar lotes agotados o inactivos. La selección sigue siendo manual. */
    const lotes = extraerLista(resultado.respuesta, ['lotes', 'lotesInsumo'])
      .filter((lote) => Boolean(idLoteDe(lote)));

    estado.lotes = lotes;
    estado.listas.lote?.setItems?.(lotes);
    estado.listas.lote?.cerrar?.();

    if (lotes.length === 0) {
      estado.listas.lote?.setDisabled?.(true);
      if (estado.listas.lote?.input) {
        estado.listas.lote.input.placeholder = 'Sin lotes consultables para el insumo';
      }
      establecerEstadoConsulta(
        'El insumo seleccionado no tiene lotes consultables informados por el backend. No se generan lotes ni existencias simuladas.',
        'vacio'
      );
      mostrarMensaje(
        'info',
        'El insumo seleccionado no tiene lotes consultables informados por el backend.'
      );
      return [];
    }

    if (estado.listas.lote?.input) {
      estado.listas.lote.input.placeholder = 'Buscar lote del insumo seleccionado…';
    }
    estado.listas.lote?.setDisabled?.(false);
    return lotes;
  } catch (error) {
    if (solicitud !== estado.solicitudLotes) return [];
    estado.ultimoError = error;
    estado.lotes = [];
    estado.listas.lote?.setItems?.([]);
    estado.listas.lote?.setDisabled?.(true);
    const mensaje = mensajeError(error, 'No se pudieron consultar los lotes del insumo.');
    establecerEstadoConsulta(mensaje, 'error');
    mostrarMensaje('error', mensaje);
    return [];
  } finally {
    if (solicitud === estado.solicitudLotes) {
      estado.cargando.lotes = false;
      estado.listas.lote?.input?.removeAttribute?.('aria-busy');
      actualizarDisponibilidadLote();
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Información del insumo y del lote                                          */
/* -------------------------------------------------------------------------- */

function renderInfoInsumo(insumo) {
  if (!insumo) {
    establecerTexto(IDS.infoInsumo, 'Sin insumo seleccionado');
    establecerTexto(IDS.infoCodigo, '—');
    establecerTexto(IDS.infoUnidad, '—');
    return;
  }

  establecerTexto(IDS.infoInsumo, textoO(etiquetaInsumo(insumo), 'Sin insumo seleccionado'));
  establecerTexto(IDS.infoCodigo, textoO(valorDe(insumo, [
    'codigoInsumo',
    'codigoProducto',
    'codigo',
  ], null)));
  establecerTexto(IDS.infoUnidad, textoO(valorDe(insumo, [
    'unidadMedida',
    'unidad',
    'unidadMedidaDescripcion',
  ], null)));
}

function renderInfoLote(lote) {
  if (!lote) {
    establecerTexto(IDS.infoLote, 'Sin lote seleccionado');
    establecerTexto(IDS.infoVencimiento, '—');
    establecerTexto(IDS.infoCodigoBarras, '—');
    establecerTexto(IDS.infoUbicacion, '—');
    establecerTexto(IDS.infoExistencia, '—');
    return;
  }

  const existencia = validaciones.obtenerExistenciaLote(lote);

  establecerTexto(IDS.infoLote, etiquetaLote(lote));
  establecerTexto(IDS.infoVencimiento, formatearFecha(valorDe(lote, [
    'fechaVencimiento',
    'vencimiento',
  ], null)));
  establecerTexto(IDS.infoCodigoBarras, textoO(valorDe(lote, [
    'codigoBarras',
    'codigoLote',
    'codigo',
  ], null)));
  establecerTexto(IDS.infoUbicacion, textoO(valorDe(lote, [
    'ubicacion',
    'ubicacionAlmacen',
    'almacen',
    'estante',
    'anaquel',
  ], null)));
  establecerTexto(
    IDS.infoExistencia,
    existencia === null ? 'No informada por el backend' : formatearCantidad(existencia)
  );
}

/* -------------------------------------------------------------------------- */
/* Validación de la consulta                                                  */
/* -------------------------------------------------------------------------- */

function leerFiltros() {
  return {
    fechaInicial: normalizar(porId(IDS.fechaInicial)?.value),
    fechaFinal: normalizar(porId(IDS.fechaFinal)?.value),
    tipoMovimiento: normalizar(porId(IDS.tipoMovimiento)?.value),
    documento: normalizar(porId(IDS.documento)?.value),
  };
}

function aplicarResultadoValidacion(grupoId, mensajeId, resultado) {
  const grupo = porId(grupoId);
  const mensaje = porId(mensajeId);
  const valido = Boolean(resultado && resultado.valido === true);

  if (mensaje) {
    establecerTexto(mensaje, valido ? '' : (resultado?.mensaje || 'Revise este campo.'));
    mensaje.classList.toggle('app-campo__mensaje--error', !valido);
  }

  if (grupo) {
    grupo.classList.toggle('app-campo--invalido', !valido);
    grupo.classList.toggle('app-campo--error', !valido);
    if (valido) {
      grupo.removeAttribute('data-app-invalido');
    } else {
      grupo.setAttribute('data-app-invalido', 'true');
    }
  }

  const controles = {
    [IDS.grupoInsumo]: () => estado.listas.insumo?.input,
    [IDS.grupoLote]: () => estado.listas.lote?.input,
  };

  const raicesLista = {
    [IDS.grupoInsumo]: () => porId(IDS.insumo),
    [IDS.grupoLote]: () => porId(IDS.lote),
  };

  const control = controles[grupoId]?.();
  if (control) {
    if (valido) control.removeAttribute('aria-invalid');
    else control.setAttribute('aria-invalid', 'true');
  }

  const raizLista = raicesLista[grupoId]?.();
  if (raizLista) {
    raizLista.classList.toggle('is-error', !valido);
    if (valido) raizLista.removeAttribute('data-app-error');
    else raizLista.setAttribute('data-app-error', 'true');
  }

  return valido;
}

function marcarFechasInvalidas(invalida) {
  [IDS.fechaInicial, IDS.fechaFinal].forEach((id) => {
    const campo = porId(id);
    if (!campo) return;
    if (invalida) campo.setAttribute('aria-invalid', 'true');
    else campo.removeAttribute('aria-invalid');
  });
}

function limpiarValidacionesConsulta() {
  aplicarResultadoValidacion(IDS.grupoInsumo, IDS.errorInsumo, { valido: true, mensaje: '' });
  aplicarResultadoValidacion(IDS.grupoLote, IDS.errorLote, { valido: true, mensaje: '' });
  marcarFechasInvalidas(false);
}

function validarConsulta() {
  const filtros = leerFiltros();
  const insumo = estado.seleccion.insumo;
  const lote = estado.seleccion.lote;
  const idInsumo = idInsumoDe(insumo);

  const resultadoInsumo = validaciones.validarSeleccion(idInsumo, {
    campo: 'insumo',
    etiqueta: 'un insumo',
    obligatorio: true,
    mensaje: 'Debe seleccionar un insumo para consultar el Kardex.',
  });

  /* Se valida el identificador del lote, pero no se rechaza por inactividad:
     el Kardex es histórico e incluye lotes agotados o inactivos. */
  const idLote = idLoteDe(lote);
  let resultadoLote = validaciones.validarSeleccion(idLote, {
    campo: 'lote',
    etiqueta: 'un lote',
    obligatorio: true,
    mensaje: 'Debe seleccionar manualmente un lote para consultar el Kardex.',
  });

  if (lote && idLote === null) {
    resultadoLote = {
      valido: false,
      mensaje: 'El backend no informó el identificador del lote seleccionado. Vuelva a cargar los lotes del insumo.',
    };
  }

  aplicarResultadoValidacion(IDS.grupoInsumo, IDS.errorInsumo, resultadoInsumo);
  aplicarResultadoValidacion(IDS.grupoLote, IDS.errorLote, resultadoLote);

  if (!resultadoInsumo.valido || !resultadoLote.valido) {
    const primero = !resultadoInsumo.valido ? resultadoInsumo : resultadoLote;
    mostrarMensaje('error', primero.mensaje || 'Complete la selección del insumo y del lote.');
    return null;
  }

  const idLoteInsumo = valorDe(lote, ['idInsumo', 'insumoId'], null);
  if (
    idLoteInsumo !== null
    && idInsumo !== null
    && normalizar(idLoteInsumo) !== normalizar(idInsumo)
  ) {
    resultadoLote = {
      valido: false,
      mensaje: 'El lote seleccionado no pertenece al insumo elegido. Vuelva a seleccionarlo.',
    };
    aplicarResultadoValidacion(IDS.grupoLote, IDS.errorLote, resultadoLote);
    mostrarMensaje('error', resultadoLote.mensaje);
    return null;
  }

  let periodo = { valido: true, valor: { inicio: null, fin: null } };
  if (filtros.fechaInicial || filtros.fechaFinal) {
    periodo = validaciones.validarPeriodo(
      filtros.fechaInicial,
      filtros.fechaFinal,
      {
        campoInicio: 'fechaInicial',
        campoFin: 'fechaFinal',
        etiquetaInicio: 'fecha inicial',
        etiquetaFin: 'fecha final',
        obligatorio: false,
        permitirIguales: true,
      }
    );

    if (!periodo.valido) {
      marcarFechasInvalidas(true);
      mostrarMensaje('error', periodo.mensaje || 'El rango de fechas no es válido.');
      return null;
    }
  }

  marcarFechasInvalidas(false);
  return { filtros, insumo, lote, idInsumo };
}

/* -------------------------------------------------------------------------- */
/* Consulta del Kardex                                                        */
/* -------------------------------------------------------------------------- */

function construirContextoConsulta(filtros, pagina) {
  const insumo = estado.seleccion.insumo;
  const lote = estado.seleccion.lote;

  return {
    operacion: OPERACIONES.movimientos,
    modulo: 'kardex',
    vista: 'KARDEX',
    idInsumo: idInsumoDe(insumo),
    idLote: idLoteDe(lote),
    codigoInsumo: valorDe(insumo, ['codigoInsumo', 'codigoProducto', 'codigo'], null),
    numeroLote: etiquetaLote(lote),
    fechaInicial: filtros.fechaInicial || null,
    fechaFinal: filtros.fechaFinal || null,
    campoFecha: 'fechaEfectiva',
    incluirFechaFinal: true,
    tipoMovimiento: filtros.tipoMovimiento || null,
    documento: filtros.documento || null,
    pagina,
    tamano: estado.paginacion.tamano,
    orden: 'cronologico',
    ordenarPor: 'fechaEfectiva',
    direccion: 'ASC',
    incluirFechaEfectivaSeparada: true,
    incluirFechaRegistroSeparada: true,
    incluirReferenciasDocumentales: true,
    incluirResponsable: true,
    incluirMovimientoOriginal: true,
    incluirSaldoResultante: true,
    noModificarHistoricos: true,
    noDuplicarMovimientos: true,
    noRecalcularSaldo: true,
    excluirOtrosLotes: true,
    aplicarFEFO: false,
    seleccionAutomaticaLotes: false,
  };
}

function extraerPaginacion(respuesta, cantidadItems, paginaSolicitada) {
  const fuente = extraerObjeto(respuesta, ['paginacion', 'page', 'pagina']) || {};

  const buscarNumero = (claves) => {
    for (const clave of claves) {
      const numero = numeroDe(fuente[clave]);
      if (numero !== null) return numero;
    }
    return null;
  };

  let total = buscarNumero(['total', 'totalElementos', 'totalElements', 'totalRegistros', 'count']);
  const totalInformado = total !== null;
  if (total === null) total = null;

  const pagina = buscarNumero(['pagina', 'page', 'currentPage', 'number']) || paginaSolicitada;
  const tamano = buscarNumero(['tamano', 'size', 'pageSize', 'limit', 'registrosPorPagina'])
    || estado.paginacion.tamano;

  let totalPaginas = buscarNumero(['totalPaginas', 'totalPages', 'pages']);
  if (totalPaginas === null && totalInformado && tamano > 0) {
    totalPaginas = Math.max(1, Math.ceil(total / tamano));
  }

  const siguiente = valorDe(fuente, ['hasNext', 'hasNextPage', 'tieneSiguiente'], null);

  return {
    pagina: pagina > 0 ? pagina : 1,
    tamano: tamano > 0 ? tamano : TAMANO_PAGINA,
    total,
    totalPaginas,
    totalInformado,
    tieneSiguiente: siguiente === null ? null : Boolean(siguiente),
  };
}

const CLAVES_RESUMEN = Object.freeze([
  'existenciaInicial',
  'saldoInicial',
  'existenciaInicialPeriodo',
  'saldoInicialPeriodo',
  'totalEntradas',
  'entradasTotales',
  'cantidadEntradas',
  'totalCantidadEntradas',
  'totalSalidas',
  'salidasTotales',
  'cantidadSalidas',
  'totalCantidadSalidas',
  'existenciaFinal',
  'saldoFinal',
  'existenciaFinalPeriodo',
  'saldoFinalPeriodo',
  'totalMovimientos',
  'cantidadMovimientos',
  'totalRegistros',
]);

function tieneDatosResumen(objeto) {
  if (!esObjeto(objeto)) return false;
  return CLAVES_RESUMEN.some((clave) => numeroDe(objeto[clave]) !== null);
}

async function obtenerResumen(respuesta, contexto, token) {
  const resumen = extraerObjeto(respuesta, ['resumen', 'totales', 'saldos']);
  if (tieneDatosResumen(resumen)) return resumen;

  const resultado = await ejecutarOperacion('resumen', [{
    ...contexto,
    operacion: OPERACIONES.resumen,
  }], { silencioso: true });

  if (token !== estado.solicitudActual) return null;
  if (!resultado.ok) return null;

  const resumenSeparado = extraerObjeto(resultado.respuesta, ['resumen', 'totales', 'saldos']);
  return tieneDatosResumen(resumenSeparado) ? resumenSeparado : null;
}

async function consultarKardex(opciones = {}) {
  if (!puedeConsultar()) return [];

  const validacion = opciones.omitirValidacion
    ? { filtros: leerFiltros() }
    : validarConsulta();

  if (!validacion) {
    establecerEstadoConsulta(
      'Revise el insumo, el lote y el rango de fechas antes de consultar el Kardex.',
      'error'
    );
    return [];
  }

  const pagina = Number.isFinite(Number(opciones.pagina)) && Number(opciones.pagina) > 0
    ? Number(opciones.pagina)
    : 1;

  const token = estado.solicitudActual + 1;
  estado.solicitudActual = token;
  estado.cargando.movimientos = true;
  actualizarDisponibilidadLote();

  const tabla = porId(IDS.tabla);
  tabla?.setAttribute('aria-busy', 'true');
  establecerEstadoConsulta('Consultando los movimientos del lote en el backend…', 'cargando', true);
  establecerBotonConsultando(true);
  renderPaginacion();

  const contexto = construirContextoConsulta(validacion.filtros, pagina);

  try {
    const resultado = await ejecutarOperacion('movimientos', [contexto], { silencioso: true });

    if (token !== estado.solicitudActual) return [];

    if (!resultado.ok) {
      estado.movimientos = [];
      estado.resumen = null;
      estado.consultaRealizada = true;
      estado.paginacion = {
        pagina: 1,
        tamano: TAMANO_PAGINA,
        total: null,
        totalPaginas: null,
        totalInformado: false,
        tieneSiguiente: false,
      };

      renderMovimientos([]);
      renderResumen(null);
      renderPaginacion();

      const mensaje = resultado.noDisponible
        ? mensajeContratoNoDisponible(OPERACIONES.movimientos)
        : mensajeError(resultado.error, 'No se pudo consultar el Kardex.');

      establecerEstadoConsulta(mensaje, 'error');
      if (resultado.noDisponible) avisarOperacionNoDisponible('movimientos');
      else mostrarMensaje('error', mensaje);
      return [];
    }

    const movimientos = extraerLista(resultado.respuesta, [
      'movimientos',
      'kardex',
      'historial',
    ]);

    estado.movimientos = movimientos;
    estado.consultaRealizada = true;
    estado.paginacion = extraerPaginacion(resultado.respuesta, movimientos.length, pagina);
    estado.resumen = await obtenerResumen(resultado.respuesta, contexto, token);

    if (token !== estado.solicitudActual) return [];

    renderMovimientos(movimientos);
    renderResumen(estado.resumen);
    renderPaginacion();

    const total = estado.paginacion.totalInformado
      ? ` de ${estado.paginacion.total}`
      : '';
    establecerEstadoConsulta(
      movimientos.length === 0
        ? 'El backend no devolvió movimientos para el lote y los filtros seleccionados.'
        : `Consulta completada: ${movimientos.length} movimiento${movimientos.length === 1 ? '' : 's'} en esta página${total}.`,
      movimientos.length === 0 ? 'vacio' : 'listo'
    );

    if (!opciones.silencioso && movimientos.length === 0) {
      mostrarMensaje('info', 'No se encontraron movimientos para el lote y los filtros seleccionados.');
    }

    return movimientos;
  } catch (error) {
    if (token !== estado.solicitudActual) return [];
    estado.ultimoError = error;
    estado.movimientos = [];
    estado.resumen = null;
    estado.consultaRealizada = true;
    renderMovimientos([]);
    renderResumen(null);
    renderPaginacion();
    establecerEstadoConsulta(
      mensajeError(error, 'No se pudo consultar el Kardex.'),
      'error'
    );
    mostrarMensaje('error', mensajeError(error, 'No se pudo consultar el Kardex.'));
    return [];
  } finally {
    if (token === estado.solicitudActual) {
      estado.cargando.movimientos = false;
      porId(IDS.tabla)?.removeAttribute('aria-busy');
      establecerBotonConsultando(false);
      actualizarDisponibilidadLote();
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Render de la tabla, resumen y paginación                                   */
/* -------------------------------------------------------------------------- */

function textoDeEntidad(valor, claves = ['nombre', 'descripcion', 'etiqueta']) {
  if (!esObjeto(valor)) return textoO(valor);
  return textoO(valorDe(valor, claves));
}

function crearCelda(texto, clases = []) {
  const celda = document.createElement('td');
  celda.className = ['app-tabla__celda', ...clases].join(' ');
  celda.textContent = texto === null || texto === undefined ? '—' : String(texto);
  return celda;
}

function crearCeldaReferencia(item) {
  const celda = document.createElement('td');
  celda.className = 'app-tabla__celda';

  const referencia = valorDe(item, [
    'documentoReferencia',
    'documento',
    'referencia',
    'numeroDocumento',
    'folio',
    'numeroDocumentoReferencia',
  ], null);

  const principal = document.createElement('span');
  principal.textContent = textoDeEntidad(referencia, [
    'numeroDocumento',
    'numero',
    'codigo',
    'folio',
    'referencia',
    'nombre',
  ]);
  celda.appendChild(principal);

  const original = valorDe(item, [
    'movimientoOriginal',
    'idMovimientoOriginal',
    'referenciaOriginal',
    'documentoOriginal',
    'movimientoCorregido',
    'corrigeMovimiento',
  ], null);

  if (original !== null) {
    const vinculo = document.createElement('small');
    const textoOriginal = textoDeEntidad(original, [
      'idMovimiento',
      'movimientoId',
      'folio',
      'documento',
      'referencia',
      'numero',
      'id',
    ]);
    vinculo.textContent = `Movimiento original: ${textoOriginal}`;
    celda.appendChild(document.createElement('br'));
    celda.appendChild(vinculo);
  }

  return celda;
}

function claseTipoMovimiento(item) {
  const clave = normalizarClave([
    valorDe(item, ['naturaleza', 'sentido', 'signo'], ''),
    valorDe(item, ['tipoMovimiento', 'tipo', 'nombreTipoMovimiento'], ''),
  ].join(' '));

  if (/ENTRADA|INGRESO|RECEPCION|COMPRA|DEVOLUCION/.test(clave)) return 'app-badge--exito';
  if (/SALIDA|EGRESO|DESPACHO|CONSUMO|PACIENTE|BAJA/.test(clave)) return 'app-badge--error';
  if (/TRANSFERENCIA|TRASPASO/.test(clave)) return 'app-badge--info';
  if (/AJUSTE|CORRECCION|RECONCILIACION/.test(clave)) return 'app-badge--advertencia';
  return 'app-badge--neutro';
}

function crearCeldaTipoMovimiento(item) {
  const celda = document.createElement('td');
  celda.className = 'app-tabla__celda';

  const valor = valorDe(item, [
    'tipoMovimiento',
    'tipo',
    'nombreTipoMovimiento',
    'naturaleza',
    'sentido',
  ], null);

  const insignia = document.createElement('span');
  insignia.className = `app-badge ${claseTipoMovimiento(item)}`;
  insignia.textContent = textoDeEntidad(valor, ['nombre', 'descripcion', 'etiqueta', 'codigo']);
  celda.appendChild(insignia);
  return celda;
}

function renderEstadoVacio(titulo, texto) {
  const tbody = porId(IDS.cuerpoTabla);
  if (!tbody) return;

  const fila = document.createElement('tr');
  fila.className = 'app-tabla__fila';

  const celda = document.createElement('td');
  celda.colSpan = COLUMNAS_TABLA;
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

function renderMovimientos(items) {
  const tbody = porId(IDS.cuerpoTabla);
  if (!tbody) return;

  if (!Array.isArray(items) || items.length === 0) {
    if (!estado.consultaRealizada) {
      renderEstadoVacio(
        'No hay movimientos para mostrar',
        'Seleccione un insumo y un lote, ajuste los filtros y consulte el Kardex. Los filtros no modifican los movimientos almacenados.'
      );
    } else {
      renderEstadoVacio(
        'No se encontraron movimientos',
        'El backend no devolvió movimientos para el lote y los filtros seleccionados. Ajuste el período o la referencia documental.'
      );
    }
    return;
  }

  const filas = items.map((item) => {
    const fila = document.createElement('tr');
    fila.className = 'app-tabla__fila';

    const idMovimiento = valorDe(item, [
      'idMovimiento',
      'movimientoId',
      'id',
    ], null);
    if (idMovimiento !== null) {
      fila.setAttribute('data-app-movimiento', String(idMovimiento));
    }

    fila.appendChild(crearCelda(formatearFecha(valorDe(item, [
      'fechaEfectiva',
      'fechaMovimiento',
      'fecha',
    ], null))));

    fila.appendChild(crearCelda(formatearFechaHora(valorDe(item, [
      'fechaRegistro',
      'fechaHoraRegistro',
      'fechaRegistroServidor',
      'fechaCreacion',
      'creadoEn',
      'timestamp',
    ], null))));

    fila.appendChild(crearCeldaReferencia(item));
    fila.appendChild(crearCeldaTipoMovimiento(item));

    fila.appendChild(crearCelda(textoDeEntidad(valorDe(item, [
      'nombreInsumo',
      'insumo',
      'descripcionInsumo',
      'descripcion',
      'nombre',
    ], null), ['nombre', 'descripcion', 'etiqueta'])));

    fila.appendChild(crearCelda(textoDeEntidad(valorDe(item, [
      'numeroLote',
      'lote',
      'codigoLote',
      'loteNombre',
    ], null), ['numeroLote', 'lote', 'numero', 'codigo', 'nombre'])));

    /* Entrada, salida y saldo se leen de campos explícitos del backend.
       Nunca se deduce la cantidad a partir del tipo de movimiento. */
    fila.appendChild(crearCelda(formatearCantidad(valorDe(item, [
      'entrada',
      'cantidadEntrada',
      'entradaCantidad',
    ], null)), ['app-tabla__celda--numero']));

    fila.appendChild(crearCelda(formatearCantidad(valorDe(item, [
      'salida',
      'cantidadSalida',
      'salidaCantidad',
    ], null)), ['app-tabla__celda--numero']));

    fila.appendChild(crearCelda(formatearCantidad(valorDe(item, [
      'saldoResultante',
      'saldo',
      'existenciaResultante',
      'saldoFinal',
    ], null)), ['app-tabla__celda--numero']));

    fila.appendChild(crearCelda(textoDeEntidad(valorDe(item, [
      'usuarioResponsable',
      'responsable',
      'usuario',
      'nombreUsuario',
      'registradoPor',
      'creadoPor',
    ], null), ['nombreCompleto', 'nombre', 'usuario', 'correo'])));

    fila.appendChild(crearCelda(textoDeEntidad(valorDe(item, [
      'observaciones',
      'notas',
      'detalle',
      'comentario',
    ], null), ['descripcion', 'texto', 'nombre'])));

    return fila;
  });

  tbody.replaceChildren(...filas);
}

function valorResumen(resumen, claves = []) {
  if (!esObjeto(resumen)) return null;
  for (const clave of claves) {
    const numero = numeroDe(resumen[clave]);
    if (numero !== null) return numero;
  }
  return null;
}

function renderResumen(resumen) {
  const totalDesdePaginacion = estado.paginacion.totalInformado
    ? estado.paginacion.total
    : null;

  const valores = {
    [IDS.existenciaInicial]: valorResumen(resumen, [
      'existenciaInicial',
      'saldoInicial',
      'existenciaInicialPeriodo',
      'saldoInicialPeriodo',
    ]),
    [IDS.totalEntradas]: valorResumen(resumen, [
      'totalEntradas',
      'entradasTotales',
      'cantidadEntradas',
      'totalCantidadEntradas',
    ]),
    [IDS.totalSalidas]: valorResumen(resumen, [
      'totalSalidas',
      'salidasTotales',
      'cantidadSalidas',
      'totalCantidadSalidas',
    ]),
    [IDS.existenciaFinal]: valorResumen(resumen, [
      'existenciaFinal',
      'saldoFinal',
      'existenciaFinalPeriodo',
      'saldoFinalPeriodo',
    ]),
    [IDS.totalMovimientos]: valorResumen(resumen, [
      'totalMovimientos',
      'cantidadMovimientos',
      'totalRegistros',
    ]) ?? totalDesdePaginacion,
  };

  Object.entries(valores).forEach(([id, valor]) => {
    if (valor === null || valor === undefined) {
      establecerTexto(id, '—');
      return;
    }

    if (id === IDS.totalMovimientos) {
      establecerTexto(id, new Intl.NumberFormat('es-MX', {
        maximumFractionDigits: 0,
      }).format(valor));
      return;
    }

    establecerTexto(id, formatearCantidad(valor));
  });
}

function renderPaginacion() {
  const contenedor = porId(IDS.paginacion);
  if (!contenedor) return;

  contenedor.replaceChildren();

  if (!estado.consultaRealizada || estado.movimientos.length === 0) return;

  const { pagina, total, totalPaginas, totalInformado, tieneSiguiente } = estado.paginacion;

  const envoltura = document.createElement('div');
  envoltura.className = 'app-paginacion';

  const info = document.createElement('p');
  info.className = 'app-paginacion__info';

  if (totalInformado) {
    const paginas = totalPaginas === null ? '?' : totalPaginas;
    info.textContent = `Página ${pagina} de ${paginas} · ${total} movimiento${total === 1 ? '' : 's'}`;
  } else {
    info.textContent = `Página ${pagina} · ${estado.movimientos.length} movimiento${estado.movimientos.length === 1 ? '' : 's'} en esta página`;
  }

  const lista = document.createElement('ul');
  lista.className = 'app-paginacion__lista';

  const crearBoton = (direccion, texto, habilitado, etiqueta) => {
    const elemento = document.createElement('li');
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'app-paginacion__enlace';
    boton.setAttribute('data-app-pagina', direccion);
    boton.setAttribute('aria-label', etiqueta);
    boton.textContent = texto;
    boton.disabled = !habilitado || estado.cargando.movimientos;
    elemento.appendChild(boton);
    return elemento;
  };

  const puedeSiguiente = totalPaginas !== null
    ? pagina < totalPaginas
    : tieneSiguiente === true;

  lista.appendChild(crearBoton(
    'prev',
    'Anterior',
    pagina > 1,
    'Página anterior del Kardex'
  ));
  lista.appendChild(crearBoton(
    'next',
    'Siguiente',
    puedeSiguiente,
    'Página siguiente del Kardex'
  ));

  envoltura.append(info, lista);
  contenedor.appendChild(envoltura);
}

function establecerEstadoConsulta(texto, tipo = '', cargando = false) {
  const elemento = porId(IDS.estadoConsulta);
  if (!elemento) return;

  elemento.textContent = texto;

  if (tipo) elemento.setAttribute('data-app-estado', tipo);
  else elemento.removeAttribute('data-app-estado');

  if (cargando) elemento.setAttribute('aria-busy', 'true');
  else elemento.removeAttribute('aria-busy');
}

function establecerBotonConsultando(activo) {
  const boton = porId(IDS.btnConsultar);
  if (!boton) return;

  boton.disabled = Boolean(activo) || !puedeConsultar();
  boton.textContent = activo ? 'Consultando…' : 'Consultar Kardex';
  if (activo) boton.setAttribute('data-app-procesando', 'true');
  else boton.removeAttribute('data-app-procesando');
}

function reiniciarConsulta(mensaje, tipo = '') {
  estado.solicitudActual += 1;
  estado.cargando.movimientos = false;
  estado.movimientos = [];
  estado.resumen = null;
  estado.consultaRealizada = false;
  estado.paginacion = {
    pagina: 1,
    tamano: TAMANO_PAGINA,
    total: null,
    totalPaginas: null,
    totalInformado: false,
    tieneSiguiente: false,
  };

  renderMovimientos([]);
  renderResumen(null);
  renderPaginacion();
  establecerEstadoConsulta(
    mensaje || 'Seleccione un insumo y un lote para consultar el Kardex.',
    tipo
  );
  porId(IDS.tabla)?.removeAttribute('aria-busy');
  establecerBotonConsultando(false);
  actualizarDisponibilidadLote();
}

function restablecerTodo() {
  limpiarValidacionesConsulta();
  estado.seleccion.insumo = null;
  estado.solicitudLotes = (estado.solicitudLotes || 0) + 1;
  estado.cargando.lotes = false;

  estado.listas.insumo?.limpiar?.();
  estado.listas.insumo?.cerrar?.();
  limpiarSeleccionLote();

  renderInfoInsumo(null);
  reiniciarConsulta(
    'Sin consulta realizada. Seleccione un insumo y un lote para comenzar.'
  );
  aplicarPermisosUI();
  estado.listas.insumo?.input?.removeAttribute?.('aria-busy');
  estado.listas.insumo?.input?.focus?.();
}

/* -------------------------------------------------------------------------- */
/* Impresión y exportación (solo si el backend confirma soporte)              */
/* -------------------------------------------------------------------------- */

function banderaSoporte(objeto, claves = [], accion = '') {
  if (!esObjeto(objeto)) return false;

  for (const clave of claves) {
    const valor = objeto[clave];
    if (valor === true) return true;
    if (valor === false) continue;
    if (esObjeto(valor)) {
      const interno = valor.disponible ?? valor.soportado ?? valor.permitido;
      if (interno !== undefined) return Boolean(interno);
    }
  }

  const acciones = objeto.acciones || objeto.operaciones;
  if (Array.isArray(acciones) && accion) {
    return acciones
      .map((item) => normalizarClave(typeof item === 'string' ? item : item?.nombre || item?.accion))
      .includes(normalizarClave(accion));
  }

  return false;
}

async function verificarSoporteAcciones() {
  if (estado.soporte.evaluado) return estado.soporte;
  if (!puedeConsultar()) return estado.soporte;

  const conexion = await cargarConexion();
  if (!conexion) {
    estado.soporte = { impresion: false, exportacion: false, evaluado: true };
    actualizarBotonesSoporte();
    return estado.soporte;
  }

  const resultado = await ejecutarOperacion('soporte', [{
    modulo: 'kardex',
    acciones: ['impresion', 'exportacion'],
  }], { silencioso: true });

  let impresion = false;
  let exportacion = false;

  if (resultado.ok) {
    const soporte = extraerObjeto(resultado.respuesta, [
      'soporte',
      'capacidades',
      'acciones',
    ]) || {};

    impresion = banderaSoporte(soporte, [
      'impresion',
      'puedeImprimir',
      'imprimir',
      'soporteImpresion',
    ], 'impresion');

    exportacion = banderaSoporte(soporte, [
      'exportacion',
      'puedeExportar',
      'exportar',
      'soporteExportacion',
    ], 'exportacion');
  }

  /* La existencia de un método directo también confirma soporte del backend,
     aunque no exista la operación de capacidades. */
  impresion = impresion || Boolean(resolverMetodo(conexion, CONTRATO_CONEXION.imprimir));
  exportacion = exportacion || Boolean(resolverMetodo(conexion, CONTRATO_CONEXION.exportar));

  estado.soporte = { impresion, exportacion, evaluado: true };
  actualizarBotonesSoporte();
  return estado.soporte;
}

function actualizarBotonesSoporte() {
  const tieneSeleccion = Boolean(estado.seleccion.insumo && estado.seleccion.lote);
  const habilitado = puedeConsultar() && tieneSeleccion;

  const configuracion = [
    { id: IDS.btnExportar, soporte: estado.soporte.exportacion, accion: 'exportar' },
    { id: IDS.btnImprimir, soporte: estado.soporte.impresion, accion: 'imprimir' },
  ];

  configuracion.forEach(({ id, soporte, accion }) => {
    const boton = porId(id);
    if (!boton) return;

    const visible = habilitado && Boolean(soporte);
    boton.hidden = !visible;
    boton.disabled = !visible
      || estado.cargando.movimientos
      || !estado.consultaRealizada
      || estado.movimientos.length === 0;

    boton.title = visible
      ? (boton.disabled
        ? 'La acción se habilita cuando el backend confirma el historial consultado.'
        : '')
      : `El backend no confirmó soporte de ${accion === 'imprimir' ? 'impresión' : 'exportación'} para el Kardex.`;
  });
}

function nombreArchivoKardex(respuesta) {
  const informado = normalizar(valorDe(respuesta, [
    'nombreArchivo',
    'archivoNombre',
    'filename',
    'nombre',
  ], ''));
  if (informado) return informado;

  const lote = normalizar(etiquetaLote(estado.seleccion.lote)) || 'lote';
  return `kardex-${lote}`;
}

function descargarDocumento(respuesta, tipo) {
  const esBlob = typeof Blob !== 'undefined' && respuesta instanceof Blob;

  if (esBlob) {
    const url = URL.createObjectURL(respuesta);

    if (tipo === 'impresion') {
      window.open(url, '_blank', 'noopener');
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      return true;
    }

    const extensiones = {
      'application/pdf': 'pdf',
      'text/csv': 'csv',
      'application/json': 'json',
      'application/vnd.ms-excel': 'xls',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    };
    const extension = extensiones[respuesta.type] || '';

    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `${nombreArchivoKardex(respuesta)}${extension ? `.${extension}` : ''}`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }

  let url = '';
  if (typeof respuesta === 'string') {
    url = normalizar(respuesta);
  } else if (esObjeto(respuesta)) {
    url = normalizar(valorDe(respuesta, [
      'url',
      'archivoUrl',
      'enlace',
      'downloadUrl',
      'archivo',
    ], ''));
  }

  if (!/^(https?:|blob:|data:|\/)/i.test(url)) return false;

  if (tipo === 'impresion') {
    window.open(url, '_blank', 'noopener');
    return true;
  }

  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivoKardex(respuesta);
  enlace.rel = 'noopener';
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  return true;
}

async function ejecutarAccionSoporte(tipo) {
  if (!puedeConsultar()) return;

  const validacion = validarConsulta();
  if (!validacion) return;

  const clave = tipo === 'impresion' ? 'imprimir' : 'exportar';
  const conexion = await cargarConexion();
  const metodo = resolverMetodo(conexion, CONTRATO_CONEXION[clave]);

  if (!metodo) {
    estado.soporte[tipo === 'impresion' ? 'impresion' : 'exportacion'] = false;
    actualizarBotonesSoporte();
    mostrarMensaje('advertencia', mensajeContratoNoDisponible(
      tipo === 'impresion' ? OPERACIONES.imprimir : OPERACIONES.exportar
    ));
    return;
  }

  const boton = porId(tipo === 'impresion' ? IDS.btnImprimir : IDS.btnExportar);
  if (boton) boton.disabled = true;

  try {
    const contexto = {
      ...construirContextoConsulta(validacion.filtros, estado.paginacion.pagina || 1),
      operacion: tipo === 'impresion' ? OPERACIONES.imprimir : OPERACIONES.exportar,
      accion: tipo,
    };

    const respuesta = await metodo(contexto);
    const documentoAbierto = descargarDocumento(respuesta, tipo);

    if (!documentoAbierto && esObjeto(respuesta)
      && (respuesta.exito === false || respuesta.ok === false || respuesta.success === false)) {
      throw new Error(respuesta.mensaje || respuesta.error || 'El backend rechazó la solicitud.');
    }

    if (documentoAbierto) {
      mostrarMensaje(
        'exito',
        tipo === 'impresion'
          ? 'El backend generó el documento de impresión del Kardex.'
          : 'El backend generó la exportación del Kardex.'
      );
    } else {
      mostrarMensaje(
        'info',
        `El backend procesó la solicitud de ${tipo === 'impresion' ? 'impresión' : 'exportación'}. No se generó ningún archivo local sin un documento confirmado por el servidor.`
      );
    }
  } catch (error) {
    estado.ultimoError = error;
    mostrarMensaje('error', mensajeError(
      error,
      `No se pudo completar la ${tipo === 'impresion' ? 'impresión' : 'exportación'} del Kardex.`
    ));
  } finally {
    actualizarBotonesSoporte();
  }
}

/* -------------------------------------------------------------------------- */
/* Consulta automática al cambiar filtros                                     */
/* -------------------------------------------------------------------------- */

function programarConsultaPorFiltros() {
  window.clearTimeout(estado.temporizadorFiltros);

  if (!puedeConsultar() || !estado.seleccion.insumo || !estado.seleccion.lote) return;

  estado.temporizadorFiltros = window.setTimeout(() => {
    consultarKardex({ pagina: 1, silencioso: true }).catch((error) => {
      estado.ultimoError = error;
      mostrarMensaje('error', mensajeError(
        error,
        'No se pudo actualizar el Kardex con los filtros seleccionados.'
      ));
    });
  }, RETARDO_FILTROS_MS);
}

/* -------------------------------------------------------------------------- */
/* Eventos                                                                    */
/* -------------------------------------------------------------------------- */

function registrarEventos() {
  porId(IDS.form)?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    window.clearTimeout(estado.temporizadorFiltros);
    consultarKardex({ pagina: 1 }).catch((error) => {
      estado.ultimoError = error;
      mostrarMensaje('error', mensajeError(error, 'No se pudo consultar el Kardex.'));
    });
  });

  porId(IDS.form)?.addEventListener('reset', () => {
    window.clearTimeout(estado.temporizadorFiltros);
    window.setTimeout(restablecerTodo, 0);
  });

  [IDS.fechaInicial, IDS.fechaFinal, IDS.tipoMovimiento].forEach((id) => {
    porId(id)?.addEventListener('change', programarConsultaPorFiltros);
  });

  porId(IDS.documento)?.addEventListener('input', programarConsultaPorFiltros);

  porId(IDS.paginacion)?.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-app-pagina]');
    if (!boton || boton.disabled) return;

    const direccion = boton.getAttribute('data-app-pagina');
    const { pagina, totalPaginas, tieneSiguiente } = estado.paginacion;
    const siguiente = direccion === 'next' ? pagina + 1 : pagina - 1;

    if (siguiente < 1) return;
    if (direccion === 'next') {
      if (totalPaginas !== null && siguiente > totalPaginas) return;
      if (totalPaginas === null && tieneSiguiente !== true) return;
    }

    consultarKardex({ pagina: siguiente }).catch((error) => {
      estado.ultimoError = error;
      mostrarMensaje('error', mensajeError(
        error,
        'No se pudo cargar la página solicitada del Kardex.'
      ));
    });
  });

  porId(IDS.btnExportar)?.addEventListener('click', () => {
    ejecutarAccionSoporte('exportacion').catch((error) => {
      estado.ultimoError = error;
      mostrarMensaje('error', mensajeError(error, 'No se pudo exportar el Kardex.'));
    });
  });

  porId(IDS.btnImprimir)?.addEventListener('click', () => {
    ejecutarAccionSoporte('impresion').catch((error) => {
      estado.ultimoError = error;
      mostrarMensaje('error', mensajeError(error, 'No se pudo imprimir el Kardex.'));
    });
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

  await inicializarListas();
  await Promise.allSettled([
    cargarTiposMovimiento(),
    verificarSoporteAcciones(),
  ]);

  aplicarPermisosUI();
  actualizarBotonesSoporte();

  if (estado.conexionNoDisponible) {
    establecerEstadoConsulta(
      'La conexión centralizada de Almacén no está disponible. No se consultarán datos simulados.',
      'error'
    );
    mostrarMensaje(
      'advertencia',
      'No se encontró la conexión centralizada de Almacén en la ruta esperada. El módulo no usará datos simulados; solicite el contrato de conexión al backend antes de consultar el Kardex.'
    );
    return;
  }

  if (estado.operacionesAvisadas.size > 0) {
    const operaciones = Array.from(estado.operacionesAvisadas)
      .map((clave) => OPERACIONES[clave] || clave)
      .join(', ');
    establecerEstadoConsulta(
      'Faltan operaciones del backend para consultar el Kardex completo.',
      'error'
    );
    mostrarMensaje(
      'advertencia',
      `El módulo no puede operar completamente porque faltan operaciones en la conexión centralizada: ${operaciones}. No se usarán datos simulados, rutas alternativas ni cálculos locales.`
    );
    return;
  }

  mostrarMensaje(
    'info',
    'Seleccione un insumo y un lote de forma manual. El Kardex muestra únicamente los movimientos y saldos informados por el backend.'
  );
  estado.listas.insumo?.input?.focus?.();
}

document.addEventListener('DOMContentLoaded', () => {
  inicializar().catch((error) => {
    estado.ultimoError = error;
    console.error('[kardex] Error al inicializar el módulo.', error);
    mostrarMensaje('error', mensajeError(error, 'No se pudo inicializar el módulo Kardex de Almacén.'));
    bloquearPantalla();
  });
});

