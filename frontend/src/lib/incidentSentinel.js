/**
 * @file incidentSentinel.js
 * @description Centinela pasivo de incidentes de red y utilidades de consulta/limpieza.
 * Detecta bloqueos DNS locales mitigados por el proxy de Netlify y gestiona la tabla `network_incidents`.
 */

import { supabase, DIRECT_SUPABASE_URL } from './supabase';

// --- Constantes de control ---
const REPORT_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutos de espera mínima por navegador

// --- Detección pasiva de bloqueos de red ---
/**
 * Centinela Pasivo de Incidentes:
 * NO envía IPs, nombres de usuario ni identificadores de computadora.
 * Solo reporta si la conexión directa a Supabase falla y el proxy de la aplicación funciona.
 */
export async function runPassiveSentinelCheck() {
  // Evitar reportes repetidos en una misma sesión (máximo 1 reporte cada 15 min)
  try {
    const lastReport = sessionStorage.getItem('last_sentinel_report');
    if (lastReport && Date.now() - parseInt(lastReport, 10) < REPORT_COOLDOWN_MS) {
      return;
    }
  } catch {
    // Continuar si sessionStorage no está disponible
  }

  try {
    // 1. Probar conexión directa con timeout corto de 2.5s
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);

    let isDirectBlocked = false;
    try {
      await fetch(`${DIRECT_SUPABASE_URL}/rest/v1/`, {
        method: 'HEAD',
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timeoutId);
    } catch {
      clearTimeout(timeoutId);
      isDirectBlocked = true;
    }

    if (!isDirectBlocked) return;

    // 2. Si la directa falló, verificar si el proxy de la aplicación responde
    const { error: proxyError } = await supabase
      .from('network_incidents')
      .select('id', { count: 'exact', head: true });

    if (!proxyError) {
      await supabase.from('network_incidents').insert([
        {
          event_type: 'dns_block_mitigated',
          details: 'Bloqueo de conexión directa a Supabase detectado. Tráfico canalizado exitosamente por el proxy de la aplicación.',
        },
      ]);

      try {
        sessionStorage.setItem('last_sentinel_report', Date.now().toString());
      } catch {}
    }
  } catch {
    // No interrumpir la aplicación ante fallos del reporte
  }
}

// --- Consulta y mantenimiento de incidentes registrados ---
/** Recupera los incidentes registrados en las últimas 24 horas (usado en /status). */
export async function fetchRecentIncidents() {
  try {
    const sinceTime = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('network_incidents')
      .select('*')
      .gte('created_at', sinceTime)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error || !data) return [];
    return data;
  } catch {
    return [];
  }
}

/** Limpia el historial de incidentes. */
export async function clearAllIncidents() {
  try {
    const { error } = await supabase
      .from('network_incidents')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    return !error;
  } catch {
    return false;
  }
}
