/**
 * @fileoverview Modal administrativo de detalle de operador con resumen del período,
 * tabla de registros día por día y acciones de moderación/limpieza de cuenta.
 */
import React, { useMemo, useState } from 'react';
import { X, Calendar, Trash2, Eraser, Ban, UserRoundCheck, ArrowLeft, ArrowRight, Layers } from 'lucide-react';

/**
 * Muestra el desglose histórico de un operador y controles administrativos sobre su perfil.
 * @param {object} props
 * @param {object|null} props.viewingUserDetails - Datos consolidados y filas diarias del usuario.
 * @param {Function} props.onClose - Cierra el modal de detalle.
 * @param {object} props.standards - Estándares operativos para colorear métricas.
 * @param {Function} props.getStatusClass - Devuelve la clase de semáforo según umbrales.
 * @param {Function} props.onDeleteClick - Inicia flujo de limpieza y cierre remoto de sesión.
 * @param {Function} props.onClearDataClick - Inicia flujo de borrado únicamente de métricas.
 * @param {Function} props.onBanClick - Inicia flujo de baneo o desbaneo del usuario.
 * @param {boolean} [props.isSuperAdmin=false] - Permite acciones sobre otros administradores.
 * @param {boolean} [props.isProtectedAccount=false] - Bloquea acciones destructivas en cuentas protegidas.
 */
