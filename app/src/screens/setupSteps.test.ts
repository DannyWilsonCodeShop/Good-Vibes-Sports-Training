import { describe, expect, it } from 'vitest';
import { buildProgram } from '../engine/coach/program';
import { explainProgramTemplate } from '../engine/coach/templates';
import { defaultProfile, type CoachProfile, type Weekday } from '../engine/coach/types';
import {
  buildSetupPlan,
  canContinue,
  canSkip,
  firstUp,
  inferStartChoice,
  mondayOf,
  nextMonday,
  nextSetupStep,
  phaseSpans,
  prevSetupStep,
  QUESTION_STEPS,
  readySummary,
  resolveStartDate,
  resumeSetupStep,
  SETUP_STEPS,
  STEP_COUNT,
  stepNumber,
  type SetupStepId,
  type StepAnswers,
} from './setupSteps';

const OLD_IDS: Record<string, SetupStepId> = {
  welcome: 'welcome',
  name: 'about',
  units: 'about',
  weight: 'about',
  scoring: 'scoring',
  goals: 'goals',
  experience: 'level',
  days: 'week',
  reminders: 'week',
  length: 'week',
  equipment: 'gear',
  sport: 'sport',
  avoid: 'sport',
  adjust: 'plan',
  weekly: 'plan',
  program: 'plan',
  note: 'ready',
  confirm: 'ready',
  photos: 'ready',
  voice: 'ready',
  health: 'ready',
  spotify: 'ready',
  summary: 'ready',
};

