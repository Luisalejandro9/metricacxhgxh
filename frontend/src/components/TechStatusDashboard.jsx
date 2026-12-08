import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity, CheckCircle2, XCircle, AlertTriangle, RefreshCw, Lock,
  Server, Database, Clock, ArrowLeft, Copy, Check, LogOut,
  ShieldCheck, ShieldOff, Globe, Gauge, Layers, EyeOff, Building2, Trash2
} from 'lucide-react';
import {
  supabase, SUPABASE_ANON_KEY, getEffectiveSupabaseUrl
} from '../lib/supabase';
import { fetchRecentIncidents, clearAllIncidents } from '../lib/incidentSentinel';

const CURRENT_VERSION = typeof __APP_BUILD_VERSION__ !== 'undefined' ? __APP_BUILD_VERSION__ : 'dev';

const getHostingProvider = (hostname = window.location.hostname) => {
  if (hostname.endsWith('.vercel.app')) return 'Vercel';
  if (hostname.endsWith('.netlify.app')) return 'Netlify';
  return 'Dominio personalizado / hosting externo';
};

const ACTIVE_HOSTNAME = typeof window !== 'undefined' ? window.location.hostname : 'No disponible';
const ACTIVE_PROVIDER = typeof window !== 'undefined' ? getHostingProvider(ACTIVE_HOSTNAME) : 'No disponible';

const INITIAL_TABLES = {
  daily_metrics: { table: 'daily_metrics', label: 'Métricas diarias', status: 'idle' },
  profiles: { table: 'profiles', label: 'Perfiles', status: 'idle' },
  app_config: { table: 'app_config', label: 'Configuración', status: 'idle' },
};

