import { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { speak, unlockAudio } from '../coach/audio';
import { PhotoSlot, usePendingIds } from '../components/PhotoSlot';
import { TrainIcon } from '../components/Icons';
import { validBodyWeight } from '../engine/body';
import { buildProgram } from '../engine/coach/program';
import { HABIT_GOAL_LABEL, HABIT_LENGTH_NOTE, HABIT_SUMMARY } from '../engine/coach/strengthGoal';
import { COACH_LAUNCH_VERSION } from '../engine/coach/launch';
import {
  answersSummary,
  explainProgramTemplate,
  intakeToProfile,
  LEVEL_WORDS,
  sportWords,
  programFacts,
  type IntakeAnswers,
} from '../engine/coach/templates';
import {
  AGE_GROUPS,
  defaultProfile,
  type AgeGroup,
  type CoachProfile,
  type Goal,
  type Level,
  type PhotoRecord,
  type PlanType,
  type ScoreSex,
  type Weekday,
} from '../engine/coach/types';
import { photoKey, resizeToJpeg } from '../engine/photos';
import { STEP, type Unit } from '../engine/weightEngine';
import { todayLocal } from '../format';
import { requestHealth } from '../health';
import { SpotifySetting } from '../music/SpotifySetting';
import { explainWithAI, lastCoachError, parseIntake } from '../aws/coach';
import { flushPhotoQueue, queuePhoto, removePending } from '../aws/photos';
import { newId, type AppData, type Settings } from '../store';
import {
  NO_SKIP,
  aiFailureText,
  mondayOf,
  nextCoachStep,
  prevCoachStep,
  resumeCoachStep,
  visibleCoachSteps,
  ALL_COACH_STEPS,
  type CoachStepId,
} from './coachSteps';
import { VoicePicker } from './VoicePicker';
import { ReminderDays } from '../components/ReminderDays';
import { reminderValue, timeLabel, type WorkoutReminderSettings } from '../engine/workoutReminders';
import { askReminderPermission, DENIED_TEXT, PERMISSION_REASON, WEB_LINE } from '../workoutReminderSchedule';
import { WELCOME_BUTTON, WELCOME_KEPT_LINE, WELCOME_PRIVACY_LINE, WELCOME_SKIP_LINE, WELCOME_STEPS, welcomeMessage } from './welcomeCopy';

const DISCLAIMER = "VYBE is a tracking tool and doesn't give medical advice.";
const MAX_NOTE = 500;

const GOAL_LABELS: Record<Goal, string> = {
  strength: 'Get stronger',
  muscle: 'Build muscle',
  run: 'Run farther or faster',
  sport: 'Jump higher or play basketball',
  general: 'General fitness',
  mobility: 'Mobility and balance',
  habit: HABIT_GOAL_LABEL,
};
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
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MINUTES: CoachProfile['minutes'][] = [30, 45, 60, 90];
type EqId = 'gym' | 'body' | 'court' | 'route' | 'mat';
const EQUIPMENT: { id: EqId; label: string }[] = [
  { id: 'gym', label: 'Gym with weights and machines' },
  { id: 'body', label: 'Bodyweight only' },
  { id: 'court', label: 'Basketball court' },
  { id: 'route', label: 'Running route' },
  { id: 'mat', label: 'Yoga mat' },
];
const AVOID_TYPES: { id: PlanType; label: string }[] = [
  { id: 'strength', label: 'Strength' },
  { id: 'jump', label: 'Plyometrics' },
  { id: 'calisthenics', label: 'Calisthenics' },
  { id: 'yoga', label: 'Yoga' },
  { id: 'hoops', label: 'Basketball' },
  { id: 'run', label: 'Run' },
];
const ANGLES: PhotoRecord['angle'][] = ['front', 'side', 'back'];

/** What the conversation keeps besides the Coach_Profile (saved on the device so a reload resumes). */
interface Draft {
  months: 3 | 6;
  startDate: string;
  testChoice: 'before' | 'week1';
  weightText: string;
  photos: PhotoRecord[];
}

function loadDraft(key: string): Draft {
  const base: Draft = { months: 3, startDate: todayLocal(), testChoice: 'before', weightText: '', photos: [] };
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...base, ...(JSON.parse(raw) as Partial<Draft>) } : base;
  } catch {
    return base;
  }
}

