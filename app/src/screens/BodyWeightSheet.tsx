import { useState } from 'react';
import { validBodyWeight } from '../engine/body';
import { todayLocal } from '../format';
import { newId, type AppData } from '../store';

/** Bottom sheet to log a body weight in the user's unit. Numbers only. */
export function BodyWeightSheet({ data, onClose }: { data: AppData; onClose: () => void }) {
  const unit = data.settings.unit;
  const today = todayLocal();
  const [text, setText] = useState('');
  const [date, setDate] = useState(today);
  const weight = parseFloat(text);
  const ok = validBodyWeight(weight, unit, date, today);

  const save = () => {
    if (!ok) return;
    data.saveBodyWeight({ id: newId(), date, weight: Math.round(weight * 10) / 10, unit });
    onClose();
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Log weight" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <h2 style={{ fontSize: '1.3rem' }}>Log weight</h2>
        <label className="field">
          Weight ({unit})
          <input type="number" inputMode="decimal" step="0.1" min="0" value={text} onChange={(e) => setText(e.target.value)} placeholder={unit} autoFocus />
        </label>
        <label className="field">
          Date
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button className="primary" disabled={!ok} onClick={save}>
          Save
        </button>
        <button className="secondary" style={{ marginTop: 8 }} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
