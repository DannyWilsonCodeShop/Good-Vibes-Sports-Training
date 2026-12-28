import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { speak, unlockAudio } from '../coach/audio';
import { validBodyWeight } from '../engine/body';
import { GOALS, STEP, type GoalId, type Unit } from '../engine/weightEngine';
import { todayLocal } from '../format';
import { requestHealth } from '../health';
import { SpotifySetting } from '../music/SpotifySetting';
import { newId, type AppData, type Settings } from '../store';
import { GoalPicker } from './WeeklyGoal';
import { OPTIONAL_STEPS, nextStep, prevStep, resumeStep, visibleSteps, type StepId } from './setupSteps';
import { VoicePicker } from './VoicePicker';

const TITLES: Record<StepId, string> = {
  name: 'What should we call you?',
  units: 'Which weight unit?',
  goal: 'Your strength goal',
  weekly: 'Your weekly goal',
  weight: 'Your body weight',
  voice: 'Your coach voice',
  health: 'Apple Health',
  spotify: 'Spotify',
  done: "You're set",
};

/**
 * First-run setup, one step per screen. Each step's choice is saved when the user taps Next,
 * so closing part-way keeps progress and reopens at the saved step.
 * `steps` limits which steps show (e.g. ['name'] for an existing user without a name).
 */
