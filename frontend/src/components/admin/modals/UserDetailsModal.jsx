/**
 * @fileoverview Modal administrativo de detalle de operador con resumen del período,
 * tabla de registros día por día y acciones de moderación/limpieza de cuenta.
 */
import React from 'react';
import { X, Calendar, Trash2, Eraser, Ban, UserRoundCheck } from 'lucide-react';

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
  if (!viewingUserDetails) return null;

  return (
    <div className="login-overlay drilldown-modal user-details-overlay" style={{ zIndex: 2000 }}>
      <div className="login-card user-details-modal">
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

        {/* CUERPO: TARJETAS DE RESUMEN Y TABLA DIARIA */}
        <div className="user-details-body">
          {/* Tarjetas de resumen del período */}
          <div className="user-details-stats">
            <div className="metric-card user-details-stat-card">
              <span className="metric-label">Días de Actividad</span>
              <div className="metric-value small">{viewingUserDetails.recordsCount}</div>
            </div>
            <div className="metric-card" style={{ background: 'rgba(255,255,255,0.02)' }}>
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
