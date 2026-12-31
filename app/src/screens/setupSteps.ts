/**
 * The 8-step Setup (Requirement 4): step list, resume mapping from the old Coach, per-step validation, the start
 * date choices, the shared Program build and the "plan is ready" summary. Pure: no UI, clock or storage.
 */
import { validBodyWeight } from '../engine/body';
import { buildProgram, addDays } from '../engine/coach/program';
import { HABIT_GOAL_LABEL, HABIT_SUMMARY } from '../engine/coach/strengthGoal';
import { explainProgramTemplate, LEVEL_WORDS, sportWords } from '../engine/coach/templates';
import { itemName } from '../engine/coach/myProgram';
import type { CoachProfile, Goal, PlanType, PlannedWorkout, Program, ProgramWeek } from '../engine/coach/types';
import type { Session } from '../engine/types';
import type { Unit } from '../engine/weightEngine';
import { fmtShort } from '../format';

export type SetupStepId = 'welcome' | 'about' | 'goals' | 'level' | 'week' | 'gear' | 'sport' | 'plan' | 'scoring' | 'ready';
export const SETUP_STEPS: readonly SetupStepId[] = ['welcome', 'about', 'goals', 'level', 'week', 'gear', 'sport', 'plan', 'scoring', 'ready'];
/** The eight question screens, in order ("Step N of 8"). */
export const QUESTION_STEPS: readonly SetupStepId[] = SETUP_STEPS.filter((s) => s !== 'welcome' && s !== 'ready');
export const STEP_COUNT = QUESTION_STEPS.length;

/** 1-based number of a question step, or 0 for the welcome and ready screens. */
export function stepNumber(step: SetupStepId): number {
  return QUESTION_STEPS.indexOf(step) + 1;
}
export function nextSetupStep(cur: SetupStepId): SetupStepId | null {
  return SETUP_STEPS[SETUP_STEPS.indexOf(cur) + 1] ?? null;
}
export function prevSetupStep(cur: SetupStepId): SetupStepId | null {
  const i = SETUP_STEPS.indexOf(cur);
  return i > 0 ? SETUP_STEPS[i - 1] : null;
}

/** Saved Coach step ids (and the removed 'run') and where they resume in the Setup. */
const OLD_STEP: Record<string, SetupStepId> = {
  welcome: 'welcome',
  name: 'about',
  units: 'about',
  weight: 'about',
  goals: 'goals',
  experience: 'level',
  days: 'week',
  length: 'week',
  reminders: 'week',
  equipment: 'gear',
  sport: 'sport',
  avoid: 'sport',
  adjust: 'plan',
  weekly: 'plan',
  program: 'plan',
  run: 'plan',
  scoring: 'scoring',
  note: 'ready',
  confirm: 'ready',
  photos: 'ready',
  voice: 'ready',
  health: 'ready',
  spotify: 'ready',
  summary: 'ready',
};
/** Where to open: a new step id resumes at itself, an old Coach id at the matching step, anything else at the welcome. */
export function resumeSetupStep(saved?: string | null): SetupStepId {
  if (!saved) return 'welcome';
  if ((SETUP_STEPS as readonly string[]).includes(saved)) return saved as SetupStepId;
  return Object.prototype.hasOwnProperty.call(OLD_STEP, saved) ? OLD_STEP[saved] : 'welcome';
}

/** The Monday on or before a YYYY-MM-DD date. */
export function mondayOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dow = (new Date(y, (m || 1) - 1, d || 1).getDay() + 6) % 7;
  return addDays(date, -dow);
}

// ---------------------------------------------------------------------------------------------------------------------
// Start date
// ---------------------------------------------------------------------------------------------------------------------
export type StartChoice = 'today' | 'monday' | 'date';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** "Next Monday" is always after today (a Monday today gives the Monday a week later). */
export function nextMonday(today: string): string {
  return addDays(mondayOf(today), 7);
}
/** The start date the choice means. A picked date that is missing, malformed or in the past counts as today. */
export function resolveStartDate(choice: StartChoice, picked: string, today: string): string {
  if (choice === 'today') return today;
  if (choice === 'monday') return nextMonday(today);
  return ISO.test(picked) && picked >= today ? picked : today;
}
/** A saved draft from the old Coach has a date but no choice. */
export function inferStartChoice(picked: string | undefined, today: string): StartChoice {
  if (!picked || !ISO.test(picked) || picked <= today) return 'today';
  return picked === nextMonday(today) ? 'monday' : 'date';
}

