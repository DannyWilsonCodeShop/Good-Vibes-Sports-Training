import { useState } from 'react';
import { unlockAudio } from '../coach/audio';
import { InfoButton, InfoSheet } from '../components/InfoSheet';
import { DRILL_BY_ID, type DrillId } from '../data/calisthenics';
import { buildCalisthenicsSession, defaultDrills, nextConditioning } from '../engine/calisthenics';
import { begin } from '../engine/wizard';
import { newId, type AppData } from '../store';

const RUNNING: DrillId[] = ['hsd', 'mmd1', 'mmd2'];
export function CalisthenicsSetup({ data, onBack }: { data: AppData; onBack: () => void }) {
  const [info, setInfo] = useState<DrillId | null>(null);
  const [addRunning, setAddRunning] = useState(false);
  const [runInfo, setRunInfo] = useState(false);
  const conditioning = nextConditioning(data.sessions);
  const rows: DrillId[] = ['prep', conditioning, 'recovery'];
  function start() {
    unlockAudio();
    const now = new Date();
    data.setActive(begin(buildCalisthenicsSession(addRunning ? [...defaultDrills(data.sessions), ...RUNNING] : defaultDrills(data.sessions), newId(), now), now.getTime()));
  }
  const drill = info ? DRILL_BY_ID[info] : null;
  return (
    <div className="cali-setup">
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Calisthenics</h1>
      <p className="muted cali-sub">Today's workout</p>
      <div className="cali-list">
        {rows.map((id, i) => {
          const d = DRILL_BY_ID[id];
          return (
            <div key={id} className="card cali-card">
              <span className="cali-num" aria-hidden="true">
                {i + 1}
              </span>
              <div className="cali-text">
                <div className="cali-name">{d.name}</div>
                <div className="muted small">
                  {d.exercises.length} exercises{id === conditioning ? ' · Next in rotation' : ''}
                </div>
                <div className="muted small cali-blurb">{d.blurb}</div>
              </div>
              <InfoButton label={`About ${d.name}`} onClick={() => setInfo(id)} />
            </div>
          );
        })}
      </div>
      <div className="switch-row cali-add">
        <span className="cali-add-text">Add running drills</span>
        <InfoButton label="About Add running drills" onClick={() => setRunInfo(true)} />
        <button
          type="button"
          role="switch"
          aria-checked={addRunning}
          aria-label="Add running drills"
          className={`switch ${addRunning ? 'on' : ''}`}
          onClick={() => setAddRunning(!addRunning)}
        />
      </div>
      <button className="primary big cali-start" onClick={start}>
        Start
      </button>
      {runInfo && (
        <InfoSheet
          title="Add running drills"
          sections={[
            { heading: "What's in it", items: RUNNING.map((id) => DRILL_BY_ID[id].name) },
            { heading: 'When', body: 'Done right after the Preparation Drill, before the Conditioning Drill.' },
          ]}
          footer="Based on U.S. Army Field Manual FM 7-22."
          onClose={() => setRunInfo(false)}
        />
      )}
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
