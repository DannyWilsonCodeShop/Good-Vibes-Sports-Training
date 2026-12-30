import { useState } from 'react';
import { unlockAudio } from '../coach/audio';
import { InfoButton, InfoSheet } from '../components/InfoSheet';
import { RunIcon } from '../components/Icons';
import { DRILL_BY_ID, type DrillId } from '../data/calisthenics';
import { buildCalisthenicsSession } from '../engine/calisthenics';
import { defaultIntervalPlan } from '../engine/intervals';
import { newRun, type DistUnit } from '../engine/run';
import { IntervalStart } from './IntervalRun';
import type { Session } from '../engine/types';
import { begin } from '../engine/wizard';
import { ExerciseArt } from '../components/ExerciseArt';
import { fmtDate } from '../format';
import { newId, type AppData } from '../store';
const RUNNING_DRILLS: DrillId[] = ['hsd', 'mmd1', 'mmd2'];
export function RunSetup({ data, onBack }: { data: AppData; onBack: () => void }) {
  const { settings, setSettings, sessions } = data;
  const [info, setInfo] = useState(false);
  const [intervals, setIntervals] = useState(false);
  const unit: DistUnit = settings.runUnit ?? (settings.unit === 'kg' ? 'km' : 'mi');
  const last = sessions.filter((s) => s.type === 'run' && s.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  function start() {
    unlockAudio();
    const s: Session = { id: newId(), type: 'run', title: 'Run', startedAt: new Date().toISOString(), items: [], runData: newRun(unit) };
    data.setActive(s);
  }
  function startDrills() {
    unlockAudio();
    const now = new Date();
    data.setActive(begin(buildCalisthenicsSession(RUNNING_DRILLS, newId(), now), now.getTime()));
  }
  if (intervals) return <IntervalStart data={data} plan={defaultIntervalPlan()} onBack={() => setIntervals(false)} />;
  return (
    <div className="run-setup">
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Run</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        GPS distance, pace and splits.{last ? ` Last: ${fmtDate(last.startedAt)}` : ''}
      </p>
      <ExerciseArt artKey="warmup-run" name="Run" />
      <div className="caps section-title">Distance in</div>
      <div className="segmented">
        {(['mi', 'km'] as DistUnit[]).map((u) => (
          <button key={u} className={unit === u ? 'active' : ''} onClick={() => setSettings({ ...settings, runUnit: u })}>
            <strong>{u === 'mi' ? 'Miles' : 'Kilometers'}</strong>
            <span>splits every {u === 'mi' ? 'mile' : 'km'}</span>
          </button>
        ))}
      </div>
      <p className="muted small center" style={{ marginTop: 16 }}>
        Keeps tracking with the phone locked. Your route is saved with the run.
      </p>
      <div className="card run-drills">
        <span className="run-drills-icon" aria-hidden="true">
          <RunIcon size={32} />
        </span>
        <div className="run-drills-text">
          <div className="run-drills-title">Running drills</div>
          <div className="muted small">Warm up before your run</div>
        </div>
        <InfoButton label="About Running drills" onClick={() => setInfo(true)} />
        <button className="secondary run-drills-go" onClick={startDrills}>
          Start drills
        </button>
      </div>
      <button className="primary big" style={{ marginTop: 10 }} onClick={start}>
        Start run
      </button>
      <button className="secondary big-secondary" style={{ marginTop: 8, width: '100%' }} onClick={() => setIntervals(true)}>
        Intervals
      </button>
      {info && (
        <InfoSheet
          title="Running drills"
          sections={[
            { heading: "What's in it", items: RUNNING_DRILLS.map((id) => `${DRILL_BY_ID[id].name}: ${DRILL_BY_ID[id].exercises.map((e) => e.name).join(', ')}`) },
            {
              heading: "How it's done",
              body: 'Do the hip drill on the ground, 5 slow reps of each move (up to 10 if you want more). Then run each movement drill as a 25-yard pass out and back, and tap Done after each one.',
            },
          ]}
          onClose={() => setInfo(false)}
        />
      )}
    </div>
  );
}
