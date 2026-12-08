import React, { useEffect, useState } from 'react';
import ResolutionDifferenceBreakdown from '../ResolutionDifferenceBreakdown';
import { SquarePen, Save, Zap, Check, AlertTriangle, X, Download, Play, Pause } from 'lucide-react';
import EditTimeModal from './modals/EditTimeModal';
import { formatTmoMin, formatTime, getTodayDateStr } from '../../utils/formatters';

// --- ALGORITMOS DE RECUPERACIÓN EXACTA PARA LLEGAR A 0 / OBJETIVO ---

/** Calcula cuántos casos sin TCO o cerrados faltan para alcanzar el objetivo de resolución */
const getCasesNeededToFixReso = (managed, technicians, targetPct = 84.0) => {
  if (managed === 0) return 0;
  const targetRatio = targetPct / 100;
  const currentResolved = managed - technicians;
  const currentDiff = currentResolved - Math.ceil(managed * targetRatio);
  if (currentDiff >= 0) return 0;
  return Math.abs(currentDiff);
};

/** Calcula cuántos cierres adicionales se requieren para alcanzar el % de cierre objetivo */
const getCasesNeededToFixCierre = (managed, closed, targetPct = 78.8) => {
  if (managed === 0) return 0;
  const targetRatio = targetPct / 100;
  const currentDiff = closed - Math.ceil(managed * targetRatio);
  if (currentDiff >= 0) return 0;
  return Math.abs(currentDiff);
};

/** Calcula cuántas gestiones faltan para cumplir con el GxH objetivo en las horas trabajadas */
const getCasesNeededToFixGxH = (managed, totalHours, targetGxH = 4.0) => {
  if (totalHours === 0) return 0;
  const targetManaged = Math.ceil(totalHours * targetGxH);
  const needed = targetManaged - managed;
  return needed > 0 ? needed : 0;
};

/**
 * Panel principal de tarjetas KPI, desglose de bonificaciones, guía de indicadores
 * y botones para guardar métricas o exportarlas a CSV.
 */