function UserDetailsModal({
  viewingUserDetails,
  onClose,
  standards,
  getStatusClass,
  onDeleteClick,
  onClearDataClick,
  onBanClick,
  isSuperAdmin = false,
  isProtectedAccount = false
}) {

  const [showAccumulatedHistory, setShowAccumulatedHistory] = useState(false);
  const accumulatedRows = useMemo(() => {
    if (!viewingUserDetails?.rows) return [];
    const chronological = [...viewingUserDetails.rows].sort((a, b) => new Date(a.date) - new Date(b.date));
    let managed = 0, closed = 0, transferred = 0, technicians = 0, seconds = 0, tmoWeightedSeconds = 0;
    return chronological.map(row => {
      const rowManaged = Number(row.cases_managed) || 0;
      managed += rowManaged;
      closed += Number(row.cases_closed) || 0;
      transferred += Number(row.cases_transferred) || 0;
      technicians += Number(row.technicians_sent) || 0;
      const parts = String(row.total_time || '00:00:00').split(':').map(Number);
      seconds += (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
      tmoWeightedSeconds += (Number(row.tmo_managed) || 0) * rowManaged;
      const closeRate = managed ? closed / managed * 100 : 0;
      const resolutionRate = managed ? (managed - technicians) / managed * 100 : 0;
      const gxh = seconds ? managed / (seconds / 3600) : 0;
      const zeroTier = (standards.resolution_bonus_tiers || []).find(tier => Number(tier.bonus) === 0);
      const resolutionTarget = Number(zeroTier?.min ?? standards.RESOLUTION_GREEN ?? 0);
      return {
        id: row.id, date: row.date, managed, closed, transferred, technicians, technicianAverage: technicians / Math.max(1, chronological.indexOf(row) + 1), closeRate, resolutionRate, gxh,
        closingDiff: closed - Math.ceil(managed * Number(standards.CLOSED_GREEN) / 100),
        gxhDiff: managed - (seconds / 3600 * Number(standards.GXH_GREEN)),
        resolutionDiff: (managed - technicians) - Math.ceil(managed * resolutionTarget / 100),
        tmo: managed ? tmoWeightedSeconds / managed : 0
      };
    }).reverse();
  }, [viewingUserDetails, standards]);

  if (!viewingUserDetails) return null;

  return (
    <div className="login-overlay drilldown-modal user-details-overlay" style={{ zIndex: 2000 }}>
      <div className="user-details-modal" style={{ position: "relative", overflow: "hidden" }}>
        {/* CABECERA: IDENTIDAD Y ESTADO DE LA CUENTA */}
        <header className="user-details-header">
          <div>
            <h2 style={{ margin: 0, fontSize: '24px', color: 'var(--text-bright)' }}>{viewingUserDetails.email.split('@')[0]}</h2>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>{viewingUserDetails.email}</p>
            {!viewingUserDetails.is_enabled && <span style={{ display: 'inline-flex', marginTop: 6, padding: '3px 8px', borderRadius: 5, background: 'rgba(239,68,68,0.12)', color: 'var(--accent-error)', fontSize: 10, fontWeight: 800 }}>CUENTA BANEADA</span>}
          </div>
          <button className="btn btn-secondary" onClick={onClose} style={{ padding: '8px' }}>
            <X size={20} />
          </button>
        </header>


        <button
          type="button"
          onClick={() => setShowAccumulatedHistory(value => !value)}
          aria-label={showAccumulatedHistory ? 'Cerrar historial acumulado' : 'Abrir historial acumulado'}
          title={showAccumulatedHistory ? 'Volver al historial diario' : 'Ver historial acumulado'}
          style={{ position: 'absolute', zIndex: 12, right: 0, top: '50%', transform: 'translateY(-50%)', width: 48, height: 64, borderRadius: '14px 0 0 14px', border: '2px solid #ef4444', background: '#17191f', color: '#f87171', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 0 14px rgba(239,68,68,.2)' }}
        >
          {showAccumulatedHistory ? <ArrowRight size={25} /> : <ArrowLeft size={25} />}
        </button>
        <section aria-hidden={!showAccumulatedHistory} style={{ position: 'absolute', zIndex: 11, inset: 0, background: 'var(--bg-primary, #17191f)', transform: showAccumulatedHistory ? 'translateX(0)' : 'translateX(100%)', transition: 'transform .38s cubic-bezier(.22,.8,.25,1)', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <header className="user-details-header">
            <div>
              <h2 style={{ margin: 0, fontSize: 20, color: 'var(--text-bright)', display: 'flex', alignItems: 'center', gap: 9 }}><Layers size={19} /> Historial acumulado</h2>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>{viewingUserDetails.email}</p>
            </div>
            <button className="btn btn-secondary" onClick={() => setShowAccumulatedHistory(false)} style={{ padding: 8 }}><ArrowLeft size={18} /> Volver</button>
          </header>
          <div className="user-details-body" style={{ overflow: 'auto', flex: 1 }}>
            <div className="user-details-table-wrap">
              <table className="history-table admin-table user-details-table">
                <thead><tr><th>Fecha</th><th>Acum. Casos</th><th>Acum. Cerrados</th><th>Acum. Cierre</th><th>Acum. Transf.</th><th>Prom. Técnicos</th><th>Acum. Reso</th><th>Acum. GxH</th><th>Dif. Cierre Acum</th><th>Dif. G/h Acum</th><th>Dif. Reso Acum</th><th>TMO Prom.</th></tr></thead>
                <tbody>
                  {accumulatedRows.length ? accumulatedRows.map(row => (
                    <tr key={row.id}>
                      <td style={{ fontWeight: 700 }}>{row.date}</td><td>{row.managed}</td><td>{row.closed}</td><td>{row.closeRate.toFixed(2)}%</td><td>{row.transferred}</td><td>{row.technicianAverage.toFixed(2)}</td><td>{row.resolutionRate.toFixed(2)}%</td><td>{row.gxh.toFixed(2)}</td>
                      <td style={{ color: row.closingDiff >= 0 ? 'var(--accent-success)' : 'var(--accent-error)', fontWeight: 700 }}>{row.closingDiff > 0 ? '+' : ''}{row.closingDiff}</td>
                      <td style={{ color: row.gxhDiff >= 0 ? 'var(--accent-success)' : 'var(--accent-error)', fontWeight: 700 }}>{row.gxhDiff > 0 ? '+' : ''}{row.gxhDiff.toFixed(1)}</td>
                      <td style={{ color: row.resolutionDiff >= 0 ? 'var(--accent-success)' : 'var(--accent-error)', fontWeight: 700 }}>{row.resolutionDiff > 0 ? '+' : ''}{row.resolutionDiff}</td><td>{row.tmo.toFixed(1)}s</td>
                    </tr>
                  )) : <tr><td colSpan="12">No hay registros para mostrar.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* CUERPO: TARJETAS DE RESUMEN Y TABLA DIARIA */}
        <div className="user-details-body">
          {/* Tarjetas de resumen del período */}
          <div className="user-details-stats">
            <div className="metric-card user-details-stat-card">
              <span className="metric-label">Días de Actividad</span>
              <div className="metric-value small">{viewingUserDetails.recordsCount}</div>
            </div>
            <div className="metric-card user-details-stat-card">
              <span className="metric-label">Diferencia cierre ({standards.CLOSED_GREEN}%)</span>
              <div className={`metric-value small ${viewingUserDetails.closingBalance >= 0 ? 'stat-meets-standard' : 'stat-below-standard'}`}>
                {viewingUserDetails.closingBalance > 0 ? `+${viewingUserDetails.closingBalance}` : viewingUserDetails.closingBalance}
              </div>
            </div>
            <div className="metric-card" style={{ background: 'rgba(255,255,255,0.02)' }}>
              <span className="metric-label">Promedio G/h</span>
              <div className="metric-value small">{viewingUserDetails.avgGxh}</div>
            </div>
            <div className="metric-card" style={{ background: 'rgba(255,255,255,0.02)' }}>
              <span className="metric-label">Cierre Total</span>
              <div className={`metric-value small ${getStatusClass(viewingUserDetails.efficiency, standards.CLOSED_GREEN, standards.CLOSED_YELLOW)}`}>
                {viewingUserDetails.efficiency}%
              </div>
            </div>
          </div>

          {/* Tabla de registros fecha por fecha */}
          <h3 className="metric-label user-details-breakdown-title">
            <Calendar size={14} style={{ marginRight: 8 }} /> Desglose fecha por fecha
          </h3>
          <div className="user-details-table-wrap">
          <table className="history-table admin-table user-details-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>T. Conexión</th>
                <th>Gest.</th>
                <th>Cerr.</th>
                <th>TCO</th>
                <th>% Cierre</th>
                <th>G/h</th>
                <th>Dif. Cierre Acum</th>
                <th>Dif. G/h Acum</th>
                <th>Dif. Reso Acum</th>
              </tr>
            </thead>
            <tbody>
              {viewingUserDetails.rows.map(row => (
                <tr key={row.id}>
                  <td style={{ fontWeight: '700' }}>{row.date}</td>
                  <td>{row.total_time}</td>
                  <td>{row.cases_managed}</td>
                  <td>{row.cases_closed}</td>
                  <td>{row.technicians_sent}</td>
                  <td className={getStatusClass(row.efficiency, standards.CLOSED_GREEN, standards.CLOSED_YELLOW)}>{row.efficiency}%</td>
                  <td className={getStatusClass(row.cases_per_hour, standards.GXH_GREEN, standards.GXH_YELLOW)}>{row.cases_per_hour}</td>
                  <td style={{ fontWeight: '700', color: row.accumClosingDiff >= 0 ? 'var(--accent-success)' : 'var(--accent-error)' }}>
                    {row.accumClosingDiff > 0 ? `+${row.accumClosingDiff}` : row.accumClosingDiff}
                  </td>
                  <td style={{ fontWeight: '700', color: parseFloat(row.accumGxhDiff) >= 0 ? 'var(--accent-success)' : 'var(--accent-error)' }}>
                    {parseFloat(row.accumGxhDiff) > 0 ? `+${row.accumGxhDiff}` : row.accumGxhDiff}
                  </td>
                  <td style={{ fontWeight: '700', color: row.accumResoDiff >= 0 ? 'var(--accent-success)' : 'var(--accent-error)' }}>
                    {row.accumResoDiff > 0 ? `+${row.accumResoDiff}` : row.accumResoDiff}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>

        {/* PIE DEL MODAL: ACCIONES ADMINISTRATIVAS SEGÚN PERMISOS */}
        <footer className="user-details-footer">
          {(!isProtectedAccount && (viewingUserDetails.role !== 'admin' || isSuperAdmin)) ? (
            <div className="user-details-actions">
              <button
                className="btn"
                style={{ backgroundColor: 'var(--primary-light)', color: 'white', display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, padding: '8px 12px', borderRadius: 8 }}
                onClick={() => onClearDataClick(viewingUserDetails)}
              >
                <Eraser size={15} />
                <span>Limpiar solo datos</span>
              </button>
              <button
                className="btn"
                style={{ backgroundColor: viewingUserDetails.is_enabled ? 'var(--accent-error)' : 'var(--accent-success)', color: 'white', display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, padding: '8px 12px', borderRadius: 8 }}
                onClick={() => onBanClick(viewingUserDetails)}
              >
                {viewingUserDetails.is_enabled ? <Ban size={15} /> : <UserRoundCheck size={15} />}
                <span>{viewingUserDetails.is_enabled ? 'Banear usuario' : 'Desbanear usuario'}</span>
              </button>
              <button
                className="btn"
                style={{ backgroundColor: 'var(--accent-error)', color: 'white', display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, padding: '8px 12px', borderRadius: 8 }}
                onClick={() => onDeleteClick(viewingUserDetails)}
              >
                <Trash2 size={15} />
                <span>Limpiar y cerrar sesión</span>
              </button>
            </div>
          ) : (
            <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 'bold' }}>{isProtectedAccount ? 'ADMINISTRADOR TOTAL PROTEGIDO' : 'ACCIÓN RESERVADA A ADMINISTRADORES TOTALES'}</div>
          )}
          <button className="btn btn-primary" onClick={onClose}>Cerrar Detalle</button>
        </footer>
      </div>
    </div>
  );
}

export default UserDetailsModal;
