import { BRAND_NAME } from '../brand';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ReminderDays } from '../components/ReminderDays';
import { ChoiceCard, SetupSheet, StepFrame, SuChip, SuSeg } from '../components/StepFrame';
import { COACH_LAUNCH_VERSION } from '../engine/coach/launch';
import { HABIT_LENGTH_NOTE } from '../engine/coach/strengthGoal';
import { programFacts } from '../engine/coach/templates';
import { defaultProfile, AGE_GROUPS, type AgeGroup, type CoachProfile, type Goal, type Level, type PhotoRecord, type PlanType, type ScoreSex, type Weekday } from '../engine/coach/types';
import { reminderValue, timeLabel, type WorkoutReminderSettings } from '../engine/workoutReminders';
import type { Unit } from '../engine/weightEngine';
import { fmtShort, todayLocal } from '../format';
import { explainWithAI } from '../aws/coach';
import { newId, type AppData, type Settings } from '../store';
import { askReminderPermission, DENIED_TEXT, PERMISSION_REASON, WEB_LINE } from '../workoutReminderSchedule';
import {
  AVOID_TYPES,
  buildSetupPlan,
  canContinue,
  canSkip,
  DAY_LABELS,
  EQUIPMENT,
  equipmentOn,
  GOAL_LABELS,
  inferStartChoice,
  mondayOf,
  nextSetupStep,
  prevSetupStep,
  readySummary,
  resolveStartDate,
  resumeSetupStep,
  SETUP_STEPS,
  STEP_COUNT,
  stepNumber,
  weightValid,
  type SetupStepId,
  type StartChoice,
} from './setupSteps';
import { WELCOME_BUTTON, WELCOME_KEPT_LINE, WELCOME_PRIVACY_LINE, WELCOME_STEPS, WELCOME_SUB, welcomeHeading } from './welcomeCopy';

const DISCLAIMER = `${BRAND_NAME} is a tracking tool and doesn't give medical advice.`;
const LEVELS: { id: Level; label: string }[] = [
  { id: 'new', label: 'Starting out' },
  { id: 'some', label: 'Getting back into it' },
  { id: 'experienced', label: 'Training regularly' },
];
const EXPERIENCE: { id: 'lifting' | 'running' | 'yoga'; label: string }[] = [
  { id: 'lifting', label: 'Lifting' },
  { id: 'running', label: 'Running' },
  { id: 'yoga', label: 'Yoga' },
];
const SPORT_CHOICES: { title: string; sport: { basketball: boolean; inSeason: boolean; learn: boolean } }[] = [
  { title: 'Yes, in season', sport: { basketball: true, inSeason: true, learn: false } },
  { title: 'Yes, off season', sport: { basketball: true, inSeason: false, learn: false } },
  { title: 'I want to learn or get better', sport: { basketball: true, inSeason: false, learn: true } },
  { title: 'No', sport: { basketball: false, inSeason: false, learn: false } },
];
const QUICK_TIMES = ['06:00', '07:00', '12:00', '17:30', '19:00'];
const MINUTES: CoachProfile['minutes'][] = [30, 45, 60, 90];
const GOAL_ORDER: Goal[] = ['strength', 'muscle', 'run', 'sport', 'general', 'mobility', 'habit'];
const TITLE: Partial<Record<SetupStepId, string>> = {
  about: 'About you',
  goals: 'What are you training for?',
  level: 'Your level today',
  week: 'Your week',
  gear: 'What do you have to work with?',
  sport: 'Do you play basketball?',
  plan: 'Your plan',
  scoring: 'Test scoring',
};
const HINT: Partial<Record<SetupStepId, string>> = {
  about: 'Your name, weight unit and weight (optional).',
  goals: 'Pick up to two.',
  level: 'Think about today, not what you have done before.',
  week: 'Pick your days, time and reminders.',
  gear: 'Pick everything you can use.',
  sport: `${BRAND_NAME} trains for basketball and running.`,
  plan: 'How long, when to start, and missed workouts.',
  scoring: 'Optional. Only used to pick your score table.',
};

