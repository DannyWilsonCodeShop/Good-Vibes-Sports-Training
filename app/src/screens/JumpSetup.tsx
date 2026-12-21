import { useState } from 'react';
import { REST_WEEK, TOTAL_WEEKS, nextSlot, prescription, weekDays } from '../data/plyometrics';
import { buildJump, jumpDayLabel, jumpProgress } from '../engine/session';
import { unlockAudio } from '../coach/audio';
import { begin } from '../engine/wizard';
import { fmtDate, todayLocal } from '../format';
import { newId, type AppData } from '../store';

export function WeekStrip({ done, current }: { done: Record<number, number>; current?: number }) {
  return (
    <div className="week-dots" style={{ margin: '6px 0 16px', gap: 5 }}>
      {Array.from({ length: TOTAL_WEEKS }, (_, i) => i + 1).map((w) => {
        const complete = w !== REST_WEEK && (done[w] ?? 0) >= weekDays(w).length;
        return (
          <span
            key={w}
            className={complete ? 'on' : ''}
            style={{
              fontSize: 10,
              borderColor: w === current ? 'var(--accent)' : undefined,
              borderWidth: w === current ? 2.2 : undefined,
              borderStyle: w === REST_WEEK ? 'dashed' : undefined,
              color: w === REST_WEEK ? 'var(--muted)' : undefined,
            }}
          >
            {w === REST_WEEK ? 'R' : w}
          </span>
        );
      })}
    </div>
  );
}

export function HeightForm({ data, onDone }: { data: AppData; onDone?: () => void }) {
  const [date, setDate] = useState(todayLocal());
  const [inches, setInches] = useState('');
  const v = Number(inches);
  return (
    <div className="card">
      <h2>Log vertical jump</h2>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label className="field" style={{ flex: 1 }}>
          Date
          <input type="date" value={date} max={todayLocal()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field" style={{ width: 120 }}>
          Inches
          <input inputMode="decimal" type="number" step="0.5" value={inches} placeholder="24.5" onChange={(e) => setInches(e.target.value)} />
        </label>
      </div>
      <button
        className="primary"
        disabled={!(v > 0 && v < 80) || !date}
        onClick={() => {
          data.saveHeight({ id: newId(), date, inches: v });
          setInches('');
          onDone?.();
        }}
      >
        Save height
      </button>
    </div>
  );
}

export function JumpSetup({ data, onBack }: { data: AppData; onBack: () => void }) {
  const { sessions, settings, setActive } = data;
  const [logging, setLogging] = useState(false);
  const done = jumpProgress(sessions, settings.jumpRun);
  const slot = nextSlot(done);

  const last12 = sessions
    .filter((s) => s.type === 'jump' && s.finishedAt && (s.run ?? 1) === settings.jumpRun && s.week === 12)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const restUntil = last12 ? new Date(Date.parse(last12.startedAt) + 7 * 86400_000) : null;
  const inRestWeek = slot?.week === 14 && restUntil && restUntil.getTime() > Date.now();

  function start() {
    unlockAudio();
    const now = new Date();
    const s = buildJump({ id: newId(), history: sessions, run: settings.jumpRun, now });
    if (s) setActive(begin(s, now.getTime()));
  }

  return (
    <>
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Plyometrics</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        15-week program{slot ? ` · Week ${slot.week} · ${jumpDayLabel(slot.week, slot.dayIndex)}` : ' · complete'}
      </p>
      <WeekStrip done={done} current={slot?.week} />

      {!slot && (
        <div className="card accent small">
          <strong>You finished all 15 weeks.</strong> Restart the program in Settings whenever you like.
        </div>
      )}
      {inRestWeek && (
        <div className="card accent small">
          <strong>Week 13 is an off week in this program.</strong> Week 14 starts after {fmtDate(restUntil!.toISOString())}.
        </div>
      )}

      {slot && (
        <div className="card">
          {prescription(slot.week, slot.dayIndex).map(({ exercise, sets, reps }) => (
            <div key={exercise.key} className="plan-row">
              <span>{exercise.name}</span>
              <span className="muted small">
                {sets} × {reps}
                {exercise.eachLeg ? ' each leg' : ''}
              </span>
            </div>
          ))}
          <p className="muted small" style={{ marginBottom: 0 }}>
            Program timing: up to 2:00 between sets, none between exercises.
          </p>
        </div>
      )}

      {logging ? (
        <HeightForm data={data} onDone={() => setLogging(false)} />
      ) : (
        <p className="center">
          <button className="link" onClick={() => setLogging(true)}>
            Log vertical jump
          </button>
        </p>
      )}

      {slot && (
        <button className="primary big" style={{ marginTop: 12 }} onClick={start}>
          Start
        </button>
      )}
    </>
  );
}