// ---------------------------------------------------------------------------------------------------------------------
// Validation: every step may be skipped, so this only blocks answers that are wrong, not missing
// ---------------------------------------------------------------------------------------------------------------------
export interface StepAnswers {
  first: string;
  /** True when a saved first name exists, so the field may stay as it is. */
  hasSavedName: boolean;
  weightText: string;
  unit: Unit;
  today: string;
  days: readonly number[];
  age: string | null;
  sex: string | null;
  startChoice: StartChoice;
  pickedDate: string;
}
export function weightValid(weightText: string, unit: Unit, today: string): boolean {
  const t = weightText.trim();
  return t === '' || validBodyWeight(parseFloat(t), unit, today, today);
}
/** Whether Continue is allowed on a step. */
export function canContinue(step: SetupStepId, a: StepAnswers): boolean {
  switch (step) {
    case 'about':
      return (a.first.trim().length > 0 || a.hasSavedName) && weightValid(a.weightText, a.unit, a.today);
    case 'week':
      return a.days.length > 0;
    case 'plan':
      return a.startChoice !== 'date' || (ISO.test(a.pickedDate) && a.pickedDate >= a.today);
    case 'scoring':
      return (a.age !== null) === (a.sex !== null);
    default:
      return true;
  }
}
/** Steps with a Skip button: all but the first-name step (a name is needed) and the welcome and ready screens. */
export function canSkip(step: SetupStepId): boolean {
  return step !== 'welcome' && step !== 'about' && step !== 'ready';
}

// ---------------------------------------------------------------------------------------------------------------------
// Labels shared by the steps and the ready screen
// ---------------------------------------------------------------------------------------------------------------------
export const GOAL_LABELS: Record<Goal, string> = {
  strength: 'Get stronger',
  muscle: 'Build muscle',
  run: 'Run farther or faster',
  sport: 'Jump higher or play basketball',
  general: 'General fitness',
  mobility: 'Mobility and balance',
  habit: HABIT_GOAL_LABEL,
};
export const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const EQUIPMENT: { id: 'gym' | 'body' | 'court' | 'route' | 'mat'; label: string }[] = [
  { id: 'gym', label: 'Gym with weights and machines' },
  { id: 'body', label: 'Bodyweight only' },
  { id: 'court', label: 'Basketball court' },
  { id: 'route', label: 'Running route' },
  { id: 'mat', label: 'Yoga mat' },
];
export const AVOID_TYPES: { id: PlanType; label: string }[] = [
  { id: 'strength', label: 'No lifting' },
  { id: 'jump', label: 'No Plyometrics' },
  { id: 'calisthenics', label: 'No Calisthenics' },
  { id: 'yoga', label: 'No Yoga' },
  { id: 'hoops', label: 'No Basketball' },
  { id: 'run', label: 'No running' },
];
/** Saved `dumbbells` counts as the one lifting choice (gym). */
export function equipmentOn(p: CoachProfile, id: (typeof EQUIPMENT)[number]['id']): boolean {
  return id === 'body' ? !p.equipment.gym && !p.equipment.dumbbells : id === 'gym' ? p.equipment.gym || p.equipment.dumbbells : p.equipment[id];
}
export const dayText = (days: readonly number[]): string => (days.length === 7 ? 'Every day' : days.slice().sort((a, b) => a - b).map((d) => DAY_LABELS[d]).join(', '));

// ---------------------------------------------------------------------------------------------------------------------
// The shared Program build (same rules as the old Coach's "Start my program")
// ---------------------------------------------------------------------------------------------------------------------
export interface PlanInput {
  profile: CoachProfile;
  perWeek: number;
  history: Session[];
  startDate: string;
  months: 3 | 6;
  id: string;
  /** ISO time stamped on the saved answers. */
  now: string;
}
export const weeksFor = (months: 3 | 6): 12 | 26 => (months === 3 ? 12 : 26);
/** The saved answers (without the resume step), the built Program with its template explanation, and the weeks. */
export function buildSetupPlan(i: PlanInput): { profile: CoachProfile; program: Program; weeks: ProgramWeek[]; template: string } {
  const profile: CoachProfile = { ...i.profile, perWeek: i.perWeek, updatedAt: i.now };
  delete profile.step;
  const built = buildProgram(profile, i.history, i.startDate, weeksFor(i.months), 'before', i.id);
  const template = explainProgramTemplate(built.program, built.weeks, profile);
  return { profile, program: { ...built.program, explanation: template }, weeks: built.weeks, template };
}