const flip = <T,>(list: readonly T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={`cg-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

function Seg<T extends string | number>({ value, options, onPick, label }: { value: T | undefined; options: { id: T; label: string }[]; onPick: (v: T) => void; label?: string }) {
  return (
    <div className="cg-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.id)} type="button" className={value === o.id ? 'on' : ''} aria-pressed={value === o.id} onClick={() => onPick(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The Coach: a conversation that gathers answers and starting stats, builds the Program and sets up the app.
 * `existing` = an existing user opening "Meet your coach" (name, units and audio steps are skipped, and
 * the app's setup state is left alone). New users resume at the saved step (`profile.step`).
 */
export function CoachGuide({
  data,
  existing = false,
  initialStep,
  onDone,
  onExit,
}: {
  data: AppData;
  existing?: boolean;
  /** Existing users: open at this step (for example 'program' to build a new program). */
  initialStep?: CoachStepId;
  onDone: () => void;
  onExit?: () => void;
}) {
  const native = Capacitor.isNativePlatform();
  const { settings, user, coachProfile } = data;
  const today = todayLocal();
  const draftKey = `gv.${user.sub}.coachDraft`;

  const [p, setP] = useState<CoachProfile>(() => coachProfile ?? defaultProfile(settings.weeklyGoal));
  const pRef = useRef(p);
  const [draft, setDraft] = useState<Draft>(() => loadDraft(draftKey));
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
    // Mark the conversation as in progress, so a reload comes back here.
    if (!existing && !settings.setupDone && settings.setupStep !== 'coach') patchSettings({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [first, setFirst] = useState(settings.profile?.firstName ?? user.firstName ?? '');
  const last = settings.profile?.lastName ?? user.lastName ?? '';
  const unit: Unit = settings.unit;
  const [weekly, setWeekly] = useState(settings.weeklyGoal);
  const [voice, setVoice] = useState(settings.voice);
  const [beeps, setBeeps] = useState(settings.beeps);
  const [voiceURI, setVoiceURI] = useState<string | undefined>(settings.voiceURI);
  const [health, setHealth] = useState(settings.appleHealth);
  const [healthMsg, setHealthMsg] = useState<string | null>(null);
  const [note, setNote] = useState(coachProfile?.note ?? '');
  const [goalsTouched, setGoalsTouched] = useState(
    () => !!coachProfile && (existing || ALL_COACH_STEPS.indexOf((coachProfile.step ?? 'welcome') as CoachStepId) > ALL_COACH_STEPS.indexOf('goals')),
  );
  const [ageSel, setAgeSel] = useState<AgeGroup | null>(coachProfile?.scoring?.ageGroup ?? null);
  const [sexSel, setSexSel] = useState<ScoreSex | null>(coachProfile?.scoring?.sex ?? null);
  const [ai, setAi] = useState<{ answers: Partial<IntakeAnswers> | null; reason: string } | null>(null);
  const [parsedFor, setParsedFor] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Partial<Record<PhotoRecord['angle'], string>>>({});
  const [photoMsg, setPhotoMsg] = useState<string | null>(null);
  const pending = usePendingIds();
  const [returning, setReturning] = useState(false);

  const list = useMemo(() => visibleCoachSteps({ native, existing, hasNote: note.trim().length > 0 }), [native, existing, note]);
  const [step, setStep] = useState<CoachStepId>(() => (existing ? (initialStep && list.includes(initialStep) ? initialStep : list[0]) : resumeCoachStep(list, coachProfile?.step)));
  const idx = list.indexOf(step);

  useEffect(() => {
    setHealthMsg(null);
    setError(null);
  }, [step]);

  /** Update the answers and save them with the current step (Requirement 1.5). */
  function commit(patch: Partial<CoachProfile>, at: CoachStepId = step) {
    const next: CoachProfile = { ...pRef.current, ...patch, step: at, updatedAt: new Date().toISOString() };
    pRef.current = next;
    setP(next);
    data.saveCoachProfile(next);
  }

  function go(to: CoachStepId | null) {
    if (!to) return;
    let dest = to;
    if (returning && !(step === 'note' && to === 'confirm')) {
      dest = 'summary';
      setReturning(false);
    }
    commit({}, dest);
    setStep(dest);
  }

  const weightNum = parseFloat(draft.weightText);
  const weightOk = draft.weightText.trim() === '' || validBodyWeight(weightNum, unit, today, today);
  const scoringOk = (ageSel !== null) === (sexSel !== null);
  const startOk = /^\d{4}-\d{2}-\d{2}$/.test(draft.startDate);
  const canNext =
    step === 'name'
      ? first.trim().length > 0
      : step === 'weight'
        ? weightOk
        : step === 'scoring'
          ? scoringOk
          : step === 'days'
            ? p.days.length > 0
            : step === 'program'
              ? startOk
              : true;

  async function next() {
    if (busy || !canNext) return;
    const to = nextCoachStep(list, step);
    if (step === 'name') {
      setBusy(true);
      try {
        const f = first.trim().slice(0, 50);
        await data.saveProfile(f, last);
        patchSettings({ profile: { firstName: f, lastName: last } });
      } finally {
        setBusy(false);
      }
    } else if (step === 'goals' && p.goals.length === 0) {
      commit({ goals: ['general'] });
    } else if (step === 'experience') {
      // The Running answer shown on screen counts as given when the user taps Next.
      commit({ canRun20: p.level.running !== 'new' });
    } else if (step === 'note') {
      const text = note.trim().slice(0, MAX_NOTE);
      commit({ note: text || undefined });
      if (text) {
        if (text !== parsedFor) {
          setBusy(true);
          try {
            const r = await parseIntake(text);
            setAi({ answers: r, reason: r ? '' : aiFailureText(lastCoachError) });
            setParsedFor(text);
          } finally {
            setBusy(false);
          }
        }
        go('confirm');
        return;
      }
    }
    go(to);
  }

  function skip() {
    if (step === 'scoring') {
      setAgeSel(null);
      setSexSel(null);
      commit({ scoring: null });
    }
    go(nextCoachStep(list, step));
  }

  function back() {
    if (returning) {
      setReturning(false);
      commit({}, 'summary');
      setStep('summary');
      return;
    }
    const to = prevCoachStep(list, step);
    if (to) {
      commit({}, to);
      setStep(to);
    } else onExit?.();
  }

  function acceptAi() {
    if (ai?.answers) commit(intakeToProfile(ai.answers, pRef.current));
    go(nextCoachStep(list, 'confirm'));
  }

  function jump(to: CoachStepId) {
    if (!list.includes(to)) return;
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
  // Saved `dumbbells` counts as the one lifting choice; picking it sets gym and keeps dumbbells as saved.
  const eqOn = (id: EqId) => (id === 'body' ? !p.equipment.gym && !p.equipment.dumbbells : id === 'gym' ? p.equipment.gym || p.equipment.dumbbells : p.equipment[id]);
  function toggleEq(id: EqId) {
    if (id === 'body') commit({ equipment: { ...p.equipment, gym: false, dumbbells: false } });
    else if (id === 'gym') commit({ equipment: eqOn('gym') ? { ...p.equipment, gym: false, dumbbells: false } : { ...p.equipment, gym: true } });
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

  // ---- workout reminders -----------------------------------------------------------------------------------------
  const rem = settings.workoutReminders;
  const [otherTime, setOtherTime] = useState(() => !!rem?.on && !QUICK_TIMES.includes(rem.time));
  const [perDayOpen, setPerDayOpen] = useState(false);
  const [remMsg, setRemMsg] = useState<string | null>(null);
  function saveReminders(next: WorkoutReminderSettings) {
    patchSettings({ workoutReminders: next });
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
  async function toggleHealth() {
    setHealthMsg(null);
    if (health) {
      setHealth(false);
      patchSettings({ appleHealth: false });
      return;
    }
    if (await requestHealth()) {
      setHealth(true);
      patchSettings({ appleHealth: true });
    } else setHealthMsg('Not allowed. To turn it on, open the Health app → your profile → Apps → VYBE Sports, and allow Workouts.');
  }

  // ---- starting photos -------------------------------------------------------------------------------------------
  async function takePhoto(angle: PhotoRecord['angle'], file: Blob) {
    setPhotoMsg(null);
    try {
      const { blob, w, h } = await resizeToJpeg(file, 1280, 0.8);
      const id = newId();
      await queuePhoto(id, blob);
      const rec: PhotoRecord = {
        id,
        date: today,
        angle,
        kind: 'start',
        key: photoKey(user.sub, id),
        bytes: blob.size,
        w,
        h,
        weekStart: mondayOf(today),
      };
      const old = draft.photos.find((x) => x.angle === angle);
      if (old) {
        data.deletePhoto(old);
        removePending(old.id).catch(() => {});
      }
      data.savePhoto(rec);
      setDraft((d) => ({ ...d, photos: [...d.photos.filter((x) => x.angle !== angle), rec] }));
      setPreviews((pv) => ({ ...pv, [angle]: URL.createObjectURL(blob) }));
      void flushPhotoQueue();
    } catch (e) {
      setPhotoMsg((e as Error)?.message || 'Could not add that photo.');
    }
  }
  function removePhoto(angle: PhotoRecord['angle']) {
    const old = draft.photos.find((x) => x.angle === angle);
    if (!old) return;
    data.deletePhoto(old);
    removePending(old.id).catch(() => {});
    setDraft((d) => ({ ...d, photos: d.photos.filter((x) => x.angle !== angle) }));
    setPreviews((pv) => ({ ...pv, [angle]: undefined }));
  }

  // ---- finish ----------------------------------------------------------------------------------------------------
  const startDate = startOk && draft.startDate >= today ? draft.startDate : today;
  const weeks: 12 | 26 = draft.months === 3 ? 12 : 26;
  const preview = useMemo(() => {
    if (step !== 'summary') return null;
    try {
      return buildProgram({ ...p, perWeek: weekly }, data.sessions, startDate, weeks, draft.testChoice, 'preview');
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, p, weekly, startDate, weeks, draft.testChoice]);

  async function start() {
    if (busy) return;
    if (existing && data.program && !confirm('This replaces your current program. Continue?')) return;
    setBusy(true);
    setError(null);
    try {
      const profile: CoachProfile = { ...pRef.current, perWeek: weekly, updatedAt: new Date().toISOString() };
      delete profile.step;
      data.saveCoachProfile(profile);
      const built = buildProgram(profile, data.sessions, startDate, weeks, draft.testChoice, newId());
      if (data.program) data.deleteProgram();
      const template = explainProgramTemplate(built.program, built.weeks, profile);
      const program = { ...built.program, explanation: template };
      data.saveProgram(program);
      data.saveProgramWeeks(built.weeks);

      let bodyWeightId: string | undefined;
      if (draft.weightText.trim() !== '' && weightOk) {
        bodyWeightId = newId();
        data.saveBodyWeight({ id: bodyWeightId, date: today, weight: Math.round(weightNum * 10) / 10, unit });
      }
      if (bodyWeightId || draft.photos.length) {
        data.saveCheckIn({ weekStart: mondayOf(today), kind: 'start', ...(bodyWeightId ? { bodyWeightId } : {}), photoIds: draft.photos.map((x) => x.id), doneAt: new Date().toISOString() });
      }
      patchSettings({
        weeklyGoal: weekly,
        ...(existing ? {} : { voice, beeps, voiceURI, appleHealth: health }),
        setupDone: true,
        setupStep: undefined,
        coachLaunch: COACH_LAUNCH_VERSION,
      });
      localStorage.removeItem(draftKey);

      // The AI wording replaces the template text when it arrives; the guide works without it.
      void explainWithAI('program', programFacts(program, built.weeks, profile), template).then((r) => {
        if (r.ai) data.saveProgram({ ...program, explanation: r.text });
      });
      onDone();
    } catch (e) {
      setError((e as Error).message || 'Could not build your program.');
      setBusy(false);
    }
  }

  // ---- view ------------------------------------------------------------------------------------------------------
  const goalsShown = goalsTouched ? p.goals : [];

  const MESSAGE: Record<CoachStepId, string> = {
    welcome: welcomeMessage(first, existing),
    name: 'First, what should I call you?',
    units: 'Which unit do you use for weight?',
    weight: 'Your starting weight is optional. It is saved as a number you can track.',
    scoring: 'The fitness test has score tables by age group and sex. I only use them to pick the right table.',
    goals: 'What are you training for? Pick up to two.',
    experience: 'Where are you right now?',
    days: 'Which days can you train?',
    reminders: 'When should I remind you to train?',
    length: 'How much time do you have for a workout?',
    equipment: 'What do you have to work with?',
    sport: 'VYBE trains for basketball and running.',
    avoid: 'Anything I should leave out of your plan?',
    adjust: 'If you miss a workout, what should I do?',
    weekly: 'How many workouts a week do you want to aim for?',
    program: 'How long should the program run, and when do we start?',
    note: "That's the main part. Is there anything else I should know?",
    confirm: ai?.answers ? "Here's what I understood from your note." : 'I read your note.',
    photos: 'Starting photos are optional. They stay private in your own area and are never sent to the AI.',
    voice: 'Last bits. Do you want me to talk you through workouts?',
    health: 'Do you want workouts saved to Apple Health?',
    spotify: 'Want to control your music during workouts?',
    summary: 'Here is your setup. Tap any row to change it.',
  };
  const QUESTION: Record<CoachStepId, string> = {
    welcome: 'Ready to set up your plan?',
    name: 'Your first name',
    units: 'Weight unit',
    weight: 'Body weight',
    scoring: 'Age group and sex',
    goals: 'Your goals',
    experience: 'Your level today',
    days: 'Available days',
    reminders: 'Reminder time',
    length: 'Workout length',
    equipment: 'Equipment and places',
    sport: 'Do you play basketball?',
    avoid: 'Never suggest',
    adjust: 'Missed workouts',
    weekly: 'Weekly goal',
    program: 'Program length and start',
    note: 'Anything else we should know?',
    confirm: 'What I understood',
    photos: 'Starting photos',
    voice: 'Coach voice',
    health: 'Apple Health',
    spotify: 'Spotify',
    summary: 'Your answers',
  };

  const primaryLabel =
    step === 'welcome'
      ? WELCOME_BUTTON
      : step === 'summary'
        ? busy
          ? 'Building…'
          : 'Start my program'
        : step === 'confirm'
          ? 'Accept'
          : busy
            ? 'Saving…'
            : 'Next';

  const sexLabel = (s: ScoreSex | undefined) => (s === 'male' ? 'Male' : s === 'female' ? 'Female' : '');
  const dayText = p.days.length === 7 ? 'Every day' : p.days.slice().sort().map((d) => DAY_LABELS[d]).join(' ');
  const eqText = EQUIPMENT.filter((e) => eqOn(e.id)).map((e) => e.label.toLowerCase()).join(', ') || 'none';
  const sumRows: { k: string; v: string; to: CoachStepId }[] = [
    { k: 'You', v: [first.trim(), unit, draft.weightText.trim() ? `${draft.weightText.trim()} ${unit}` : ''].filter(Boolean).join(' · '), to: existing ? 'weight' : 'name' },
    { k: 'Scoring', v: p.scoring ? `${p.scoring.ageGroup} · ${sexLabel(p.scoring.sex)}` : 'Skipped', to: 'scoring' },
    { k: 'Goals', v: (goalsShown.length ? goalsShown : p.goals).map((g) => GOAL_LABELS[g]).join(', '), to: 'goals' },
    { k: 'Experience', v: `Lifting: ${LEVEL_WORDS[p.level.lifting]} · Running: ${LEVEL_WORDS[p.level.running]} · Yoga: ${LEVEL_WORDS[p.level.yoga]}`, to: 'experience' },
    { k: 'Days', v: `${dayText}${p.backToBack ? '' : ' · no back-to-back'}`, to: 'days' },
    { k: 'Reminders', v: reminderValue(rem, p.days), to: 'reminders' },
    { k: 'Session', v: `${p.goals.includes('habit') ? HABIT_SUMMARY : `Up to ${p.minutes} min a workout`} · ${eqText}`, to: 'length' },
    { k: 'Sport', v: `Basketball: ${sportWords(p.sport)}${p.avoid.length ? ` · no ${p.avoid.join(', ')}` : ''}`, to: 'sport' },
    { k: 'Missed', v: p.adjust ? 'Missed workouts: move them' : 'Missed workouts: leave them', to: 'adjust' },
    { k: 'Program', v: `${weeks} weeks · ${weekly} a week · starts ${startDate} · test ${draft.testChoice === 'before' ? 'before' : 'in week 1'}`, to: 'weekly' },
    { k: 'Extras', v: `${p.note ? 'note added' : 'no note'} · ${draft.photos.length} photo${draft.photos.length === 1 ? '' : 's'}${existing ? '' : ` · voice ${voice ? 'on' : 'off'}`}`, to: 'note' },
  ];

  return (
    <div className="cg">
      <div className="cg-top">
        <span className="logo-chip">
          <img className="logo" src="/logo-dark.png" alt="VYBE Sports" style={{ height: 22, width: 'auto', maxWidth: 'none', objectFit: 'contain', margin: 0 }} />
        </span>
        <div className="cg-dots" role="progressbar" aria-valuemin={1} aria-valuemax={list.length} aria-valuenow={idx + 1} aria-label={`Step ${idx + 1} of ${list.length}`}>
          {list.map((s, i) => (
            <span key={s} className={i < idx ? 'done' : i === idx ? 'now' : ''} />
          ))}
        </div>
      </div>

      <div className="cg-coach">
        <span className="cg-avatar" aria-hidden="true">
          <TrainIcon size={22} />
        </span>
        <div className="cg-bubble" role="status">
          {MESSAGE[step]}
        </div>
      </div>

      <div className="cg-body">
        {step !== 'welcome' && <h1 className="cg-q">{QUESTION[step]}</h1>}

        {step === 'welcome' && (
          <div className="cg-welcome">
            <ol className="cg-wsteps">
              {WELCOME_STEPS.map((t, i) => (
                <li key={t}>
                  <span className="n" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
            <p className="cg-help">{WELCOME_SKIP_LINE}</p>
            <p className="cg-help">{WELCOME_PRIVACY_LINE}</p>
            {existing && <p className="cg-help">{WELCOME_KEPT_LINE}</p>}
            <p className="cg-help">{DISCLAIMER}</p>
          </div>
        )}

        {step === 'name' && (
          <label className="field" style={{ marginBottom: 0 }}>
            First name
            <input value={first} maxLength={50} autoComplete="given-name" onChange={(e) => setFirst(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && next()} />
          </label>
        )}

        {step === 'units' && (
          <div className="cg-seg" role="group" aria-label="Weight unit">
            {(['lb', 'kg'] as Unit[]).map((u) => (
              <button key={u} type="button" className={unit === u ? 'on' : ''} aria-pressed={unit === u} onClick={() => setUnit(u)}>
                {u} (±{STEP[u]})
              </button>
            ))}
          </div>
        )}

        {step === 'weight' && (
          <>
            <label className="field" style={{ marginBottom: 0 }}>
              Weight ({unit})
              <input type="number" inputMode="decimal" step="0.1" min="0" value={draft.weightText} placeholder={unit} onChange={(e) => setDraft({ ...draft, weightText: e.target.value })} />
            </label>
            {!weightOk && <p className="small danger">Enter a valid weight, or skip this step.</p>}
          </>
        )}

        {step === 'scoring' && (
          <>
            <div className="cg-chips" role="group" aria-label="Age group">
              {AGE_GROUPS.map((a) => (
                <Chip key={a} on={ageSel === a} onClick={() => setScoring(ageSel === a ? null : a, sexSel)}>
                  {a}
                </Chip>
              ))}
            </div>
            <div className="cg-sub">Sex (for the score tables)</div>
            <Seg
              label="Sex"
              value={sexSel ?? undefined}
              options={[
                { id: 'male' as ScoreSex, label: 'Male' },
                { id: 'female' as ScoreSex, label: 'Female' },
              ]}
              onPick={(s) => setScoring(ageSel, sexSel === s ? null : s)}
            />
            <p className="cg-help">Used only to pick your test score table. Only the age group and sex are saved, never a birth date.</p>
            {!scoringOk && <p className="small danger" style={{ margin: '4px 0 0' }}>Pick both, or tap Skip scoring.</p>}
          </>
        )}

        {step === 'goals' && (
          <div className="cg-chips" role="group" aria-label="Goals">
            {(Object.keys(GOAL_LABELS) as Goal[]).map((g) => (
              <Chip key={g} on={goalsShown.includes(g)} onClick={() => toggleGoal(g)}>
                {GOAL_LABELS[g]}
              </Chip>
            ))}
          </div>
        )}

        {step === 'experience' &&
          EXPERIENCE.map((e) => (
            <div key={e.id} style={{ marginBottom: 10 }}>
              <div className="cg-sub" style={{ margin: '0 0 4px' }}>{e.label}</div>
              <Seg
                label={e.label}
                value={p.level[e.id]}
                options={LEVELS}
                onPick={(v) => commit({ level: { ...p.level, [e.id]: v }, ...(e.id === 'running' ? { canRun20: v !== 'new' } : {}) })}
              />
            </div>
          ))}
        {step === 'experience' && <p className="cg-help">Think about today, not what you have done before.</p>}

        {step === 'days' && (
          <>
            <div className="cg-chips" role="group" aria-label="Days available">
              {DAY_LABELS.map((d, i) => (
                <Chip key={d} on={p.days.includes(i as Weekday)} onClick={() => commit({ days: flip(p.days, i as Weekday).sort() as Weekday[] })}>
                  {d}
                </Chip>
              ))}
            </div>
            <div className="switch-row" style={{ marginTop: 10 }}>
              <span>Back-to-back days are OK</span>
              <button className={`switch ${p.backToBack ? 'on' : ''}`} aria-label="Back-to-back days are OK" aria-pressed={p.backToBack} onClick={() => commit({ backToBack: !p.backToBack })} />
            </div>
            {p.days.length === 0 && <p className="small danger">Pick at least one day.</p>}
          </>
        )}

        {step === 'reminders' && (
          <>
            <div className="cg-chips" role="group" aria-label="Reminder time">
              {QUICK_TIMES.map((t) => (
                <Chip key={t} on={!!rem?.on && !otherTime && rem.time === t} onClick={() => pickTime(t)}>
                  {timeLabel(t)}
                </Chip>
              ))}
              <Chip on={!!rem?.on && otherTime} onClick={() => pickTime(rem?.on ? rem.time : '08:00', true)}>
                Other time
              </Chip>
              <Chip
                on={rem?.on === false}
                onClick={() => {
                  setOtherTime(false);
                  setPerDayOpen(false);
                  setRemMsg(null);
                  saveReminders({ on: false, time: rem?.time ?? '07:00' });
                }}
              >
                No reminders
              </Chip>
            </div>
            {rem?.on && otherTime && (
              <div className="rm-time">
                <input type="time" aria-label="Reminder time" value={rem.time} onChange={(e) => e.target.value && pickTime(e.target.value, true)} />
              </div>
            )}
            {rem?.on && p.days.length > 0 && (
              <>
                <button type="button" className="link" style={{ marginTop: 8 }} aria-expanded={perDayOpen} onClick={() => setPerDayOpen(!perDayOpen)}>
                  Different time on some days
                </button>
                {perDayOpen && <ReminderDays value={rem} days={p.days} onChange={saveReminders} />}
              </>
            )}
            <p className="cg-help">{native ? PERMISSION_REASON : WEB_LINE}</p>
            {remMsg && <p className="cg-help">{remMsg}</p>}
          </>
        )}
        {step === 'length' && (
          <>
            <Seg label="Workout length" value={p.minutes} options={MINUTES.map((m) => ({ id: m, label: `${m} min` }))} onPick={(m) => commit({ minutes: m })} />
            <p className="cg-help">This is the most time a workout will take. Some workouts are shorter.</p>
            {goalsShown.includes('habit') && <p className="cg-help">{HABIT_LENGTH_NOTE}</p>}
          </>
        )}

        {step === 'equipment' && (
          <div className="cg-chips" role="group" aria-label="Equipment and places">
            {EQUIPMENT.map((e) => (
              <Chip key={e.id} on={eqOn(e.id)} onClick={() => toggleEq(e.id)}>
                {e.label}
              </Chip>
            ))}
          </div>
        )}

        {step === 'sport' && (
          <div className="cg-choices" role="group" aria-label="Do you play basketball?">
            {SPORT_CHOICES.map((o) => {
              const on = p.sport.basketball === o.sport.basketball && p.sport.inSeason === o.sport.inSeason && !!p.sport.learn === o.sport.learn;
              return (
                <button key={o.title} type="button" className={`cg-choice ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => commit({ sport: o.sport })}>
                  <b>{o.title}</b>
                </button>
              );
            })}
          </div>
        )}

        {step === 'avoid' && (
          <>
            <div className="cg-chips" role="group" aria-label="Never suggest">
              {AVOID_TYPES.map((t) => (
                <Chip key={t.id} on={p.avoid.includes(t.id)} onClick={() => commit({ avoid: flip(p.avoid, t.id) })}>
                  {t.label}
                </Chip>
              ))}
            </div>
          </>
        )}

        {step === 'adjust' && (
          <>
            <div className="cg-choices" role="group" aria-label="If you miss a workout">
              {[
                { v: true, title: 'Move it to another day', line: 'I move it to your next free training day this week. If the week is full, I drop it.' },
                { v: false, title: 'Leave it as missed', line: 'Your plan stays as it is. Missed workouts show as missed.' },
              ].map((o) => (
                <button key={o.title} type="button" className={`cg-choice ${p.adjust === o.v ? 'on' : ''}`} aria-pressed={p.adjust === o.v} onClick={() => commit({ adjust: o.v })}>
                  <b>{o.title}</b>
                  <span>{o.line}</span>
                </button>
              ))}
            </div>
            <p className="cg-help">A missed fitness test is always moved to your next free day, whichever you choose.</p>
          </>
        )}

        {step === 'weekly' && (
          <div className="cg-seg" role="group" aria-label="Workouts per week">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <button key={n} type="button" className={weekly === n ? 'on' : ''} aria-pressed={weekly === n} onClick={() => setWeekly2(n)}>
                {n}
              </button>
            ))}
          </div>
        )}

        {step === 'program' && (
          <>
            <Seg
              label="Program length"
              value={draft.months}
              options={[
                { id: 3 as const, label: '3 months' },
                { id: 6 as const, label: '6 months' },
              ]}
              onPick={(m) => setDraft({ ...draft, months: m })}
            />
            <label className="field" style={{ margin: '10px 0 0' }}>
              Start date
              <input type="date" value={draft.startDate} min={today} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} />
            </label>
            <div className="cg-sub">Fitness test</div>
            <Seg
              label="Fitness test timing"
              value={draft.testChoice}
              options={[
                { id: 'before' as const, label: 'Before I start' },
                { id: 'week1' as const, label: 'In my first week' },
              ]}
              onPick={(t) => setDraft({ ...draft, testChoice: t })}
            />
          </>
        )}

        {step === 'note' && (
          <>
            <textarea className="cg-text" aria-label="Anything else we should know?" maxLength={MAX_NOTE} rows={4} value={note} placeholder="Optional. For example, a schedule detail or something you enjoy." onChange={(e) => setNote(e.target.value.slice(0, MAX_NOTE))} />
            <div className="cg-help" style={{ textAlign: 'right' }}>{note.length}/{MAX_NOTE}</div>
          </>
        )}

        {step === 'confirm' &&
          (ai?.answers ? (
            <ul className="cg-list">
              {answersSummary({ ...ai.answers, note: undefined }).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          ) : (
            <>
              <p style={{ margin: '0 0 4px', fontWeight: 600 }}>We'll use your answers as entered.</p>
              <p className="muted small" style={{ margin: 0 }}>{ai?.reason}</p>
            </>
          ))}

        {step === 'photos' && (
          <>
            <div className="ci-photos">
              {ANGLES.map((a) => {
                const rec = draft.photos.find((x) => x.angle === a);
                return (
                  <PhotoSlot
                    key={a}
                    angle={a}
                    url={rec ? previews[a] ?? null : null}
                    queued={!!rec && pending.has(rec.id)}
                    onMessage={setPhotoMsg}
                    onPicked={(f) => takePhoto(a, f)}
                    onRemove={() => removePhoto(a)}
                  />
                );
              })}
            </div>
            {photoMsg && <p className="small danger" style={{ margin: '6px 0 0' }}>{photoMsg}</p>}
            <p className="cg-help">Front, side and back, in the same spot each time. You can add them later too.</p>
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
                  patchSettings({ voice: !voice });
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
                  patchSettings({ beeps: !beeps });
                }}
              />
            </div>
            <VoicePicker
              value={voiceURI}
              onChange={(u) => {
                setVoiceURI(u);
                patchSettings({ voiceURI: u });
              }}
            />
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
            <p className="cg-help" style={{ margin: '0 0 6px' }}>Optional. Control your music from the workout screen (Premium).</p>
            <SpotifySetting />
          </>
        )}

        {step === 'summary' && (
          <>
            <div className="cg-sum">
              {sumRows
                .filter((r) => list.includes(r.to))
                .map((r) => (
                  <button key={r.k} type="button" onClick={() => jump(r.to)} aria-label={`${r.k}: ${r.v}. Change`}>
                    <span className="k">{r.k}</span>
                    <span className="v">{r.v}</span>
                    <span className="chev accent-text">›</span>
                  </button>
                ))}
            </div>
            {preview && <p className="cg-help">{explainProgramTemplate(preview.program, preview.weeks, { ...p, perWeek: weekly })}</p>}
            <p className="cg-help">{DISCLAIMER}</p>
            {error && <p className="small danger">{error}</p>}
          </>
        )}
      </div>

      <div className="cg-foot">
        {step === 'scoring' && (
          <button type="button" className="link" style={{ justifySelf: 'center' }} onClick={skip}>
            Skip scoring
          </button>
        )}
        <button
          className="primary"
          disabled={!canNext || busy}
          onClick={step === 'summary' ? start : step === 'confirm' ? acceptAi : next}
        >
          {step === 'confirm' && !ai?.answers ? 'Continue' : primaryLabel}
        </button>
        <div className="row">
          <button className="link" style={{ visibility: idx > 0 || onExit || returning ? 'visible' : 'hidden' }} onClick={back}>
            Back
          </button>
          {step === 'confirm' ? (
            ai?.answers ? (
              <button className="link muted" onClick={() => go(nextCoachStep(list, 'confirm'))}>
                Ignore
              </button>
            ) : (
              <span />
            )
          ) : (
            !NO_SKIP.has(step) &&
            step !== 'scoring' && (
              <button className="link muted" onClick={skip}>
                Skip
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
