/**
 * ============================================================================
 * SISTEMA INSTITUCIONAL DE INVENTARIO HOSPITALARIO
 * Archivo: Frontend/Farmacia/Reportes/reportes.js
 * -----------------------------------------------------------------------------
 * Lógica funcional del módulo de Reportes de Farmacia.
 *
 * RESPONSABILIDADES
 * - Verificar sesión, departamento, rol, permisos generales y permisos por tipo
 *   de reporte antes de habilitar la interfaz. La autorización definitiva la
 *   realiza siempre el backend Java/Spring Boot.
 * - Generar once informes distintos mediante la conexión centralizada de
 *   Farmacia, enviando para cada uno una operación y reglas explícitas:
 *     INVENTARIO_MAYOR, INVENTARIO_DETAL, INVENTARIO_CONSOLIDADO, RECEPCIONES,
 *     DONACIONES, TRANSFERENCIAS_MAYOR_DETAL, MEDICAMENTOS_ENTREGADOS,
 *     MOVIMIENTOS_KARDEX, TRATAMIENTOS, CONTROL_INSULINA y CIERRE_MENSUAL.
 * - Mostrar únicamente título, período, parámetros, filas, totales, resúmenes y
 *   paginación devueltos por el backend. No se calculan saldos ni se inventan
 *   registros, cantidades, fechas, formatos, estados ni datos clínicos.
 * - Permitir vista previa, exportación e historial sólo cuando el backend
 *   informa que el servicio existe y autoriza la operación.
 *
 * REGLAS RESPETADAS
 * - El inventario Mayor nunca mezcla cantidades de Detal, y viceversa.
 * - El consolidado usa saldos calculados por el backend. Las transferencias
 *   internas Mayor → Detal no se cuentan como entradas externas ni aumentan el
 *   inventario global.
 * - Recepciones y donaciones son informes independientes. Una donación ligada
 *   a una entrada de Mayor conserva un único vínculo y no se duplica.
 * - "Medicamentos entregados" cuenta sólo entregas efectivamente confirmadas
 *   según estados definitivos del backend; se excluyen pendientes, no
 *   confirmadas, anuladas y registros que no representen una entrega.
 * - Movimientos y Kardex son de solo lectura: los saldos los proporciona o
 *   valida el backend y no se reconstruyen con registros parciales del navegador.
 * - Tratamientos y Control de Insulina muestran exclusivamente registros
 *   autorizados. No se generan dosis, recomendaciones, protocolos ni datos
 *   personales; el backend determina los campos permitidos.
 * - Cierres mensuales usan la existencia final informada por el backend como
 *   inventario inicial del período siguiente, sin duplicar saldos ni modificar
 *   períodos cerrados. Las reaperturas y la bitácora corresponden al backend.
 * - No se realizan solicitudes HTTP propias, no se inventan endpoints, no se
 *   conecta a MySQL y no se crean eventos de bitácora desde JavaScript.
 *
 * CONTRATO DE INTEGRACIÓN
 *   El único origen de datos es:
 *     ../../../conexiones/frontend/farmacia.conexion.js
 *
 *   Se resuelven (en este orden, según estén disponibles) los métodos:
 *     permisos: consultarPermisosReportes / verificarPermisosReportes / ...
 *     tipos: consultarTiposReporte / consultarCatalogoReportes / ...
 *     estados: consultarEstadosReportes / ...
 *     medicamentos: consultarMedicamentos / buscarMedicamentos / ...
 *     lotesPorMedicamento: consultarLotesPorMedicamento / ...
 *     generar: generarReporteFarmacia / generarReporte / ...
 *     vistaPrevia: vistaPreviaReporte / previsualizarReporte / ...
 *     exportar: exportarReporteFarmacia / exportarReporte / ...
 *     historial: consultarHistorialReportes / ...
 *     descargarHistorial: consultarReporteGenerado / descargarReporteGenerado / ...
 *
 *   Cada tipo de reporte envía su propio `tipoReporte`, `operacion` y banderas.
 *   Si un método aún no existe, se informa la dependencia con un mensaje claro
 *   y NO se simulan reportes, filas, totales, archivos ni historial.
 * ============================================================================
 */

import * as base from '../../Compartidos/JS/base.js';
import * as validaciones from '../../Compartidos/JS/validaciones.js';
import * as formularios from '../../Compartidos/JS/formularios.js';
import * as listasBuscables from '../../Compartidos/JS/listas-buscables.js';
import * as controlSesion from '../../Compartidos/JS/control-sesion.js';

/** Única fuente de datos/operaciones del módulo (sin duplicar HTTP aquí). */
const MODULO_CONEXION = '../../../conexiones/frontend/farmacia.conexion.js';
const TAMANO_PAGINA = 20;

/** Nombres candidatos; se resuelve el primero disponible en la conexión. */
const CONTRATO_CONEXION = Object.freeze({
  permisos: [
    'consultarPermisosReportes',
    'verificarPermisosReportes',
    'obtenerPermisosReportes',
    'consultarPermisosFarmacia',
  ],
  tipos: [
    'consultarTiposReporte',
    'consultarCatalogoReportes',
    'obtenerTiposReporte',
    'consultarConfiguracionReportes',
  ],
  estados: [
    'consultarEstadosReportes',
    'consultarEstadosReporte',
    'obtenerEstadosReportes',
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
  generar: [
    'generarReporteFarmacia',
    'generarReporte',
    'consultarReporteFarmacia',
    'consultarReporte',
    'obtenerReporte',
  ],
  vistaPrevia: [
    'vistaPreviaReporteFarmacia',
    'vistaPreviaReporte',
    'previsualizarReporte',
    'obtenerVistaPreviaReporte',
  ],
  exportar: [
    'exportarReporteFarmacia',
    'exportarReporte',
    'generarExportacionReporte',
    'solicitarExportacionReporte',
  ],
  historial: [
    'consultarHistorialReportesFarmacia',
    'consultarHistorialReportes',
    'obtenerHistorialReportes',
    'listarReportesGenerados',
  ],
  descargarHistorial: [
    'consultarReporteGenerado',
    'obtenerReporteGenerado',
    'descargarReporteGenerado',
    'descargarArchivoReporte',
    'consultarArchivoReporte',
  ],
});

/**
 * Operación independiente por informe. Aunque varias comparten el mismo método
 * genérico de conexión, nunca comparten reglas: cada una declara su operación,
 * su inventario, sus orígenes y sus banderas de exclusión.
 */
const TIPOS_REPORTE = Object.freeze({
  INVENTARIO_MAYOR: {
    etiqueta: 'Inventario Mayor',
    operacion: 'GENERAR_REPORTE_INVENTARIO_MAYOR',
    codigo: 'INVENTARIO_MAYOR',
    inventarioFijo: 'MAYOR',
    sensible: false,
    filtros: {
      inventario: true, medicamento: true, lote: true, codigo: true,
      procedencia: true, fechas: true, tipoMovimiento: false,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      soloInventarioMayor: true,
      incluirCantidadesDetal: false,
      mostrarCantidadPorLote: true,
      excluirTransferenciasInternasDelTotal: true,
    }),
  },
  INVENTARIO_DETAL: {
    etiqueta: 'Inventario Detal',
    operacion: 'GENERAR_REPORTE_INVENTARIO_DETAL',
    codigo: 'INVENTARIO_DETAL',
    inventarioFijo: 'DETAL',
    sensible: false,
    filtros: {
      inventario: true, medicamento: true, lote: true, codigo: true,
      procedencia: true, fechas: true, tipoMovimiento: false,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      soloInventarioDetal: true,
      incluirCantidadesMayor: false,
      mostrarCantidadPorLote: true,
      excluirTransferenciasInternasDelTotal: true,
    }),
  },
  INVENTARIO_CONSOLIDADO: {
    etiqueta: 'Inventario Consolidado',
    operacion: 'GENERAR_REPORTE_INVENTARIO_CONSOLIDADO',
    codigo: 'INVENTARIO_CONSOLIDADO',
    inventarioFijo: 'CONSOLIDADA',
    sensible: false,
    requiereBackend: 'consolidada',
    filtros: {
      inventario: true, medicamento: true, lote: true, codigo: true,
      procedencia: true, fechas: true, tipoMovimiento: false,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      integrarMayorYDeta: true,
      usarSaldosConsolidadosBackend: true,
      noDuplicarExistencias: true,
      contabilizarTransferenciasComoEntradaExterna: false,
      incrementarInventarioGlobalConTransferencias: false,
      duplicarTransferenciasEnTotales: false,
    }),
  },
  RECEPCIONES: {
    etiqueta: 'Recepciones',
    operacion: 'GENERAR_REPORTE_RECEPCIONES',
    codigo: 'RECEPCIONES',
    sensible: false,
    filtros: {
      inventario: false, medicamento: true, lote: true, codigo: true,
      procedencia: true, fechas: true, tipoMovimiento: true,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      origen: 'RECEPCION_ORDINARIA',
      excluirDonaciones: true,
      excluirTransferenciasInternas: true,
      soloRecepcionesConfirmadas: true,
    }),
  },
  DONACIONES: {
    etiqueta: 'Donaciones',
    operacion: 'GENERAR_REPORTE_DONACIONES',
    codigo: 'DONACIONES',
    sensible: false,
    filtros: {
      inventario: false, medicamento: true, lote: true, codigo: true,
      procedencia: true, fechas: true, tipoMovimiento: true,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      origen: 'DONACION',
      excluirRecepcionesOrdinarias: true,
      vincularEntradaMayorUnicaVez: true,
      noDuplicarDonacion: true,
      conservarVinculoUnicoConEntradaMayor: true,
    }),
  },
  TRANSFERENCIAS_MAYOR_DETAL: {
    etiqueta: 'Transferencias Mayor → Detal',
    operacion: 'GENERAR_REPORTE_TRANSFERENCIAS_MAYOR_DETAL',
    codigo: 'TRANSFERENCIAS_MAYOR_DETAL',
    sensible: false,
    filtros: {
      inventario: false, medicamento: true, lote: true, codigo: true,
      procedencia: false, fechas: true, tipoMovimiento: true,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      inventarioOrigen: 'MAYOR',
      inventarioDestino: 'DETAL',
      tipoMovimientoFijo: 'TRANSFERENCIA',
      contabilizarComoEntradaExterna: false,
      incrementarInventarioGlobal: false,
      duplicarEnRecepcionesODonaciones: false,
    }),
  },
  MEDICAMENTOS_ENTREGADOS: {
    etiqueta: 'Medicamentos entregados',
    operacion: 'GENERAR_REPORTE_MEDICAMENTOS_ENTREGADOS',
    codigo: 'MEDICAMENTOS_ENTREGADOS',
    sensible: false,
    filtros: {
      inventario: false, medicamento: true, lote: true, codigo: true,
      procedencia: false, fechas: true, tipoMovimiento: false,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      soloEntregasEfectivas: true,
      usarEstadosDefinitivosBackend: true,
      excluirOperacionesPendientes: true,
      excluirEntregasNoConfirmadas: true,
      excluirRegistrosAnulados: true,
      excluirRegistrosQueNoRepresentenEntrega: false,
      noInterpretarCualquierSalidaComoEntrega: true,
    }),
  },
  MOVIMIENTOS_KARDEX: {
    etiqueta: 'Movimientos y Kardex',
    operacion: 'GENERAR_REPORTE_MOVIMIENTOS_KARDEX',
    codigo: 'MOVIMIENTOS_KARDEX',
    sensible: false,
    filtros: {
      inventario: true, medicamento: true, lote: true, codigo: true,
      procedencia: false, fechas: true, tipoMovimiento: true,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      soloLectura: true,
      saldosProporcionadosValidadosPorBackend: true,
      reconstruirSaldosEnNavegador: false,
      modificarMovimientosConfirmados: false,
    }),
  },
  TRATAMIENTOS: {
    etiqueta: 'Tratamientos',
    operacion: 'GENERAR_REPORTE_TRATAMIENTOS',
    codigo: 'TRATAMIENTOS',
    sensible: true,
    filtros: {
      inventario: false, medicamento: true, lote: false, codigo: true,
      procedencia: false, fechas: true, tipoMovimiento: false,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      moduloOrigen: 'TRATAMIENTOS',
      soloRegistrosAutorizados: true,
      respetarModeloDatosReal: true,
      generarDatosClinicos: false,
      generarRecomendaciones: false,
      generarProtocolos: false,
      generarAlertasDiaDiez: false,
      mostrarSoloDatosNecesarios: true,
    }),
  },
  CONTROL_INSULINA: {
    etiqueta: 'Control de Insulina',
    operacion: 'GENERAR_REPORTE_CONTROL_INSULINA',
    codigo: 'CONTROL_INSULINA',
    sensible: true,
    filtros: {
      inventario: false, medicamento: true, lote: true, codigo: true,
      procedencia: false, fechas: true, tipoMovimiento: false,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      moduloOrigen: 'CONTROL_INSULINA',
      soloRegistrosAutorizados: true,
      respetarModeloDatosReal: true,
      generarDatosClinicos: false,
      generarDosis: false,
      generarRecomendaciones: false,
      generarProtocolos: false,
      mostrarSoloDatosNecesarios: true,
    }),
  },
  CIERRE_MENSUAL: {
    etiqueta: 'Cierre mensual',
    operacion: 'GENERAR_REPORTE_CIERRE_MENSUAL',
    codigo: 'CIERRE_MENSUAL',
    sensible: false,
    filtros: {
      inventario: false, medicamento: false, lote: false, codigo: false,
      procedencia: false, fechas: true, tipoMovimiento: true,
      usuario: true, estado: true,
    },
    reglas: Object.freeze({
      incluirInventarioInicial: true,
      incluirEntradas: true,
      incluirSalidas: true,
      incluirAjustesAutorizados: true,
      incluirExistenciaFinal: true,
      incluirEstadoCierre: true,
      heredarExistenciaFinalComoInventarioInicialSiguiente: true,
      noCrearDosSaldosParaMismaExistencia: true,
      noModificarPeriodosCerrados: true,
      reaperturaSoloBackend: true,
      registrarBitacoraEnBackend: true,
    }),
  },
});