export function SetupWizard({ data, onDone, steps }: { data: AppData; onDone: () => void; steps?: StepId[] }) {
  const native = Capacitor.isNativePlatform();
  const list = visibleSteps(steps, native);
  const { settings } = data;
  const latest = useRef(settings);
  latest.current = settings;

  const [step, setStep] = useState<StepId>(() => resumeStep(list, settings.setupStep));
  const [first, setFirst] = useState(settings.profile?.firstName ?? data.user.firstName ?? '');
  // Last name is not asked here; an existing one is kept when the first name is saved.
  const last = settings.profile?.lastName ?? data.user.lastName ?? '';
  const [unit, setUnit] = useState<Unit>(settings.unit);
  const [goal, setGoal] = useState<GoalId>(settings.goal);
  const [weekly, setWeekly] = useState(settings.weeklyGoal);
  const [weightText, setWeightText] = useState('');
  const [weightSaved, setWeightSaved] = useState(false);
  const [voice, setVoice] = useState(settings.voice);
  const [beeps, setBeeps] = useState(settings.beeps);
  const [voiceURI, setVoiceURI] = useState<string | undefined>(settings.voiceURI);
  const [health, setHealth] = useState(settings.appleHealth);
  const [healthMsg, setHealthMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const today = todayLocal();
  const weightNum = parseFloat(weightText);
  const weightOk = weightText.trim() === '' || validBodyWeight(weightNum, unit, today, today);
  const lastStep = nextStep(list, step) === null;
  const optional = OPTIONAL_STEPS.has(step);
  const canNext = step === 'name' ? first.trim().length > 0 : step === 'weight' ? weightOk : true;

  useEffect(() => {
    setHealthMsg(null);
  }, [step]);

  function save(patch: Partial<Settings>, to: StepId | null) {
    data.setSettings({ ...latest.current, ...patch, ...(to ? { setupStep: to } : {}) });
  }

  function patchFor(s: StepId): Partial<Settings> {
    switch (s) {
      case 'units':
        return unit === latest.current.unit ? {} : { unit, barWeight: unit === 'lb' ? 45 : 20 };
      case 'goal':
        return { goal };
      case 'weekly':
        return { weeklyGoal: weekly };
      case 'voice':
        return { voice, beeps, voiceURI };
      case 'health':
        return { appleHealth: health };
      default:
        return {};
    }
  }

  async function next() {
    const to = nextStep(list, step);
    setBusy(true);
    try {
      if (step === 'name') {
        await data.saveProfile(first.trim().slice(0, 50), last);
        // Profile is saved; setupStep is saved with the next step's choice.
      } else if (step === 'done') {
        finish();
        return;
      } else {
        if (step === 'weight' && weightText.trim() !== '' && weightOk && !weightSaved) {
          data.saveBodyWeight({ id: newId(), date: today, weight: Math.round(weightNum * 10) / 10, unit: latest.current.unit });
          setWeightSaved(true);
        }
        save(patchFor(step), to);
      }
      if (to) setStep(to);
      else finish();
    } finally {
      setBusy(false);
    }
  }

  function finish() {
    save({ ...patchFor(step), setupDone: true, setupStep: undefined }, null);
    onDone();
  }

  function skip() {
    const to = nextStep(list, step);
    if (to) {
      save({}, to);
      setStep(to);
    } else finish();
  }

  function back() {
    const to = prevStep(list, step);
    if (to) setStep(to);
  }

  async function toggleHealth() {
    setHealthMsg(null);
    if (health) return setHealth(false);
    if (await requestHealth()) setHealth(true);
    else setHealthMsg('Not allowed. To turn it on, open the Health app → your profile → Apps → VYBE Sports, and allow Workouts.');
  }

  const idx = list.indexOf(step);
  const goalLabel = GOALS[goal];

  return (
    <div className="setup-wizard" style={{ height: '100dvh', display: 'flex', flexDirection: 'column', padding: 'max(16px, env(safe-area-inset-top)) 20px calc(16px + env(safe-area-inset-bottom))', boxSizing: 'border-box', overflow: 'hidden' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, flex: '0 0 auto' }}>
        <span className="logo-chip" style={{ flex: '0 0 auto' }}>
          <img className="logo" src="/logo-dark.png" alt="VYBE Sports" style={{ height: 36, width: 'auto', maxWidth: 'none', objectFit: 'contain', margin: 0 }} />
        </span>
        {list.length > 1 && (
          <div className="dots" style={{ margin: 0 }} role="progressbar" aria-valuemin={1} aria-valuemax={list.length} aria-valuenow={idx + 1} aria-label={`Step ${idx + 1} of ${list.length}`}>
            {list.map((s, i) => (
              <span key={s} className={`dot ${i < idx ? 'done' : i === idx ? 'now' : ''}`} style={{ width: 10, height: 10 }} />
            ))}
          </div>
        )}
      </div>

      <div style={{ flex: '1 1 auto', minHeight: 0, paddingTop: 12, overflowY: 'auto' }}>
        <h1 style={{ fontSize: '1.6rem' }}>{TITLES[step]}</h1>

        {step === 'name' && (
          <>
            <p className="muted small" style={{ marginTop: 0 }}>Your coach uses your first name.</p>
            <label className="field">
              First name
              <input value={first} required maxLength={50} autoComplete="given-name" onChange={(e) => setFirst(e.target.value)} />
            </label>
          </>
        )}

        {step === 'units' && (
          <div className="segmented">
            {(['lb', 'kg'] as Unit[]).map((u) => (
              <button key={u} className={unit === u ? 'active' : ''} onClick={() => setUnit(u)}>
                <strong>{u}</strong>
                <span>
                  ±{STEP[u]} {u}
                </span>
              </button>
            ))}
          </div>
        )}

        {step === 'goal' && (
          <div className="stack">
            {(Object.keys(GOALS) as GoalId[]).map((id) => (
              <button key={id} className={`card ${goal === id ? 'selected' : ''}`} style={{ marginBottom: 0 }} onClick={() => setGoal(id)}>
                <strong>{GOALS[id].label}</strong>
                <div className="muted small">
                  {GOALS[id].range.min}-{GOALS[id].range.max} reps per set
                </div>
              </button>
            ))}
          </div>
        )}

        {step === 'weekly' && (
          <>
            <p className="muted small" style={{ marginTop: 0 }}>Workouts per week. Strength, jump and basketball all count.</p>
            <GoalPicker value={weekly} onPick={setWeekly} />
          </>
        )}

        {step === 'weight' && (
          <>
            <p className="muted small" style={{ marginTop: 0 }}>Optional. Saved as a number you can track over time.</p>
            <label className="field">
              Weight ({unit})
              <input type="number" inputMode="decimal" step="0.1" min="0" value={weightText} placeholder={unit} onChange={(e) => setWeightText(e.target.value)} />
            </label>
            {!weightOk && <p className="small danger">Enter a valid weight, or skip this step.</p>}
          </>
        )}

        {step === 'voice' && (
          <>
            <div className="switch-row">
              <span>
                Voice call-outs
                <div className="muted tiny">Exercise names, sets, weights, breaks</div>
              </span>
              <button
                className={`switch ${voice ? 'on' : ''}`}
                aria-label="Voice call-outs"
                onClick={() => {
                  unlockAudio();
                  if (!voice) speak('Voice on.');
                  setVoice(!voice);
                }}
              />
            </div>
            <div className="switch-row" style={{ marginBottom: 10 }}>
              <span>
                Beeps
                <div className="muted tiny">3-2-1 countdowns and go</div>
              </span>
              <button
                className={`switch ${beeps ? 'on' : ''}`}
                aria-label="Beeps"
                onClick={() => {
                  unlockAudio();
                  setBeeps(!beeps);
                }}
              />
            </div>
            <VoicePicker value={voiceURI} onChange={setVoiceURI} />
          </>
        )}

        {step === 'health' && (
          <>
            <div className="switch-row">
              <span>
                Save workouts to Apple Health
                <div className="muted tiny">Workout type, start and end time. Nothing is read from Health.</div>
              </span>
              <button className={`switch ${health ? 'on' : ''}`} aria-label="Save workouts to Apple Health" onClick={toggleHealth} />
            </div>
            {healthMsg && <p className="small danger">{healthMsg}</p>}
          </>
        )}

        {step === 'spotify' && (
          <>
            <p className="muted small" style={{ marginTop: 0 }}>Optional. Control your music from the workout screen (Premium).</p>
            <SpotifySetting />
          </>
        )}

        {step === 'done' && (
          <div className="card">
            <div className="row"><span className="muted">Name</span><strong>{first.trim()}{last.trim() ? ` ${last.trim()}` : ''}</strong></div>
            <div className="row"><span className="muted">Unit</span><strong>{unit}</strong></div>
            <div className="row"><span className="muted">Goal</span><strong>{goalLabel.label}</strong></div>
            <div className="row"><span className="muted">Weekly goal</span><strong>{weekly} workouts</strong></div>
            <div className="row"><span className="muted">Voice</span><strong>{voice ? 'On' : 'Off'}</strong></div>
            <div className="row"><span className="muted">Beeps</span><strong>{beeps ? 'On' : 'Off'}</strong></div>
            <p className="muted tiny" style={{ marginBottom: 0 }}>You can change any of this later in Settings.</p>
          </div>
        )}
      </div>

      <div style={{ flex: '0 0 auto', display: 'grid', gap: 8 }}>
        <button className="primary" disabled={!canNext || busy} onClick={step === 'done' ? finish : next}>
          {step === 'done' ? 'Start training' : busy ? 'Saving…' : lastStep ? 'Finish' : 'Next'}
        </button>
        <div className="row">
          <button className="link" style={{ visibility: idx > 0 ? 'visible' : 'hidden' }} onClick={back}>
            Back
          </button>
          {optional && step !== 'done' && (
            <button className="link muted" onClick={skip}>
              Skip
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