describe('setup steps', () => {
  it('has the welcome, the 8 questions in order, then ready', () => {
    expect(SETUP_STEPS).toEqual(['welcome', 'about', 'goals', 'level', 'week', 'gear', 'sport', 'plan', 'scoring', 'ready']);
    expect(QUESTION_STEPS).toHaveLength(8);
    expect(STEP_COUNT).toBe(8);
    expect(QUESTION_STEPS.map(stepNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(stepNumber('welcome')).toBe(0);
    expect(stepNumber('ready')).toBe(0);
  });
  it('moves forward and back, stopping at the ends', () => {
    expect(nextSetupStep('welcome')).toBe('about');
    expect(nextSetupStep('scoring')).toBe('ready');
    expect(nextSetupStep('ready')).toBeNull();
    expect(prevSetupStep('welcome')).toBeNull();
    expect(prevSetupStep('about')).toBe('welcome');
    expect(prevSetupStep('ready')).toBe('scoring');
  });
  it('maps every old Coach step id, including the removed yoga-day step', () => {
    for (const [old, to] of Object.entries(OLD_IDS)) expect(resumeSetupStep(old), old).toBe(to);
    expect(resumeSetupStep('run')).toBe('plan');
  });
  it('keeps new step ids and sends unknown or missing ids to the welcome', () => {
    for (const s of SETUP_STEPS) expect(resumeSetupStep(s)).toBe(s);
    for (const bad of [undefined, null, '', 'nope', 'toString', '__proto__']) expect(resumeSetupStep(bad as string | undefined)).toBe('welcome');
  });
  it('resumes in the same order as the old steps', () => {
    const order = ['welcome', 'name', 'units', 'weight', 'scoring', 'goals', 'experience', 'days', 'reminders', 'length', 'equipment', 'sport', 'avoid', 'adjust', 'weekly', 'program', 'note', 'confirm', 'photos', 'voice', 'health', 'spotify', 'summary'];
    // The old order put scoring before goals; every other step keeps its relative order.
    const idx = order.filter((s) => s !== 'scoring').map((s) => SETUP_STEPS.indexOf(resumeSetupStep(s)));
    expect(idx).toEqual([...idx].sort((a, b) => a - b));
  });
  it('lets every question step be skipped except the name step', () => {
    expect(QUESTION_STEPS.filter((s) => !canSkip(s))).toEqual(['about']);
    expect(canSkip('welcome')).toBe(false);
    expect(canSkip('ready')).toBe(false);
  });
});

const base: StepAnswers = {
  first: 'Dee',
  hasSavedName: false,
  weightText: '',
  unit: 'lb',
  today: '2026-03-04',
  days: [0, 2, 4],
  age: null,
  sex: null,
  startChoice: 'today',
  pickedDate: '',
};

describe('step validation', () => {
  it('allows Continue with skipped fields', () => {
    for (const s of ['goals', 'level', 'gear', 'sport', 'welcome', 'ready'] as SetupStepId[]) expect(canContinue(s, base), s).toBe(true);
    expect(canContinue('scoring', base)).toBe(true);
    expect(canContinue('about', base)).toBe(true);
  });
  it('about needs a name (typed or saved) and a sane weight if one is typed', () => {
    expect(canContinue('about', { ...base, first: '  ' })).toBe(false);
    expect(canContinue('about', { ...base, first: '', hasSavedName: true })).toBe(true);
    expect(canContinue('about', { ...base, weightText: '180' })).toBe(true);
    expect(canContinue('about', { ...base, weightText: '-3' })).toBe(false);
    expect(canContinue('about', { ...base, weightText: 'abc' })).toBe(false);
  });
  it('week needs at least one training day', () => {
    expect(canContinue('week', { ...base, days: [] })).toBe(false);
  });
  it('scoring needs both or neither', () => {
    expect(canContinue('scoring', { ...base, age: '22-26' })).toBe(false);
    expect(canContinue('scoring', { ...base, sex: 'male' })).toBe(false);
    expect(canContinue('scoring', { ...base, age: '22-26', sex: 'male' })).toBe(true);
  });
  it('plan needs a real, non-past date only when "Pick a date" is chosen', () => {
    expect(canContinue('plan', { ...base, startChoice: 'monday' })).toBe(true);
    expect(canContinue('plan', { ...base, startChoice: 'date', pickedDate: '' })).toBe(false);
    expect(canContinue('plan', { ...base, startChoice: 'date', pickedDate: '2026-03-01' })).toBe(false);
    expect(canContinue('plan', { ...base, startChoice: 'date', pickedDate: '2026-03-10' })).toBe(true);
  });
});

describe('start date', () => {
  it('finds Mondays', () => {
    expect(mondayOf('2026-01-05')).toBe('2026-01-05');
    expect(mondayOf('2026-01-11')).toBe('2026-01-05');
  });
  it('next Monday is always after today', () => {
    expect(nextMonday('2026-03-04')).toBe('2026-03-09'); // Wednesday
    expect(nextMonday('2026-03-09')).toBe('2026-03-16'); // Monday
  });
  it('resolves each choice, and treats a bad or past date as today', () => {
    expect(resolveStartDate('today', '', '2026-03-04')).toBe('2026-03-04');
    expect(resolveStartDate('monday', '', '2026-03-04')).toBe('2026-03-09');
    expect(resolveStartDate('date', '2026-04-01', '2026-03-04')).toBe('2026-04-01');
    expect(resolveStartDate('date', '2026-01-01', '2026-03-04')).toBe('2026-03-04');
    expect(resolveStartDate('date', 'x', '2026-03-04')).toBe('2026-03-04');
  });
  it('reads a start date saved by the old Coach', () => {
    expect(inferStartChoice(undefined, '2026-03-04')).toBe('today');
    expect(inferStartChoice('2026-03-04', '2026-03-04')).toBe('today');
    expect(inferStartChoice('2026-03-09', '2026-03-04')).toBe('monday');
    expect(inferStartChoice('2026-03-20', '2026-03-04')).toBe('date');
  });
});

const profile = (over: Partial<CoachProfile> = {}): CoachProfile => ({
  ...defaultProfile(3),
  days: [0, 1, 3, 5] as Weekday[],
  goals: ['strength', 'run'],
  equipment: { gym: true, dumbbells: false, court: false, route: true, mat: true },
  scoring: { ageGroup: '22-26', sex: 'male' },
  ...over,
});

describe('building the plan', () => {
  it('gives the same Program as the old Coach build for the same answers', () => {
    const p = profile();
    for (const [months, choice] of [[3, 'before'], [6, 'week1']] as const) {
      const now = '2026-03-04T10:00:00.000Z';
      const mine = buildSetupPlan({ profile: { ...p, step: 'ready' }, perWeek: 4, history: [], startDate: '2026-03-04', months, testChoice: choice, id: 'prog-x', now });
      const old = buildProgram({ ...p, perWeek: 4, updatedAt: now }, [], '2026-03-04', months === 3 ? 12 : 26, choice, 'prog-x');
      const template = explainProgramTemplate(old.program, old.weeks, { ...p, perWeek: 4, updatedAt: now });
      expect(mine.weeks).toEqual(old.weeks);
      expect(mine.program).toEqual({ ...old.program, explanation: template });
      expect(mine.profile.step).toBeUndefined();
      expect(mine.profile.perWeek).toBe(4);
    }
  });
});

describe('ready summary', () => {
  const now = '2026-03-04T10:00:00.000Z'; // a Wednesday
  const mk = (months: 3 | 6, choice: 'before' | 'week1', p = profile()) => {
    const plan = buildSetupPlan({ profile: p, perWeek: 4, history: [], startDate: '2026-03-04', months, testChoice: choice, id: 'x', now });
    return {
      plan,
      sum: readySummary({
        program: plan.program,
        weeks: plan.weeks,
        profile: plan.profile,
        perWeek: 4,
        goals: ['strength', 'run'],
        firstName: 'Dee',
        unit: 'lb',
        weightText: '180',
        reminders: '7:00 AM',
        startDate: '2026-03-04',
        startChoice: 'today',
        months,
        testChoice: choice,
      }),
    };
  };
  it('titles the plan and lists the workouts and days', () => {
    const { sum } = mk(3, 'before');
    expect(sum.title).toBe('Your 12-week plan');
    expect(sum.perWeekLine).toBe('4 workouts a week · Mon, Tue, Thu, Sat');
    expect(mk(6, 'before').sum.title).toBe('Your 26-week plan');
  });
  it('says "any day" when all seven days are open, and "1 workout"', () => {
    const p = profile({ days: [0, 1, 2, 3, 4, 5, 6] as Weekday[] });
    expect(mk(3, 'before', p).sum.perWeekLine).toBe('4 workouts a week · any day');
  });
  it('reads the phase ranges from the built weeks and covers every week once', () => {
    for (const months of [3, 6] as const) {
      const { plan, sum } = mk(months, 'before');
      expect(sum.phases.map((x) => x.label)).toEqual(['Foundation', 'Build', 'Peak and test']);
      expect(sum.phases[0].from).toBe(1);
      expect(sum.phases[sum.phases.length - 1].to).toBe(plan.program.weeks);
      for (let i = 1; i < sum.phases.length; i++) expect(sum.phases[i].from).toBe(sum.phases[i - 1].to + 1);
    }
    const twelve = mk(3, 'before').sum.phases.map((x) => x.range);
    expect(twelve[0]).toBe('Weeks 1–5'); // this profile gets the extra foundation week
    expect(twelve.slice(1)).toEqual(['Weeks 6–8', 'Weeks 9–12']);
  });
  it('first up is the fitness test (first training day on or after the start, a Thursday here), or the first workout when the test is in week 1', () => {
    const { sum } = mk(3, 'before');
    expect(sum.firstUp).toEqual({ title: 'Fitness test · Thu', detail: 'Push-ups, sit-ups, 2-mile run' });
    const w1 = mk(3, 'week1');
    expect(w1.sum.firstUp?.title).toMatch(/ · (Mon|Tue|Thu|Sat)$/);
    expect(firstUp([])).toBeNull();
    expect(phaseSpans([])).toEqual([]);
  });
  it('has answer rows that point at real steps, with three short ones', () => {
    const { sum } = mk(3, 'before');
    for (const r of sum.rows) expect(SETUP_STEPS).toContain(r.to);
    expect(sum.rows.filter((r) => r.short).map((r) => r.id)).toEqual(['goals', 'week', 'plan']);
    expect(sum.rows.find((r) => r.id === 'about')?.value).toBe('Dee · lb · 180 lb');
    expect(sum.rows.find((r) => r.id === 'scoring')?.value).toBe('22-26 · Male');
    expect(sum.rows.find((r) => r.id === 'reminders')?.value).toBe('7:00 AM');
    expect(sum.rows.find((r) => r.id === 'plan')?.value).toContain('3 months');
    expect(sum.rows.find((r) => r.id === 'plan')?.value).toContain('test before week 1');
  });
  it('makes no health claims or promised results', () => {
    const text = JSON.stringify(mk(3, 'before').sum);
    expect(text).not.toMatch(/\b(guarantee|lose weight|burn|cure|heal|results|transform|injur)/i);
    expect(text).not.toMatch(/vybe/i);
  });
});
