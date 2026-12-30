/**
 * Template explanations and intake helpers (Requirements 8.4, 8.5). Pure; no AI. The text is built only from the
 * facts, so it always passes `guardExplanation` against them. The AI may reword it, but the guardrail checks the
 * reworded text against the same facts.
 */
import {
  BANNED,
  guardExplanation,
  hasBanned,
  hasOutcome,
  numbersIn,
  validateIntake,
  wordCount,
  type IntakeAnswers,
} from './shared';
import type { CoachProfile, Goal, Level, PlanType, Program, ProgramWeek, Weekday } from './types';

export { BANNED, guardExplanation, hasBanned, hasOutcome, numbersIn, validateIntake, wordCount };
export type { IntakeAnswers };

export interface Facts {
  lines: string[];
  numbers: number[];
}

/** The answers in the Coach's words (Requirement 20). Used in the UI only, never in AI text. */
export const LEVEL_WORDS: Record<Level, string> = {
  new: 'starting out',
  some: 'getting back into it',
  experienced: 'training regularly',
};
export function sportWords(s: { basketball?: boolean; inSeason?: boolean; learn?: boolean } | undefined): string {
  if (!s?.basketball) return 'no';
  if (s.learn) return 'want to learn';
  return s.inSeason ? 'yes, in season' : 'yes, off season';
}

const GOAL_WORDS: Record<Goal, string> = {
  strength: 'strength',
  muscle: 'muscle',
  run: 'running',
  sport: 'sport',
  general: 'general fitness',
  mobility: 'mobility',
  habit: 'a steady habit',
};
const TYPE_WORDS: Record<PlanType, string> = {
  strength: 'strength',
  jump: 'jump',
  calisthenics: 'calisthenics',
  yoga: 'yoga',
  hoops: 'basketball',
  run: 'run',
};
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
];
const PHASE_WORDS: Record<string, string> = {
  foundation: 'foundation',
  build: 'progression', // the word "build" is not allowed in AI text (Req 10.4a)
  peak: 'peak',
  taper: 'taper',
  test: 'test',
};

export const goalWords = (goals: readonly Goal[]): string => {
  const w = goals.map((g) => GOAL_WORDS[g]).filter(Boolean);
  return w.length ? w.join(' and ') : GOAL_WORDS.general;
};

