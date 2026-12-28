import { useState } from 'react';
import { unlockAudio } from '../coach/audio';
import { InfoButton, InfoSheet } from '../components/InfoSheet';
import { CALI_DRILLS, DRILL_BY_ID, type DrillId } from '../data/calisthenics';
import { buildCalisthenicsSession, defaultDrills } from '../engine/calisthenics';
import { begin } from '../engine/wizard';
import { newId, type AppData } from '../store';

export function CalisthenicsSetup({ data, onBack }: { data: AppData; onBack: () => void }) {
  const [selected, setSelected] = useState<DrillId[]>(() => defaultDrills(data.sessions));
  const [info, setInfo] = useState<DrillId | null>(null);
  const toggle = (id: DrillId) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  function start() {
    if (!selected.length) return;
    unlockAudio();
    const now = new Date();
    data.setActive(begin(buildCalisthenicsSession(selected, newId(), now), now.getTime()));
  }
  const drill = info ? DRILL_BY_ID[info] : null;
  return (
    <div className="cali-setup">
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Calisthenics</h1>
      <p className="muted cali-sub">Bodyweight drills and mobility</p>
      <div className="cali-list">
        {CALI_DRILLS.map((d) => {
          const on = selected.includes(d.id);
          return (
            <div
              key={d.id}
              role="checkbox"
              aria-checked={on}
              tabIndex={0}
              className={`card cali-card ${on ? 'selected' : ''}`}
              onClick={() => toggle(d.id)}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === ' ' || e.key === 'Enter')) {
                  e.preventDefault();
                  toggle(d.id);
                }
              }}
            >
              <div className="cali-text">
                <div className="cali-name">
                  {d.name} <span className="muted small">· {d.exercises.length} exercises</span>
                </div>
                <div className="muted small cali-blurb">{d.blurb}</div>
              </div>
              <InfoButton label={`About ${d.name}`} onClick={() => setInfo(d.id)} />
              <span className={`cali-check ${on ? 'on' : ''}`} aria-hidden="true">
                {on ? '✓' : ''}
              </span>
            </div>
          );
        })}
      </div>
      <button className="primary big cali-start" disabled={!selected.length} onClick={start}>
        {selected.length ? `Start · ${selected.length} ${selected.length === 1 ? 'drill' : 'drills'}` : 'Start'}
      </button>
      {drill && (
        <InfoSheet
          title={drill.name}
          sections={[
            { heading: "What it's for", body: drill.purpose },
            { heading: "What's in it", items: drill.exercises.map((e) => e.name), ordered: true },
            { heading: 'How many', body: drill.reps },
          ]}
          footer="Based on U.S. Army Field Manual FM 7-22."
          onClose={() => setInfo(null)}
        />
      )}
    </div>
  );
}
