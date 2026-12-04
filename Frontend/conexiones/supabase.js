/**
 * Cliente central de Supabase para el frontend del Sistema de Inventario Hospitalario.
 *
 * Esta es la única fuente de conexión Supabase del frontend.
 * Los demás archivos de frontend/conexiones/ deben importar el cliente desde aquí
 * y no deben crear instancias independientes.
 *
 * No contiene credenciales reales ni lógica de negocio (Farmacia, Almacén o administración).
 */

import { createClient } from '@supabase/supabase-js';

const CLAVE_ALMACENAMIENTO_AUTH = 'sih.supabase.auth';

/** @type {import('@supabase/supabase-js').SupabaseClient | null} */
let clienteSupabase = null;

function leerTexto(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

function leerEntorno() {
  // Configuración externa para entornos con bundler/dev server (Vite u otro compatible con import.meta.env).
  try {
    const entorno = import.meta?.env;
    return entorno && typeof entorno === 'object' ? entorno : {};
  } catch {
    return {};
  }
}

function leerConfiguracionGlobal() {
  // Alternativa externa explícita para montajes sin variables de entorno en build.
  // Ejemplo: globalThis.__SUPABASE_CONFIG__ = { url: '...', anonKey: '...' }
  const configuracion = globalThis.__SUPABASE_CONFIG__;
  return configuracion && typeof configuracion === 'object' ? configuracion : {};
}

/**
 * Obtiene la configuración pública de Supabase desde fuentes externas.
 * Solo admite clave pública anon/publishable. Nunca usar service_role.
 */
export function obtenerConfiguracionSupabase() {
  const entorno = leerEntorno();
  const globalConfig = leerConfiguracionGlobal();

  const url = leerTexto(
    entorno.VITE_SUPABASE_URL
      ?? entorno.PUBLIC_SUPABASE_URL
      ?? entorno.NEXT_PUBLIC_SUPABASE_URL
      ?? globalConfig.url
      ?? globalConfig.supabaseUrl,
  );

  const anonKey = leerTexto(
    entorno.VITE_SUPABASE_ANON_KEY
      ?? entorno.VITE_SUPABASE_PUBLISHABLE_KEY
      ?? entorno.PUBLIC_SUPABASE_ANON_KEY
      ?? entorno.PUBLIC_SUPABASE_PUBLISHABLE_KEY
      ?? entorno.NEXT_PUBLIC_SUPABASE_ANON_KEY
      ?? entorno.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
      ?? globalConfig.anonKey
      ?? globalConfig.publishableKey
      ?? globalConfig.supabaseAnonKey
      ?? globalConfig.supabasePublishableKey,
  );

  return Object.freeze({ url, anonKey });
}

/**
 * Indica si falta configuración pública requerida.
 */
export function faltaConfiguracionSupabase(configuracion = obtenerConfiguracionSupabase()) {
  return !leerTexto(configuracion?.url) || !leerTexto(configuracion?.anonKey);
}

/**
 * Estado legible de configuración (sin exponer la clave).
 */
export function obtenerEstadoConfiguracionSupabase() {
  const configuracion = obtenerConfiguracionSupabase();
  const faltantes = [];

  if (!leerTexto(configuracion.url)) {
    faltantes.push('SUPABASE_URL');
  }
  if (!leerTexto(configuracion.anonKey)) {
    faltantes.push('SUPABASE_ANON_KEY_O_PUBLISHABLE_KEY');
  }

  return Object.freeze({
    configurada: faltantes.length === 0,
    faltantes: Object.freeze(faltantes),
    urlConfigurada: Boolean(leerTexto(configuracion.url)),
    anonKeyConfigurada: Boolean(leerTexto(configuracion.anonKey)),
  });
}

/**
 * Lanza un error claro cuando falta la configuración pública.
 */
export function asegurarConfiguracionSupabase(configuracion = obtenerConfiguracionSupabase()) {
  const estado = obtenerEstadoConfiguracionSupabase();

  if (estado.configurada) {
    return configuracion;
  }

  throw new Error(
    `[supabase] Configuración incompleta. Falta: ${estado.faltantes.join(', ')}. `
    + 'Proporcione la URL del proyecto y la clave pública anon/publishable mediante configuración externa. '
    + 'No escriba credenciales reales en el código y no use la clave service_role en frontend.',
  );
}

/**
 * Crea (una sola vez) y devuelve el cliente de Supabase.
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
export function obtenerClienteSupabase() {
  if (clienteSupabase) {
    return clienteSupabase;
  }

  // Reutiliza una instancia global si ya fue creada por otra carga del módulo.
  const instanciaGlobal = globalThis.__inventarioHospitalarioSupabase__;
  if (instanciaGlobal && typeof instanciaGlobal === 'object') {
    clienteSupabase = instanciaGlobal;
    return clienteSupabase;
  }

  const configuracion = asegurarConfiguracionSupabase();

  clienteSupabase = createClient(configuracion.url, configuracion.anonKey, {
    auth: {
      // Manejo de sesión seguro con Supabase Auth.
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: typeof window !== 'undefined',
      flowType: 'pkce',
      storageKey: CLAVE_ALMACENAMIENTO_AUTH,
    },
    global: {
      headers: {
        'x-client-info': 'inventario-hospitalario-frontend',
      },
    },
  });

  globalThis.__inventarioHospitalarioSupabase__ = clienteSupabase;
  return clienteSupabase;
}

/**
 * Cliente Supabase singleton.
 * Es `null` cuando falta configuración externa; en ese caso use
 * obtenerEstadoConfiguracionSupabase() para diagnosticar u obtenerClienteSupabase()
 * para recibir un error claro.
 */
export const supabase = faltaConfiguracionSupabase() ? null : obtenerClienteSupabase();

export default supabase;
