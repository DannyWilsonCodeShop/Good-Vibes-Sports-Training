import { unlockAudio } from '../coach/audio';
import { newRun, type DistUnit } from '../engine/run';
import type { Session } from '../engine/types';
import { ExerciseArt } from '../components/ExerciseArt';
import { fmtDate } from '../format';
import { newId, type AppData } from '../store';

export function RunSetup({ data, onBack }: { data: AppData; onBack: () => void }) {
  const { settings, setSettings, sessions } = data;
  const unit: DistUnit = settings.runUnit ?? (settings.unit === 'kg' ? 'km' : 'mi');
  const last = sessions.filter((s) => s.type === 'run' && s.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];

  function start() {
    unlockAudio();
    const s: Session = { id: newId(), type: 'run', title: 'Run', startedAt: new Date().toISOString(), items: [], runData: newRun(unit) };
    data.setActive(s);
  }

  return (
    <>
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
      <button className="primary big" style={{ marginTop: 10 }} onClick={start}>
        Start run
      </button>
    </>
  );
}