/** What the Setup keeps besides the Coach_Profile (saved on the device so a reload resumes). */
interface Draft {
  months: 3 | 6;
  startChoice: StartChoice;
  /** The date for "Pick a date". */
  pickedDate: string;
  testChoice: 'before' | 'week1';
  weightText: string;
  /** Photos taken in the old Coach before this update; they are still saved with the start check-in. */
  photos: PhotoRecord[];
}

function loadDraft(key: string, today: string): Draft {
  const base: Draft = { months: 3, startChoice: 'today', pickedDate: '', testChoice: 'before', weightText: '', photos: [] };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<Draft> & { startDate?: string };
    const merged: Draft = { ...base, ...saved };
    if (!saved.startChoice) {
      // Saved by the old Coach: a start date only.
      merged.startChoice = inferStartChoice(saved.startDate, today);
      merged.pickedDate = merged.startChoice === 'date' ? (saved.startDate as string) : '';
    }
    return merged;
  } catch {
    return base;
  }
}

const flip = <T,>(list: readonly T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/**
 * The 8-step Setup: gathers the same answers as the old Coach, builds the Program and sets up the app.
 * `existing` = an existing user opening it from Settings, Home, My plan or the one-time launch (saved name and unit are
 * shown filled in, and the app's setup state is left alone). New users resume at the saved step (`profile.step`).
 */
export function Setup({
  data,
  existing = false,
  initialStep,
  onDone,
  onExit,
}: {
  data: AppData;
  existing?: boolean;
  /** Existing users: open at this step (for example 'plan' to build a new program). */
  initialStep?: SetupStepId;
  onDone: () => void;
  onExit?: () => void;
}) {
  const native = Capacitor.isNativePlatform();
  const { settings, user, coachProfile } = data;
  const today = todayLocal();
  const draftKey = `gv.${user.sub}.coachDraft`;

  const [p, setP] = useState<CoachProfile>(() => coachProfile ?? defaultProfile(settings.weeklyGoal));
  const pRef = useRef(p);
  const [draft, setDraft] = useState<Draft>(() => loadDraft(draftKey, today));
  useEffect(() => {
    localStorage.setItem(draftKey, JSON.stringify(draft));
  }, [draftKey, draft]);

  // Settings are written through a ref so several quick changes never overwrite each other.
  const sref = useRef<Settings>(settings);
  sref.current = settings;
  function patchSettings(patch: Partial<Settings>) {
    const cur = sref.current;
    const next: Settings = { ...cur, ...(!existing && !cur.setupDone ? { setupStep: 'coach' } : {}), ...patch };
    sref.current = next;
    data.setSettings(next);
  }
  useEffect(() => {
    // Mark the setup as in progress, so a reload comes back here.
    if (!existing && !settings.setupDone && settings.setupStep !== 'coach') patchSettings({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const savedFirst = settings.profile?.firstName ?? user.firstName ?? '';
  const [first, setFirst] = useState(savedFirst);
  const last = settings.profile?.lastName ?? user.lastName ?? '';
  const unit: Unit = settings.unit;
  const [weekly, setWeekly] = useState(settings.weeklyGoal);
  const [goalsTouched, setGoalsTouched] = useState(() => !!coachProfile && (existing || SETUP_STEPS.indexOf(resumeSetupStep(coachProfile.step)) > SETUP_STEPS.indexOf('goals')));
  const [ageSel, setAgeSel] = useState<AgeGroup | null>(coachProfile?.scoring?.ageGroup ?? null);
  const [sexSel, setSexSel] = useState<ScoreSex | null>(coachProfile?.scoring?.sex ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [sheet, setSheet] = useState<'days' | 'date' | 'answers' | null>(null);

  const [step, setStep] = useState<SetupStepId>(() => (existing ? (initialStep ?? 'welcome') : resumeSetupStep(coachProfile?.step)));

  useEffect(() => {
    setError(null);
    setSheet(null);
  }, [step]);

  /** Update the answers and save them with the current step (Requirement 4.9). */
  function commit(patch: Partial<CoachProfile>, at: SetupStepId = step) {
    const next: CoachProfile = { ...pRef.current, ...patch, step: at, updatedAt: new Date().toISOString() };
    pRef.current = next;
    setP(next);
    data.saveCoachProfile(next);
  }

  function go(to: SetupStepId | null) {
    if (!to) return;
    let dest = to;
    if (returning) {
      dest = 'ready';
      setReturning(false);
    }
    commit({}, dest);
    setStep(dest);
  }

  const startDate = resolveStartDate(draft.startChoice, draft.pickedDate, today);
  const answers = {
    first,
    hasSavedName: savedFirst.trim().length > 0,
    weightText: draft.weightText,
    unit,
    today,
    days: p.days,
    age: ageSel,
    sex: sexSel,
    startChoice: draft.startChoice,
    pickedDate: draft.pickedDate,
  };
  const okNext = canContinue(step, answers);
  const weightOk = weightValid(draft.weightText, unit, today);
  const scoringOk = (ageSel !== null) === (sexSel !== null);
  const goalsShown: Goal[] = goalsTouched ? p.goals : [];

  async function next() {
    if (busy || !okNext) return;
    if (step === 'about') {
      const f = first.trim().slice(0, 50);
      if (f && f !== settings.profile?.firstName) {
        setBusy(true);
        try {
          await data.saveProfile(f, last);
          patchSettings({ profile: { firstName: f, lastName: last } });
        } finally {
          setBusy(false);
        }
      }
    } else if (step === 'goals' && p.goals.length === 0) {
      commit({ goals: ['general'] });
    } else if (step === 'level') {
      // The Running answer shown on screen counts as given when the user taps Continue.
      commit({ canRun20: p.level.running !== 'new' });
    }
    go(nextSetupStep(step));
  }

  function skip() {
    if (step === 'scoring') {
      setAgeSel(null);
      setSexSel(null);
      commit({ scoring: null });
    }
    go(nextSetupStep(step));
  }

  function back() {
    if (returning) {
      setReturning(false);
      commit({}, 'ready');
      setStep('ready');
      return;
    }
    const to = prevSetupStep(step);
    if (to) {
      commit({}, to);
      setStep(to);
    } else onExit?.();
  }

  /** "Edit" on the ready screen: open that step, and come back to the ready screen after Continue or Back. */
  function jump(to: SetupStepId) {
    setReturning(true);
    commit({}, to);
    setStep(to);
  }

  // ---- answers ---------------------------------------------------------------------------------------------------
  function toggleGoal(g: Goal) {
    const cur = goalsTouched ? p.goals : [];
    setGoalsTouched(true);
    commit({ goals: cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g].slice(-2) });
  }
  function setScoring(age: AgeGroup | null, sex: ScoreSex | null) {
    setAgeSel(age);
    setSexSel(sex);
    if (age && sex) commit({ scoring: { ageGroup: age, sex } });
    else if (!age && !sex) commit({ scoring: null });
  }
  function toggleEq(id: (typeof EQUIPMENT)[number]['id']) {
    if (id === 'body') commit({ equipment: { ...p.equipment, gym: false, dumbbells: false } });
    else if (id === 'gym') commit({ equipment: equipmentOn(p, 'gym') ? { ...p.equipment, gym: false, dumbbells: false } : { ...p.equipment, gym: true } });
    else commit({ equipment: { ...p.equipment, [id]: !p.equipment[id] } });
  }
  function setUnit(u: Unit) {
    patchSettings(u === unit ? {} : { unit: u, barWeight: u === 'lb' ? 45 : 20 });
  }
  function setWeekly2(n: number) {
    setWeekly(n);
    patchSettings({ weeklyGoal: n });
    commit({ perWeek: n });
  }

  // ---- workout reminders (same flow as the old Coach reminder step) ----------------------------------------------
  const rem = settings.workoutReminders;
  const [otherTime, setOtherTime] = useState(() => !!rem?.on && !QUICK_TIMES.includes(rem.time));
  const [remMsg, setRemMsg] = useState<string | null>(null);
  function saveReminders(nextRem: WorkoutReminderSettings) {
    patchSettings({ workoutReminders: nextRem });
  }
  /** Choosing a time turns reminders on and asks for notification permission (iPhone app). */
  async function pickTime(time: string, other = false) {
    setOtherTime(other);
    saveReminders({ on: true, time, perDay: sref.current.workoutReminders?.perDay });
    setRemMsg(null);
    if (!native) return;
    const r = await askReminderPermission();
    if (r === 'denied') setRemMsg(`${DENIED_TEXT}. You can turn them on in Settings.`);
    // Save again so the reminders are scheduled now that they are allowed.
    else if (sref.current.workoutReminders?.on) saveReminders({ ...sref.current.workoutReminders });
  }

  // ---- finish ----------------------------------------------------------------------------------------------------
  const preview = useMemo(() => {
    if (step !== 'ready') return null;
    try {
      const plan = buildSetupPlan({ profile: p, perWeek: weekly, history: data.sessions, startDate, months: draft.months, testChoice: draft.testChoice, id: 'preview', now: p.updatedAt });
      return readySummary({
        program: plan.program,
        weeks: plan.weeks,
        profile: plan.profile,
        perWeek: weekly,
        goals: goalsShown,
        firstName: first,
        unit,
        weightText: draft.weightText,
        reminders: reminderValue(rem, p.days),
        startDate,
        startChoice: draft.startChoice,
        months: draft.months,
        testChoice: draft.testChoice,
      });
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, p, weekly, startDate, draft.months, draft.testChoice, draft.startChoice, first, unit, draft.weightText, rem, goalsShown.length]);

  async function start() {
    if (busy) return;
    if (existing && data.program && !confirm('This replaces your current program. Continue?')) return;
    setBusy(true);
    setError(null);
    try {
      const plan = buildSetupPlan({ profile: pRef.current, perWeek: weekly, history: data.sessions, startDate, months: draft.months, testChoice: draft.testChoice, id: newId(), now: new Date().toISOString() });
      data.saveCoachProfile(plan.profile);
      if (data.program) data.deleteProgram();
      data.saveProgram(plan.program);
      data.saveProgramWeeks(plan.weeks);

      // Starting weight is saved as a plain weigh-in. The start check-in is left for the first Check_In, which asks for
      // starting photos; a check-in is only saved here for photos taken in the old Coach before this update.
      let bodyWeightId: string | undefined;
      if (draft.weightText.trim() !== '' && weightOk) {
        bodyWeightId = newId();
        data.saveBodyWeight({ id: bodyWeightId, date: today, weight: Math.round(parseFloat(draft.weightText) * 10) / 10, unit });
      }
      if (draft.photos.length) {
        data.saveCheckIn({ weekStart: mondayOf(today), kind: 'start', ...(bodyWeightId ? { bodyWeightId } : {}), photoIds: draft.photos.map((x) => x.id), doneAt: new Date().toISOString() });
      }
      patchSettings({ weeklyGoal: weekly, setupDone: true, setupStep: undefined, coachLaunch: COACH_LAUNCH_VERSION });
      localStorage.removeItem(draftKey);

      // The AI wording replaces the template text when it arrives; the plan works without it.
      void explainWithAI('program', programFacts(plan.program, plan.weeks, plan.profile), plan.template).then((r) => {
        if (r.ai) data.saveProgram({ ...plan.program, explanation: r.text });
      });
      onDone();
    } catch (e) {
      setError((e as Error).message || 'Could not build your plan.');
      setBusy(false);
    }
  }

  // ---- views -----------------------------------------------------------------------------------------------------
  if (step === 'welcome') {
    return (
      <div className="su su-welcome">
        <img className="su-logo" src="/logo.png" alt={BRAND_NAME} />
        <h1 className="su-wtitle">{welcomeHeading(first, existing)}</h1>
        <p className="su-wsub">{WELCOME_SUB}</p>
        <ol className="su-wsteps">
          {WELCOME_STEPS.map((t, i) => (
            <li key={t}>
              <span className="n" aria-hidden="true">
                {i + 1}
              </span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
        <div className="su-wfoot">
          <p className="su-note">{WELCOME_PRIVACY_LINE}</p>
          {existing && <p className="su-note">{WELCOME_KEPT_LINE}</p>}
          <p className="su-fine">{DISCLAIMER}</p>
          <button type="button" className="su-cta" onClick={() => go('about')}>
            {WELCOME_BUTTON.toUpperCase()}
          </button>
          {onExit && (
            <button type="button" className="su-later" onClick={onExit}>
              Not now
            </button>
          )}
        </div>
      </div>
    );
  }

  if (step === 'ready') {
    const s = preview;
    return (
      <div className="su su-ready">
        <div className="su-top">
          <button type="button" className="su-back" aria-label="Back" onClick={back}>
            ‹
          </button>
          <span className="su-step">ALL SET</span>
          <span />
        </div>
        <div className="su-bar" role="progressbar" aria-valuemin={0} aria-valuemax={STEP_COUNT} aria-valuenow={STEP_COUNT} aria-label="Setup complete">
          <span style={{ width: '100%' }} />
        </div>
        {s ? (
          <>
            <h1 className="su-title">{s.title}</h1>
            <p className="su-hint">{s.perWeekLine}</p>
            <div className="su-phases" aria-label="Plan phases">
              <div className="su-track">
                <span className="su-track-fill" style={{ width: `${s.phases[0] ? ((s.phases[0].to - s.phases[0].from + 1) / (s.phases[s.phases.length - 1].to || 1)) * 100 : 0}%` }} />
                <span className="su-dot start" />
                <span className="su-dot finish" />
              </div>
              <div className="su-phase-labels">
                {s.phases.map((ph) => (
                  <div key={ph.id} style={{ flex: ph.to - ph.from + 1 }}>
                    <b>{ph.label}</b>
                    <span>{ph.range}</span>
                  </div>
                ))}
              </div>
            </div>
            {s.firstUp && (
              <div className="su-first">
                <div className="su-cap">FIRST UP</div>
                <div className="su-first-title">{s.firstUp.title}</div>
                <div className="su-first-detail">{s.firstUp.detail}</div>
              </div>
            )}
            <div className="su-cap su-answers-cap">YOUR ANSWERS</div>
            <div className="su-rows">
              {s.rows
                .filter((r) => r.short)
                .map((r) => (
                  <div key={r.id} className="su-row">
                    <span className="k">{r.label}</span>
                    <span className="v">{r.value}</span>
                    <button type="button" className="su-edit" aria-label={`Edit ${r.label}`} onClick={() => jump(r.to)}>
                      Edit
                    </button>
                  </div>
                ))}
            </div>
            <button type="button" className="su-more" onClick={() => setSheet('answers')}>
              See all answers
            </button>
            {sheet === 'answers' && (
              <SetupSheet title="Your answers" onClose={() => setSheet(null)}>
                <div className="su-rows">
                  {s.rows
                    .filter((r) => !r.short)
                    .map((r) => (
                      <div key={r.id} className="su-row wrap">
                        <span className="k">{r.label}</span>
                        <span className="v">{r.value}</span>
                        <button
                          type="button"
                          className="su-edit"
                          aria-label={`Edit ${r.label}`}
                          onClick={() => {
                            setSheet(null);
                            jump(r.to);
                          }}
                        >
                          Edit
                        </button>
                      </div>
                    ))}
                </div>
              </SetupSheet>
            )}
          </>
        ) : (
          <>
            <h1 className="su-title">Your plan</h1>
            <p className="su-hint">We could not preview your plan. You can still start it.</p>
          </>
        )}
        <div className="su-foot su-grow">
          {error && <p className="su-error">{error}</p>}
          <button type="button" className="su-cta" disabled={busy} onClick={start}>
            {busy ? 'BUILDING…' : 'START MY PLAN'}
          </button>
        </div>
      </div>
    );
  }

  const n = stepNumber(step);
  return (
    <StepFrame
      n={n}
      of={STEP_COUNT}
      title={TITLE[step] ?? ''}
      hint={HINT[step]}
      onBack={back}
      onSkip={canSkip(step) ? skip : undefined}
      skipLabel={step === 'scoring' ? 'Skip scoring' : 'Skip'}
      onContinue={next}
      canContinue={okNext}
      busy={busy}
    >
      {step === 'about' && (
        <>
          <label className="su-field">
            <span>First name</span>
            <input value={first} maxLength={50} autoComplete="given-name" onChange={(e) => setFirst(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && next()} />
          </label>
          <div className="su-label">Weight unit</div>
          <SuSeg
            label="Weight unit"
            value={unit}
            options={[
              { id: 'lb' as Unit, label: 'lb' },
              { id: 'kg' as Unit, label: 'kg' },
            ]}
            onPick={setUnit}
          />
          <label className="su-field">
            <span>Body weight, optional ({unit})</span>
            <input type="number" inputMode="decimal" step="0.1" min="0" value={draft.weightText} placeholder={unit} onChange={(e) => setDraft({ ...draft, weightText: e.target.value })} />
          </label>
          {!weightOk && <p className="su-error">Enter a valid weight, or leave it empty.</p>}
        </>
      )}

      {step === 'goals' && (
        <div className="su-grid" role="group" aria-label="Goals">
          {GOAL_ORDER.filter((g) => g !== 'habit').map((g) => (
            <ChoiceCard key={g} grid on={goalsShown.includes(g)} onClick={() => toggleGoal(g)} title={GOAL_LABELS[g]} />
          ))}
          <div className="su-span">
            <ChoiceCard on={goalsShown.includes('habit')} onClick={() => toggleGoal('habit')} title={GOAL_LABELS.habit} />
          </div>
        </div>
      )}

      {step === 'level' &&
        EXPERIENCE.map((e) => (
          <div key={e.id} className="su-level">
            <div className="su-label">{e.label}</div>
            <SuSeg
              label={e.label}
              value={p.level[e.id]}
              options={LEVELS}
              onPick={(v) => commit({ level: { ...p.level, [e.id]: v }, ...(e.id === 'running' ? { canRun20: v !== 'new' } : {}) })}
            />
          </div>
        ))}

      {step === 'week' && (
        <>
          <div className="su-label">Training days</div>
          <div className="su-chips su-days" role="group" aria-label="Days available">
            {DAY_LABELS.map((d, i) => (
              <SuChip key={d} on={p.days.includes(i as Weekday)} onClick={() => commit({ days: flip(p.days, i as Weekday).sort() as Weekday[] })}>
                {d}
              </SuChip>
            ))}
          </div>
          {p.days.length === 0 && <p className="su-error">Pick at least one day.</p>}
          <div className="su-label">Time per workout</div>
          <SuSeg label="Workout length" value={p.minutes} options={MINUTES.map((m) => ({ id: m, label: `${m} min` }))} onPick={(m) => commit({ minutes: m })} />
          <p className="su-small">{goalsShown.includes('habit') ? HABIT_LENGTH_NOTE : 'The most a workout will take. Some are shorter.'}</p>
          <div className="su-label">Reminder time</div>
          <div className="su-chips" role="group" aria-label="Reminder time">
            {QUICK_TIMES.map((t) => (
              <SuChip key={t} on={!!rem?.on && !otherTime && rem.time === t} onClick={() => pickTime(t)}>
                {timeLabel(t)}
              </SuChip>
            ))}
            <SuChip on={!!rem?.on && otherTime} onClick={() => pickTime(rem?.on ? rem.time : '08:00', true)}>
              Other
            </SuChip>
            <SuChip
              on={rem?.on === false}
              onClick={() => {
                setOtherTime(false);
                setSheet(null);
                setRemMsg(null);
                saveReminders({ on: false, time: rem?.time ?? '07:00' });
              }}
            >
              No reminders
            </SuChip>
          </div>
          {rem?.on && otherTime && (
            <div className="su-time">
              <input type="time" aria-label="Reminder time" value={rem.time} onChange={(e) => e.target.value && pickTime(e.target.value, true)} />
            </div>
          )}
          {rem?.on && p.days.length > 0 && (
            <button type="button" className="su-link" onClick={() => setSheet('days')}>
              Different time on some days
            </button>
          )}
          <p className="su-small">{remMsg ?? (native ? PERMISSION_REASON : WEB_LINE)}</p>
          {sheet === 'days' && rem && (
            <SetupSheet title="Time for each day" onClose={() => setSheet(null)}>
              <p className="su-small" style={{ marginTop: 0 }}>Everything else uses {timeLabel(rem.time)}.</p>
              <ReminderDays value={rem} days={p.days} onChange={saveReminders} />
            </SetupSheet>
          )}
        </>
      )}

      {step === 'gear' &&
        EQUIPMENT.map((e) => <ChoiceCard key={e.id} on={equipmentOn(p, e.id)} onClick={() => toggleEq(e.id)} title={e.label} />)}

      {step === 'sport' && (
        <>
          <div className="su-grid" role="group" aria-label="Do you play basketball?">
            {SPORT_CHOICES.map((o) => {
              const on = p.sport.basketball === o.sport.basketball && p.sport.inSeason === o.sport.inSeason && !!p.sport.learn === o.sport.learn;
              return <ChoiceCard key={o.title} grid on={on} onClick={() => commit({ sport: o.sport })} title={o.title} />;
            })}
          </div>
          <div className="su-label">Anything to leave out?</div>
          <div className="su-chips su-leave" role="group" aria-label="Leave out">
            {AVOID_TYPES.map((t: { id: PlanType; label: string }) => (
              <SuChip key={t.id} on={p.avoid.includes(t.id)} onClick={() => commit({ avoid: flip(p.avoid, t.id) })}>
                {t.label}
              </SuChip>
            ))}
          </div>
        </>
      )}

      {step === 'plan' && (
        <>
          <div className="su-label">Workouts per week</div>
          <SuSeg label="Workouts per week" value={weekly} options={[1, 2, 3, 4, 5, 6, 7].map((k) => ({ id: k, label: String(k) }))} onPick={setWeekly2} />
          <div className="su-label">Program length</div>
          <SuSeg
            label="Program length"
            value={draft.months}
            options={[
              { id: 3 as const, label: '3 months' },
              { id: 6 as const, label: '6 months' },
            ]}
            onPick={(m) => setDraft({ ...draft, months: m })}
          />
          <div className="su-label">Start date</div>
          <SuSeg
            label="Start date"
            value={draft.startChoice}
            options={[
              { id: 'today' as StartChoice, label: 'Today' },
              { id: 'monday' as StartChoice, label: 'Next Monday' },
              { id: 'date' as StartChoice, label: draft.startChoice === 'date' && draft.pickedDate ? fmtShort(draft.pickedDate) : 'Pick a date' },
            ]}
            onPick={(c) => {
              setDraft({ ...draft, startChoice: c, pickedDate: c === 'date' && !draft.pickedDate ? today : draft.pickedDate });
              if (c === 'date') setSheet('date');
            }}
          />
          <div className="su-label">Fitness test</div>
          <SuSeg
            label="Fitness test timing"
            value={draft.testChoice}
            options={[
              { id: 'before' as const, label: 'Before week 1' },
              { id: 'week1' as const, label: 'In week 1' },
            ]}
            onPick={(t) => setDraft({ ...draft, testChoice: t })}
          />
          <div className="su-label">If you miss a workout</div>
          {[
            { v: true, title: 'Move it to another day', line: 'To your next free training day' },
            { v: false, title: 'Leave it as missed', line: 'Your plan stays as it is' },
          ].map((o) => (
            <ChoiceCard key={o.title} on={p.adjust === o.v} onClick={() => commit({ adjust: o.v })} title={o.title} line={o.line} />
          ))}
          {sheet === 'date' && (
            <SetupSheet title="Start date" onClose={() => setSheet(null)}>
              <label className="su-field">
                <span>Pick a start date</span>
                <input type="date" value={draft.pickedDate} min={today} onChange={(e) => setDraft({ ...draft, pickedDate: e.target.value })} />
              </label>
            </SetupSheet>
          )}
        </>
      )}

      {step === 'scoring' && (
        <>
          <div className="su-label">Age group</div>
          <div className="su-chips su-ages" role="group" aria-label="Age group">
            {AGE_GROUPS.map((a) => (
              <SuChip key={a} on={ageSel === a} onClick={() => setScoring(ageSel === a ? null : a, sexSel)}>
                {a}
              </SuChip>
            ))}
          </div>
          <div className="su-label">Sex</div>
          <SuSeg
            label="Sex"
            value={sexSel ?? undefined}
            options={[
              { id: 'male' as ScoreSex, label: 'Male' },
              { id: 'female' as ScoreSex, label: 'Female' },
            ]}
            onPick={(s) => setScoring(ageSel, sexSel === s ? null : s)}
          />
          <p className="su-small">Only the age group and sex are saved, never a birth date.</p>
          {!scoringOk && <p className="su-error">Pick both, or tap Skip scoring.</p>}
        </>
      )}
    </StepFrame>
  );
}