const IDS = Object.freeze({
  mensaje: 'mensaje-reportes',
  formFiltros: 'form-filtros-reportes',
  tipoReporte: 'selector-tipo-reporte',
  inventario: 'selector-inventario-reporte',
  medicamento: 'campo-medicamento-reporte',
  lote: 'campo-lote-reporte',
  codigo: 'campo-codigo-reporte',
  procedencia: 'campo-procedencia-reporte',
  periodo: 'selector-periodo-reporte',
  fechaInicio: 'campo-fecha-inicio-reporte',
  fechaFin: 'campo-fecha-fin-reporte',
  tipoMovimiento: 'campo-tipo-movimiento-reporte',
  usuario: 'campo-usuario-reporte',
  estado: 'campo-estado-reporte',
  btnVistaPrevia: 'btn-vista-previa-reporte',
  btnGenerar: 'btn-generar-reporte',
  btnLimpiar: 'btn-limpiar-reporte',
  btnPdf: 'btn-exportar-pdf',
  btnExcel: 'btn-exportar-excel',
  btnCsv: 'btn-exportar-csv',
  resultados: 'area-resultados-reporte',
  titulo: 'reporte-titulo',
  tipo: 'reporte-tipo',
  periodoResultado: 'reporte-periodo',
  fechaGeneracion: 'reporte-fecha-generacion',
  parametros: 'reporte-parametros',
  resumen: 'resumen-reporte',
  tabla: 'tabla-resultados-reporte',
  thead: 'encabezado-resultados-reporte',
  totales: 'totales-reporte',
  paginacion: 'paginacion-reporte',
  seccionHistorial: 'seccion-historial-reportes',
  tablaHistorial: 'tabla-historial-reportes',
  paginacionHistorial: 'paginacion-historial-reportes',
  modal: 'modal-vista-previa-reporte',
  modalCerrar: 'modal-vista-previa-cerrar',
  modalAceptar: 'modal-vista-previa-aceptar',
  modalEstado: 'modal-vista-previa-estado-carga',
  modalContenido: 'vista-previa-reporte-contenido',
});

const FORMATOS = Object.freeze({ pdf: 'PDF', excel: 'EXCEL', csv: 'CSV' });
const GRUPOS_FILTRO = Object.freeze({
  codigo: 'grupo-codigo-reporte',
  procedencia: 'grupo-procedencia-reporte',
  tipoMovimiento: 'grupo-tipo-movimiento-reporte',
  periodo: 'grupo-periodo-reporte',
  fechas: 'grupo-fechas-reporte',
  usuario: 'grupo-usuario-reporte',
  estado: 'grupo-estado-reporte',
  medicamento: 'grupo-medicamento-reporte',
  lote: 'grupo-lote-reporte',
});

/** Claves que sólo pueden mostrarse si el backend autoriza datos personales. */
const EXPRESION_DATOS_PERSONALES = /^(paciente|nombrepaciente|identidad|cedula|dni|telefono|correo|email|direccion|fechanacimiento|edad|sexo|diagnostico|dosis|posologia|frecuencia|recomendacion|protocolo)/i;
const EXPRESION_USUARIO = /(usuario|responsable|operador|auditor|generadoPor|registradoPor)/i;

function datoAutorizado(clave) {
  const texto = normalizarTexto(clave);
  if (EXPRESION_USUARIO.test(texto) && estado.permisos.puedeVerUsuarios !== true) return false;
  if (EXPRESION_DATOS_PERSONALES.test(texto) && estado.permisos.puedeVerDatosPersonales !== true) return false;
  return true;
}

const ETIQUETAS_COLUMNAS = Object.freeze({
  id: 'Identificador', identificador: 'Identificador', folio: 'Folio',
  codigo: 'Código', codigoMedicamento: 'Código', nombre: 'Nombre',
  medicamento: 'Medicamento', nombreMedicamento: 'Medicamento',
  presentacion: 'Presentación', lote: 'Lote', numeroLote: 'Lote',
  cantidad: 'Cantidad', cantidadEntregada: 'Cantidad entregada',
  cantidadRecibida: 'Cantidad recibida', existencia: 'Existencia',
  saldo: 'Saldo', saldoFinal: 'Saldo final', vencimiento: 'Vencimiento',
  fechaVencimiento: 'Vencimiento', fecha: 'Fecha', fechaEfectiva: 'Fecha efectiva',
  fechaEntrega: 'Fecha de entrega', fechaRegistro: 'Fecha de registro',
  fechaGeneracion: 'Fecha de generación', periodo: 'Período',
  procedencia: 'Procedencia', entidadDonante: 'Entidad donante',
  documento: 'Documento', referencia: 'Referencia',
  tipoMovimiento: 'Tipo de movimiento', inventario: 'Inventario',
  inventarioOrigen: 'Inventario de origen', inventarioDestino: 'Inventario de destino',
  usuario: 'Usuario', responsable: 'Responsable', estado: 'Estado',
  estadoEntrega: 'Estado de entrega', observaciones: 'Observaciones',
  descripcion: 'Descripción', detalle: 'Detalle',
  inventarioInicial: 'Inventario inicial', entradas: 'Entradas',
  salidas: 'Salidas', ajustes: 'Ajustes autorizados',
  existenciaFinal: 'Existencia final', estadoCierre: 'Estado del cierre',
  tipoReporte: 'Tipo de reporte', formato: 'Formato',
});

const estado = {
  conexion: null,
  conexionDisponible: false,
  usuario: null,
  rol: '',
  departamento: '',
  accesoAutorizado: false,
  generando: false,
  exportando: false,
  consultandoHistorial: false,
  permisos: {
    puedeConsultar: null,
    puedeExportar: null,
    puedeVistaPrevia: null,
    puedeHistorial: null,
    puedeVerUsuarios: null,
    puedeVerDatosPersonales: null,
    contextoFarmacia: null,
    formatos: [],
    tipos: {},
    tiposPermitidos: null,
  },
  capacidades: {
    tipos: {},
    tiposPermitidos: null,
    soporteConsolidada: null,
    soporteSemana: null,
    soporteVistaPrevia: null,
    soporteHistorial: null,
    formatos: [],
  },
  catalogos: { estados: [] },
  seleccion: { medicamento: null, lote: null },
  listas: { medicamento: null, lote: null },
  reporteActual: null,
  paginacion: { pagina: 1, total: 0, totalPaginas: 1, tamano: TAMANO_PAGINA },
  historial: { items: [], pagina: 1, total: 0, totalPaginas: 1, tamano: TAMANO_PAGINA },
  ultimoError: null,
};

const dom = {};

/* -------------------------------------------------------------------------- */
/* Utilidades DOM y formato                                                   */
/* -------------------------------------------------------------------------- */

function $(id) {
  return base.obtenerElementoPorId(id) || document.getElementById(id);
}

