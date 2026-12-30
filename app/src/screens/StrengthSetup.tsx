import { useState } from 'react';
import { type DayId, type DayPlan } from '../data/exercises';
import { buildStrength } from '../engine/session';
import type { Session } from '../engine/types';
import { unlockAudio } from '../coach/audio';
import { begin } from '../engine/wizard';
import { GOALS, type GoalId } from '../engine/weightEngine';
import { coachStrengthGoal } from '../engine/coach/strengthGoal';
import { fmtDayShort } from '../format';
import { newId, type AppData } from '../store';
import { PlanEditor } from './PlanEditor';

/** The day after the last strength day trained, in plan order. */
export function nextDay(plans: DayPlan[], sessions: Session[]): DayPlan {
  const last = sessions
    .filter((s) => s.type === 'strength' && s.finishedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const i = last ? plans.findIndex((p) => p.id === last.dayId) : -1;
  return plans[(i + 1) % plans.length];
}

export function StrengthSetup({ data, onBack, initialDayName }: { data: AppData; onBack: () => void; initialDayName?: string }) {
  const { settings, setSettings, plans, sessions, setActive } = data;
  const suggested = nextDay(plans, sessions);
  const [dayId, setDayId] = useState<DayId>((initialDayName ? plans.find((p) => p.name === initialDayName) : undefined)?.id ?? suggested.id);
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  // A Coach Program with one clear strength goal sets the goal; the user's Change overrides it for this screen.
  const [goal, setGoal] = useState<GoalId>(() => (data.program?.status === 'active' ? coachStrengthGoal(data.coachProfile) : null) ?? settings.goal);
  const plan = plans.find((p) => p.id === dayId) ?? suggested;
  const count = plan.groups.reduce((n, g) => n + g.exerciseIds.length, 0);

  const lastFor = (id: DayId) =>
    sessions.filter((s) => s.type === 'strength' && s.finishedAt && s.dayId === id).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];

  function start() {
    unlockAudio();
    const now = new Date();
    const s = buildStrength({ id: newId(), plan, goal, unit: settings.unit, history: sessions, now });
    setActive(begin(s, now.getTime()));
  }

  if (editing) return <PlanEditor data={data} dayId={dayId} onClose={() => setEditing(false)} />;

  return (
    <>
      <button className="link back" onClick={onBack}>
        ‹ Back
      </button>
      <h1>Strength</h1>

      <div className="caps section-title">Today</div>
      <div className="card">
        <div className="row">
          <strong style={{ fontSize: '1.4rem' }}>{plan.name}</strong>
          <button className="link" onClick={() => setPicking(true)}>
            Change
          </button>
        </div>
        <div className="muted small">{plan.groups.map((g) => g.name).join(' · ')}</div>
        <div className="muted small">
          {count} exercises · about {Math.round((count * 3 * 1.6) / 5) * 5 + 15} min ·{' '}
          <button className="link small" style={{ padding: 0 }} onClick={() => setEditing(true)}>
            Edit
          </button>
        </div>
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <span className="small">
          <strong>Goal:</strong> {GOALS[goal].label} · {GOALS[goal].range.min}-{GOALS[goal].range.max} reps
        </span>
        <button className="link" onClick={() => setGoalOpen(true)}>
          Change
        </button>
      </div>

      <div style={{ height: 24 }} />
      <button className="primary big" onClick={start}>
        Start
      </button>

      {goalOpen && (
        <div className="overlay" onClick={() => setGoalOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>Training goal</h2>
            {(Object.keys(GOALS) as GoalId[]).map((id) => (
              <button
                key={id}
                className={`card ${goal === id ? 'selected' : ''}`}
                onClick={() => {
                  setGoal(id);
                  setSettings({ ...settings, goal: id });
                  setGoalOpen(false);
                }}
              >
                <div className="row">
                  <strong>{GOALS[id].label}</strong>
                  <span className="muted small">
                    {GOALS[id].range.min}-{GOALS[id].range.max} reps
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {picking && (
        <div className="overlay" onClick={() => setPicking(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>Pick a day</h2>
            {plans.map((p) => {
              const l = lastFor(p.id);
              return (
                <button
                  key={p.id}
                  className={`card ${p.id === dayId ? 'selected' : ''}`}
                  onClick={() => {
                    setDayId(p.id);
                    setPicking(false);
                  }}
                >
                  <div className="row">
                    <strong>{p.name}</strong>
                    <span className={`small ${p.id === suggested.id ? 'accent-text' : 'muted'}`}>
                      {p.id === suggested.id ? 'Next up' : l ? `Last: ${fmtDayShort(l.startedAt)}` : 'New'}
                    </span>
                  </div>
                  <div className="muted small">{p.groups.map((g) => g.name).join(' · ')}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
