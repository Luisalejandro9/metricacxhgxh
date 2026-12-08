import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Save, Users, RefreshCw } from 'lucide-react';
import { supabase } from '../../lib/supabase';

const getNpsBonus = (value) => {
  const nps = Number(value);
  if (!Number.isFinite(nps)) return 0;
  if (nps < 31.5) return -1;
  if (nps < 33.5) return 0;
  if (nps < 35.5) return 1;
  if (nps < 37.5) return 2;
  if (nps < 40) return 3;
  if (nps < 42.5) return 4;
  return 5;
};

const currentPeriod = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
};

const currentSnapshot = () => new Date().toLocaleDateString('en-CA');

export default function NpsManagerPanel({ users = [] }) {
  const [expanded, setExpanded] = useState(false);
  const [period, setPeriod] = useState(currentPeriod);
  const [values, setValues] = useState({});
  const [savedRows, setSavedRows] = useState({});
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [feedback, setFeedback] = useState('');

  const activeUsers = useMemo(
    () => users.filter(person => person.is_enabled !== false).sort((a, b) => String(a.email || '').localeCompare(String(b.email || ''))),
    [users]
  );

  const loadNps = async () => {
    setLoading(true);
    setFeedback('');
    const { data, error } = await supabase
      .from('nps_bonus_history')
      .select('user_id, nps_percentage, bonus_percentage, snapshot_date')
      .eq('period_month', period)
      .order('snapshot_date', { ascending: false });
    if (error) {
      setFeedback('No se pudieron cargar los NPS: ' + error.message);
      setLoading(false);
      return;
    }
    const latest = {};
    (data || []).forEach(row => {
      if (!latest[row.user_id]) latest[row.user_id] = row;
    });
    setSavedRows(latest);
    setValues(Object.fromEntries(Object.entries(latest).map(([id, row]) => [id, String(row.nps_percentage)])));
    setLoading(false);
  };

  useEffect(() => { loadNps(); }, [period]);

  const updateValue = (id, value) => {
    setValues(current => ({ ...current, [id]: value }));
  };

  const saveNps = async (person) => {
    const raw = values[person.id];
    if (raw === undefined || raw === '' || !Number.isFinite(Number(raw)) || Number(raw) < -100 || Number(raw) > 100) {
      setFeedback('Ingresá un NPS válido entre -100 y 100.');
      return;
    }
    const nps = Number(raw);
    const bonus = getNpsBonus(nps);
    setSavingId(person.id);
    setFeedback('');
    const { error } = await supabase.from('nps_bonus_history').upsert({
      user_id: person.id,
      period_month: period,
      snapshot_date: currentSnapshot(),
      nps_percentage: nps,
      bonus_percentage: bonus,
      source_sheet: 'Carga manual admin'
    }, { onConflict: 'user_id,period_month,snapshot_date' });
    if (error) {
      setFeedback(`Error al guardar ${person.email}: ${error.message}`);
    } else {
      setSavedRows(current => ({
        ...current,
        [person.id]: { user_id: person.id, nps_percentage: nps, bonus_percentage: bonus, snapshot_date: currentSnapshot() }
      }));
      setFeedback(`NPS de ${person.email} guardado correctamente.`);
    }
    setSavingId(null);
  };

  return (
    <section className="metric-card" style={{ marginBottom: 20, padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800 }}>
            <Users size={16} /> Carga manual de NPS
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 4 }}>
            Cargá el porcentaje por operador; la bonificación se calcula automáticamente.
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => setExpanded(value => !value)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {expanded ? 'Ocultar operadores' : 'Ver operadores'}
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      {expanded && (
        <div style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>Período:</label>
            <input type="month" value={period.slice(0, 7)} onChange={event => setPeriod(event.target.value + '-01')} className="filter-input" />
            <button className="btn btn-secondary" onClick={loadNps} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <RefreshCw size={13} /> Actualizar
            </button>
            <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{activeUsers.length} personas</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 1.5fr) minmax(90px, .6fr) minmax(90px, .6fr) 90px', gap: 8, padding: '8px 10px', color: 'var(--text-muted)', fontSize: 10, fontWeight: 800, borderBottom: '1px solid var(--border-light)' }}>
            <span>OPERADOR</span><span>NPS (%)</span><span>BONIFICACIÓN</span><span>ACCIÓN</span>
          </div>
          {activeUsers.map(person => {
            const raw = values[person.id] ?? '';
            const valid = raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= -100 && Number(raw) <= 100;
            const bonus = valid ? getNpsBonus(raw) : 0;
            const saved = savedRows[person.id];
            return (
              <div key={person.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 1.5fr) minmax(90px, .6fr) minmax(90px, .6fr) 90px', gap: 8, alignItems: 'center', padding: '9px 10px', borderBottom: '1px solid var(--border-light)' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, overflowWrap: 'anywhere' }}>{person.full_name || person.email || 'Operador'}</div>
                  {person.full_name && <div style={{ color: 'var(--text-muted)', fontSize: 10 }}>{person.email}</div>}
                </div>
                <input
                  type="number" min="-100" max="100" step="0.01" placeholder="Ej. 42.5"
                  value={raw} onChange={event => updateValue(person.id, event.target.value)}
                  className="filter-input" style={{ width: '100%', minWidth: 0, padding: '8px', fontSize: 12 }}
                />
                <strong style={{ fontSize: 13, color: !valid ? 'var(--text-dim)' : bonus > 0 ? 'var(--accent-success)' : bonus < 0 ? 'var(--accent-error)' : 'var(--text-main)' }}>
                  {valid ? `${bonus > 0 ? '+' : ''}${bonus.toFixed(2)}%` : '—'}
                </strong>
                <button className="btn btn-secondary" disabled={!valid || savingId === person.id} onClick={() => saveNps(person)} style={{ padding: '7px 8px', fontSize: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <Save size={12} /> {savingId === person.id ? '...' : 'Guardar'}
                </button>
                {saved && <div style={{ gridColumn: '1 / -1', color: 'var(--text-muted)', fontSize: 10 }}>Guardado: NPS {Number(saved.nps_percentage).toFixed(2)}% · Bono {Number(saved.bonus_percentage) > 0 ? '+' : ''}{Number(saved.bonus_percentage).toFixed(2)}% · {saved.snapshot_date}</div>}
              </div>
            );
          })}
          {loading && <p style={{ color: 'var(--text-muted)', fontSize: 12 }}>Cargando datos...</p>}
          {feedback && <p role="status" style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 10 }}>{feedback}</p>}
          <p style={{ color: 'var(--text-muted)', fontSize: 10, marginTop: 12 }}>
            Escala aplicada: menor a 31,5 = -1%; 31,5–33,4 = 0%; 33,5–35,4 = +1%; 35,5–37,4 = +2%; 37,5–39,9 = +3%; 40–42,4 = +4%; desde 42,5 = +5%.
          </p>
        </div>
      )}
    </section>
  );
}