function cacheDom() {
  Object.values(IDS).forEach((id) => {
    if (!dom[id]) dom[id] = $(id);
  });
  Object.values(GRUPOS_FILTRO).forEach((id) => {
    if (!dom[id]) dom[id] = $(id);
  });
  dom.tbody = dom[IDS.tabla]?.querySelector('tbody') || null;
  dom.thead = dom[IDS.thead] || dom[IDS.tabla]?.querySelector('thead') || null;
  dom.historialTbody = dom[IDS.tablaHistorial]?.querySelector('tbody') || null;
  dom.modalDialogo = dom[IDS.modal]?.querySelector('.app-modal__dialogo') || null;
  dom.tarjetasTipo = Array.from(document.querySelectorAll('[data-app-reportes-tipo]'));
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
    const valor = obj[clave];
    if (valor !== undefined && valor !== null && valor !== '') return valor;
    if (valor === 0 || valor === false) return valor;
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

function formatearValorCelda(valor) {
  if (valor === null || valor === undefined || valor === '') return '—';
  if (Array.isArray(valor)) {
    return valor.map(formatearValorCelda).filter((texto) => texto !== '—').join(', ') || '—';
  }
  if (esObjeto(valor)) {
    const texto = Object.values(valor)
      .map(formatearValorCelda)
      .filter((parte) => parte !== '—')
      .join(' · ');
    return texto || '—';
  }
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  return normalizarTexto(valor) || '—';
}

function normalizarClaveEstado(valor) {
  return normalizarTexto(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function claseEstado(valor) {
  const clave = normalizarClaveEstado(valor);
  const conformes = new Set([
    'confirmado', 'confirmada', 'conforme', 'entregado', 'entregada', 'activo',
    'activa', 'cerrado', 'cerrada', 'aprobado', 'aprobada', 'autorizado',
    'autorizada', 'correcto', 'correcta',
  ]);
  const pendientes = new Set([
    'pendiente', 'pendiente-revision', 'en-revision', 'revision', 'borrador',
    'abierto', 'abierta', 'sin-confirmar', 'no-confirmado', 'no-confirmada',
  ]);
  const anulados = new Set([
    'anulado', 'anulada', 'cancelado', 'cancelada', 'inactivo', 'inactiva',
    'rechazado', 'rechazada',
  ]);
  if (conformes.has(clave)) return 'app-farmacia-reportes-estado--conforme';
  if (pendientes.has(clave)) return 'app-farmacia-reportes-estado--pendiente';
  if (anulados.has(clave)) return 'app-farmacia-reportes-estado--anulado';
  return 'app-farmacia-reportes-estado--informacion';
}

function crearElemento(etiqueta, opciones = {}) {
  return base.crearElemento(etiqueta, opciones);
}

function crearBoton(texto, clases = 'app-btn app-btn--secundario app-btn--sm', manejador = null) {
  const boton = crearElemento('button', {
    texto,
    clases,
    atributos: { type: 'button' },
  });
  if (typeof manejador === 'function') boton.addEventListener('click', manejador);
  return boton;
}

function establecerTexto(id, valor) {
  const elemento = typeof id === 'string' ? $(id) : id;
  if (!elemento) return;
  elemento.textContent = formatearTexto(valor);
}

function limpiarContenedorMensajes() {
  if (!dom[IDS.mensaje]) return;
  base.limpiarMensajes(dom[IDS.mensaje]);
}

function mostrarMensaje(tipo, texto, opciones = {}) {
  if (!dom[IDS.mensaje]) return;
  if (opciones.reemplazar !== false) limpiarContenedorMensajes();
  base.mostrarMensaje(texto, {
    tipo,
    contenedor: dom[IDS.mensaje],
    reemplazar: false,
    duracion: 0,
  });
  if (dom[IDS.mensaje]?.dataset) {
    dom[IDS.mensaje].dataset.tipo = tipo;
    dom[IDS.mensaje].dataset.estado = tipo;
  }
}

function mostrarError(texto, opciones = {}) { mostrarMensaje('error', texto, opciones); }
function mostrarExito(texto, opciones = {}) { mostrarMensaje('exito', texto, opciones); }
function mostrarInfo(texto, opciones = {}) { mostrarMensaje('info', texto, opciones); }
function mostrarAdvertencia(texto, opciones = {}) { mostrarMensaje('advertencia', texto, opciones); }

function establecerEstadoResultados(estadoResultado) {
  if (!dom[IDS.resultados]) return;
  dom[IDS.resultados].dataset.appReportesEstado = estadoResultado;
}

function limpiarTabla(
  columnas = 6,
  titulo = 'No hay datos para mostrar',
  texto = 'El backend no devolvió registros para los filtros seleccionados.'
) {
  if (!dom.tbody) return;
  const fila = crearElemento('tr', { clases: 'app-tabla__fila' });
  const celda = crearElemento('td', {
    clases: 'app-tabla__celda app-tabla__celda--estado',
    atributos: { colspan: String(columnas) },
  });
  const contenedor = crearElemento('div', { clases: 'app-tabla__estado-vacio' });
  contenedor.append(
    crearElemento('p', {
      clases: 'app-tabla__estado-vacio-titulo',
      texto: titulo,
    }),
    crearElemento('p', {
      clases: 'app-tabla__estado-vacio-texto',
      texto,
    })
  );
  celda.append(contenedor);
  fila.append(celda);
  dom.tbody.replaceChildren(fila);
}

function limpiarResultados(
  mensaje = 'Seleccione un tipo de reporte, ajuste los filtros y consulte los registros reales del sistema.'
) {
  establecerTexto(IDS.titulo, '—');
  establecerTexto(IDS.tipo, '—');
  establecerTexto(IDS.periodoResultado, '—');
  establecerTexto(IDS.fechaGeneracion, '—');
  establecerTexto(IDS.parametros, '—');
  if (dom[IDS.resumen]) {
    dom[IDS.resumen].replaceChildren(crearElemento('p', {
      clases: 'app-farmacia-reportes-nota',
      texto: 'El resumen se mostrará cuando el backend devuelva el reporte solicitado.',
    }));
  }
  limpiarTabla(6, 'No hay reporte generado', mensaje);
  if (dom[IDS.totales]) {
    dom[IDS.totales].replaceChildren(crearElemento('p', {
      clases: 'app-farmacia-reportes-nota',
      texto: 'Los totales se mostrarán cuando el backend los proporcione para el reporte consultado.',
    }));
  }
  if (dom[IDS.paginacion]) dom[IDS.paginacion].replaceChildren();
  establecerEstadoResultados('vacio');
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
    console.warn('[reportes] Dependencia de conexión no disponible:', MODULO_CONEXION, error);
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
  return metodo.fn(...args);
}

function extraerLista(respuesta, claves = []) {
  if (Array.isArray(respuesta)) return respuesta;
  if (!esObjeto(respuesta)) return [];
  const candidatos = [
    ...claves,
    'resultados', 'filas', 'registros', 'items', 'data', 'contenido',
    'content', 'lista', 'rows', 'reportes', 'historial',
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

function extraerObjeto(respuesta) {
  if (!esObjeto(respuesta)) return respuesta ?? null;
  if (Array.isArray(respuesta.data)) return respuesta;
  if (esObjeto(respuesta.data)) return respuesta.data;
  if (esObjeto(respuesta.resultado)) return respuesta.resultado;
  if (esObjeto(respuesta.reporte)) return respuesta.reporte;
  return respuesta;
}

function extraerPaginacion(respuesta) {
  const objeto = extraerObjeto(respuesta);
  const fuente = valorDe(objeto, ['paginacion', 'pagination'], objeto) || {};
  const pagina = Math.max(1, aEntero(valorDe(fuente, ['pagina', 'page', 'numeroPagina'], 1), 1));
  const total = Math.max(0, aEntero(valorDe(
    fuente,
    ['total', 'totalRegistros', 'totalElementos', 'count'],
    valorDe(objeto, ['total', 'totalRegistros', 'totalElementos'], 0)
  ), 0));
  const totalPaginas = Math.max(1, aEntero(valorDe(
    fuente,
    ['totalPaginas', 'paginas', 'pages'],
    1
  ), 1));
  return { pagina, total, totalPaginas };
}

function identificadorUsuario() {
  return valorDe(estado.usuario, ['id', 'idUsuario', 'usuarioId'], null);
}

function contextoBackend(adicional = {}) {
  const idUsuario = identificadorUsuario();
  return {
    modulo: 'FARMACIA',
    subsistema: 'REPORTES',
    operacion: 'CONSULTA_REPORTES',
    usuario: idUsuario === null ? null : { id: idUsuario },
    usuarioId: idUsuario,
    rol: estado.rol,
    departamento: estado.departamento,
    superadmin: esSuperAdmin(),
    contextoFarmacia: esFarmacia() || estado.permisos.contextoFarmacia === true,
    ruta: '/Frontend/Farmacia/Reportes/reportes.js',
    permitirFechasHistoricas: true,
    limitarFechasALaActual: false,
    incluirExtremosPeriodo: true,
    respetarZonaHorariaInstitucional: true,
    modificarFechasOriginales: false,
    calcularPeriodoEnBackend: true,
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

function bloquearInterfaz(bloquear) {
  if (dom[IDS.formFiltros]) {
    Array.from(dom[IDS.formFiltros].elements || []).forEach((elemento) => {
      if (bloquear) {
        elemento.disabled = true;
        elemento.setAttribute('aria-disabled', 'true');
      }
    });
  }
  [IDS.btnGenerar, IDS.btnVistaPrevia, IDS.btnPdf, IDS.btnExcel, IDS.btnCsv].forEach((id) => {
    if (!dom[id]) return;
    dom[id].disabled = bloquear;
    if (bloquear) dom[id].setAttribute('aria-disabled', 'true');
    else dom[id].removeAttribute('aria-disabled');
  });
  estado.listas.medicamento?.setDisabled(bloquear);
  estado.listas.lote?.setDisabled(bloquear || !estado.seleccion.medicamento);
}

async function verificarAcceso() {
  try {
    if (typeof controlSesion.verificarSesionAntesDeAcceder === 'function') {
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

    if ((esAlmacen() && !esSuperAdmin()) ||
        (!rolFarmacia() && !(esSuperAdmin() && permisoVisualFarmacia))) {
      mostrarError('Acceso denegado. Este módulo es exclusivo de Farmacia o de SuperAdmin en contexto autorizado de Farmacia.');
      bloquearInterfaz(true);
      return false;
    }

    const permisosOk = await consultarPermisos();
    if (!permisosOk) return false;

    if (esSuperAdmin() && estado.permisos.contextoFarmacia !== true) {
      mostrarError('El usuario SuperAdmin no cuenta con contexto autorizado de Farmacia confirmado por el backend.');
      bloquearInterfaz(true);
      return false;
    }

    if (estado.permisos.puedeConsultar === false) {
      mostrarError('El backend no autoriza la consulta de reportes para este usuario.');
      bloquearInterfaz(true);
      return false;
    }

    estado.accesoAutorizado = true;
    return true;
  } catch (error) {
    estado.ultimoError = error;
    console.error('[reportes] Error de sesión/acceso:', error);
    mostrarError(mensajeDeError(error));
    bloquearInterfaz(true);
    return false;
  }
}

function extraerFormatos(desde) {
  const formatos = new Set();
  const fuentes = [
    desde?.formatosExportacion, desde?.formatosPermitidos,
    desde?.formatosAdmitidos, desde?.formatos,
  ];
  for (const fuente of fuentes) {
    if (!fuente) continue;
    if (Array.isArray(fuente)) {
      fuente.forEach((item) => {
        const objeto = esObjeto(item) ? item : { formato: item };
        if (objeto.autorizado === false || objeto.permitido === false || objeto.habilitado === false) return;
        const texto = normalizarTexto(valorDe(objeto, ['formato', 'codigo', 'nombre', 'id'], item)).toLowerCase();
        const clave = texto === 'xlsx' || texto === 'excel' ? 'excel' : texto;
        if (FORMATOS[clave]) formatos.add(clave);
      });
    } else if (esObjeto(fuente)) {
      Object.entries(fuente).forEach(([clave, valor]) => {
        const normalizado = normalizarTexto(clave).toLowerCase();
        if (!FORMATOS[normalizado] || valor !== true) return;
        formatos.add(normalizado);
      });
    }
  }
  return Array.from(formatos);
}

function extraerTipos(desde) {
  const tipos = {};
  const fuentes = [
    desde?.permisosPorReporte, desde?.reportesPermitidos, desde?.tiposPermitidos,
    desde?.reportes, desde?.tipos,
  ];
  for (const fuente of fuentes) {
    if (!fuente) continue;
    if (Array.isArray(fuente)) {
      fuente.forEach((item) => {
        if (typeof item === 'string') {
          tipos[item.toUpperCase()] = true;
        } else if (esObjeto(item)) {
          const codigo = normalizarTexto(valorDe(item, ['tipoReporte', 'codigo', 'id', 'tipo'], '')).toUpperCase();
          if (!codigo) return;
          tipos[codigo] = item;
        }
      });
    } else if (esObjeto(fuente)) {
      Object.entries(fuente).forEach(([clave, valor]) => {
        tipos[normalizarTexto(clave).toUpperCase()] = valor;
      });
    }
  }
  return tipos;
}

function extraerListaPermitidos(desde) {
  for (const clave of ['tiposPermitidos', 'reportesPermitidos', 'tiposAutorizados', 'reportesAutorizados']) {
    const fuente = desde?.[clave];
    if (Array.isArray(fuente)) {
      return fuente.map((item) => typeof item === 'string'
        ? item.toUpperCase()
        : normalizarTexto(valorDe(item, ['tipoReporte', 'codigo', 'id', 'tipo'], '')).toUpperCase()
      ).filter(Boolean);
    }
  }
  return null;
}

async function consultarPermisos() {
  try {
    const respuesta = await invocarConexion('permisos', contextoBackend({
      operacion: 'CONSULTA_PERMISOS_REPORTES',
    }));
    const objeto = extraerObjeto(respuesta) || {};

    const puedeConsultar = valorDe(
      objeto,
      ['puedeConsultar', 'puedeConsultarReportes', 'puedeGenerarReportes'],
      undefined
    );
    if (puedeConsultar !== undefined) estado.permisos.puedeConsultar = Boolean(puedeConsultar);
    const puedeExportar = valorDe(
      objeto,
      ['puedeExportar', 'puedeExportarReportes', 'puedeGenerarArchivos'],
      undefined
    );
    if (puedeExportar !== undefined) estado.permisos.puedeExportar = Boolean(puedeExportar);
    const puedeVistaPrevia = valorDe(
      objeto,
      ['puedeVistaPrevia', 'puedePrevisualizar', 'puedeVistaPreviaReportes'],
      undefined
    );
    if (puedeVistaPrevia !== undefined) estado.permisos.puedeVistaPrevia = Boolean(puedeVistaPrevia);
    const puedeHistorial = valorDe(
      objeto,
      ['puedeHistorial', 'puedeVerHistorial', 'puedeConsultarHistorial'],
      undefined
    );
    if (puedeHistorial !== undefined) estado.permisos.puedeHistorial = Boolean(puedeHistorial);
    if (objeto.contextoFarmacia !== undefined) estado.permisos.contextoFarmacia = Boolean(objeto.contextoFarmacia);

    const puedeVerUsuarios = valorDe(objeto, ['puedeVerUsuarios', 'puedeVerResponsables'], undefined);
    if (puedeVerUsuarios !== undefined) estado.permisos.puedeVerUsuarios = Boolean(puedeVerUsuarios);
    const puedeVerDatosPersonales = valorDe(
      objeto,
      ['puedeVerDatosPersonales', 'puedeVerInformacionSensible', 'puedeVerDatosClinicos'],
      undefined
    );
    if (puedeVerDatosPersonales !== undefined) {
      estado.permisos.puedeVerDatosPersonales = Boolean(puedeVerDatosPersonales);
    }

    const formatos = extraerFormatos(objeto);
    if (formatos.length) estado.permisos.formatos = formatos;
    const tipos = extraerTipos(objeto);
    if (Object.keys(tipos).length) estado.permisos.tipos = tipos;
    const permitidos = extraerListaPermitidos(objeto);
    if (permitidos) estado.permisos.tiposPermitidos = permitidos;

    if (esSuperAdmin() && estado.permisos.contextoFarmacia !== true) {
      mostrarError('El usuario SuperAdmin no cuenta con contexto autorizado de Farmacia para consultar reportes.');
      bloquearInterfaz(true);
      return false;
    }
    return true;
  } catch (error) {
    estado.ultimoError = error;
    mostrarAdvertencia('No se pudieron consultar los permisos de reportes. La interfaz no asume autorizaciones; el backend validará cada operación.', { reemplazar: false });
    estado.permisos.puedeConsultar = null;
    estado.permisos.puedeExportar = null;
    estado.permisos.puedeVistaPrevia = null;
    estado.permisos.puedeHistorial = null;
    estado.permisos.puedeVerUsuarios = null;
    estado.permisos.puedeVerDatosPersonales = null;
    estado.permisos.contextoFarmacia = null;
    return true;
  }
}

function esTipoAutorizado(tipoReporte) {
  const config = TIPOS_REPORTE[tipoReporte];
  if (!config) return false;
  const permitidos = estado.capacidades.tiposPermitidos || estado.permisos.tiposPermitidos;
  if (Array.isArray(permitidos) && !permitidos.includes(tipoReporte)) return false;
  const detalle = estado.capacidades.tipos[tipoReporte] ?? estado.permisos.tipos[tipoReporte];
  if (detalle === false) return false;
  if (detalle === true) return true;
  if (esObjeto(detalle)) {
    if (detalle.autorizado === false || detalle.permitido === false || detalle.disponible === false) return false;
    if (detalle.puedeConsultar === false) return false;
  }
  return true;
}

function esFlagTipoAutorizado(tipoReporte, clave) {
  const detalle = estado.capacidades.tipos[tipoReporte] ?? estado.permisos.tipos[tipoReporte];
  if (!esObjeto(detalle)) return null;
  if (detalle[clave] === false || detalle[clave] === true) return Boolean(detalle[clave]);
  if (esObjeto(detalle.permisos) && detalle.permisos[clave] !== undefined) {
    return Boolean(detalle.permisos[clave]);
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* Catálogos reales y configuración declarada por el backend                  */
/* -------------------------------------------------------------------------- */

function extraerConfiguracionTipos(respuesta) {
  const objeto = extraerObjeto(respuesta) || {};
  const tipos = extraerTipos(objeto);
  return {
    tipos,
    tiposPermitidos: extraerListaPermitidos(objeto),
    soporteConsolidada: valorDe(
      objeto,
      ['soporteConsolidada', 'admiteConsolidada', 'incluirConsolidada', 'consolidadaDisponible'],
      null
    ),
    soporteSemana: valorDe(
      objeto,
      ['soporteSemana', 'admiteSemana', 'periodoSemanaDisponible'],
      null
    ),
    soporteVistaPrevia: valorDe(
      objeto,
      ['soporteVistaPrevia', 'admiteVistaPrevia', 'vistaPreviaDisponible'],
      null
    ),
    soporteHistorial: valorDe(
      objeto,
      ['soporteHistorial', 'admiteHistorial', 'historialDisponible'],
      null
    ),
    formatos: extraerFormatos(objeto),
  };
}

async function cargarCatalogoBackend() {
  if (!resolverMetodo('tipos')) {
    mostrarAdvertencia('El backend no informó un catálogo de tipos de reporte. Los informes se enviarán igualmente y la autorización final será validada por el servidor.', { reemplazar: false });
    return;
  }
  try {
    const respuesta = await invocarConexion('tipos', contextoBackend({
      operacion: 'CATALOGO_TIPOS_REPORTE',
    }));
    const configuracion = extraerConfiguracionTipos(respuesta);
    estado.capacidades.tipos = configuracion.tipos;
    estado.capacidades.tiposPermitidos = configuracion.tiposPermitidos;
    estado.capacidades.soporteConsolidada = configuracion.soporteConsolidada === null
      ? null
      : Boolean(configuracion.soporteConsolidada);
    estado.capacidades.soporteSemana = configuracion.soporteSemana === null
      ? null
      : Boolean(configuracion.soporteSemana);
    estado.capacidades.soporteVistaPrevia = configuracion.soporteVistaPrevia === null
      ? null
      : Boolean(configuracion.soporteVistaPrevia);
    estado.capacidades.soporteHistorial = configuracion.soporteHistorial === null
      ? null
      : Boolean(configuracion.soporteHistorial);
    if (configuracion.formatos.length) {
      estado.capacidades.formatos = configuracion.formatos;
      estado.permisos.formatos = configuracion.formatos.filter(
        (formato) => estado.permisos.formatos.length === 0 || estado.permisos.formatos.includes(formato)
      );
    }
  } catch (error) {
    estado.ultimoError = error;
    mostrarAdvertencia('No se pudo consultar el catálogo real de reportes. No se habilitan capacidades adicionales y el backend validará cada solicitud.', { reemplazar: false });
  }
}

function normalizarEstadoItem(item) {
  if (typeof item === 'string') return { valor: item, etiqueta: item };
  if (!esObjeto(item)) return null;
  const valor = valorDe(item, ['valor', 'codigo', 'id', 'estado', 'nombre'], '');
  if (valor === '' || valor === null || valor === undefined) return null;
  return {
    valor,
    etiqueta: normalizarTexto(valorDe(item, ['etiqueta', 'descripcion', 'label', 'nombre'], valor)),
  };
}

async function cargarEstados() {
  const tipoReporte = normalizarTexto(dom[IDS.tipoReporte]?.value).toUpperCase();
  if (!dom[IDS.estado]) return;
  const placeholder = crearElemento('option', {
    texto: 'Todos los estados (según el backend)',
    atributos: { value: '' },
  });
  dom[IDS.estado].replaceChildren(placeholder);

  if (!tipoReporte || !resolverMetodo('estados')) return;

  try {
    const respuesta = await invocarConexion('estados', contextoBackend({
      operacion: 'CONSULTA_ESTADOS_REPORTE',
      tipoReporte,
    }));
    const estados = extraerLista(respuesta, ['estados', 'items'])
      .map(normalizarEstadoItem)
      .filter(Boolean);
    estado.catalogos.estados = estados;
    estados.forEach((item) => {
      dom[IDS.estado].append(crearElemento('option', {
        texto: item.etiqueta,
        atributos: { value: item.valor },
      }));
    });
    if (!estados.length) {
      mostrarAdvertencia('El backend no devolvió estados para este tipo de reporte. Se conserva únicamente la opción "Todos los estados".', { reemplazar: false });
    }
  } catch (error) {
    estado.ultimoError = error;
    mostrarAdvertencia('No se pudieron consultar los estados reales del reporte. No se agregaron opciones locales.', { reemplazar: false });
  }
}

/* -------------------------------------------------------------------------- */
/* Listas buscables conectadas al backend                                     */
/* -------------------------------------------------------------------------- */

function obtenerIdMedicamento(item) {
  return valorDe(item, ['id', 'idMedicamento', 'medicamentoId', 'codigo', 'codigoMedicamento'], null);
}

function obtenerIdLote(item) {
  return valorDe(item, ['id', 'idLote', 'loteId', 'numeroLote', 'lote', 'numero'], null);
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
    numeroLote: valorDe(item, ['numeroLote', 'lote', 'numero'], null),
  };
}

async function proveedorMedicamentos({ query } = {}) {
  try {
    const respuesta = await invocarConexion('medicamentos', contextoBackend({
      operacion: 'CONSULTA_MEDICAMENTOS_REPORTES',
      moduloOrigen: 'REPORTES',
      tipoReporte: normalizarTexto(dom[IDS.tipoReporte]?.value).toUpperCase(),
      busqueda: normalizarTexto(query),
      nombre: normalizarTexto(query),
      codigo: normalizarTexto(query),
      soloRegistrados: true,
    }));
    return extraerLista(respuesta, ['medicamentos', 'productos', 'items']);
  } catch (error) {
    estado.ultimoError = error;
    console.warn('[reportes] No se pudieron consultar medicamentos:', error);
    mostrarAdvertencia('No se pudo consultar el catálogo real de medicamentos. Verifique la conexión centralizada de Farmacia.', { reemplazar: false });
    return [];
  }
}

async function proveedorLotes({ query, contexto } = {}) {
  const medicamento = datosMedicamentoSeleccionado();
  if (!medicamento || medicamento.id === null || medicamento.id === undefined) return [];
  try {
    const respuesta = await invocarConexion('lotesPorMedicamento', contextoBackend({
      operacion: 'CONSULTA_LOTES_POR_MEDICAMENTO_REPORTES',
      medicamento,
      medicamentoId: medicamento.id,
      busqueda: normalizarTexto(query),
      soloRelacionados: true,
      contexto: contexto || {},
    }));
    return extraerLista(respuesta, ['lotes', 'items']);
  } catch (error) {
    estado.ultimoError = error;
    console.warn('[reportes] No se pudieron consultar lotes:', error);
    mostrarAdvertencia('No se pudieron consultar los lotes relacionados con el medicamento seleccionado.', { reemplazar: false });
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
  if (estado.seleccion.medicamento && estado.listas.lote) {
    estado.listas.lote.ejecutarBusqueda('');
  }
}

function alSeleccionarLote(item) {
  estado.seleccion.lote = item || null;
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
    getDetalle: (item) => valorDe(item, ['presentacion', 'descripcionPresentacion'], ''),
    onSeleccion: (item) => alSeleccionarMedicamento(item),
  });

  estado.listas.lote = listasBuscables.crearListaBuscable({
    elemento: dom[IDS.lote],
    tipo: 'lote',
    placeholder: 'Seleccione primero un medicamento…',
    disabled: true,
    buscarProvider: proveedorLotes,
    getId: (item) => obtenerIdLote(item),
    getLabel: (item) => normalizarTexto(valorDe(item, ['numeroLote', 'lote', 'numero'], 'Lote')),
    getCodigo: (item) => valorDe(item, ['codigoLote', 'codigoBarras', 'codigo'], ''),
    getDetalle: (item) => {
      const vencimiento = valorDe(item, ['fechaVencimiento', 'vencimiento'], '');
      return vencimiento ? `Vence: ${formatearTexto(vencimiento)}` : '';
    },
    onSeleccion: (item) => alSeleccionarLote(item),
  });
}

/* -------------------------------------------------------------------------- */
/* Filtros, visibilidad y validación                                          */
/* -------------------------------------------------------------------------- */

function establecerVisibilidad(elemento, visible) {
  if (!elemento) return;
  elemento.hidden = !visible;
  if (visible) elemento.removeAttribute('aria-hidden');
  else elemento.setAttribute('aria-hidden', 'true');
}

function configurarGrupo(id, visible) {
  const grupo = dom[id] || $(id);
  establecerVisibilidad(grupo, visible);
  if (!grupo) return;
  const controles = Array.from(grupo.querySelectorAll('input, select, textarea'));
  if (visible) {
    controles.forEach((control) => { control.disabled = false; });
    return;
  }
  controles.forEach((control) => {
    control.value = '';
    control.disabled = true;
  });
}

function actualizarCamposPorTipo() {
  const tipoReporte = normalizarTexto(dom[IDS.tipoReporte]?.value).toUpperCase();
  const config = TIPOS_REPORTE[tipoReporte];

  document.querySelectorAll('[data-app-reportes-tipos]').forEach((grupo) => {
    const tipos = normalizarTexto(grupo.dataset.appReportesTipos)
      .split(',')
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);
    establecerVisibilidad(grupo, tipos.includes(tipoReporte));
  });

  if (dom.tarjetasTipo?.length) {
    dom.tarjetasTipo.forEach((tarjeta) => {
      const seleccionada = normalizarTexto(tarjeta.dataset.appReportesTipo).toUpperCase() === tipoReporte;
      tarjeta.setAttribute('aria-selected', seleccionada ? 'true' : 'false');
      tarjeta.dataset.appReportesSeleccionado = seleccionada ? 'true' : 'false';
    });
  }

  if (!config) {
    Object.values(GRUPOS_FILTRO).forEach((id) => configurarGrupo(id, false));
    estado.listas.medicamento?.setDisabled(true);
    estado.listas.lote?.setDisabled(true);
    return;
  }

  if (config.inventarioFijo && dom[IDS.inventario]) {
    dom[IDS.inventario].value = config.inventarioFijo;
  }

  Object.entries(GRUPOS_FILTRO).forEach(([clave, id]) => {
    const visible = Boolean(config.filtros[clave]);
    if (id === GRUPOS_FILTRO.usuario) {
      configurarGrupo(id, visible && estado.permisos.puedeVerUsuarios === true);
      return;
    }
    if (id === GRUPOS_FILTRO.medicamento || id === GRUPOS_FILTRO.lote) {
      establecerVisibilidad(dom[id], visible);
      return;
    }
    configurarGrupo(id, visible);
  });

  Array.from(dom[IDS.tipoReporte]?.options || []).forEach((opcion) => {
    const codigo = normalizarTexto(opcion.value).toUpperCase();
    if (!codigo) return;
    opcion.disabled = !esTipoAutorizado(codigo) ||
      (TIPOS_REPORTE[codigo]?.requiereBackend === 'consolidada' &&
        estado.capacidades.soporteConsolidada === false);
  });

  const opcionConsolidada = dom[IDS.inventario]?.querySelector('option[value="CONSOLIDADA"]');
  if (opcionConsolidada) {
    opcionConsolidada.disabled = estado.capacidades.soporteConsolidada === false;
  }
  const opcionSemana = dom[IDS.periodo]?.querySelector('option[value="SEMANA"]');
  if (opcionSemana) {
    opcionSemana.disabled = estado.capacidades.soporteSemana === false;
  }

  estado.listas.medicamento?.setDisabled(!config.filtros.medicamento);
  estado.listas.lote?.setDisabled(
    !config.filtros.lote || !estado.seleccion.medicamento
  );
}

function capturarFiltros() {
  const valor = (id) => normalizarTexto(dom[id]?.value);
  const tipoReporte = valor(IDS.tipoReporte).toUpperCase();
  const config = TIPOS_REPORTE[tipoReporte];
  const filtros = {
    tipoReporte,
    periodo: valor(IDS.periodo).toUpperCase(),
    fechaInicio: valor(IDS.fechaInicio),
    fechaFinal: valor(IDS.fechaFin),
  };
  if (!config) return filtros;

  if (config.filtros.inventario) {
    filtros.inventario = config.inventarioFijo || valor(IDS.inventario);
  }
  if (config.filtros.medicamento) {
    const medicamento = datosMedicamentoSeleccionado();
    if (medicamento && medicamento.id !== null && medicamento.id !== undefined) {
      filtros.medicamento = medicamento;
      filtros.medicamentoId = medicamento.id;
    }
  }
  if (config.filtros.lote) {
    const lote = datosLoteSeleccionado();
    if (lote && lote.id !== null && lote.id !== undefined) {
      filtros.lote = lote;
      filtros.loteId = lote.id;
    }
  }
  if (config.filtros.codigo && valor(IDS.codigo)) filtros.codigo = valor(IDS.codigo);
  if (config.filtros.procedencia && valor(IDS.procedencia)) filtros.procedencia = valor(IDS.procedencia);
  if (config.filtros.tipoMovimiento && valor(IDS.tipoMovimiento)) {
    filtros.tipoMovimiento = valor(IDS.tipoMovimiento).toUpperCase();
  }
  if (config.filtros.usuario && estado.permisos.puedeVerUsuarios === true && valor(IDS.usuario)) {
    filtros.usuario = valor(IDS.usuario);
  }
  if (config.filtros.estado && valor(IDS.estado)) filtros.estado = valor(IDS.estado);
  return filtros;
}

function validarPeriodoFiltros(filtros) {
  const errores = [];
  const seleccionPeriodo = validaciones.validarSeleccion(filtros.periodo, {
    campo: 'periodo',
    etiqueta: 'el período del reporte',
    valoresPermitidos: ['DIA', 'SEMANA', 'MES', 'RANGO'],
  });
  if (!seleccionPeriodo.valido) {
    errores.push(validaciones.obtenerPrimerError(seleccionPeriodo)?.mensaje || 'El período seleccionado no es válido.');
    return errores;
  }

  if (filtros.periodo === 'SEMANA' && estado.capacidades.soporteSemana === false) {
    errores.push('El backend no admite actualmente los informes por semana.');
  }
  if (filtros.periodo === 'RANGO' && (!filtros.fechaInicio || !filtros.fechaFinal)) {
    errores.push('Para un rango personalizado debe indicar la fecha inicial y la fecha final.');
  }
  if (filtros.periodo !== 'RANGO' && !filtros.fechaInicio && !filtros.fechaFinal) {
    errores.push('Debe indicar al menos una fecha para el período seleccionado.');
  }

  if (filtros.fechaInicio || filtros.fechaFinal) {
    const inicio = filtros.fechaInicio || filtros.fechaFinal;
    const fin = filtros.fechaFinal || filtros.fechaInicio;
    const resultado = validaciones.validarPeriodo(inicio, fin, {
      campoInicio: 'fechaInicio',
      campoFin: 'fechaFinal',
      etiquetaInicio: 'fecha inicial',
      etiquetaFin: 'fecha final',
      obligatorio: true,
      permitirIguales: true,
    });
    if (!resultado.valido) {
      errores.push(validaciones.obtenerPrimerError(resultado)?.mensaje || 'El período consultado no es válido.');
    }
  }
  return errores;
}

function validarFiltros() {
  const errores = [];
  const filtros = capturarFiltros();
  const config = TIPOS_REPORTE[filtros.tipoReporte];

  const seleccionTipo = validaciones.validarSeleccion(filtros.tipoReporte, {
    campo: 'tipoReporte',
    etiqueta: 'el tipo de reporte',
    valoresPermitidos: Object.keys(TIPOS_REPORTE),
  });
  if (!seleccionTipo.valido) {
    errores.push(validaciones.obtenerPrimerError(seleccionTipo)?.mensaje || 'Debe seleccionar un tipo de reporte válido.');
    return errores;
  }
  if (!config) {
    errores.push('El tipo de reporte seleccionado no es válido.');
    return errores;
  }
  if (!estado.accesoAutorizado) {
    errores.push('Su sesión o autorización no permite consultar reportes.');
  }
  if (!esTipoAutorizado(filtros.tipoReporte)) {
    errores.push('El backend no autoriza este tipo de reporte para su usuario.');
  }
  if (config.requiereBackend === 'consolidada' && estado.capacidades.soporteConsolidada === false) {
    errores.push('La vista consolidada no está disponible según el backend.');
  }
  if (filtros.inventario === 'CONSOLIDADA' && estado.capacidades.soporteConsolidada === false) {
    errores.push('El backend no admite actualmente la vista consolidada de Farmacia.');
  }

  errores.push(...validarPeriodoFiltros(filtros));

  const camposTexto = [
    ['codigo', 'código'], ['procedencia', 'procedencia'], ['usuario', 'usuario responsable'],
    ['estado', 'estado'],
  ];
  camposTexto.forEach(([clave, etiqueta]) => {
    if (!filtros[clave]) return;
    const resultado = validaciones.validarTexto(filtros[clave], {
      campo: clave,
      etiqueta,
      obligatorio: false,
      maximo: 120,
    });
    if (!resultado.valido) {
      errores.push(validaciones.obtenerPrimerError(resultado)?.mensaje || `El filtro ${etiqueta} no es válido.`);
    }
  });

  return errores;
}

function construirSolicitud({
  pagina = 1,
  tamano = TAMANO_PAGINA,
  tipoReporte = null,
  filtros = null,
  contextoAdicional = {},
} = {}) {
  const filtresEfectivos = filtros || capturarFiltros();
  const codigo = tipoReporte || filtresEfectivos.tipoReporte;
  const config = TIPOS_REPORTE[codigo] || {};
  return contextoBackend({
    operacion: config.operacion || 'GENERAR_REPORTE',
    tipoReporte: codigo,
    nombreReporte: config.etiqueta || null,
    pagina,
    tamanoPagina: tamano,
    incluirTotales: true,
    incluirResumen: true,
    incluirPaginacion: true,
    filtros: filtresEfectivos,
    parametros: filtresEfectivos,
    ...config.reglas,
    ...contextoAdicional,
  });
}

/* -------------------------------------------------------------------------- */
/* Renderizado de resultados                                                  */
/* -------------------------------------------------------------------------- */

function obtenerFilas(respuesta) {
  return extraerLista(respuesta, ['resultados', 'filas', 'registros', 'items', 'detalle'])
    .filter((item) => esObjeto(item));
}

function obtenerColumnas(respuesta, filas) {
  const declaradas = valorDe(extraerObjeto(respuesta) || {}, [
    'columnas', 'encabezados', 'columns', 'campos', 'meta.columnas',
  ], null);
  const columnas = [];

  if (Array.isArray(declaradas)) {
    declaradas.forEach((item) => {
      if (typeof item === 'string') {
        columnas.push({ clave: item, etiqueta: ETIQUETAS_COLUMNAS[item] || item });
        return;
      }
      if (!esObjeto(item)) return;
      const clave = normalizarTexto(valorDe(item, ['clave', 'campo', 'key', 'id', 'nombre'], ''));
      if (!clave) return;
      columnas.push({
        clave,
        etiqueta: normalizarTexto(valorDe(item, ['etiqueta', 'titulo', 'label', 'descripcion'], ETIQUETAS_COLUMNAS[clave] || clave)),
      });
    });
  } else if (esObjeto(declaradas)) {
    Object.entries(declaradas).forEach(([clave, etiqueta]) => {
      columnas.push({
        clave,
        etiqueta: normalizarTexto(esObjeto(etiqueta)
          ? valorDe(etiqueta, ['etiqueta', 'titulo', 'label'], clave)
          : etiqueta),
      });
    });
  }

  if (!columnas.length && filas.length) {
    Object.keys(filas[0]).forEach((clave) => {
      columnas.push({ clave, etiqueta: ETIQUETAS_COLUMNAS[clave] || clave });
    });
  }

  return columnas.filter((columna) => datoAutorizado(columna.clave));
}

function crearCelda(texto, clave, esEstado) {
  const clases = ['app-tabla__celda'];
  const datos = {};
  if (/cantidad|total|saldo|existencia|entradas|salidas|ajustes/i.test(clave)) {
    clases.push('app-farmacia-reportes-celda-numero');
    datos.appReportesTipoCelda = 'cantidad';
  }
  if (/fecha|periodo|vencimiento/i.test(clave)) {
    clases.push('app-farmacia-reportes-celda-fecha');
    datos.appReportesTipoCelda = 'fecha';
  }
  if (esEstado) {
    clases.push('app-farmacia-reportes-estado', claseEstado(texto));
    datos.appReportesTipoCelda = 'estado';
  }
  return crearElemento('td', { clases, datos, texto });
}

function llenarTablaExistente(tabla, columnas, filas) {
  if (!tabla) return 0;
  const thead = tabla.querySelector('thead') || crearElemento('thead', {
    clases: 'app-tabla__encabezado',
  });
  const tbody = tabla.querySelector('tbody') || crearElemento('tbody', {
    clases: 'app-tabla__cuerpo',
  });
  const filaEncabezado = crearElemento('tr', { clases: 'app-tabla__fila' });
  columnas.forEach((columna) => {
    filaEncabezado.append(crearElemento('th', {
      clases: 'app-tabla__celda app-tabla__celda--encabezado',
      atributos: { scope: 'col' },
      texto: columna.etiqueta,
    }));
  });
  thead.replaceChildren(filaEncabezado);

  const cuerpo = filas.map((fila) => {
    const filaElemento = crearElemento('tr', { clases: 'app-tabla__fila' });
    columnas.forEach((columna) => {
      const valor = valorDe(fila, [columna.clave], '');
      const texto = formatearValorCelda(valor);
      filaElemento.append(crearCelda(texto, columna.clave, /estado/i.test(columna.clave)));
    });
    return filaElemento;
  });

  if (!cuerpo.length) {
    limpiarTabla(Math.max(1, columnas.length));
    return 0;
  }
  tbody.replaceChildren(...cuerpo);
  if (!thead.parentElement) tabla.prepend(thead);
  if (!tbody.parentElement) tabla.append(tbody);
  return cuerpo.length;
}

function crearTablaVistaPrevia(columnas, filas) {
  const tabla = crearElemento('table', {
    clases: 'app-tabla app-tabla--amplia app-farmacia-reportes-tabla',
  });
  llenarTablaExistente(tabla, columnas, filas);
  return tabla;
}

function tarjetaResumen(etiqueta, valor, datos = {}) {
  const articulo = crearElemento('article', {
    clases: 'app-tarjeta app-farmacia-reportes-inventario-item',
    datos,
  });
  articulo.append(
    crearElemento('div', {
      clases: 'app-tarjeta__cuerpo',
      hijos: [
        crearElemento('p', {
          clases: 'app-farmacia-reportes-inventario-etiqueta',
          texto: etiqueta,
        }),
        crearElemento('p', {
          clases: 'app-farmacia-reportes-inventario-valor',
          texto: formatearTexto(valor),
        }),
      ],
    })
  );
  return articulo;
}

function itemCierre(etiqueta, valor, clase) {
  return crearElemento('div', {
    clases: `app-farmacia-reportes-cierre-item ${clase}`,
    hijos: [
      crearElemento('p', {
        clases: 'app-farmacia-reportes-cierre-etiqueta',
        texto: etiqueta,
      }),
      crearElemento('p', {
        clases: 'app-farmacia-reportes-cierre-valor',
        texto: formatearTexto(valor),
      }),
    ],
  });
}

function renderizarResumen(respuesta, config) {
  if (!dom[IDS.resumen]) return;
  const objeto = extraerObjeto(respuesta) || {};
  const resumen = valorDe(objeto, ['resumen', 'indicadores'], null);

  if (config.codigo === 'INVENTARIO_CONSOLIDADO') {
    const consolidado = valorDe(objeto, [
      'inventarioConsolidado', 'consolidado', 'saldosConsolidados', 'saldos',
    ], resumen);
    const contenedor = crearElemento('div', { clases: 'app-farmacia-reportes-inventario' });
    const comparacion = crearElemento('div', { clases: 'app-farmacia-reportes-inventario-comparacion' });
    const fuente = esObjeto(consolidado) ? consolidado : {};
    const mayor = valorDe(fuente, ['mayor', 'inventarioMayor', 'saldoMayor'], '');
    const detal = valorDe(fuente, ['detal', 'inventarioDetal', 'saldoDetal'], '');
    const total = valorDe(fuente, ['total', 'consolidado', 'totalGeneral', 'existenciaTotal'], '');

    comparacion.append(
      tarjetaResumen('Inventario Mayor', mayor, { appReportesInventario: 'MAYOR' }),
      tarjetaResumen('Inventario Detal', detal, { appReportesInventario: 'DETAL' }),
      tarjetaResumen('Existencia consolidada del backend', total, { appReportesInventario: 'CONSOLIDADA' })
    );
    contenedor.append(
      comparacion,
      crearElemento('p', {
        clases: 'app-farmacia-reportes-inventario-nota',
        texto: 'Las transferencias internas Mayor → Detal no se contabilizan como entradas externas ni incrementan el inventario global.',
      })
    );
    dom[IDS.resumen].replaceChildren(contenedor);
    return;
  }

  if (config.codigo === 'CIERRE_MENSUAL') {
    const cierre = valorDe(objeto, ['cierre', 'cierreMensual', 'periodo'], resumen);
    const fuente = esObjeto(cierre) ? cierre : {};
    const inicial = valorDe(fuente, ['inventarioInicial', 'existenciaInicial', 'saldoInicial'], '');
    const entradas = valorDe(fuente, ['entradas', 'totalEntradas'], '');
    const salidas = valorDe(fuente, ['salidas', 'totalSalidas'], '');
    const ajustes = valorDe(fuente, ['ajustes', 'ajustesAutorizados', 'totalAjustes'], '');
    const final = valorDe(fuente, ['existenciaFinal', 'inventarioFinal', 'saldoFinal'], '');
    const siguiente = valorDe(fuente, ['inventarioInicialSiguiente', 'siguienteInventarioInicial'], final);
    const estadoCierre = valorDe(fuente, ['estado', 'estadoCierre'], '');

    const contenedor = crearElemento('div', { clases: 'app-farmacia-reportes-cierre' });
    const flujo = crearElemento('div', { clases: 'app-farmacia-reportes-cierre-flujo' });
    flujo.append(
      itemCierre('Inventario inicial', inicial, 'app-farmacia-reportes-cierre-item--inicial'),
      itemCierre('Entradas', entradas, 'app-farmacia-reportes-cierre-item--entradas'),
      itemCierre('Salidas', salidas, 'app-farmacia-reportes-cierre-item--salidas'),
      itemCierre('Ajustes autorizados', ajustes, 'app-farmacia-reportes-cierre-item--ajustes'),
      itemCierre('Existencia final', final, 'app-farmacia-reportes-cierre-item--final')
    );
    const siguienteItem = crearElemento('div', {
      clases: 'app-farmacia-reportes-cierre-siguiente',
      hijos: [
        crearElemento('p', {
          clases: 'app-farmacia-reportes-cierre-etiqueta',
          texto: 'Inventario inicial del período siguiente',
        }),
        crearElemento('p', {
          clases: 'app-farmacia-reportes-cierre-valor',
          texto: formatearTexto(siguiente),
        }),
      ],
    });
    const estadoItem = crearElemento('p', {
      clases: 'app-farmacia-reportes-cierre-estado',
      atributos: { 'data-estado': normalizarClaveEstado(estadoCierre) },
      texto: `Estado del período: ${formatearTexto(estadoCierre)}`,
    });
    contenedor.append(
      flujo,
      siguienteItem,
      estadoItem,
      crearElemento('p', {
        clases: 'app-farmacia-reportes-nota',
        texto: 'La existencia final informada por el backend es el inventario inicial del período siguiente; no se presentan dos saldos independientes para la misma existencia. Los períodos cerrados no se modifican desde esta pantalla.',
      })
    );
    dom[IDS.resumen].replaceChildren(contenedor);
    return;
  }

  if (esObjeto(resumen) && Object.keys(resumen).length) {
    const contenedor = crearElemento('div', { clases: 'app-farmacia-reportes-inventario' });
    const comparacion = crearElemento('div', { clases: 'app-farmacia-reportes-inventario-comparacion' });
    Object.entries(resumen).forEach(([clave, valor]) => {
      if (!datoAutorizado(clave)) return;
      comparacion.append(tarjetaResumen(
        ETIQUETAS_COLUMNAS[clave] || clave,
        valor,
        { appReportesTipoDato: normalizarClaveEstado(clave) }
      ));
    });
    contenedor.append(comparacion);
    dom[IDS.resumen].replaceChildren(contenedor);
    return;
  }

  dom[IDS.resumen].replaceChildren(crearElemento('p', {
    clases: 'app-farmacia-reportes-nota',
    texto: 'El backend no proporcionó un resumen adicional para el reporte consultado.',
  }));
}

function renderizarTotales(respuesta) {
  if (!dom[IDS.totales]) return;
  const objeto = extraerObjeto(respuesta) || {};
  const totales = valorDe(objeto, ['totales', 'resumen.totales'], null);
  const contenedor = crearElemento('div', { clases: 'app-farmacia-reportes-totales' });
  let agregados = 0;

  const agregar = (etiqueta, valor, clave = etiqueta) => {
    if (!datoAutorizado(clave)) return;
    if (valor === undefined || valor === null || valor === '') return;
    agregados += 1;
    contenedor.append(crearElemento('div', {
      clases: 'app-farmacia-reportes-total',
      hijos: [
        crearElemento('span', {
          clases: 'app-farmacia-reportes-total-etiqueta',
          texto: etiqueta,
        }),
        crearElemento('strong', {
          clases: 'app-farmacia-reportes-total-valor',
          texto: formatearTexto(valor),
        }),
      ],
    }));
  };

  if (Array.isArray(totales)) {
    totales.forEach((item) => {
      if (!esObjeto(item)) return;
      const etiqueta = normalizarTexto(valorDe(item, ['etiqueta', 'nombre', 'concepto'], 'Total'));
      const clave = valorDe(item, ['clave', 'campo', 'key'], etiqueta);
      agregar(etiqueta, valorDe(item, ['valor', 'total', 'cantidad'], ''), clave);
    });
  } else if (esObjeto(totales)) {
    Object.entries(totales).forEach(([clave, valor]) => {
      agregar(ETIQUETAS_COLUMNAS[clave] || clave, valor, clave);
    });
  }

  if (!agregados) {
    dom[IDS.totales].replaceChildren(crearElemento('p', {
      clases: 'app-farmacia-reportes-nota',
      texto: 'El backend no proporcionó totales para el reporte consultado.',
    }));
    return;
  }
  dom[IDS.totales].replaceChildren(contenedor);
}

function describirParametros(filtros) {
  const partes = [];
  if (filtros.tipoReporte) partes.push(`Tipo: ${TIPOS_REPORTE[filtros.tipoReporte]?.etiqueta || filtros.tipoReporte}`);
  if (filtros.inventario) partes.push(`Inventario: ${filtros.inventario}`);
  if (filtros.medicamentoId !== undefined) partes.push(`Medicamento: ${etiquetaMedicamento(filtros.medicamento || {})}`);
  if (filtros.loteId !== undefined) partes.push(`Lote: ${formatearTexto(valorDe(filtros.lote || {}, ['numeroLote', 'lote', 'numero'], filtros.loteId))}`);
  if (filtros.codigo) partes.push(`Código: ${filtros.codigo}`);
  if (filtros.procedencia) partes.push(`Procedencia: ${filtros.procedencia}`);
  if (filtros.periodo) partes.push(`Período solicitado: ${filtros.periodo}`);
  if (filtros.fechaInicio) partes.push(`Desde: ${filtros.fechaInicio}`);
  if (filtros.fechaFinal) partes.push(`Hasta: ${filtros.fechaFinal}`);
  if (filtros.tipoMovimiento) partes.push(`Movimiento: ${filtros.tipoMovimiento}`);
  if (filtros.usuario) partes.push(`Usuario: ${filtros.usuario}`);
  if (filtros.estado) partes.push(`Estado: ${filtros.estado}`);
  return partes.length ? partes.join(' · ') : 'Sin filtros adicionales informados por el backend.';
}

function renderizarMetadata(respuesta, config, filtros) {
  const objeto = extraerObjeto(respuesta) || {};
  const titulo = valorDe(objeto, ['titulo', 'nombre', 'nombreReporte'], null);
  establecerTexto(IDS.titulo, titulo === null
    ? `${config.etiqueta} (título no proporcionado por el backend)`
    : titulo);
  establecerTexto(IDS.tipo, valorDe(objeto, ['tipoReporteNombre', 'tipoReporteEtiqueta'], config.etiqueta));
  establecerTexto(IDS.periodoResultado, valorDe(objeto, [
    'periodo', 'periodoConsultado', 'rango', 'periodoTexto',
  ], `${filtros.fechaInicio || '—'} al ${filtros.fechaFinal || '—'}`));
  establecerTexto(IDS.fechaGeneracion, valorDe(objeto, [
    'fechaGeneracion', 'generadoEn', 'fechaGenerado', 'timestamp',
  ], '—'));
  establecerTexto(IDS.parametros, valorDe(objeto, [
    'parametrosTexto', 'filtrosTexto', 'descripcionParametros',
  ], describirParametros(filtros)));
}

function renderizarPaginacion(contenedor, paginacion, onIr) {
  if (!contenedor) return;
  const fragmento = document.createDocumentFragment();
  const pagina = Math.max(1, aEntero(paginacion.pagina, 1));
  const totalPaginas = Math.max(1, aEntero(paginacion.totalPaginas, 1));
  const total = Math.max(0, aEntero(paginacion.total, 0));

  const anterior = crearBoton('Anterior', 'app-btn app-btn--secundario app-btn--sm', () => onIr(pagina - 1));
  anterior.disabled = pagina <= 1;
  const siguiente = crearBoton('Siguiente', 'app-btn app-btn--secundario app-btn--sm', () => onIr(pagina + 1));
  siguiente.disabled = pagina >= totalPaginas;

  fragmento.append(
    anterior,
    crearElemento('span', {
      clases: 'app-farmacia-reportes-paginacion-info',
      texto: `Página ${pagina} de ${totalPaginas} · ${total} registros informados por el backend`,
    }),
    siguiente
  );
  contenedor.replaceChildren(fragmento);
}

function renderizarReporte(respuesta, config, filtros) {
  if (!respuesta) {
    throw new Error('El backend no devolvió información para el reporte solicitado.');
  }
  const filas = obtenerFilas(respuesta);
  const columnas = obtenerColumnas(respuesta, filas);
  const paginacion = extraerPaginacion(respuesta);

  renderizarMetadata(respuesta, config, filtros);
  renderizarResumen(respuesta, config);
  if (!columnas.length) {
    limpiarTabla(6, 'El backend no informó columnas', 'No hay información tabular disponible para el reporte solicitado.');
  } else {
    llenarTablaExistente(dom[IDS.tabla], columnas, filas);
  }
  renderizarTotales(respuesta);

  estado.paginacion = {
    pagina: paginacion.pagina,
    total: paginacion.total,
    totalPaginas: paginacion.totalPaginas,
    tamano: TAMANO_PAGINA,
  };
  renderizarPaginacion(dom[IDS.paginacion], estado.paginacion, (pagina) => {
    generarReporte({ pagina });
  });
  establecerEstadoResultados(filas.length ? 'listo' : 'vacio');
}

/* -------------------------------------------------------------------------- */
/* Generación, vista previa y exportación                                     */
/* -------------------------------------------------------------------------- */

function establecerBotonesOcupados(ocupado, idBoton = null) {
  [IDS.btnGenerar, IDS.btnVistaPrevia, IDS.btnPdf, IDS.btnExcel, IDS.btnCsv].forEach((id) => {
    if (!dom[id]) return;
    dom[id].disabled = ocupado || (id !== idBoton && id !== IDS.btnGenerar ? true : false);
    if (ocupado) dom[id].setAttribute('aria-busy', 'true');
    else dom[id].removeAttribute('aria-busy');
  });
}

function formatoAutorizado(formato) {
  if (estado.permisos.puedeExportar !== true) return false;
  const permitidos = estado.capacidades.formatos.length
    ? estado.capacidades.formatos
    : estado.permisos.formatos;
  if (permitidos.length && !permitidos.includes(formato)) return false;
  const tipoReporte = estado.reporteActual?.tipoReporte;
  const flag = tipoReporte ? esFlagTipoAutorizado(tipoReporte, 'puedeExportar') : null;
  return flag !== false;
}

function vistaPreviaAutorizada() {
  if (!resolverMetodo('vistaPrevia')) return false;
  if (estado.capacidades.soporteVistaPrevia === false) return false;
  const flagGeneral = estado.permisos.puedeVistaPrevia;
  if (flagGeneral === false) return false;
  const tipoReporte = estado.reporteActual?.tipoReporte;
  const flagTipo = tipoReporte ? esFlagTipoAutorizado(tipoReporte, 'puedeVistaPrevia') : null;
  return flagTipo !== false;
}

function actualizarBotonesReporte() {
  const hayReporte = Boolean(estado.reporteActual);
  if (dom[IDS.btnVistaPrevia]) {
    const visible = hayReporte && vistaPreviaAutorizada();
    establecerVisibilidad(dom[IDS.btnVistaPrevia], visible);
    dom[IDS.btnVistaPrevia].disabled = !visible;
  }
  [['pdf', IDS.btnPdf], ['excel', IDS.btnExcel], ['csv', IDS.btnCsv]].forEach(([formato, id]) => {
    if (!dom[id]) return;
    const visible = hayReporte && formatoAutorizado(formato);
    establecerVisibilidad(dom[id], visible);
    dom[id].disabled = !visible;
  });
}

async function generarReporte({ pagina = 1 } = {}) {
  if (estado.generando || !estado.accesoAutorizado) return null;
  const errores = validarFiltros();
  if (errores.length) {
    mostrarError(errores[0]);
    return null;
  }

  const filtros = capturarFiltros();
  const config = TIPOS_REPORTE[filtros.tipoReporte];
  const solicitud = construirSolicitud({ pagina, filtros });

  estado.generando = true;
  establecerBotonesOcupados(true);
  establecerEstadoResultados('cargando');
  base.mostrarCarga(dom[IDS.resultados], { texto: 'Generando el reporte con datos reales del backend…' });
  if (dom[IDS.resultados]) dom[IDS.resultados].setAttribute('aria-busy', 'true');

  try {
    const respuesta = await invocarConexion('generar', solicitud);
    renderizarReporte(respuesta, config, filtros);
    estado.reporteActual = { tipoReporte: filtros.tipoReporte, filtros, solicitud, respuesta };
    actualizarBotonesReporte();
    mostrarExito(`El reporte "${config.etiqueta}" fue generado con datos reales del backend.`, { reemplazar: false });
    return respuesta;
  } catch (error) {
    estado.ultimoError = error;
    estado.reporteActual = null;
    actualizarBotonesReporte();
    limpiarResultados('No se pudo generar el reporte. Verifique los filtros y vuelva a intentarlo.');
    establecerEstadoResultados('error');
    mostrarError(`No se pudo generar el reporte: ${mensajeDeError(error)}`);
    return null;
  } finally {
    estado.generando = false;
    base.ocultarCarga(dom[IDS.resultados]);
    dom[IDS.resultados]?.removeAttribute('aria-busy');
    establecerBotonesOcupados(false);
    actualizarBotonesReporte();
  }
}

function abrirModal() {
  const modal = dom[IDS.modal];
  if (!modal) return;
  modal.hidden = false;
  modal.removeAttribute('aria-hidden');
  if (dom[IDS.modalEstado]) {
    dom[IDS.modalEstado].textContent = '';
    delete dom[IDS.modalEstado].dataset.estado;
  }
  (dom[IDS.modalCerrar] || dom[IDS.modalAceptar])?.focus?.();
}

function cerrarModal() {
  const modal = dom[IDS.modal];
  if (!modal) return;
  modal.hidden = true;
  modal.setAttribute('aria-hidden', 'true');
  if (dom[IDS.modalContenido]) {
    dom[IDS.modalContenido].replaceChildren(crearElemento('p', {
      clases: 'app-farmacia-reportes-nota',
      texto: 'La vista previa se mostrará cuando el backend la proporcione para el reporte consultado.',
    }));
  }
}

function establecerEstadoModal(texto, tipo = '') {
  if (!dom[IDS.modalEstado]) return;
  dom[IDS.modalEstado].textContent = texto || '';
  if (tipo) dom[IDS.modalEstado].dataset.estado = tipo;
  else delete dom[IDS.modalEstado].dataset.estado;
}

function renderizarContenidoVistaPrevia(respuesta) {
  if (!dom[IDS.modalContenido]) return;
  const objeto = extraerObjeto(respuesta) || {};
  const filas = obtenerFilas(respuesta);
  const columnas = obtenerColumnas(respuesta, filas);
  const contenedor = document.createDocumentFragment();

  contenedor.append(
    crearElemento('p', {
      clases: 'app-farmacia-reportes-nota',
      texto: `Título: ${formatearTexto(valorDe(objeto, ['titulo', 'nombre'], 'Vista previa del reporte'))}`,
    }),
    crearElemento('p', {
      clases: 'app-farmacia-reportes-nota',
      texto: `Período: ${formatearTexto(valorDe(objeto, ['periodo', 'periodoConsultado'], 'Según parámetros enviados al backend'))}`,
    })
  );

  if (!columnas.length || !filas.length) {
    contenedor.append(crearElemento('p', {
      clases: 'app-farmacia-reportes-nota',
      texto: 'El backend no devolvió filas de vista previa para los filtros solicitados.',
    }));
  } else {
    contenedor.append(crearTablaVistaPrevia(columnas, filas));
  }
  dom[IDS.modalContenido].replaceChildren(contenedor);
}

async function consultarVistaPrevia() {
  if (!estado.reporteActual || estado.generando) {
    mostrarError('Genere un reporte antes de solicitar la vista previa.');
    return;
  }
  if (!vistaPreviaAutorizada()) {
    mostrarError('La vista previa no está disponible o su usuario no cuenta con permiso para consultarla.');
    return;
  }
  abrirModal();
  establecerEstadoModal('Solicitando la vista previa autorizada al backend…', 'cargando');
  try {
    const solicitud = construirSolicitud({
      pagina: 1,
      filtros: estado.reporteActual.filtros,
      contextoAdicional: { vistaPrevia: true, generarArchivo: false },
    });
    const respuesta = await invocarConexion('vistaPrevia', solicitud);
    renderizarContenidoVistaPrevia(respuesta);
    establecerEstadoModal('');
  } catch (error) {
    estado.ultimoError = error;
    if (dom[IDS.modalContenido]) {
      dom[IDS.modalContenido].replaceChildren(crearElemento('p', {
        clases: 'app-farmacia-reportes-nota',
        texto: 'El backend no proporcionó una vista previa para este reporte.',
      }));
    }
    establecerEstadoModal(`No se pudo consultar la vista previa: ${mensajeDeError(error)}`, 'error');
  }
}

function confirmacionExportacion(formato) {
  const denominacion = FORMATOS[formato] || normalizarTexto(formato).toUpperCase();
  return formularios.solicitarConfirmacion({
    titulo: 'Confirmar exportación',
    mensaje: `¿Desea solicitar al backend la exportación del reporte en ${denominacion}?`,
    detalle: 'Se respetarán exactamente los filtros del reporte generado. La exportación sólo se considerará completada cuando el servidor la confirme.',
    textoConfirmar: 'Solicitar exportación',
    textoCancelar: 'Cancelar',
    tipo: 'advertencia',
  });
}

function respuestaExportacionConfirmada(respuesta) {
  if (respuesta === true) return true;
  const objeto = extraerObjeto(respuesta) || {};
  const confirmada = valorDe(objeto, [
    'exito', 'ok', 'confirmada', 'confirmado', 'generada', 'generado', 'success',
  ], false);
  if (confirmada === true) return true;
  return valorDe(objeto, [
    'url', 'archivo', 'nombreArchivo', 'exportacionId', 'identificador', 'referencia',
  ], null) !== null;
}

async function exportarReporte(formato) {
  if (estado.exportando) return;
  if (!estado.reporteActual) {
    mostrarError('Genere un reporte antes de solicitar una exportación.');
    return;
  }
  if (!formatoAutorizado(formato)) {
    mostrarError(`Su usuario no tiene permiso para exportar este reporte en ${FORMATOS[formato] || formato}.`);
    return;
  }

  const confirmado = await confirmacionExportacion(formato);
  if (!confirmado) {
    mostrarInfo('La exportación fue cancelada por el usuario. El backend no registró ninguna generación adicional.', { reemplazar: false });
    return;
  }

  estado.exportando = true;
  const idBoton = { pdf: IDS.btnPdf, excel: IDS.btnExcel, csv: IDS.btnCsv }[formato];
  const boton = dom[idBoton];
  if (boton) {
    boton.disabled = true;
    boton.setAttribute('aria-busy', 'true');
  }
  mostrarInfo('Solicitando la exportación al servidor. Espere la confirmación antes de cerrar esta ventana.', { reemplazar: false });

  try {
    const solicitud = construirSolicitud({
      pagina: 1,
      filtros: estado.reporteActual.filtros,
      contextoAdicional: {
        exportar: true,
        formato: FORMATOS[formato],
        formatoCodigo: formato,
        generarArchivo: true,
        registrarGeneracionEnBackend: true,
      },
    });
    const respuesta = await invocarConexion('exportar', solicitud);
    if (!respuestaExportacionConfirmada(respuesta)) {
      const objeto = extraerObjeto(respuesta) || {};
      const mensaje = normalizarTexto(valorDe(objeto, ['mensaje', 'message', 'detalle', 'error'], '')) ||
        'La exportación no fue confirmada por el servidor.';
      throw Object.assign(new Error(mensaje), { respuesta: objeto });
    }
    const objeto = extraerObjeto(respuesta) || {};
    const referencia = valorDe(objeto, [
      'nombreArchivo', 'archivo', 'url', 'identificador', 'exportacionId', 'referencia',
    ], '');
    mostrarExito(referencia
      ? `Exportación confirmada por el backend: ${formatearTexto(referencia)}`
      : 'Exportación confirmada por el backend.', { reemplazar: false });
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(`No se pudo exportar el reporte: ${mensajeDeError(error)}`);
  } finally {
    estado.exportando = false;
    boton?.removeAttribute('aria-busy');
    actualizarBotonesReporte();
  }
}

/* -------------------------------------------------------------------------- */
/* Historial de reportes generados                                            */
/* -------------------------------------------------------------------------- */

function historialDisponible() {
  if (!resolverMetodo('descargarHistorial') || !resolverMetodo('historial')) return false;
  if (estado.capacidades.soporteHistorial === false) return false;
  if (estado.permisos.puedeHistorial !== true) return false;
  const flagTipo = estado.reporteActual?.tipoReporte
    ? esFlagTipoAutorizado(estado.reporteActual.tipoReporte, 'puedeVerHistorial')
    : null;
  return flagTipo !== false;
}

function limpiarTablaHistorial(
  titulo = 'Historial no disponible',
  texto = 'El historial se mostrará cuando el backend informe los reportes generados autorizados.'
) {
  if (!dom.historialTbody) return;
  const fila = crearElemento('tr', { clases: 'app-tabla__fila' });
  const celda = crearElemento('td', {
    clases: 'app-tabla__celda app-tabla__celda--estado',
    atributos: { colspan: '8' },
  });
  const estadoVacio = crearElemento('div', { clases: 'app-tabla__estado-vacio' });
  estadoVacio.append(
    crearElemento('p', { clases: 'app-tabla__estado-vacio-titulo', texto: titulo }),
    crearElemento('p', { clases: 'app-tabla__estado-vacio-texto', texto })
  );
  celda.append(estadoVacio);
  fila.append(celda);
  dom.historialTbody.replaceChildren(fila);
}

function permisoHistorialFila(item, accion) {
  const clave = accion === 'DESCARGAR' ? 'puedeDescargar' : 'puedeConsultar';
  if (item?.[clave] === true) return true;
  if (item?.permisos?.[clave] === true) return true;
  return estado.permisos.puedeHistorial === true && item?.[clave] !== false;
}

function crearCeldaHistorial(texto, esEstado = false) {
  const clases = ['app-tabla__celda'];
  const datos = {};
  if (esEstado) {
    clases.push('app-farmacia-reportes-estado', claseEstado(texto));
    datos.appReportesTipoCelda = 'estado';
  }
  return crearElemento('td', { clases, datos, texto });
}

async function consultarHistorial({ pagina = 1 } = {}) {
  if (!historialDisponible() || estado.consultandoHistorial) return;
  estado.consultandoHistorial = true;
  limpiarTablaHistorial('Consultando historial…', 'Solicitando los reportes generados autorizados al backend.');
  if (dom[IDS.paginacionHistorial]) dom[IDS.paginacionHistorial].replaceChildren();

  try {
    const respuesta = await invocarConexion('historial', contextoBackend({
      operacion: 'CONSULTA_HISTORIAL_REPORTES',
      pagina,
      tamanoPagina: TAMANO_PAGINA,
      tipoReporte: estado.reporteActual?.tipoReporte || null,
      soloAutorizados: true,
    }));
    const items = extraerLista(respuesta, ['reportes', 'items', 'registros'])
      .filter((item) => esObjeto(item));
    const paginacion = extraerPaginacion(respuesta);
    estado.historial = {
      items,
      pagina: paginacion.pagina,
      total: paginacion.total,
      totalPaginas: paginacion.totalPaginas,
      tamano: TAMANO_PAGINA,
    };

    if (!items.length) {
      limpiarTablaHistorial('Sin reportes generados', 'El backend no informó reportes generados autorizados para los filtros actuales.');
    } else {
      const filas = items.map((item) => {
        const fila = crearElemento('tr', { clases: 'app-tabla__fila' });
        fila.append(
          crearCeldaHistorial(formatearTexto(valorDe(item, ['id', 'identificador', 'reporteId'], ''))),
          crearCeldaHistorial(formatearTexto(valorDe(item, ['tipoReporteNombre', 'tipoReporte', 'nombreReporte'], ''))),
          crearCeldaHistorial(formatearTexto(valorDe(item, ['periodo', 'periodoConsultado'], ''))),
          crearCeldaHistorial(formatearTexto(valorDe(item, ['fechaGeneracion', 'generadoEn'], ''))),
          crearCeldaHistorial(estado.permisos.puedeVerUsuarios === true
            ? formatearTexto(valorDe(item, ['usuario', 'usuarioNombre', 'responsable'], ''))
            : 'No autorizado'),
          crearCeldaHistorial(formatearTexto(valorDe(item, ['formato'], ''))),
          crearCeldaHistorial(formatearTexto(valorDe(item, ['estado', 'estatus'], '')), true)
        );
        const acciones = crearElemento('td', {
          clases: 'app-tabla__celda app-tabla__celda--acciones',
        });
        const identificador = valorDe(item, ['id', 'identificador', 'reporteId'], null);
        if (identificador !== null && identificador !== undefined && permisoHistorialFila(item, 'CONSULTAR')) {
          acciones.append(crearBoton('Consultar', 'app-btn app-btn--secundario app-btn--sm', () => {
            consultarReporteGenerado(item);
          }));
        }
        if (identificador !== null && identificador !== undefined && permisoHistorialFila(item, 'DESCARGAR')) {
          acciones.append(crearBoton('Descargar', 'app-btn app-btn--secundario app-btn--sm', () => {
            descargarReporteGenerado(item);
          }));
        }
        if (!acciones.childElementCount) acciones.textContent = '—';
        fila.append(acciones);
        return fila;
      });
      dom.historialTbody.replaceChildren(...filas);
    }
    renderizarPaginacion(dom[IDS.paginacionHistorial], estado.historial, (destino) => {
      consultarHistorial({ pagina: destino });
    });
  } catch (error) {
    estado.ultimoError = error;
    limpiarTablaHistorial('No se pudo consultar el historial', mensajeDeError(error));
  } finally {
    estado.consultandoHistorial = false;
  }
}

async function consultarReporteGenerado(item) {
  if (!historialDisponible() || !permisoHistorialFila(item, 'CONSULTAR')) {
    mostrarError('No tiene autorización para consultar este reporte del historial.');
    return;
  }
  abrirModal();
  establecerEstadoModal('Consultando el reporte autorizado en el backend…', 'cargando');
  try {
    const respuesta = await invocarConexion('descargarHistorial', contextoBackend({
      operacion: 'CONSULTAR_REPORTE_GENERADO',
      accion: 'CONSULTAR',
      identificador: valorDe(item, ['id', 'identificador', 'reporteId'], null),
      formato: valorDe(item, ['formato'], null),
      soloAutorizados: true,
    }));
    renderizarContenidoVistaPrevia(respuesta);
    establecerEstadoModal('');
  } catch (error) {
    estado.ultimoError = error;
    establecerEstadoModal(`No se pudo consultar el reporte: ${mensajeDeError(error)}`, 'error');
  }
}

async function descargarReporteGenerado(item) {
  if (!historialDisponible() || !permisoHistorialFila(item, 'DESCARGAR')) {
    mostrarError('No tiene autorización para descargar este reporte del historial.');
    return;
  }
  const confirmado = await formularios.solicitarConfirmacion({
    titulo: 'Confirmar descarga',
    mensaje: '¿Desea solicitar al backend la descarga del reporte generado autorizado?',
    detalle: `Identificador: ${formatearTexto(valorDe(item, ['id', 'identificador', 'reporteId'], ''))}`,
    textoConfirmar: 'Solicitar descarga',
    textoCancelar: 'Cancelar',
    tipo: 'info',
  });
  if (!confirmado) return;

  try {
    const respuesta = await invocarConexion('descargarHistorial', contextoBackend({
      operacion: 'DESCARGAR_REPORTE_GENERADO',
      accion: 'DESCARGAR',
      identificador: valorDe(item, ['id', 'identificador', 'reporteId'], null),
      formato: valorDe(item, ['formato'], null),
      soloAutorizados: true,
    }));
    if (!respuestaExportacionConfirmada(respuesta)) {
      const objeto = extraerObjeto(respuesta) || {};
      const mensaje = normalizarTexto(valorDe(objeto, ['mensaje', 'message', 'detalle', 'error'], '')) ||
        'El backend no confirmó la descarga del reporte.';
      throw Object.assign(new Error(mensaje), { respuesta: objeto });
    }
    const objeto = extraerObjeto(respuesta) || {};
    const referencia = valorDe(objeto, ['nombreArchivo', 'archivo', 'url', 'identificador'], '');
    mostrarExito(referencia
      ? `Descarga confirmada por el backend: ${formatearTexto(referencia)}`
      : 'Descarga confirmada por el backend.', { reemplazar: false });
  } catch (error) {
    estado.ultimoError = error;
    mostrarError(`No se pudo descargar el reporte: ${mensajeDeError(error)}`);
  }
}

/* -------------------------------------------------------------------------- */
/* Mensajes de error                                                          */
/* -------------------------------------------------------------------------- */

function mensajeDeError(error) {
  const codigo = normalizarTexto(error?.codigo || error?.respuesta?.codigo || error?.code).toUpperCase();
  const mensaje = normalizarTexto(
    error?.message || error?.respuesta?.mensaje || error?.respuesta?.message || error
  );

  const claveError = normalizarTexto(error?.clave).toLowerCase();
  const claveValida = CONTRATO_CONEXION[claveError] ? claveError : 'generar';
  if (codigo === 'CONEXION_NO_DISPONIBLE') return mensajeConexion(claveValida);
  if (codigo === 'METODO_NO_DISPONIBLE') return mensajeConexion(claveValida);

  const mapa = {
    SESION_EXPIRADA: 'La sesión expiró o no es válida. Inicie sesión nuevamente.',
    SESION_INVALIDA: 'La sesión expiró o no es válida. Inicie sesión nuevamente.',
    ACCESO_DENEGADO: 'Acceso denegado: el usuario no cuenta con permisos para esta operación.',
    NO_AUTORIZADO: 'Usuario sin permisos para realizar esta consulta, vista previa o exportación.',
    TIPO_REPORTE_INVALIDO: 'El tipo de reporte seleccionado no es válido o no está autorizado.',
    FILTRO_INVALIDO: 'Uno o más filtros no son válidos para el reporte solicitado.',
    FILTROS_INCORRECTOS: 'Uno o más filtros no son válidos para el reporte solicitado.',
    PERIODO_INVALIDO: 'El período consultado no es válido.',
    FECHA_INVALIDA: 'Una de las fechas indicadas no es válida.',
    CONSULTA_ERROR: 'No se pudo consultar el reporte solicitado.',
    CONSULTA_FALLIDA: 'No se pudo consultar el reporte solicitado.',
    EXPORTACION_ERROR: 'No se pudo completar la exportación autorizada.',
    ERROR_EXPORTACION: 'No se pudo completar la exportación autorizada.',
    ERROR_SERVIDOR: 'Error del servidor. La operación no fue completada.',
    ERROR_CONEXION: 'Error de conexión. Verifique la disponibilidad del servicio.',
  };
  if (codigo && mapa[codigo]) return mapa[codigo];

  if (/sesion|sesión|expirad/i.test(mensaje)) return 'La sesión expiró o no es válida. Inicie sesión nuevamente.';
  if (/permiso|autoriz|acceso|denegad/i.test(mensaje)) {
    return 'Acceso denegado: el usuario no cuenta con permisos para esta operación.';
  }
  if (/tipo.*reporte|reporte.*invalid/i.test(mensaje)) return 'El tipo de reporte seleccionado no es válido o no está autorizado.';
  if (/filtro/i.test(mensaje)) return 'Uno o más filtros no son válidos para el reporte solicitado.';
  if (/periodo|fecha/i.test(mensaje)) return 'El período consultado no es válido.';
  if (/export/i.test(mensaje)) return 'No se pudo completar la exportación autorizada.';
  if (/conex|red|network|fetch/i.test(mensaje)) return 'Error de conexión. Verifique la disponibilidad del servicio.';
  if (/servidor|500|intern/i.test(mensaje)) return 'Error del servidor. La operación no fue completada.';
  return mensaje || 'No se pudo completar la operación solicitada.';
}

/* -------------------------------------------------------------------------- */
/* Eventos e inicialización                                                   */
/* -------------------------------------------------------------------------- */

function reiniciarEstadoTrasLimpiar() {
  estado.seleccion.medicamento = null;
  estado.seleccion.lote = null;
  estado.reporteActual = null;
  estado.catalogos.estados = [];
  estado.paginacion = { pagina: 1, total: 0, totalPaginas: 1, tamano: TAMANO_PAGINA };
  estado.listas.medicamento?.limpiar();
  estado.listas.lote?.limpiar();
  estado.listas.lote?.setDisabled(true);
  limpiarResultados();
  actualizarCamposPorTipo();
  actualizarBotonesReporte();
  if (dom[IDS.inventario] && TIPOS_REPORTE[normalizarTexto(dom[IDS.tipoReporte]?.value).toUpperCase()]?.inventarioFijo) {
    dom[IDS.inventario].value = TIPOS_REPORTE[normalizarTexto(dom[IDS.tipoReporte].value).toUpperCase()].inventarioFijo;
  }
}

function alCambiarTipoReporte() {
  estado.reporteActual = null;
  limpiarResultados('Seleccione los filtros del nuevo tipo de reporte y vuelva a generar el informe.');
  actualizarCamposPorTipo();
  actualizarBotonesReporte();
  cargarEstados();
}

function vincularEventos() {
  dom[IDS.formFiltros]?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    generarReporte({ pagina: 1 });
  });

  dom[IDS.formFiltros]?.addEventListener('reset', () => {
    window.setTimeout(reiniciarEstadoTrasLimpiar, 0);
  });

  dom[IDS.tipoReporte]?.addEventListener('change', alCambiarTipoReporte);
  dom[IDS.inventario]?.addEventListener('change', () => {
    estado.reporteActual = null;
    actualizarBotonesReporte();
  });
  dom[IDS.periodo]?.addEventListener('change', () => {
    estado.reporteActual = null;
    actualizarBotonesReporte();
  });

  dom[IDS.btnVistaPrevia]?.addEventListener('click', consultarVistaPrevia);
  dom[IDS.btnPdf]?.addEventListener('click', () => exportarReporte('pdf'));
  dom[IDS.btnExcel]?.addEventListener('click', () => exportarReporte('excel'));
  dom[IDS.btnCsv]?.addEventListener('click', () => exportarReporte('csv'));

  dom[IDS.modalCerrar]?.addEventListener('click', cerrarModal);
  dom[IDS.modalAceptar]?.addEventListener('click', cerrarModal);
  dom[IDS.modal]?.addEventListener('click', (evento) => {
    if (evento.target === dom[IDS.modal]) cerrarModal();
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && dom[IDS.modal] && !dom[IDS.modal].hidden) cerrarModal();
  });

  dom.tarjetasTipo?.forEach((tarjeta) => {
    const seleccionar = () => {
      const codigo = normalizarTexto(tarjeta.dataset.appReportesTipo).toUpperCase();
      if (!TIPOS_REPORTE[codigo] || !dom[IDS.tipoReporte]) return;
      dom[IDS.tipoReporte].value = codigo;
      alCambiarTipoReporte();
    };
    tarjeta.tabIndex = 0;
    tarjeta.addEventListener('click', seleccionar);
    tarjeta.addEventListener('keydown', (evento) => {
      if (evento.key === 'Enter' || evento.key === ' ') {
        evento.preventDefault();
        seleccionar();
      }
    });
  });
}

function aplicarPermisosUI() {
  if (!estado.accesoAutorizado) return;
  const puedeConsultar = estado.permisos.puedeConsultar !== false;
  if (dom[IDS.btnGenerar]) {
    dom[IDS.btnGenerar].disabled = !puedeConsultar;
    if (!puedeConsultar) dom[IDS.btnGenerar].setAttribute('aria-disabled', 'true');
    else dom[IDS.btnGenerar].removeAttribute('aria-disabled');
  }
  actualizarCamposPorTipo();
  actualizarBotonesReporte();

  const historialVisible = historialDisponible();
  establecerVisibilidad(dom[IDS.seccionHistorial], historialVisible);
  if (historialVisible) {
    consultarHistorial({ pagina: 1 });
  } else {
    limpiarTablaHistorial();
    if (dom[IDS.paginacionHistorial]) dom[IDS.paginacionHistorial].replaceChildren();
  }
}

async function inicializar() {
  cacheDom();
  if (!dom[IDS.formFiltros]) return;

  vincularEventos();
  limpiarResultados();

  const conexionOk = await cargarConexion();
  if (!conexionOk) {
    mostrarAdvertencia(`No se encontró la conexión centralizada de Farmacia (${MODULO_CONEXION}). Configure las conexiones para consultar reportes reales.`, { reemplazar: false });
  }

  const accesoOk = await verificarAcceso();
  if (!accesoOk) return;

  await cargarCatalogoBackend();
  inicializarListas();
  await cargarEstados();
  aplicarPermisosUI();
}

if (typeof base.alCargarDOM === 'function') {
  base.alCargarDOM(() => { inicializar(); });
} else if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { inicializar(); });
} else {
  inicializar();
}

/** Exposición mínima para integración controlada; sin caché ni datos simulados. */
window.appReportesFarmacia = Object.freeze({
  generar: (opciones = {}) => generarReporte(opciones),
  vistaPrevia: () => consultarVistaPrevia(),
  exportar: (formato) => exportarReporte(normalizarTexto(formato).toLowerCase()),
  consultarHistorial: (opciones = {}) => consultarHistorial(opciones),
  recargarCatalogos: () => cargarCatalogoBackend(),
  recargarEstados: () => cargarEstados(),
  obtenerEstado: () => ({
    accesoAutorizado: estado.accesoAutorizado,
    rol: estado.rol,
    departamento: estado.departamento,
    permisos: { ...estado.permisos },
    tieneReporteGenerado: Boolean(estado.reporteActual),
    tipoReporteActual: estado.reporteActual?.tipoReporte || null,
    seleccion: {
      medicamento: datosMedicamentoSeleccionado(),
      lote: datosLoteSeleccionado(),
    },
  }),
});