export function TechStatusDashboard({ onExit }) {
  const [isAuthenticated, setIsAuthenticated] = useState(() =>
    sessionStorage.getItem('tech_status_auth') === 'true' &&
    !!sessionStorage.getItem('tech_status_password')
  );
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [activeTab, setActiveTab] = useState('resumen');
  const [isRunning, setIsRunning] = useState(false);
  const [lastCheckTime, setLastCheckTime] = useState(null);
  const [copied, setCopied] = useState(false);
  const [proxyTest, setProxyTest] = useState({ status: 'idle' });
  const [tableTests, setTableTests] = useState(INITIAL_TABLES);
  const [databaseUsage, setDatabaseUsage] = useState({ status: 'idle', data: null, error: null });
  const [serverVersion, setServerVersion] = useState('Sin consultar');
  const [versionStatus, setVersionStatus] = useState('idle');
  const [officeIncidents, setOfficeIncidents] = useState([]);
  const [loadingIncidents, setLoadingIncidents] = useState(false);
  const [clearingIncidents, setClearingIncidents] = useState(false);

  const requestStatusDiagnostics = useCallback(async (password = sessionStorage.getItem('tech_status_password')) => {
    if (!password) throw new Error('La sesión de diagnóstico expiró. Ingresa nuevamente la contraseña.');
    const response = await fetch(`${getEffectiveSupabaseUrl()}/functions/v1/status-diagnostics`, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        'x-status-password': password,
      },
      body: JSON.stringify({}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Error de diagnóstico (${response.status}).`);
    return result;
  }, []);

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoginError('');
    try {
      await requestStatusDiagnostics(passwordInput);
      sessionStorage.setItem('tech_status_password', passwordInput);
      sessionStorage.setItem('tech_status_auth', 'true');
      setIsAuthenticated(true);
      setPasswordInput('');
    } catch (error) {
      setLoginError(error?.message || 'Contraseña incorrecta. Acceso denegado.');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    sessionStorage.removeItem('tech_status_auth');
    sessionStorage.removeItem('tech_status_password');
    setPasswordInput('');
  };

  const runProxyTest = useCallback(async () => {
    setProxyTest({ status: 'loading' });
    const started = performance.now();
    try {
      const response = await fetch(`${getEffectiveSupabaseUrl()}/rest/v1/`, {
        method: 'HEAD',
        cache: 'no-store',
        headers: { apikey: supabase.supabaseKey || '' },
      });
      const durationMs = Math.round(performance.now() - started);
      const ok = response.ok || response.status === 200 || response.status === 204 || response.status === 401;
      setProxyTest({
        status: ok ? 'ok' : 'error',
        durationMs,
        httpStatus: response.status,
        details: ok
          ? 'El endpoint de datos respondió a través del dominio actual.'
          : `El endpoint respondió con HTTP ${response.status}.`,
      });
    } catch (error) {
      setProxyTest({
        status: 'error',
        durationMs: Math.round(performance.now() - started),
        details: error?.message || 'No se pudo establecer conexión con el endpoint.',
      });
    }
  }, []);

  const runDatabaseDiagnostics = useCallback(async () => {
    setTableTests(previous => Object.fromEntries(
      Object.entries(previous).map(([key, value]) => [key, { ...value, status: 'loading', errorMsg: null }])
    ));
    setDatabaseUsage(previous => ({ ...previous, status: 'loading', error: null }));
    try {
      const result = await requestStatusDiagnostics();
      setTableTests(previous => Object.fromEntries(Object.entries(previous).map(([key, value]) => {
        const measured = result.tables?.[key];
        return [key, measured?.error
          ? { ...value, status: 'error', durationMs: measured.durationMs, errorMsg: measured.error }
          : { ...value, status: 'ok', count: measured?.count ?? 0, durationMs: measured?.durationMs ?? 0 }];
      })));
      setDatabaseUsage({ status: 'ok', data: result.usage, error: null });
    } catch (error) {
      const message = error?.message || 'No se pudieron consultar los diagnósticos.';
      setTableTests(previous => Object.fromEntries(Object.entries(previous).map(([key, value]) =>
        [key, { ...value, status: 'error', errorMsg: message }]
      )));
      setDatabaseUsage({ status: 'error', data: null, error: message });
    }
  }, [requestStatusDiagnostics]);

  const runVersionTest = useCallback(async () => {
    setVersionStatus('loading');
    try {
      const response = await fetch(`/version.json?_t=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const version = data?.version || 'Desconocida';
      setServerVersion(version);
      setVersionStatus(version === CURRENT_VERSION || CURRENT_VERSION === 'dev' ? 'ok' : 'update');
    } catch {
      setServerVersion('No disponible');
      setVersionStatus('error');
    }
  }, []);

  const loadOfficeIncidents = useCallback(async () => {
    setLoadingIncidents(true);
    try {
      setOfficeIncidents(await fetchRecentIncidents());
    } finally {
      setLoadingIncidents(false);
    }
  }, []);

  const handleClearIncidents = async () => {
    if (!window.confirm('¿Deseas vaciar el historial de incidentes de las últimas 24 horas?')) return;
    setClearingIncidents(true);
    try {
      if (await clearAllIncidents()) setOfficeIncidents([]);
    } finally {
      setClearingIncidents(false);
    }
  };

  const runAllDiagnostics = useCallback(async () => {
    setIsRunning(true);
    await Promise.all([runProxyTest(), runDatabaseDiagnostics(), runVersionTest(), loadOfficeIncidents()]);
    setLastCheckTime(new Date());
    setIsRunning(false);
  }, [runProxyTest, runDatabaseDiagnostics, runVersionTest, loadOfficeIncidents]);

  useEffect(() => {
    if (isAuthenticated) runAllDiagnostics();
  }, [isAuthenticated, runAllDiagnostics]);

  const copyReport = async () => {
    const report = [
      'REPORTE DE ESTADO DE LA PLATAFORMA',
      `Fecha: ${new Date().toLocaleString()}`,
      `Proveedor activo: ${ACTIVE_PROVIDER}`,
      `Dominio: ${ACTIVE_HOSTNAME}`,
      `Proxy de datos: ${proxyTest.status} (${proxyTest.durationMs ?? '—'} ms)`,
      `Versión cliente: ${CURRENT_VERSION}`,
      `Versión publicada: ${serverVersion}`,
      ...Object.values(tableTests).map(table =>
        `${table.label}: ${table.status === 'ok' ? `${table.count} registros, ${table.durationMs} ms` : table.status}`
      ),
      `Base de datos: ${databaseUsage.data ? `${databaseUsage.data.database_percent}% utilizado` : databaseUsage.status}`,
      'Privacidad: no se recopilan datos del dispositivo o de la actividad fuera de la aplicación.',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="tech-status-container">
        <div className="tech-login-card">
          <div className="tech-login-header">
            <div className="tech-login-badge"><Lock size={14} /><span>ACCESO RESTRINGIDO</span></div>
            <h2>ESTADO DE LA PLATAFORMA</h2>
            <p>Panel de disponibilidad, rendimiento y capacidad de los servicios de la aplicación.</p>
          </div>
          <form onSubmit={handleLogin} className="tech-login-form">
            <div className="tech-input-group">
              <label>CONTRASEÑA DE ACCESO</label>
              <div className="tech-input-wrapper">
                <Lock size={16} className="tech-input-icon" />
                <input
                  type="password"
                  required
                  autoFocus
                  placeholder="Ingresa la contraseña..."
                  value={passwordInput}
                  onChange={event => setPasswordInput(event.target.value)}
                  className="tech-input"
                />
              </div>
            </div>
            {loginError && <div className="tech-error-msg"><AlertTriangle size={15} /><span>{loginError}</span></div>}
            <div className="tech-form-buttons">
              <button type="button" onClick={onExit} className="tech-btn-secondary"><ArrowLeft size={15} /><span>VOLVER</span></button>
              <button type="submit" className="tech-btn-primary"><span>INGRESAR</span></button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const proxyOk = proxyTest.status === 'ok';
  const tabs = [
    { id: 'resumen', label: 'Resumen', icon: Activity },
    { id: 'infraestructura', label: 'Infraestructura', icon: Globe },
    { id: 'datos', label: 'Base de datos', icon: Database },
    { id: 'versiones', label: 'Versiones', icon: Layers },
    { id: 'bloqueos', label: 'Bloqueos DNS', icon: Building2 },
    { id: 'privacidad', label: 'Privacidad', icon: EyeOff },
  ];

  return (
    <div className="tech-status-container">
      <header className="tech-topbar">
        <div className="tech-topbar-left">
          <button onClick={onExit} className="tech-back-btn" title="Volver al portal"><ArrowLeft size={16} /><span>PORTAL PRINCIPAL</span></button>
          <div className="tech-title-block">
            <div className="tech-title-row"><Activity size={18} /><h1>ESTADO DE LA PLATAFORMA</h1></div>
            <span className="tech-subtitle">DISPONIBILIDAD · RENDIMIENTO · SERVICIOS</span>
          </div>
        </div>
        <div className="tech-topbar-actions">
          <button onClick={copyReport} className="tech-action-btn"><Copy size={14} /><span>{copied ? 'COPIADO' : 'COPIAR REPORTE'}</span></button>
          <button onClick={runAllDiagnostics} disabled={isRunning} className="tech-action-btn primary">
            <RefreshCw size={14} className={isRunning ? 'spin' : ''} /><span>{isRunning ? 'CONSULTANDO...' : 'ACTUALIZAR'}</span>
          </button>
          <button onClick={handleLogout} className="tech-action-btn danger" title="Cerrar sesión"><LogOut size={14} /></button>
        </div>
      </header>

      <main className="tech-main-grid">
        <nav className="tech-status-tabs" aria-label="Secciones de estado">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return <button key={tab.id} className={`tech-status-tab ${activeTab === tab.id ? 'active' : ''}`} onClick={() => setActiveTab(tab.id)}>
              <Icon size={15} /><span>{tab.label}</span>
            </button>;
          })}
        </nav>

        {activeTab === 'resumen' && <>
          <section className={`tech-verdict-banner ${proxyOk ? 'status-protected' : 'status-critical'}`}>
            <div className="tech-verdict-icon">{proxyOk ? <ShieldCheck size={36} /> : <ShieldOff size={36} />}</div>
            <div className="tech-verdict-body">
              <div className="tech-verdict-tag">{proxyOk ? 'SERVICIOS DISPONIBLES' : 'ESTADO POR VERIFICAR'}</div>
              <h3>{proxyOk ? 'SISTEMA OPERATIVO // SERVICIOS RESPONDIENDO' : 'NO SE PUDO CONFIRMAR LA CONEXIÓN'}</h3>
              <p>{proxyOk ? 'La aplicación puede comunicarse con su servicio de datos mediante el dominio que está sirviendo esta sesión.' : 'Ejecuta una nueva comprobación. Un error puede deberse a conectividad, configuración o disponibilidad del servicio.'}</p>
            </div>
            <div className="tech-verdict-meta"><Clock size={13} /><span>Última consulta: {lastCheckTime ? lastCheckTime.toLocaleTimeString() : 'Consultando...'}</span></div>
          </section>
          <div className="tech-dual-grid">
            <div className={`tech-card ${proxyOk ? 'card-ok' : 'card-error'}`}>
              <div className="tech-card-header"><div className="tech-card-title"><Gauge size={18} /><span>RESPUESTA DEL SERVICIO</span></div>
                <span className={`tech-pill-badge ${proxyOk ? 'badge-green' : 'badge-yellow'}`}>{proxyTest.status === 'loading' ? 'CONSULTANDO' : proxyOk ? 'DISPONIBLE' : proxyTest.status === 'idle' ? 'PENDIENTE' : 'REVISAR'}</span>
              </div>
              <div className="tech-card-content">
                <div className="tech-metric-row"><span className="tech-metric-label">Latencia de respuesta</span><strong className="tech-metric-val">{proxyTest.durationMs != null ? `${proxyTest.durationMs} ms` : '—'}</strong></div>
                <div className="tech-metric-row"><span className="tech-metric-label">Código HTTP</span><strong className="tech-metric-val">{proxyTest.httpStatus ?? '—'}</strong></div>
                <div className="tech-log-box">{proxyTest.details || 'La comprobación se ejecuta al abrir el panel o al pulsar Actualizar.'}</div>
              </div>
            </div>
            <div className="tech-card">
              <div className="tech-card-header"><div className="tech-card-title"><Server size={18} /><span>RESUMEN DE DATOS</span></div></div>
              <div className="tech-card-content">
                {Object.values(tableTests).map(table => <div className="tech-metric-row" key={table.table}>
                  <span className="tech-metric-label">{table.label}</span>
                  <strong className="tech-metric-val">{table.status === 'ok' ? `${table.count} registros` : table.status === 'error' ? 'Error' : '—'}</strong>
                </div>)}
              </div>
            </div>
          </div>
        </>}

        {activeTab === 'infraestructura' && <div className="tech-card">
          <div className="tech-card-header"><div className="tech-card-title"><Globe size={18} /><span>HOSTING Y CONEXIÓN DE LA APLICACIÓN</span></div></div>
          <div className="tech-card-content">
            <div className="tech-metric-row"><span className="tech-metric-label">Proveedor que sirve esta sesión</span><strong className="tech-metric-val">{ACTIVE_PROVIDER}</strong></div>
            <div className="tech-metric-row"><span className="tech-metric-label">Dominio activo</span><code className="tech-code">{ACTIVE_HOSTNAME}</code></div>
            <div className="tech-metric-row"><span className="tech-metric-label">Ruta de datos configurada</span><code className="tech-code">{getEffectiveSupabaseUrl()}</code></div>
            <div className="tech-metric-row"><span className="tech-metric-label">Estado del endpoint</span><strong className="tech-metric-val">{proxyOk ? 'Responde' : 'Sin confirmar'}</strong></div>
            <div className="tech-info-note">El proveedor se identifica a partir del dominio que abrió esta página. Esto no representa una prueba independiente de otros despliegues que no estén sirviendo esta sesión.</div>
          </div>
        </div>}

        {activeTab === 'datos' && <div className="tech-card">
          <div className="tech-card-header"><div className="tech-card-title"><Database size={18} /><span>ESTADO Y CAPACIDAD DE SUPABASE</span></div>
            <button onClick={runDatabaseDiagnostics} disabled={databaseUsage.status === 'loading'} className="tech-sub-btn"><RefreshCw size={12} /><span>ACTUALIZAR</span></button>
          </div>
          <div className="tech-card-content">
            <div className="tech-tables-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
              {Object.values(tableTests).map(table => <div key={table.table} className={`tech-table-item ${table.status}`}>
                <div className="tech-table-head"><span className="tech-table-name">{table.label.toUpperCase()}</span>
                  {table.status === 'ok' ? <CheckCircle2 size={16} className="color-ok" /> : table.status === 'error' ? <XCircle size={16} className="color-err" /> : <RefreshCw size={14} className="color-loading" />}
                </div>
                <div className="tech-table-body"><div className="tech-table-count">{table.status === 'ok' ? `${table.count} registros` : table.status === 'error' ? 'Error' : 'Pendiente'}</div><div className="tech-table-ms">{table.durationMs != null ? `${table.durationMs} ms` : '—'}</div></div>
                {table.errorMsg && <div className="tech-table-err">{table.errorMsg}</div>}
              </div>)}
            </div>
            {databaseUsage.error && <div className="tech-log-box">{databaseUsage.error}</div>}
            {databaseUsage.data && <>
              {[
                { label: 'PostgreSQL', used: databaseUsage.data.database_bytes, limit: databaseUsage.data.database_limit_bytes, percent: databaseUsage.data.database_percent },
                { label: 'Storage', used: databaseUsage.data.storage_bytes, limit: databaseUsage.data.storage_limit_bytes, percent: databaseUsage.data.storage_percent },
              ].map(item => {
                const percent = Math.max(0, Number(item.percent) || 0);
                return <div key={item.label} style={{ marginBottom: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 7, flexWrap: 'wrap' }}>
                    <strong style={{ color: 'var(--text-bright)', fontSize: 12 }}>{item.label}</strong>
                    <strong style={{ color: 'var(--text-bright)', fontSize: 12 }}>{(item.used / 1048576).toFixed(2)} MB / {(item.limit / 1048576).toFixed(0)} MB · {percent.toFixed(1)}%</strong>
                  </div>
                  <div style={{ height: 10, background: 'var(--border-color, #334155)', borderRadius: 20, overflow: 'hidden' }}><div style={{ height: '100%', width: `${Math.min(100, percent)}%`, background: percent >= 85 ? '#ef4444' : percent >= 70 ? '#eab308' : '#10b981' }} /></div>
                </div>;
              })}
              <div className="tech-cache-grid">
                <div className="tech-cache-item"><span>Objetos Storage</span><strong>{databaseUsage.data.storage_objects ?? '—'}</strong></div>
                <div className="tech-cache-item"><span>Crecimiento diario promedio</span><strong>{databaseUsage.data.average_daily_growth_bytes != null ? `${(databaseUsage.data.average_daily_growth_bytes / 1048576).toFixed(3)} MB/día` : 'Pendiente'}</strong></div>
                <div className="tech-cache-item"><span>Medición</span><strong>{databaseUsage.data.measured_at ? new Date(databaseUsage.data.measured_at).toLocaleString() : '—'}</strong></div>
              </div>
            </>}
          </div>
        </div>}

        {activeTab === 'versiones' && <div className="tech-card">
          <div className="tech-card-header"><div className="tech-card-title"><Layers size={18} /><span>VERSIÓN DE LA APLICACIÓN</span></div>
            <span className={`tech-pill-badge ${versionStatus === 'ok' ? 'badge-green' : 'badge-yellow'}`}>{versionStatus === 'ok' ? 'SINCRONIZADA' : versionStatus === 'update' ? 'DIFERENCIA' : versionStatus === 'error' ? 'NO DISPONIBLE' : 'PENDIENTE'}</span>
          </div>
          <div className="tech-card-content">
            <div className="tech-metric-row"><span className="tech-metric-label">Versión cargada en esta página</span><code className="tech-code">{CURRENT_VERSION}</code></div>
            <div className="tech-metric-row"><span className="tech-metric-label">Versión publicada en el dominio activo</span><code className="tech-code">{serverVersion}</code></div>
            <div className="tech-info-note">La comparación se realiza únicamente cuando se abre Status o cuando se pulsa Actualizar. No se inspeccionan procesos ni aplicaciones del dispositivo.</div>
          </div>
        </div>}

        {activeTab === 'bloqueos' && (() => {
          const recentIncidents = officeIncidents.filter(item => Date.now() - new Date(item.created_at).getTime() < 30 * 60 * 1000);
          return <div className={`tech-card ${recentIncidents.length ? 'card-warning' : 'card-ok'}`}>
            <div className="tech-card-header">
              <div className="tech-card-title"><Building2 size={18} /><span>REGISTRO DE BLOQUEOS DNS MITIGADOS</span></div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className={`tech-pill-badge ${recentIncidents.length ? 'badge-yellow' : officeIncidents.length ? 'badge-green' : 'badge-green'}`}>
                  {recentIncidents.length ? 'EVENTOS RECIENTES' : officeIncidents.length ? 'MITIGACIONES REGISTRADAS' : 'SIN INCIDENTES'}
                </span>
                <button onClick={loadOfficeIncidents} disabled={loadingIncidents} className="tech-sub-btn">
                  <RefreshCw size={12} className={loadingIncidents ? 'spin' : ''} /><span>{loadingIncidents ? 'CONSULTANDO...' : 'REFRESCAR'}</span>
                </button>
                {officeIncidents.length > 0 && <button onClick={handleClearIncidents} disabled={clearingIncidents} className="tech-sub-btn" style={{ color: '#f87171' }}>
                  <Trash2 size={12} /><span>{clearingIncidents ? 'VACIANDO...' : 'VACIAR REGISTRO'}</span>
                </button>}
              </div>
            </div>
            <div className="tech-card-content">
              <div className="tech-office-summary">
                <div className="tech-office-stat"><span className="tech-stat-label">Eventos registrados (24 h):</span><span className="tech-stat-val">{officeIncidents.length}</span></div>
                <div className="tech-office-stat"><span className="tech-stat-label">Eventos en los últimos 30 min:</span><span className="tech-stat-val">{recentIncidents.length}</span></div>
                <div className="tech-office-stat"><span className="tech-stat-label">Último evento:</span><span className="tech-stat-val">{officeIncidents.length ? new Date(officeIncidents[0].created_at).toLocaleString() : 'Sin registros en las últimas 24 horas'}</span></div>
              </div>
              {officeIncidents.length ? <div className="tech-incidents-list">
                {officeIncidents.map(incident => {
                  const date = new Date(incident.created_at);
                  const recent = Date.now() - date.getTime() < 30 * 60 * 1000;
                  return <div key={incident.id} className={`tech-incident-row ${recent ? 'recent' : ''}`}>
                    <div className="tech-incident-time"><Clock size={12} /><span>{date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span><span className="tech-incident-date">{date.toLocaleDateString()}</span></div>
                    <div className="tech-incident-body"><div className="tech-incident-tag"><ShieldCheck size={11} /><span>MITIGADO POR PROXY</span></div><p className="tech-incident-desc">{incident.details || 'Conexión directa no disponible; proxy operativo.'}</p></div>
                  </div>;
                })}
              </div> : <div className="tech-log-box">No hay bloqueos mitigados registrados durante las últimas 24 horas. Cuando el centinela detecte que la conexión directa falla y el proxy responde, el evento aparecerá aquí.</div>}
              <div className="tech-info-note">Este registro muestra eventos reportados por sesiones del navegador; no identifica ni cuenta máquinas físicas. No recopila IP, correo ni huellas del dispositivo.</div>
            </div>
          </div>;
        })()}

        {activeTab === 'privacidad' && <div className="tech-card">
          <div className="tech-card-header"><div className="tech-card-title"><ShieldCheck size={18} /><span>ALCANCE Y PRIVACIDAD DEL DIAGNÓSTICO</span></div><span className="tech-pill-badge badge-green">SOLO APLICACIÓN</span></div>
          <div className="tech-card-content">
            <div className="tech-office-summary">
              {[
                'Consulta disponibilidad de los endpoints propios de la aplicación.',
                'Mide tiempos de respuesta de las consultas autorizadas a Supabase.',
                'Muestra conteos agregados de tablas y consumo de almacenamiento.',
                'Compara la versión de la página con la versión publicada.',
              ].map(item => <div className="tech-office-stat" key={item}><CheckCircle2 size={15} className="color-ok" /><span className="tech-stat-val">{item}</span></div>)}
            </div>
            <div className="tech-info-note" style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <EyeOff size={16} style={{ flexShrink: 0 }} />
              <span><strong>Datos que no se recopilan:</strong> archivos del dispositivo, capturas de pantalla, teclado, programas abiertos, hardware, procesos, historial de navegación ni actividad fuera de la aplicación. No se instala ningún agente ni servicio en segundo plano. Las comprobaciones se ejecutan al entrar al panel o al solicitar una actualización manual.</span>
            </div>
          </div>
        </div>}
      </main>
    </div>
  );
}

export default TechStatusDashboard;
