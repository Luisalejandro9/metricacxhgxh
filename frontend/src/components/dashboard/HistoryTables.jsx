import React, { useState } from 'react';
import { Edit3, Trash2, SlidersHorizontal, RotateCcw, ChevronLeft, ChevronRight, CalendarDays, Layers3 } from 'lucide-react';
import { getResolutionBonusProgress } from '../ResolutionDifferenceBreakdown';
import { formatTmoMin } from '../../utils/formatters';

const RECORD_COLUMNS = [
  { key: 'date', label: 'Fecha' }, { key: 'managed', label: 'Gest.' }, { key: 'closed', label: 'Cerr.' },
  { key: 'closingDiff', label: 'Dif. Cierre' }, { key: 'technicians', label: 'TCO' }, { key: 'transferred', label: 'Transf.' },
  { key: 'efficiency', label: 'Cierre' }, { key: 'gxh', label: 'G/h' }, { key: 'tmo', label: 'TMO Gest.' }, { key: 'actions', label: 'Acciones' }
];
const ACCUM_COLUMNS = [
  { key: 'date', label: 'Fecha' }, { key: 'managed', label: 'Acum. Casos' }, { key: 'closed', label: 'Acum. Cerrados' },
  { key: 'closeRate', label: 'Acum. Cierre' }, { key: 'transferred', label: 'Acum. Transf.' }, { key: 'resolution', label: 'Acum. Reso' },
  { key: 'technicianAverage', label: 'Prom. Técnicos' }, { key: 'gxh', label: 'Acum. GxH' }, { key: 'closingDiff', label: 'Dif-cierre Acum' },
  { key: 'gxhDiff', label: 'Dif. G/h Acum' }, { key: 'resolutionDiff', label: 'Dif. Reso Acum' }, { key: 'tmo', label: 'TMO Promedio' }
];

function ColumnVisibilityFilter({ columns, visibleColumns, setVisibleColumns }) {
  const [open, setOpen] = useState(false);
  const hiddenCount = columns.length - visibleColumns.length;
  const toggleColumn = key => setVisibleColumns(current => current.includes(key) ? current.filter(column => column !== key) : [...current, key]);
  return (
    <div className="column-filter">
      <button type="button" className={`column-filter-trigger${open ? ' active' : ''}`} onClick={() => setOpen(value => !value)} aria-expanded={open} title="Mostrar u ocultar columnas">
        <SlidersHorizontal size={14} /><span>Columnas</span>{hiddenCount > 0 && <span className="column-filter-count">{hiddenCount}</span>}
      </button>
      {open && <>
        <button className="column-filter-backdrop" aria-label="Cerrar filtro de columnas" onClick={() => setOpen(false)} />
        <div className="column-filter-menu">
          <div className="column-filter-menu-header"><span>Mostrar columnas</span><button type="button" onClick={() => setVisibleColumns(columns.map(column => column.key))}><RotateCcw size={12} /> Todas</button></div>
          <div className="column-filter-options">
            {columns.map(column => <label key={column.key} className="column-filter-option"><input type="checkbox" checked={visibleColumns.includes(column.key)} onChange={() => toggleColumn(column.key)} /><span>{column.label}</span></label>)}
          </div>
        </div>
      </>}
    </div>
  );
}