function dateWords(s: string): { text: string; day: number } {
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekday = DAY_NAMES[(dt.getDay() + 6) % 7];
  return { text: `${weekday}, ${MONTHS[dt.getMonth()]} ${dt.getDate()}`, day: dt.getDate() };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function typeCounts(week: ProgramWeek | undefined): { type: PlanType; n: number }[] {
  const counts = new Map<PlanType, number>();
  for (const i of week?.items ?? []) {
    if (i.kind !== 'workout' || !i.type) continue;
    counts.set(i.type, (counts.get(i.type) ?? 0) + 1);
  }
  return [...counts.entries()].map(([type, n]) => ({ type, n })).sort((a, b) => b.n - a.n || a.type.localeCompare(b.type));
}
const countsText = (c: { type: PlanType; n: number }[]) => c.map((x) => `${x.n} ${TYPE_WORDS[x.type]}`).join(', ');
const workoutsIn = (w: ProgramWeek | undefined) => (w?.items ?? []).filter((i) => i.kind === 'workout');

/** First week with workouts, used as the typical week. */
function typicalWeek(weeks: ProgramWeek[]): ProgramWeek | undefined {
  return weeks.slice().sort((a, b) => a.n - b.n).find((w) => w.n >= 1 && workoutsIn(w).length > 0);
}

interface ProgramBits {
  start: { text: string; day: number };
  hasPreTest: boolean;
  total: number;
  perWeek: number;
  minutes: number;
  counts: { type: PlanType; n: number }[];
  goals: string;
}
function programBits(program: Program, weeks: ProgramWeek[], profile: CoachProfile): ProgramBits {
  const typical = typicalWeek(weeks);
  const perWeek = typical ? workoutsIn(typical).length : profile.perWeek;
  return {
    start: dateWords(program.startDate),
    hasPreTest: program.testChoice === 'before' || weeks.some((w) => w.n === 0),
    total: program.weeks,
    perWeek,
    minutes: profile.minutes,
    counts: typicalWeek(weeks) ? typeCounts(typical) : [],
    goals: goalWords(profile.goals),
  };
}

export function programFacts(program: Program, weeks: ProgramWeek[], profile: CoachProfile): Facts {
  const b = programBits(program, weeks, profile);
  const lines = [
    `Program length: ${b.total} weeks`,
    `Starts: ${b.start.text}`,
    `Fitness test: ${b.hasPreTest ? 'at the start' : 'in week 1'}`,
    `Training days per week: ${b.perWeek}`,
    `Minutes per session: ${b.minutes}`,
    `Goals: ${b.goals}`,
    ...(b.counts.length ? [`Typical week: ${countsText(b.counts)}`] : []),
  ];
  const numbers = [b.total, b.start.day, b.perWeek, b.minutes, ...b.counts.map((c) => c.n)];
  if (!b.hasPreTest) numbers.push(1);
  return { lines, numbers: [...new Set(numbers)] };
}

export function explainProgramTemplate(program: Program, weeks: ProgramWeek[], profile: CoachProfile): string {
  const b = programBits(program, weeks, profile);
  const parts = [
    `Your ${b.total}-week program starts ${b.start.text}, with a fitness test${b.hasPreTest ? '' : ' in week 1'}.`,
    `You'll train ${plural(b.perWeek, 'day')} a week${b.counts.length ? `: ${countsText(b.counts)}` : ''}.`,
    `Sessions run about ${b.minutes} minutes. Goals: ${b.goals}.`,
  ];
  return parts.join(' ');
}

interface WeekBits {
  n: number;
  phase: string;
  count: number;
  minutes: number;
  counts: { type: PlanType; n: number }[];
  goals: string;
}
function weekBits(week: ProgramWeek, profile: CoachProfile): WeekBits {
  const wk = workoutsIn(week);
  return {
    n: week.n,
    phase: PHASE_WORDS[week.phase] ?? week.phase,
    count: wk.length,
    minutes: wk.reduce((s, i) => s + i.minutes, 0),
    counts: typeCounts(week),
    goals: goalWords(profile.goals),
  };
}

export function weekFacts(week: ProgramWeek, profile: CoachProfile): Facts {
  const b = weekBits(week, profile);
  const lines = [
    `Week: ${b.n}`,
    `Phase: ${b.phase}`,
    `Workouts this week: ${b.count}`,
    `Total minutes: ${b.minutes}`,
    `Goals: ${b.goals}`,
    ...(b.counts.length ? [`Mix: ${countsText(b.counts)}`] : []),
  ];
  return { lines, numbers: [...new Set([b.n, b.count, b.minutes, ...b.counts.map((c) => c.n)])] };
}

export function explainWeekTemplate(week: ProgramWeek, profile: CoachProfile): string {
  const b = weekBits(week, profile);
  if (b.count === 0) return `Week ${b.n} is in the ${b.phase} phase with no workouts planned.`;
  return (
    `Week ${b.n} is in the ${b.phase} phase. You have ${plural(b.count, 'workout')} planned, ` +
    `${b.minutes} minutes in total${b.counts.length ? `: ${countsText(b.counts)}` : ''}. ` +
    `Goals: ${b.goals}.`
  );
}

/** Merge parsed answers over a base profile. Nested level/equipment/sport merge key by key. */
export function intakeToProfile(answers: Partial<IntakeAnswers>, base: CoachProfile): CoachProfile {
  const a = answers;
  return {
    ...base,
    goals: a.goals ?? base.goals,
    level: { ...base.level, ...a.level },
    days: (a.days as Weekday[] | undefined) ?? base.days,
    backToBack: a.backToBack ?? base.backToBack,
    minutes: a.minutes ?? base.minutes,
    equipment: { ...base.equipment, ...a.equipment },
    sport: { ...base.sport, ...a.sport },
    avoid: a.avoid ?? base.avoid,
    skip: a.skip ?? base.skip,
    canRun20: a.canRun20 ?? (a.level?.running ? a.level.running !== 'new' : base.canRun20),
    yogaDay: a.yogaDay ?? base.yogaDay,
    adjust: a.adjust ?? base.adjust,
    ...(a.note !== undefined ? { note: a.note } : {}),
  };
}

const flagList = (o: Record<string, boolean | undefined> | undefined, labels: Record<string, string>) =>
  Object.entries(o ?? {})
    .filter(([, v]) => v)
    .map(([k]) => labels[k] ?? k);

/** Short lines the UI shows so the user can confirm what was understood. */
export function answersSummary(answers: Partial<IntakeAnswers>): string[] {
  const out: string[] = [];
  if (answers.goals?.length) out.push(`Goals: ${answers.goals.map((g) => GOAL_WORDS[g]).join(', ')}`);
  if (answers.level) {
    const l = Object.entries(answers.level).map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)}: ${LEVEL_WORDS[v as Level]}`);
    if (l.length) out.push(l.join(' · '));
  }
  if (answers.days?.length) {
    out.push(`Days: ${answers.days.slice().sort().map((d) => DAY_NAMES[d].slice(0, 3)).join(', ')}`);
  }
  if (answers.backToBack !== undefined) out.push(answers.backToBack ? 'Back-to-back days are fine' : 'No back-to-back days');
  if (answers.minutes) out.push(`Time: ${answers.minutes} minutes`);
  const eq = flagList(answers.equipment, { gym: 'gym', dumbbells: 'dumbbells', court: 'court', route: 'run route', mat: 'mat' });
  if (eq.length) out.push(`Equipment: ${eq.join(', ')}`);
  if (answers.sport && (answers.sport.basketball !== undefined || answers.sport.learn)) {
    out.push(`Basketball: ${sportWords({ ...answers.sport, basketball: answers.sport.basketball ?? !!answers.sport.learn })}`);
  }
  if (answers.avoid?.length) out.push(`Avoid: ${answers.avoid.map((t) => TYPE_WORDS[t]).join(', ')}`);
  if (answers.skip?.length) out.push(`Skip: ${answers.skip.join(', ')}`);
  if (answers.yogaDay !== undefined) out.push(answers.yogaDay ? 'Include a yoga day' : 'No yoga day');
  if (answers.adjust !== undefined) out.push(answers.adjust ? 'Missed workouts: move them' : 'Missed workouts: leave them');
  if (answers.note) out.push(`Note: ${answers.note}`);
  return out;
}