// ---------------------------------------------------------------------------------------------------------------------
// The "Your plan is ready" summary
// ---------------------------------------------------------------------------------------------------------------------
export interface PhaseSpan {
  id: 'foundation' | 'build' | 'peak';
  label: string;
  from: number;
  to: number;
  /** "Weeks 1–4" or "Week 1". */
  range: string;
}
export interface AnswerRow {
  id: string;
  label: string;
  value: string;
  /** The step the Edit link opens. */
  to: SetupStepId;
  /** Shown on the ready screen itself; the others open under "See all answers". */
  short: boolean;
}
export interface ReadySummary {
  title: string;
  perWeekLine: string;
  phases: PhaseSpan[];
  firstUp: { title: string; detail: string } | null;
  rows: AnswerRow[];
}
export interface ReadyInput {
  program: Program;
  weeks: ProgramWeek[];
  profile: CoachProfile;
  perWeek: number;
  /** The goals the user picked (none until a goal was touched). */
  goals: Goal[];
  firstName: string;
  unit: Unit;
  weightText: string;
  /** Text for the reminder answer ("7:00 AM", "off"). */
  reminders: string;
  startDate: string;
  startChoice: StartChoice;
  months: 3 | 6;
}
const PHASE_GROUP: Record<ProgramWeek['phase'], PhaseSpan['id']> = { foundation: 'foundation', build: 'build', peak: 'peak', taper: 'peak', test: 'peak' };
const PHASE_NAME: Record<PhaseSpan['id'], string> = { foundation: 'Foundation', build: 'Build', peak: 'Peak and test' };
const KIND_RANK: Record<PlannedWorkout['kind'], number> = { test: 0, workout: 1, checkin: 2 };
/** Foundation, Build and Peak-and-test with their week ranges, from the weeks that were really built (week 0 is left out). */
export function phaseSpans(weeks: ProgramWeek[]): PhaseSpan[] {
  const out: PhaseSpan[] = [];
  for (const w of weeks.filter((x) => x.n >= 1).sort((a, b) => a.n - b.n)) {
    const id = PHASE_GROUP[w.phase];
    const last = out[out.length - 1];
    if (last && last.id === id) last.to = w.n;
    else out.push({ id, label: PHASE_NAME[id], from: w.n, to: w.n, range: '' });
  }
  for (const p of out) p.range = p.from === p.to ? `Week ${p.from}` : `Weeks ${p.from}–${p.to}`;
  return out;
}
/** The first thing in the plan: the earliest test or workout (check-ins do not count). */
export function firstUp(weeks: ProgramWeek[]): { title: string; detail: string } | null {
  for (const w of weeks.slice().sort((a, b) => a.n - b.n)) {
    const it = w.items.filter((x) => x.kind !== 'checkin').sort((a, b) => a.day - b.day || KIND_RANK[a.kind] - KIND_RANK[b.kind])[0];
    if (!it) continue;
    const day = DAY_LABELS[it.day];
    if (it.kind === 'test') return { title: `Pre-test · Physical Fitness Test`, detail: `${day} · Push-ups, sit-ups, 2-mile run` };
    return { title: `${itemName(it)} · ${day}`, detail: `Up to ${it.minutes} min` };
  }
  return null;
}
const startText = (choice: StartChoice, date: string): string => (choice === 'today' ? 'today' : choice === 'monday' ? `Monday ${fmtShort(date)}` : fmtShort(date));
export function readySummary(i: ReadyInput): ReadySummary {
  const p = i.profile;
  const habit = p.goals.includes('habit');
  const weekWord = i.perWeek === 1 ? 'workout' : 'workouts';
  const days = p.days.length === 7 ? 'any day' : dayText(p.days);
  const gear = EQUIPMENT.filter((e) => equipmentOn(p, e.id)).map((e) => e.label.toLowerCase()).join(', ') || 'none';
  const goals = (i.goals.length ? i.goals : p.goals).map((g) => GOAL_LABELS[g]).join(', ');
  const avoid = AVOID_TYPES.filter((choice) => p.avoid.includes(choice.id)).map((choice) => choice.label).join(', ');
  const rows: AnswerRow[] = [
    { id: 'about', label: 'You', value: [i.firstName.trim(), i.unit, i.weightText.trim() ? `${i.weightText.trim()} ${i.unit}` : ''].filter(Boolean).join(' · '), to: 'about', short: false },
    { id: 'goals', label: 'Goals', value: goals, to: 'goals', short: true },
    { id: 'level', label: 'Level', value: `Lifting ${LEVEL_WORDS[p.level.lifting]} · Running ${LEVEL_WORDS[p.level.running]} · Yoga ${LEVEL_WORDS[p.level.yoga]}`, to: 'level', short: false },
    { id: 'week', label: 'Your week', value: `${dayText(p.days)} · ${habit ? HABIT_SUMMARY : `up to ${p.minutes} min`}`, to: 'week', short: true },
    { id: 'reminders', label: 'Reminders', value: i.reminders, to: 'week', short: false },
    { id: 'gear', label: 'Gear', value: gear, to: 'gear', short: false },
    { id: 'sport', label: 'Basketball', value: `${sportWords(p.sport)}${avoid ? ` · ${avoid}` : ''}`, to: 'sport', short: false },
    { id: 'plan', label: 'Your plan', value: `${i.months} months · starts ${startText(i.startChoice, i.startDate)} · Pre-test before week 1`, to: 'plan', short: true },
    { id: 'missed', label: 'Missed', value: p.adjust ? 'Move it to another day' : 'Leave it as missed', to: 'plan', short: false },
    { id: 'scoring', label: 'Scoring', value: p.scoring ? `${p.scoring.ageGroup} · ${p.scoring.sex === 'male' ? 'Male' : 'Female'}` : 'Skipped', to: 'scoring', short: false },
  ];
  return {
    title: `Your ${i.program.weeks}-week plan`,
    perWeekLine: `${i.perWeek} ${weekWord} a week · ${days}`,
    phases: phaseSpans(i.weeks),
    firstUp: firstUp(i.weeks),
    rows,
  };
}