function DashboardStats({
  user,
  timerSeconds = 0,
  isEditingClosed,
  setIsEditingClosed,
  isEditingManaged,
  setIsEditingManaged,
  closedCount,
  managedCount,
  techniciansCount,
  transferredCount = 0,
  manualCountInput,
  setManualCountInput,
  saveManualClosed,
  saveManualManaged,
  handleManualInputKeyDown,
  stats,
  standards,
  currentAccum,
  saveToSupabase,
  isSaving,
  isAutoSaving,
  lastSavedAt,
  getStatusClass,
  accumulatedBonusTotal = 0,
  getGxHBonus = () => 0,
  getResolucionBonus = () => 0,
  calculateRecordBonus = () => 0,
  npsPercentage = null,
  npsBonus = 0
}) {
  const totalTodayBonus = calculateRecordBonus(stats.managedPerHour, stats.resolutionRate) + npsBonus;
  const gxhBonus = getGxHBonus(stats.managedPerHour);
  const resoBonus = getResolucionBonus(stats.resolutionRate);

  // Contador de Break independiente, aislado por usuario y fecha.
  const breakStorageKey = `break_timer_${user?.isDemo ? 'demo' : 'user'}_${user?.id || 'anonymous'}_${getTodayDateStr()}`;
  const [breakSeconds, setBreakSeconds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(breakStorageKey) || '{}');
      return Number(saved.seconds) || 0;
    } catch {
      return 0;
    }
  });
  const [breakElapsed, setBreakElapsed] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(breakStorageKey) || '{}');
      return saved.runningSince
        ? Math.max(0, Math.floor((Date.now() - saved.runningSince) / 1000))
        : 0;
    } catch {
      return 0;
    }
  });
  const [isBreakRunning, setIsBreakRunning] = useState(() => {
    try {
      return Boolean(JSON.parse(localStorage.getItem(breakStorageKey) || '{}').runningSince);
    } catch {
      return false;
    }
  });
  const [breakStartedAt, setBreakStartedAt] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(breakStorageKey) || '{}').runningSince || null;
    } catch {
      return null;
    }
  });
  const [showEditBreakModal, setShowEditBreakModal] = useState(false);

  useEffect(() => {
    if (!isBreakRunning || !breakStartedAt) return undefined;

    // Calcular desde la marca de tiempo real evita perder segundos
    // cuando el navegador limita setInterval en pestañas en segundo plano.
    const syncBreakElapsed = () => {
      setBreakElapsed(Math.max(0, Math.floor((Date.now() - breakStartedAt) / 1000)));
    };

    syncBreakElapsed();
    const interval = setInterval(syncBreakElapsed, 500);
    document.addEventListener('visibilitychange', syncBreakElapsed);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', syncBreakElapsed);
    };
  }, [isBreakRunning, breakStartedAt]);

  useEffect(() => {
    const value = {
      seconds: breakSeconds,
      runningSince: isBreakRunning ? breakStartedAt : null
    };
    localStorage.setItem(breakStorageKey, JSON.stringify(value));
  }, [breakSeconds, isBreakRunning, breakStartedAt, breakStorageKey]);

  const displayedBreakSeconds = breakSeconds + (isBreakRunning ? breakElapsed : 0);

  const toggleBreakTimer = () => {
    if (isBreakRunning) {
      const elapsed = breakStartedAt ? Math.max(0, Math.floor((Date.now() - breakStartedAt) / 1000)) : 0;
      setBreakSeconds(prev => prev + elapsed);
      setBreakElapsed(0);
      setIsBreakRunning(false);
      setBreakStartedAt(null);
    } else {
      setBreakElapsed(0);
      setBreakStartedAt(Date.now());
      setIsBreakRunning(true);
    }
  };

  const saveBreakTime = (total) => {
    setBreakSeconds(Math.max(0, Number(total) || 0));
    setBreakElapsed(0);
    setBreakStartedAt(isBreakRunning ? Date.now() : null);
    setShowEditBreakModal(false);
  };

  // --- Manejador de descarga del reporte diario en CSV ---
  const handleDownloadCSV = () => {
    const dateStr = getTodayDateStr();
    const timeStr = formatTime(timerSeconds);
    const bonusTodayStr = totalTodayBonus.toFixed(2);
    const bonusMonthStr = accumulatedBonusTotal.toFixed(2);

    const headers = [
      'Fecha',
      'Usuario',
      'Tiempo Total',
      'Casos Cerrados',
      'Casos Gestionados',
      'Técnicos Enviados',
      'Casos Transferidos',
      'Gestionados por Hora (GxH)',
      'Cierre Real %',
      'Diferencia Cierre',
      'Diferencia GxH',
      'Diferencia Resolución',
      'TMO GxH (seg)',
      'Resolución Real %',
      'Bonificación Hoy %',
      'Bono Acumulado Mes %'
    ];

    const row = [
      `"${dateStr}"`,
      `"${user?.email || 'Demo/Usuario'}"`,
      `"${timeStr}"`,
      closedCount,
      managedCount,
      techniciansCount,
      transferredCount,
      stats.managedPerHour,
      `"${stats.closeRate}%"`,
      stats.closingBalance,
      stats.gxhDiff,
      stats.resoDiff,
      stats.tmoManaged,
      `"${stats.resolutionRate}%"`,
      `"${bonusTodayStr}%"`,
      `"${bonusMonthStr}%"`
    ];

    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" +
      headers.join(',') + "\n" +
      row.join(',');

    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const fileName = `${day}-${month}-${year}.csv`;

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <>
      <div className="grid-primary">
        {/* --- 1. CASOS CERRADOS --- */}
        <div className="metric-card large-card">
          <div style={{ position: 'relative' }}>
            <span className="metric-label">Casos Cerrados Hoy</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {isEditingClosed ? (
                <input
                  type="number"
                  className="metric-value-input"
                  value={manualCountInput}
                  onChange={(e) => setManualCountInput(e.target.value)}
                  onBlur={saveManualClosed}
                  onKeyDown={(e) => handleManualInputKeyDown(e, 'closed')}
                  autoFocus
                  style={{
                    background: 'var(--bg-main)',
                    border: '1px solid var(--primary)',
                    color: 'var(--text-bright)',
                    fontSize: '36px',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: '800',
                    width: '110px',
                    padding: '4px 10px'
                  }}
                />
              ) : (
                <>
                  <div className="metric-value">{closedCount}</div>
                  <button
                    onClick={() => {
                      setManualCountInput(closedCount.toString());
                      setIsEditingClosed(true);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-dim)',
                      cursor: 'pointer',
                      padding: '5px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    title="Editar manualmente"
                  >
                    <SquarePen size={16} strokeWidth={2} />
                  </button>
                </>
              )}
            </div>
          </div>
          <div className={`status-indicator ${parseFloat(stats.closeRate) >= standards.CLOSED_GREEN ? 'standard-meets' :
            parseFloat(stats.closeRate) >= standards.CLOSED_YELLOW ? 'standard-warning' : 'standard-below'
            }`}>
            {parseFloat(stats.closeRate) >= standards.CLOSED_GREEN ? (
              <><Check size={12} strokeWidth={2.5} style={{ marginRight: 4 }} /> CUMPLE CON LA MÉTRICA</>
            ) : parseFloat(stats.closeRate) >= standards.CLOSED_YELLOW ? (
              <><AlertTriangle size={12} strokeWidth={2} style={{ marginRight: 4 }} /> MÉTRICA EN RIESGO</>
            ) : (
              <><X size={12} strokeWidth={2.5} style={{ marginRight: 4 }} /> NO CUMPLE LA MÉTRICA</>
            )}
          </div>
        </div>

        {/* --- 2. CASOS GESTIONADOS --- */}
        <div className="metric-card large-card">
          <div style={{ position: 'relative' }}>
            <span className="metric-label">Casos Gestionados</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {isEditingManaged ? (
                <input
                  type="number"
                  className="metric-value-input"
                  value={manualCountInput}
                  onChange={(e) => setManualCountInput(e.target.value)}
                  onBlur={saveManualManaged}
                  onKeyDown={(e) => handleManualInputKeyDown(e, 'managed')}
                  autoFocus
                  style={{
                    background: 'var(--bg-main)',
                    border: '1px solid var(--primary)',
                    color: 'var(--text-bright)',
                    fontSize: '36px',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: '800',
                    width: '110px',
                    padding: '4px 10px'
                  }}
                />
              ) : (
                <>
                  <div className="metric-value">{managedCount}</div>
                  <button
                    onClick={() => {
                      setManualCountInput(managedCount.toString());
                      setIsEditingManaged(true);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-dim)',
                      cursor: 'pointer',
                      padding: '5px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    title="Editar manualmente"
                  >
                    <SquarePen size={16} strokeWidth={2} />
                  </button>
                </>
              )}
            </div>
          </div>
          <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', marginTop: 'auto', paddingTop: '12px' }}>
            TOTAL CASOS GESTIONADOS EN SESIÓN
          </div>
        </div>

        {/* --- 3. SECCIÓN DE BONIFICACIONES (TOP ROW) --- */}
        <div className="metric-card large-card bonus-card-top">
          <div className="swiss-section-header" style={{ marginBottom: '8px' }}>
            <Zap size={14} strokeWidth={2} /> BONIFICACIONES DIARIAS Y MES
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
            <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-sm)', padding: '6px 8px', textAlign: 'center' }}>
              <div style={{ fontSize: '9px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                TOTAL HOY
              </div>
              <div style={{ fontSize: '20px', fontFamily: 'var(--font-mono)', fontWeight: '900', letterSpacing: '0.08em', color: totalTodayBonus >= 0 ? 'var(--accent-success)' : 'var(--accent-error)' }}>
                {totalTodayBonus > 0 ? '+' : ''}{totalTodayBonus.toFixed(2)}%
              </div>
            </div>

            <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-sm)', padding: '6px 8px', textAlign: 'center' }}>
              <div style={{ fontSize: '9px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                BONO ACUM. MES
              </div>
              <div style={{ fontSize: '20px', fontFamily: 'var(--font-mono)', fontWeight: '900', letterSpacing: '0.08em', color: accumulatedBonusTotal >= 0 ? 'var(--accent-success)' : 'var(--accent-error)' }}>
                {accumulatedBonusTotal > 0 ? '+' : ''}{accumulatedBonusTotal.toFixed(2)}%
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontFamily: 'var(--font-mono)' }}>
            <div className="standard-row" style={{ margin: 0 }}>
              <span style={{ color: 'var(--text-muted)' }}>GxH Working:</span>
              <span style={{ fontWeight: '800', color: gxhBonus > 0 ? 'var(--accent-success)' : gxhBonus < 0 ? 'var(--accent-error)' : 'var(--text-dim)' }}>
                {gxhBonus > 0 ? '+' : ''}{gxhBonus.toFixed(2)}%
              </span>
            </div>

            <div className="standard-row" style={{ margin: 0 }}>
              <span style={{ color: 'var(--text-muted)' }}>% Reso Neta:</span>
              <span style={{ fontWeight: '800', color: resoBonus > 0 ? 'var(--accent-success)' : resoBonus < 0 ? 'var(--accent-error)' : 'var(--text-dim)' }}>
                {resoBonus > 0 ? '+' : ''}{resoBonus.toFixed(2)}%
              </span>
            </div>

            <div className="standard-row" style={{ margin: 0 }}>
              <span style={{ color: 'var(--text-muted)' }}>NPS {npsPercentage === null ? '(sin datos)' : `(${Number(npsPercentage).toFixed(2)}%)`}:</span>
              <span style={{ fontWeight: '800', color: npsBonus > 0 ? 'var(--accent-success)' : npsBonus < 0 ? 'var(--accent-error)' : 'var(--text-dim)' }}>
                {npsBonus > 0 ? '+' : ''}{Number(npsBonus).toFixed(2)}%
              </span>
            </div>

            <div className="standard-row" style={{ margin: 0 }}>
              <span style={{ color: 'var(--text-muted)' }}>% Cierre (≥{standards.CLOSED_GREEN}%):</span>
              <span className={parseFloat(stats.closeRate) >= standards.CLOSED_GREEN ? 'stat-meets-standard' :
                parseFloat(stats.closeRate) >= standards.CLOSED_YELLOW ? 'stat-warning-standard' : 'stat-below-standard'}
                style={{ fontWeight: '800' }}>
                {stats.closeRate}% {parseFloat(stats.closeRate) >= standards.CLOSED_GREEN ? '✓ OK' : '✗ Bajo'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* NIVEL 2: INDICADORES CALCULADOS */}
      <section style={{ margin: '26px 0 12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 5 }}>
          <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', color: 'var(--primary-light)' }}>NIVEL 2</span>
          <h2 style={{ margin: 0, color: 'var(--text-bright)', fontSize: 17 }}>Indicadores de rendimiento</h2>
        </div>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 12 }}>Resultados calculados automáticamente a partir de tus registros.</p>
      </section>

      {/* --- REJILLA SECUNDARIA DE KPIs --- */}
      <div className="grid-secondary">
        <div className="metric-card">
          <span className="metric-label">Gestionado por Hora</span>
          <div className={`metric-value medium ${getStatusClass(stats.managedPerHour, standards.GXH_GREEN, standards.GXH_YELLOW)}`}>
            {stats.managedPerHour}
          </div>
        </div>
        <div className="metric-card">
          <span className="metric-label">Cierre Real (Cerr/Gest)</span>
          <div className={`metric-value medium ${getStatusClass(stats.closeRate, standards.CLOSED_GREEN, standards.CLOSED_YELLOW)}`}>
            {stats.closeRate}%
          </div>
        </div>
        <div className="metric-card">
          <span className="metric-label">Diferencia cierre ({standards.CLOSED_GREEN}%)</span>
          <div className={`metric-value medium ${stats.closingBalance >= 0 ? 'stat-meets-standard' : 'stat-below-standard'}`}>
            {stats.closingBalance > 0 ? `+${stats.closingBalance}` : stats.closingBalance}
          </div>
          {(() => {
            const needed = getCasesNeededToFixCierre(managedCount, closedCount, standards.CLOSED_GREEN);
            return (
              <div style={{ fontSize: '11px', marginTop: '6px', fontWeight: '700', color: stats.closingBalance >= 0 ? '#22c55e' : 'var(--accent-warning)' }}>
                {stats.closingBalance < 0 ? `Para 0: Cierra ${needed} caso${needed > 1 ? 's' : ''}` : '✓ En objetivo (0 pend.)'}
              </div>
            );
          })()}
        </div>
        <div className="metric-card">
          <span className="metric-label">Dif. GxH ({standards.GXH_GREEN.toFixed(1)})</span>
          <div className={`metric-value medium ${parseFloat(stats.gxhDiff) >= 0 ? 'stat-meets-standard' : 'stat-below-standard'}`}>
            {parseFloat(stats.gxhDiff) > 0 ? `+${stats.gxhDiff}` : stats.gxhDiff}
          </div>
          {(() => {
            const isNegative = parseFloat(stats.gxhDiff) < 0;
            const targetTmoSecs = Math.round(3600 / standards.GXH_GREEN);
            return (
              <div style={{ fontSize: '11px', marginTop: '6px', fontWeight: '700', color: !isNegative ? '#22c55e' : 'var(--accent-warning)' }}>
                {isNegative ? `TMO objetivo: ≤ ${formatTmoMin(targetTmoSecs)}/caso` : '✓ En objetivo (0 pend.)'}
              </div>
            );
          })()}
        </div>
        <div className="metric-card">
          <span className="metric-label">Margen por bonificación de resolución</span>
          <ResolutionDifferenceBreakdown managed={managedCount} technicians={techniciansCount} tiers={standards.resolution_bonus_tiers} />
        </div>
        <div className="metric-card">
          <span className="metric-label">TMO GxH</span>
          <div className={`metric-value medium ${stats.tmoManaged > standards.TIME_PER_MANAGED ? 'stat-below-standard' : stats.tmoManaged > standards.TIME_PER_MANAGED - 100 ? 'stat-warning-standard' : 'stat-meets-standard'}`} style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '6px' }}>
            <span>{formatTmoMin(stats.tmoManaged)}</span>
            <span style={{ fontSize: '13px', color: 'var(--text-dim)', fontWeight: 'normal' }}>({stats.tmoManaged}s)</span>
          </div>
        </div>
        <div className="metric-card">
          <span className="metric-label">Técnicos Enviados</span>
          <div className="metric-value medium">{techniciansCount}</div>
        </div>
        <div className="metric-card">
          <span className="metric-label">Casos Transferidos</span>
          <div className="metric-value medium">{transferredCount}</div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '6px' }}>
            Casos derivados · No cuentan como cierre
          </div>
        </div>
        <div className="metric-card">
          <span className="metric-label">% Resolución Real</span>
          <div className={`metric-value medium ${getStatusClass(stats.resolutionRate, standards.RESOLUTION_GREEN, standards.RESOLUTION_YELLOW)}`}>
            {stats.resolutionRate}%
          </div>
        </div>
        <div className="metric-card break-metric-card" style={{ padding: '12px 14px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'flex-start', gap: '8px', height: '100%' }}>
            <div style={{ minWidth: 0, width: '100%' }}>
              <span className="metric-label">Break</span>
              <div className="metric-value medium" style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {formatTime(displayedBreakSeconds)}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={toggleBreakTimer}
                title={isBreakRunning ? 'Detener Break' : 'Iniciar Break'}
                aria-label={isBreakRunning ? 'Detener Break' : 'Iniciar Break'}
                style={{ minHeight: '32px', width: '34px', height: '32px', padding: '0', justifyContent: 'center' }}
              >
                {isBreakRunning ? <Pause size={15} strokeWidth={2.5} /> : <Play size={15} strokeWidth={2.5} />}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowEditBreakModal(true)}
                title="Editar tiempo de Break"
                aria-label="Editar tiempo de Break"
                style={{ minHeight: '32px', width: '34px', height: '32px', padding: '0', justifyContent: 'center' }}
              >
                <SquarePen size={15} strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <EditTimeModal
        show={showEditBreakModal}
        onClose={() => setShowEditBreakModal(false)}
        timerSeconds={displayedBreakSeconds}
        onSave={saveBreakTime}
      />

      <div className="accum-section">
        <div className="metric-card accum-card">
          <span className="metric-label accum-label">Dif. Cierre Acum</span>
          <div className={`metric-value medium ${currentAccum && currentAccum.accumClosingDiff >= 0 ? 'stat-meets-standard' : 'stat-below-standard'}`}>
            {currentAccum ? (currentAccum.accumClosingDiff > 0 ? `+${currentAccum.accumClosingDiff}` : currentAccum.accumClosingDiff) : 0}
          </div>
          {(() => {
            const val = currentAccum ? currentAccum.accumClosingDiff : 0;
            const needed = currentAccum ? getCasesNeededToFixCierre(currentAccum.accumManaged, currentAccum.accumClosed, standards.CLOSED_GREEN) : 0;
            return (
              <div style={{ fontSize: '11px', marginTop: '6px', fontWeight: '700', color: val >= 0 ? '#22c55e' : 'var(--accent-warning)' }}>
                {val < 0 ? `Para 0: Cierra ${needed} caso${needed > 1 ? 's' : ''}` : '✓ En objetivo (0 pend.)'}
              </div>
            );
          })()}
        </div>
        <div className="metric-card accum-card">
          <span className="metric-label accum-label">Dif. GxH Acum</span>
          <div className={`metric-value medium ${currentAccum && parseFloat(currentAccum.accumGxhDiff) >= 0 ? 'stat-meets-standard' : 'stat-below-standard'}`}>
            {currentAccum ? (parseFloat(currentAccum.accumGxhDiff) > 0 ? `+${currentAccum.accumGxhDiff}` : currentAccum.accumGxhDiff) : 0}
          </div>
          {(() => {
            const val = currentAccum ? parseFloat(currentAccum.accumGxhDiff) : 0;
            const targetTmoSecs = Math.round(3600 / standards.GXH_GREEN);
            return (
              <div style={{ fontSize: '11px', marginTop: '6px', fontWeight: '700', color: val >= 0 ? '#22c55e' : 'var(--accent-warning)' }}>
                {val < 0 ? `TMO objetivo: ≤ ${formatTmoMin(targetTmoSecs)}/caso` : '✓ En objetivo (0 pend.)'}
              </div>
            );
          })()}
        </div>
        <div className="metric-card accum-card">
          <span className="metric-label accum-label">Margen por bonificación de resolución · Acum.</span>
          <ResolutionDifferenceBreakdown managed={currentAccum?.accumManaged || 0} technicians={currentAccum?.accumTechnicians || 0} tiers={standards.resolution_bonus_tiers} compact />
        </div>
      </div>

      {/* NIVEL 3: GUÍA DE INDICADORES */}
      <section style={{ marginTop: 28, padding: 18, border: '1px solid var(--border-light)', borderRadius: 12, background: 'var(--bg-card)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 5 }}>
          <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', color: 'var(--primary-light)' }}>NIVEL 3</span>
          <h2 style={{ margin: 0, color: 'var(--text-bright)', fontSize: 17 }}>¿Qué significa cada indicador?</h2>
        </div>
        <p style={{ margin: '0 0 14px', color: 'var(--text-muted)', fontSize: 12 }}>Abrí cada apartado para conocer qué mide, cómo se calcula y cómo interpretar el resultado.</p>
        {[
          { title: 'GxH · Gestiones por hora', body: 'Mide cuántos casos gestionás por cada hora registrada. Se calcula dividiendo los casos gestionados por el tiempo trabajado expresado en horas.', formula: 'Casos gestionados ÷ horas trabajadas', target: `Objetivo configurado: ${standards.GXH_GREEN.toFixed(2)} GxH` },
          { title: 'TMO · Tiempo medio por gestión', body: 'Indica cuánto tiempo promedio representa cada caso gestionado. Un TMO menor equivale a más gestiones por hora, siempre que se mantenga la calidad del trabajo.', formula: 'Segundos trabajados ÷ casos gestionados', target: `Referencia configurada: ${formatTmoMin(standards.TIME_PER_MANAGED)} por gestión` },
          { title: 'Cierre real', body: 'Muestra qué proporción de los casos gestionados terminó cerrada. No es lo mismo que resolución neta: aquí solo cuentan los cierres registrados.', formula: '(Casos cerrados ÷ casos gestionados) × 100', target: `Objetivo: ${standards.CLOSED_GREEN}% · Nivel de alerta: ${standards.CLOSED_YELLOW}%` },
          { title: 'Resolución neta', body: 'Estima el porcentaje de casos resueltos sin necesidad de enviar un técnico. Los técnicos enviados se descuentan de los casos gestionados.', formula: '((Casos gestionados − técnicos enviados) ÷ casos gestionados) × 100', target: `Objetivo: ${standards.RESOLUTION_GREEN}% · Nivel de alerta: ${standards.RESOLUTION_YELLOW}%` },
          { title: 'Bonificación', body: 'Es la suma de los valores asignados a los tramos de GxH y resolución neta. El porcentaje puede ser positivo, neutro o negativo según los rangos configurados.', formula: 'Bonificación GxH + bonificación de resolución neta', target: 'Los tramos y sus valores dependen de la configuración vigente.' },
          { title: 'Diferencias y acumulados', body: 'La diferencia indica cuántos casos estás por encima o por debajo del volumen necesario para alcanzar el objetivo. Los acumulados se calculan sobre los registros del mes seleccionado.', formula: 'Resultado real − resultado requerido para el objetivo', target: 'Un valor positivo indica que alcanzaste o superaste el objetivo; uno negativo indica lo que falta.' }
        ].map(item => (
          <details key={item.title} style={{ borderTop: '1px solid var(--border-light)', padding: '12px 0' }}>
            <summary style={{ cursor: 'pointer', color: 'var(--text-bright)', fontSize: 13, fontWeight: 750 }}>{item.title}</summary>
            <p style={{ color: 'var(--text-main)', fontSize: 12, lineHeight: 1.6, margin: '10px 0 8px' }}>{item.body}</p>
            <div style={{ padding: '9px 11px', borderRadius: 7, background: 'var(--bg-main)', color: 'var(--text-bright)', fontSize: 12 }}><strong>Fórmula:</strong> {item.formula}</div>
            <p style={{ color: 'var(--text-muted)', fontSize: 11, margin: '8px 0 0' }}>{item.target}</p>
          </details>
        ))}
      </section>

      {/* --- BOTONES GUARDAR Y DESCARGAR CSV SIDE-BY-SIDE --- */}
      <div className="save-container" style={{ margin: '24px auto', width: '100%', maxWidth: '750px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <button
          className="btn btn-primary"
          onClick={saveToSupabase}
          disabled={isSaving || managedCount === 0}
          style={{
            flex: 1,
            minWidth: '220px',
            height: '52px',
            fontWeight: '800',
            fontSize: '15px',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            cursor: (isSaving || managedCount === 0) ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            opacity: (isSaving || managedCount === 0) ? 0.5 : 1
          }}
        >
          <Save size={18} strokeWidth={2} />
          {isSaving ? 'GUARDANDO...' : isAutoSaving ? 'AUTO-GUARDADO...' : 'GUARDAR MÉTRICAS'}
        </button>

        <button
          className="btn btn-secondary"
          onClick={handleDownloadCSV}
          style={{
            flex: 1,
            minWidth: '220px',
            height: '52px',
            fontWeight: '700',
            fontSize: '14px',
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px'
          }}
          title="Descargar archivo CSV con el detalle de métricas registradas en la sesión"
        >
          <Download size={18} strokeWidth={2} />
          DESCARGAR CSV
        </button>
      </div>
      {lastSavedAt && (
        <div style={{
          fontSize: '11px',
          fontFamily: 'var(--font-mono)',
          color: 'var(--text-muted)',
          textAlign: 'center',
          marginTop: '-12px',
          marginBottom: '20px'
        }}>
          Auto-sincronizado a las {lastSavedAt.toLocaleTimeString()}
        </div>
      )}
    </>
  );
}

export default DashboardStats;
