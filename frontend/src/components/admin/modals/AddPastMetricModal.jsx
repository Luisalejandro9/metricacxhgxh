/**
 * @fileoverview Modal administrativo para registrar métricas de una fecha pasada
 * que no fue cargada en la plataforma, con vista previa en vivo de los valores
 * calculados y detección automática de registros duplicados.
 */
import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  X,
  AlertCircle,
  CheckCircle2,
  Eye,
  Clock,
  User,
  Save
} from 'lucide-react';
import { formatTime, formatTmoMin, getTodayDateStr } from '../../../utils/formatters';

const getYesterdayDateStr = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getTodayDateStr(d);
};

const formatReadableDate = (dateStr) => {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return 'Sin fecha';
  const [year, month, day] = dateStr.split('-');
  return `${day}/${month}/${year}`;
};

const toNonNegativeInt = (value) => {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const sanitizeNumericInput = (rawValue, max = null) => {
  if (rawValue === '') return '';
  const parsed = parseInt(rawValue, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return '0';
  return String(max !== null ? Math.min(max, parsed) : parsed);
};

/**
 * Modal con formulario y vista previa en vivo para agregar una jornada pasada faltante.
 * @param {object} props
 * @param {boolean} props.show - Indica si el modal está visible.
 * @param {Function} props.onClose - Cierra el modal sin guardar.
 * @param {Array<object>} props.users - Lista de perfiles registrados.
 * @param {Array<object>} props.allMetrics - Historial completo cargado para validar duplicados.
 * @param {string} [props.defaultUserEmail=''] - Email preseleccionado si hay un filtro activo.
 * @param {object} props.standards - Estándares operativos para semáforos y metas.
 * @param {Function} props.getStatusClass - Devuelve la clase de semáforo según umbrales.
 * @param {Function} [props.calculateRecordBonus] - Calcula bonificación estimada del día.
 * @param {Function} props.onSave - Callback async que recibe el payload listo para insertar.
 * @param {boolean} props.isSaving - Indica si la inserción está en curso.
 * @param {boolean} [props.allowUserSelection=true] - Si es false, bloquea el registro al usuario preseleccionado (modo panel usuario).
 */
function AddPastMetricModal(props) {
  if (!props.show) return null;
  return <AddPastMetricModalContent {...props} />;
}

function AddPastMetricModalContent({
  onClose,
  users = [],
  allMetrics = [],
  defaultUserEmail = '',
  standards,
  getStatusClass,
  calculateRecordBonus,
  onSave,
  isSaving = false,
  allowUserSelection = true
}) {
  const todayStr = useMemo(() => getTodayDateStr(), []);
  const maxPastDate = useMemo(() => getYesterdayDateStr(), []);

  const sortedUsers = useMemo(() => (
    [...users].sort((a, b) => {
      if (a.is_enabled !== b.is_enabled) return a.is_enabled === false ? 1 : -1;
      return String(a.email || '').localeCompare(String(b.email || ''));
    })
  ), [users]);

  const initialUserId = useMemo(() => {
    const preferredUser =
      (defaultUserEmail && sortedUsers.find(u => u.email === defaultUserEmail))
      || sortedUsers.find(u => u.is_enabled !== false)
      || sortedUsers[0];
    return preferredUser?.id || '';
  }, [defaultUserEmail, sortedUsers]);

  const [formData, setFormData] = useState(() => ({
    userId: initialUserId,
    date: '',
    managed: 0,
    closed: 0,
    technicians: 0,
    transferred: 0,
    h: 0,
    m: 0,
    s: 0
  }));
  const [submitError, setSubmitError] = useState('');

  const selectedUser = useMemo(
    () => sortedUsers.find(u => u.id === formData.userId) || null,
    [sortedUsers, formData.userId]
  );

  // Verificar si ya existe un registro para (operador, fecha)
  const existingRecord = useMemo(() => {
    if (!formData.userId || !formData.date) return null;
    return allMetrics.find(m => m.user_id === formData.userId && m.date === formData.date) || null;
  }, [allMetrics, formData.userId, formData.date]);

  // Cálculos derivados idénticos a Dashboard.jsx
  const preview = useMemo(() => {
    const managed = toNonNegativeInt(formData.managed);
    const closed = toNonNegativeInt(formData.closed);
    const technicians = toNonNegativeInt(formData.technicians);
    const transferred = toNonNegativeInt(formData.transferred);
    const h = toNonNegativeInt(formData.h);
    const m = Math.min(59, toNonNegativeInt(formData.m));
    const s = Math.min(59, toNonNegativeInt(formData.s));

    const totalSeconds = (h * 3600) + (m * 60) + s;
    const totalHours = totalSeconds / 3600;
    const closeRate = managed > 0 ? (closed / managed) * 100 : 0;
    const resolutionRate = managed > 0 ? ((managed - technicians) / managed) * 100 : 0;
    const managedPerHour = totalHours > 0 ? managed / totalHours : 0;
    const closedPerHour = totalHours > 0 ? closed / totalHours : 0;
    const tmoCase = closed > 0 ? Math.floor(totalSeconds / closed) : 0;
    const tmoManaged = managed > 0 ? Math.floor(totalSeconds / managed) : 0;
    const bonus = calculateRecordBonus
      ? calculateRecordBonus(managedPerHour.toFixed(2), resolutionRate.toFixed(2))
      : null;

    return {
      managed,
      closed,
      technicians,
      transferred,
      totalSeconds,
      totalTimeStr: formatTime(totalSeconds),
      closeRate: parseFloat(closeRate.toFixed(2)),
      resolutionRate: parseFloat(resolutionRate.toFixed(2)),
      managedPerHour: parseFloat(managedPerHour.toFixed(2)),
      closedPerHour: parseFloat(closedPerHour.toFixed(2)),
      tmoCase,
      tmoManaged,
      bonus
    };
  }, [formData, calculateRecordBonus]);

  // Validaciones de negocio
  const validation = useMemo(() => {
    if (!formData.userId) return { valid: false, reason: 'Seleccioná un operador.' };
    if (!formData.date) return { valid: false, reason: 'Seleccioná una fecha pasada.' };
    if (formData.date >= todayStr) {
      return { valid: false, reason: 'Solo se permiten fechas pasadas (anteriores a hoy).' };
    }
    if (existingRecord) {
      return { valid: false, reason: 'Ya existe un registro para ese operador en la fecha seleccionada.' };
    }
    if (preview.managed <= 0 && preview.totalSeconds <= 0) {
      return { valid: false, reason: 'Ingresá al menos una gestión o un tiempo de conexión.' };
    }
    if (preview.closed + preview.transferred > preview.managed) {
      return { valid: false, reason: 'La suma de cerrados y transferidos no puede superar los gestionados.' };
    }
    if (preview.technicians > preview.managed) {
      return { valid: false, reason: 'Los TCO enviados no pueden superar los casos gestionados.' };
    }
    return { valid: true, reason: '' };
  }, [formData.userId, formData.date, todayStr, existingRecord, preview]);

  const updateField = (field, value) => {
    setSubmitError('');
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validation.valid || isSaving) return;
    setSubmitError('');

    const payload = {
      user_id: formData.userId,
      date: formData.date,
      total_time: preview.totalTimeStr,
      cases_closed: preview.closed,
      cases_managed: preview.managed,
      efficiency: preview.closeRate,
      cases_per_hour: preview.managedPerHour,
      avg_closed_per_hour: preview.closedPerHour,
      tmo_case: preview.tmoCase,
      tmo_managed: preview.tmoManaged,
      technicians_sent: preview.technicians,
      cases_transferred: preview.transferred,
      resolution_rate: preview.resolutionRate
    };

    try {
      await onSave(payload, selectedUser?.email || '');
    } catch (error) {
      setSubmitError(error?.message || 'No se pudo guardar el registro.');
    }
  };

  const dateIsFutureOrToday = Boolean(formData.date && formData.date >= todayStr);
  const dateIsAvailable = Boolean(formData.userId && formData.date && !dateIsFutureOrToday && !existingRecord);

  return (
    <div
      role="presentation"
      className="drilldown-modal"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 5500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-past-metric-title"
        className="past-metric-modal"
      >
        {/* CABECERA */}
        <header className="past-metric-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CalendarPlus size={20} className="text-primary" />
              <h2 id="add-past-metric-title" style={{ margin: 0, fontSize: '19px', color: 'var(--text-bright)' }}>
                Cargar datos de fecha pasada
              </h2>
            </div>
            <p style={{ margin: '5px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
              Revisá la vista previa antes de guardar. Solo se permiten fechas anteriores a hoy sin registro previo.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Cerrar modal"
            style={{ padding: '7px' }}
          >
            <X size={18} />
          </button>
        </header>

        {/* CUERPO: FORMULARIO + VISTA PREVIA */}
        <form onSubmit={handleSubmit} className="past-metric-body">
          <div className="past-metric-grid">
            {/* COLUMNA IZQUIERDA: FORMULARIO */}
            <div className="past-metric-form-col">
              <div className="past-metric-field">
                <label htmlFor={allowUserSelection ? 'past-metric-user' : undefined} className="past-metric-label">
                  <User size={12} /> {allowUserSelection ? 'Operador' : 'Tu cuenta'}
                </label>
                {allowUserSelection ? (
                  <select
                    id="past-metric-user"
                    className="filter-input past-metric-input"
                    value={formData.userId}
                    onChange={e => updateField('userId', e.target.value)}
                    disabled={isSaving}
                  >
                    {sortedUsers.length === 0 && <option value="">Sin operadores registrados</option>}
                    {sortedUsers.map(person => (
                      <option key={person.id} value={person.id}>
                        {person.email}{person.is_enabled === false ? ' (baneado)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div
                    className="filter-input past-metric-input"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      opacity: 0.9,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {selectedUser?.email || defaultUserEmail || 'Usuario actual'}
                  </div>
                )}
              </div>

              <div className="past-metric-field">
                <label htmlFor="past-metric-date" className="past-metric-label">
                  <CalendarPlus size={12} /> Fecha faltante
                </label>
                <input
                  id="past-metric-date"
                  type="date"
                  max={maxPastDate}
                  className="filter-input past-metric-input"
                  value={formData.date}
                  onChange={e => updateField('date', e.target.value)}
                  disabled={isSaving}
                  required
                />

                {!formData.date && (
                  <div className="past-metric-status neutral">
                    Seleccioná una fecha anterior a hoy ({formatReadableDate(maxPastDate)} o previa).
                  </div>
                )}
                {dateIsFutureOrToday && (
                  <div className="past-metric-status error">
                    <AlertCircle size={13} />
                    <span>No se puede cargar la fecha actual ni una fecha futura.</span>
                  </div>
                )}
                {existingRecord && !dateIsFutureOrToday && (
                  <div className="past-metric-status error">
                    <AlertCircle size={13} />
                    <span>
                      Ya existe registro el {formatReadableDate(formData.date)} (Gest: {existingRecord.cases_managed ?? 0}, Cerr: {existingRecord.cases_closed ?? 0}, Tiempo: {existingRecord.total_time || '00:00:00'}).
                    </span>
                  </div>
                )}
                {dateIsAvailable && (
                  <div className="past-metric-status success">
                    <CheckCircle2 size={13} />
                    <span>Fecha disponible sin registro previo para este operador.</span>
                  </div>
                )}
              </div>

              <div className="past-metric-numbers-grid">
                <div className="past-metric-field">
                  <label htmlFor="past-metric-managed" className="past-metric-label">Gestionados</label>
                  <input
                    id="past-metric-managed"
                    type="number"
                    min="0"
                    placeholder="0"
                    className="filter-input past-metric-input"
                    value={formData.managed}
                    onFocus={e => e.target.select()}
                    onChange={e => updateField('managed', sanitizeNumericInput(e.target.value))}
                    onBlur={() => { if (formData.managed === '') updateField('managed', '0'); }}
                    disabled={isSaving}
                  />
                </div>
                <div className="past-metric-field">
                  <label htmlFor="past-metric-closed" className="past-metric-label">Cerrados</label>
                  <input
                    id="past-metric-closed"
                    type="number"
                    min="0"
                    placeholder="0"
                    className="filter-input past-metric-input"
                    value={formData.closed}
                    onFocus={e => e.target.select()}
                    onChange={e => updateField('closed', sanitizeNumericInput(e.target.value))}
                    onBlur={() => { if (formData.closed === '') updateField('closed', '0'); }}
                    disabled={isSaving}
                  />
                </div>
                <div className="past-metric-field">
                  <label htmlFor="past-metric-techs" className="past-metric-label">TCO Enviados</label>
                  <input
                    id="past-metric-techs"
                    type="number"
                    min="0"
                    placeholder="0"
                    className="filter-input past-metric-input"
                    value={formData.technicians}
                    onFocus={e => e.target.select()}
                    onChange={e => updateField('technicians', sanitizeNumericInput(e.target.value))}
                    onBlur={() => { if (formData.technicians === '') updateField('technicians', '0'); }}
                    disabled={isSaving}
                  />
                </div>
                <div className="past-metric-field">
                  <label htmlFor="past-metric-transferred" className="past-metric-label">Transferidos</label>
                  <input
                    id="past-metric-transferred"
                    type="number"
                    min="0"
                    placeholder="0"
                    className="filter-input past-metric-input"
                    value={formData.transferred}
                    onFocus={e => e.target.select()}
                    onChange={e => updateField('transferred', sanitizeNumericInput(e.target.value))}
                    onBlur={() => { if (formData.transferred === '') updateField('transferred', '0'); }}
                    disabled={isSaving}
                  />
                </div>
              </div>

              <div className="past-metric-field">
                <label className="past-metric-label" style={{ justifyContent: 'center' }}>
                  <Clock size={12} /> Tiempo Total de Conexión (HH:MM:SS)
                </label>
                <div className="time-inputs" style={{ marginBottom: 0 }}>
                  <div className="input-group">
                    <label htmlFor="past-metric-h" style={{ display: 'block', textAlign: 'center', fontSize: '10px', color: 'var(--text-dim)', marginBottom: '4px' }}>H</label>
                    <input
                      id="past-metric-h"
                      type="number"
                      min="0"
                      placeholder="0"
                      value={formData.h}
                      onFocus={e => e.target.select()}
                      onChange={e => updateField('h', sanitizeNumericInput(e.target.value))}
                      onBlur={() => { if (formData.h === '') updateField('h', '0'); }}
                      disabled={isSaving}
                    />
                  </div>
                  <div className="input-divider">:</div>
                  <div className="input-group">
                    <label htmlFor="past-metric-m" style={{ display: 'block', textAlign: 'center', fontSize: '10px', color: 'var(--text-dim)', marginBottom: '4px' }}>M</label>
                    <input
                      id="past-metric-m"
                      type="number"
                      min="0"
                      max="59"
                      placeholder="0"
                      value={formData.m}
                      onFocus={e => e.target.select()}
                      onChange={e => updateField('m', sanitizeNumericInput(e.target.value, 59))}
                      onBlur={() => { if (formData.m === '') updateField('m', '0'); }}
                      disabled={isSaving}
                    />
                  </div>
                  <div className="input-divider">:</div>
                  <div className="input-group">
                    <label htmlFor="past-metric-s" style={{ display: 'block', textAlign: 'center', fontSize: '10px', color: 'var(--text-dim)', marginBottom: '4px' }}>S</label>
                    <input
                      id="past-metric-s"
                      type="number"
                      min="0"
                      max="59"
                      placeholder="0"
                      value={formData.s}
                      onFocus={e => e.target.select()}
                      onChange={e => updateField('s', sanitizeNumericInput(e.target.value, 59))}
                      onBlur={() => { if (formData.s === '') updateField('s', '0'); }}
                      disabled={isSaving}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* COLUMNA DERECHA: VISTA PREVIA EN VIVO */}
            <div className="past-metric-preview-col">
              <div className="past-metric-preview-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Eye size={15} className="text-primary" />
                  <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-bright)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Vista previa del registro
                  </span>
                </div>
                <span className={`past-metric-badge ${existingRecord || dateIsFutureOrToday ? 'error' : dateIsAvailable ? 'success' : 'neutral'}`}>
                  {existingRecord ? 'DUPLICADO' : dateIsFutureOrToday ? 'FECHA INVÁLIDA' : formData.date ? formatReadableDate(formData.date) : 'SIN FECHA'}
                </span>
              </div>

              <div className="past-metric-preview-meta">
                <div>
                  <span className="past-metric-meta-key">Operador</span>
                  <span className="past-metric-meta-val">{selectedUser?.email || 'No seleccionado'}</span>
                </div>
                <div>
                  <span className="past-metric-meta-key">Fecha a registrar</span>
                  <span className="past-metric-meta-val">{formData.date ? `${formData.date} (${formatReadableDate(formData.date)})` : '—'}</span>
                </div>
              </div>

              <div className="past-metric-kpi-grid">
                <div className="past-metric-kpi-card">
                  <span className="past-metric-kpi-label">% Cierre</span>
                  <strong className={getStatusClass(preview.closeRate, standards.CLOSED_GREEN, standards.CLOSED_YELLOW)}>
                    {preview.closeRate.toFixed(2)}%
                  </strong>
                </div>
                <div className="past-metric-kpi-card">
                  <span className="past-metric-kpi-label">% Resolución</span>
                  <strong className={getStatusClass(preview.resolutionRate, standards.RESOLUTION_GREEN, standards.RESOLUTION_YELLOW)}>
                    {preview.resolutionRate.toFixed(2)}%
                  </strong>
                </div>
                <div className="past-metric-kpi-card">
                  <span className="past-metric-kpi-label">G/h</span>
                  <strong className={getStatusClass(preview.managedPerHour, standards.GXH_GREEN, standards.GXH_YELLOW)}>
                    {preview.managedPerHour.toFixed(2)}
                  </strong>
                </div>
                <div className="past-metric-kpi-card">
                  <span className="past-metric-kpi-label">CxH</span>
                  <strong style={{ color: 'var(--text-bright)' }}>
                    {preview.closedPerHour.toFixed(2)}
                  </strong>
                </div>
                <div className="past-metric-kpi-card">
                  <span className="past-metric-kpi-label">TMO Cerrado</span>
                  <strong style={{ color: 'var(--text-bright)' }}>
                    {formatTmoMin(preview.tmoCase)}
                  </strong>
                </div>
                <div className="past-metric-kpi-card">
                  <span className="past-metric-kpi-label">TMO Gestionado</span>
                  <strong style={{ color: 'var(--text-bright)' }}>
                    {formatTmoMin(preview.tmoManaged)}
                  </strong>
                </div>
              </div>

              <div className="past-metric-table-wrap">
                <table className="history-table admin-table past-metric-table">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Tiempo</th>
                      <th>Gest.</th>
                      <th>Cerr.</th>
                      <th>Transf.</th>
                      <th>TCO</th>
                      <th>% Cierre</th>
                      <th>G/h</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ fontWeight: 700 }}>{formData.date || 'YYYY-MM-DD'}</td>
                      <td>{preview.totalTimeStr}</td>
                      <td>{preview.managed}</td>
                      <td>{preview.closed}</td>
                      <td>{preview.transferred}</td>
                      <td>{preview.technicians}</td>
                      <td className={getStatusClass(preview.closeRate, standards.CLOSED_GREEN, standards.CLOSED_YELLOW)}>
                        {preview.closeRate}%
                      </td>
                      <td className={getStatusClass(preview.managedPerHour, standards.GXH_GREEN, standards.GXH_YELLOW)}>
                        {preview.managedPerHour}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {preview.bonus !== null && (
                <div className="past-metric-bonus-row">
                  <span>Bonificación estimada del día (GxH + Reso)</span>
                  <strong style={{ color: preview.bonus >= 0 ? 'var(--accent-success)' : 'var(--accent-error)' }}>
                    {preview.bonus > 0 ? `+${preview.bonus.toFixed(1)}` : preview.bonus.toFixed(1)}%
                  </strong>
                </div>
              )}

              <p style={{ margin: '10px 0 0', fontSize: '11px', color: 'var(--text-dim)', lineHeight: 1.4 }}>
                Este registro se insertará como una nueva fila en <code style={{ fontFamily: 'var(--font-mono)' }}>daily_metrics</code> sin modificar ni sobrescribir otras fechas.
              </p>
            </div>
          </div>

          {submitError && (
            <div className="past-metric-status error" style={{ marginTop: '14px' }}>
              <AlertCircle size={14} />
              <span>{submitError}</span>
            </div>
          )}

          {/* PIE */}
          <footer className="past-metric-footer">
            <div style={{ fontSize: '12px', color: validation.valid ? 'var(--accent-success)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {validation.valid ? (
                <>
                  <CheckCircle2 size={14} />
                  <span>Listo para cargar el {formatReadableDate(formData.date)}.</span>
                </>
              ) : (
                <>
                  <AlertCircle size={14} />
                  <span>{validation.reason}</span>
                </>
              )}
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSaving}>
                Cancelar
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!validation.valid || isSaving}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}
              >
                <Save size={14} />
                {isSaving ? 'Guardando...' : 'Confirmar y cargar'}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default AddPastMetricModal;