function HistoryTables({ isLoadingHistory, filteredHistory, searchMonth, setSearchMonth, searchDate, setSearchDate, handleOpenEditModal, handleDeleteRecord, getStatusClass, standards }) {
  const [recordColumns, setRecordColumns] = useState(RECORD_COLUMNS.map(column => column.key));
  const [accumColumns, setAccumColumns] = useState(ACCUM_COLUMNS.map(column => column.key));
  const [activeSlide, setActiveSlide] = useState(0);
  const showRecord = key => recordColumns.includes(key);
  const showAccum = key => accumColumns.includes(key);
  const goToSlide = next => setActiveSlide(Math.max(0, Math.min(1, next)));

  return (
    <section className="history-carousel metric-card">
      <div className="history-carousel-header">
        <div className="history-carousel-heading">
          <span className="metric-label">{activeSlide === 0 ? 'Historial de Registros' : 'Historial de Acumulados'}</span>
          <span className="history-carousel-counter">{activeSlide + 1} / 2</span>
        </div>
        <div className="history-carousel-controls">
          <div className="history-carousel-tabs" role="tablist" aria-label="Tipo de historial">
            <button type="button" role="tab" aria-selected={activeSlide === 0} className={activeSlide === 0 ? 'active' : ''} onClick={() => goToSlide(0)}><CalendarDays size={14} /> Registros</button>
            <button type="button" role="tab" aria-selected={activeSlide === 1} className={activeSlide === 1 ? 'active' : ''} onClick={() => goToSlide(1)}><Layers3 size={14} /> Acumulados</button>
          </div>
          <div className="history-carousel-arrows">
            <button type="button" className="history-carousel-arrow" onClick={() => goToSlide(activeSlide - 1)} disabled={activeSlide === 0} aria-label="Historial anterior"><ChevronLeft size={17} /></button>
            <button type="button" className="history-carousel-arrow" onClick={() => goToSlide(activeSlide + 1)} disabled={activeSlide === 1} aria-label="Historial siguiente"><ChevronRight size={17} /></button>
          </div>
        </div>
      </div>
      <div className="history-carousel-viewport">
        <div className="history-carousel-track" style={{ transform: `translateX(-${activeSlide * 50}%)` }}>
          <div className="history-carousel-slide">
            <div className="history-carousel-slide-header">
              <ColumnVisibilityFilter columns={RECORD_COLUMNS} visibleColumns={recordColumns} setVisibleColumns={setRecordColumns} />
              <div className="filter-group history-carousel-filters">
                <label>Mes <input type="month" value={searchMonth} onChange={e => setSearchMonth(e.target.value)} className="filter-input" /></label>
                <label>Fecha <input type="date" value={searchDate} onChange={e => setSearchDate(e.target.value)} className="filter-input" /></label>
              </div>
            </div>
            <div className="table-container">
              {isLoadingHistory ? <div className="loading-state">Cargando historial...</div> : filteredHistory.length === 0 ? <div className="empty-state">No hay nada que mostrar aún...</div> :             <table className="history-table">
              <thead><tr>
                {showRecord('date') && <th>Fecha</th>}
                {showRecord('managed') && <th>Gest.</th>}
                {showRecord('closed') && <th>Cerr.</th>}
                {showRecord('closingDiff') && <th>Dif. Cierre</th>}
                {showRecord('technicians') && <th>TCO</th>}
                {showRecord('transferred') && <th>Transf.</th>}
                {showRecord('efficiency') && <th>Cierre</th>}
                {showRecord('gxh') && <th>G/h</th>}
                {showRecord('tmo') && <th>TMO Gest.</th>}
                {showRecord('actions') && <th>Acciones</th>}
              </tr></thead>
              <tbody>
                {filteredHistory.map(item => (
                  <tr key={item.id}>
                    {showRecord('date') && <td>{item.date}</td>}
                    {showRecord('managed') && <td>{item.cases_managed}</td>}
                    {showRecord('closed') && <td>{item.cases_closed}</td>}
                    {showRecord('closingDiff') && <td style={{ fontWeight: '700', color: item.closingDiff >= 0 ? 'var(--accent-success)' : 'var(--accent-error)' }}>{item.closingDiff > 0 ? `+${item.closingDiff}` : item.closingDiff}</td>}
                    {showRecord('technicians') && <td>{item.technicians_sent}</td>}
                    {showRecord('transferred') && <td>{item.cases_transferred || 0}</td>}
                    {showRecord('efficiency') && <td>{item.efficiency}%</td>}
                    {showRecord('gxh') && <td>{item.cases_per_hour}</td>}
                    {showRecord('tmo') && <td><div className="history-tmo-cell"><span>{formatTmoMin(item.tmo_managed)}</span><span>({item.tmo_managed}s)</span></div></td>}
                    {showRecord('actions') && <td style={{ textAlign: 'center', verticalAlign: 'middle' }}><div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                      <button onClick={() => handleOpenEditModal(item)} style={{ background: 'none', border: 'none', color: 'var(--primary-light)', cursor: 'pointer' }} title="Editar"><Edit3 size={16} /></button>
                      <button onClick={() => handleDeleteRecord(item.id)} style={{ background: 'none', border: 'none', color: 'var(--accent-error)', cursor: 'pointer' }} title="Eliminar"><Trash2 size={16} /></button>
                    </div></td>}
                  </tr>
                ))}
              </tbody>
            </table>}
            </div>
          </div>
          <div className="history-carousel-slide">
            <div className="history-carousel-slide-header">
              <ColumnVisibilityFilter columns={ACCUM_COLUMNS} visibleColumns={accumColumns} setVisibleColumns={setAccumColumns} />
              <span className="history-carousel-hint">Valores acumulados a cada fecha</span>
            </div>
            <div className="table-container">
              {isLoadingHistory ? <div className="loading-state">Cargando historial...</div> : filteredHistory.length === 0 ? <div className="empty-state">No hay nada que mostrar aún...</div> :             <table className="history-table">
              <thead><tr>
                {showAccum('date') && <th>Fecha</th>}
                {showAccum('managed') && <th>Acum. Casos</th>}
                {showAccum('closed') && <th>Acum. Cerrados</th>}
                {showAccum('closeRate') && <th>Acum. Cierre</th>}
                {showAccum('transferred') && <th>Acum. Transf.</th>}
                {showAccum('resolution') && <th>Acum. Reso</th>}
                {showAccum('technicianAverage') && <th>Prom. Técnicos</th>}
                {showAccum('gxh') && <th>Acum. GxH</th>}
                {showAccum('closingDiff') && <th>Dif-cierre Acum</th>}
                {showAccum('gxhDiff') && <th>Dif. G/h Acum</th>}
                {showAccum('resolutionDiff') && <th>Dif. Reso Acum</th>}
                {showAccum('tmo') && <th>TMO Promedio</th>}
              </tr></thead>
              <tbody>
                {filteredHistory.map(item => {
                  const resolutionProgress = getResolutionBonusProgress(item.accumManaged, item.accumTechnicians, standards.resolution_bonus_tiers);
                  const resolutionDifference = resolutionProgress?.difference ?? 0;
                  return (
                    <tr key={item.id + '-accum'}>
                      {showAccum('date') && <td>{item.date}</td>}
                      {showAccum('managed') && <td style={{ fontWeight: 'bold' }}>{item.accumManaged}</td>}
                      {showAccum('closed') && <td style={{ fontWeight: 'bold' }}>{item.accumClosed ?? 0}</td>}
                      {showAccum('closeRate') && <td className={getStatusClass(item.accumCloseRate, standards.CLOSED_GREEN, standards.CLOSED_YELLOW)} style={{ fontWeight: 'bold' }}>{item.accumCloseRate}%</td>}
                      {showAccum('transferred') && <td style={{ fontWeight: '700' }}>{item.accumTransferred || 0}</td>}
                      {showAccum('resolution') && <td className={getStatusClass(item.accumResoRate, standards.RESOLUTION_GREEN, standards.RESOLUTION_YELLOW)} style={{ fontWeight: 'bold' }}>{item.accumResoRate}%</td>}
                      {showAccum('technicianAverage') && <td style={{ fontWeight: '700' }}>{item.accumTechnicianAverage}</td>}
                      {showAccum('gxh') && <td className={getStatusClass(item.accumGxH, standards.GXH_GREEN, standards.GXH_YELLOW)} style={{ fontWeight: 'bold' }}>{item.accumGxH}</td>}
                      {showAccum('closingDiff') && <td style={{ fontWeight: '800', color: item.accumClosingDiff >= 0 ? 'var(--accent-success)' : 'var(--accent-error)', background: 'rgba(255,255,255,0.02)' }}>{item.accumClosingDiff > 0 ? `+${item.accumClosingDiff}` : item.accumClosingDiff}</td>}
                      {showAccum('gxhDiff') && <td style={{ fontWeight: '700', color: parseFloat(item.accumGxhDiff) >= 0 ? 'var(--accent-success)' : 'var(--accent-error)' }}>{parseFloat(item.accumGxhDiff) > 0 ? `+${item.accumGxhDiff}` : item.accumGxhDiff}</td>}
                      {showAccum('resolutionDiff') && <td style={{ fontWeight: '800', color: resolutionDifference >= 0 ? 'var(--accent-success)' : 'var(--accent-error)' }}>{resolutionProgress ? resolutionDifference > 0 ? `+${resolutionDifference}` : resolutionDifference : '—'}</td>}
                      {showAccum('tmo') && <td><div className="history-tmo-cell"><span>{formatTmoMin(item.accumTmoManaged)}</span><span>({item.accumTmoManaged}s)</span></div></td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
export default HistoryTables;
