/** Requirement 20: the Coach answers (level, sport) change the plan. */
import { describe, expect, it } from 'vitest';
import { buildProgram, extraFoundationWeek, phaseFor, rebuildFuture } from './program';
import { allowedTypes, planWeek, violations } from './rules';
import { answersSummary, intakeToProfile, LEVEL_WORDS, sportWords } from './templates';
import { defaultProfile, type CoachProfile, type Level, type PlannedWorkout, type ProgramWeek } from './types';

const WEEK = '2025-01-06';
const full = (perWeek: number, over: Partial<CoachProfile> = {}): CoachProfile => ({
  ...defaultProfile(perWeek),
  equipment: { gym: true, dumbbells: true, court: true, route: true, mat: true },
  ...over,
});
const lv = (lifting: Level, running: Level, yoga: Level) => ({ lifting, running, yoga });
const wk = (w: ProgramWeek) => w.items.filter((i): i is PlannedWorkout => i.kind === 'workout');
const hoopsSport = { basketball: true, inSeason: false, learn: false };

describe('Basketball gating (20.8)', () => {
  it('needs a court and an interest', () => {
    expect(allowedTypes(full(3))).not.toContain('hoops');
    expect(allowedTypes(full(3, { sport: hoopsSport }))).toContain('hoops');
    expect(allowedTypes(full(3, { sport: { basketball: false, inSeason: false, learn: true } }))).toContain('hoops');
    expect(allowedTypes(full(3, { goals: ['sport'] }))).toContain('hoops');
    const noCourt = full(3, { sport: hoopsSport });
    noCourt.equipment = { ...noCourt.equipment, court: false };
    expect(allowedTypes(noCourt)).not.toContain('hoops');
  });
});

describe('in season (20.9)', () => {
  const p = full(7, { sport: { basketball: true, inSeason: true, learn: false }, goals: ['sport', 'strength'] });
  it('removes Plyometrics and keeps at most one Basketball workout a week', () => {
    expect(allowedTypes(p)).not.toContain('jump');
    for (const phase of ['foundation', 'build', 'peak', 'taper'] as const) {
      const w = planWeek(p, [], WEEK, { phase, taper: phase === 'taper' });
      expect(wk(w).filter((i) => i.type === 'jump')).toHaveLength(0);
      expect(wk(w).filter((i) => i.type === 'hoops').length).toBeLessThanOrEqual(1);
      expect(violations(w)).toEqual([]);
    }
  });
  it('off season can have Plyometrics and several Basketball workouts', () => {
    const off = { ...p, sport: { basketball: true, inSeason: false, learn: false } };
    expect(allowedTypes(off)).toContain('jump');
  });
  it('is deterministic', () => {
    expect(planWeek(p, [], WEEK, { phase: 'build' })).toEqual(planWeek(p, [], WEEK, { phase: 'build' }));
  });
});

describe('learn and off season (20.10)', () => {
  const base = full(7, { goals: ['sport'], equipment: { gym: false, dumbbells: false, court: true, route: true, mat: true } });
  const hoops = (p: CoachProfile) => wk(planWeek({ ...p, goals: ['sport', 'run'] }, [], WEEK, { phase: 'peak' })).filter((i) => i.type === 'hoops');
  it('learn: every Basketball workout is drills', () => {
    const items = hoops({ ...base, sport: { basketball: true, inSeason: false, learn: true } });
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.variant === 'drills')).toBe(true);
  });
  it('off season: drills then open play', () => {
    const items = hoops({ ...base, sport: hoopsSport });
    expect(items.map((i) => i.variant)).toEqual(items.map((_, k) => (k % 2 === 0 ? 'drills' : 'open')));
  });
});

describe('Running level (20.3, 20.4)', () => {
  const speedWeeks = (running: Level, canRun20: boolean) => {
    const p = full(4, { level: lv('some', running, 'some'), canRun20 });
    const out: string[] = [];
    for (const [phase, count] of [['foundation', 5], ['build', 4], ['peak', 2]] as const) {
      for (let w = 1; w <= count; w++) {
        const week = planWeek(p, [], WEEK, { phase, phaseWeek: w });
        if (wk(week).some((i) => i.variant === 'speed')) out.push(`${phase}${w}`);
      }
    }
    return out;
  };
  it('experienced: speed runs from Build week 1', () => {
    expect(speedWeeks('experienced', true)).toEqual(['build1', 'build2', 'build3', 'build4', 'peak1', 'peak2']);
  });
  it('some: from Build week 3', () => {
    expect(speedWeeks('some', true)).toEqual(['build3', 'build4', 'peak1', 'peak2']);
  });
  it('new: from Peak week 1', () => {
    expect(speedWeeks('new', false)).toEqual(['peak1', 'peak2']);
  });
  it('old profile without a Running level keeps canRun20', () => {
    const mk = (canRun20: boolean) => {
      const p = full(4, { canRun20 });
      p.level = { lifting: 'some', yoga: 'some' } as CoachProfile['level'];
      return wk(planWeek(p, [], WEEK, { phase: 'build' })).some((i) => i.variant === 'speed');
    };
    expect(mk(true)).toBe(true);
    expect(mk(false)).toBe(false);
  });
  it('Run workouts are 20 minutes or less in Foundation for new and some', () => {
    for (const r of ['new', 'some'] as const) {
      const p = full(5, { level: lv('some', r, 'some'), minutes: 60 });
      const runs = wk(planWeek(p, [], WEEK, { phase: 'foundation' })).filter((i) => i.type === 'run');
      expect(runs.length).toBeGreaterThan(0);
      for (const i of runs) expect(i.minutes).toBeLessThanOrEqual(20);
    }
    const exp = full(5, { level: lv('some', 'experienced', 'some'), minutes: 60 });
    const runs = wk(planWeek(exp, [], WEEK, { phase: 'foundation' })).filter((i) => i.type === 'run');
    expect(runs.every((i) => i.minutes === 60)).toBe(true);
  });
  it('intake derives canRun20 from the Running answer', () => {
    const base = full(3, { canRun20: true });
    expect(intakeToProfile({ level: { running: 'new' } }, base).canRun20).toBe(false);
    expect(intakeToProfile({ level: { running: 'some' } }, { ...base, canRun20: false }).canRun20).toBe(true);
    expect(intakeToProfile({ level: { lifting: 'new' } }, base).canRun20).toBe(true);
  });
});

describe('Yoga level (20.5)', () => {
  it('only the Short flow in Foundation for new and some', () => {
    for (const y of ['new', 'some'] as const) {
      const p = full(3, { minutes: 90, level: lv('some', 'some', y) });
      const yoga = wk(planWeek(p, [], WEEK, { phase: 'foundation' })).filter((i) => i.type === 'yoga');
      expect(yoga.length).toBeGreaterThan(0);
      expect(yoga.every((i) => i.variant === 'short')).toBe(true);
    }
  });
  it('experienced can have the Full flow', () => {
    const p = full(3, { minutes: 90, level: lv('some', 'some', 'experienced') });
    const yoga = wk(planWeek(p, [], WEEK, { phase: 'foundation' })).filter((i) => i.type === 'yoga');
    expect(yoga.some((i) => i.variant === 'full')).toBe(true);
  });
});

describe('Lifting level: extra Foundation week (20.6)', () => {
  const phases = (n: 12 | 26, x: boolean) => Array.from({ length: n }, (_, i) => phaseFor(i + 1, n, x));
  const count = (l: string[], ph: string) => l.filter((x) => x === ph).length;
  it('12 weeks: Foundation 1-5, Build 6-8', () => {
    const p = phases(12, true);
    expect(p.slice(0, 5)).toEqual(Array(5).fill('foundation'));
    expect(p.slice(5, 8)).toEqual(Array(3).fill('build'));
    expect(p.slice(8)).toEqual(phases(12, false).slice(8));
  });
  it('26 weeks: Foundation 1-9, Build 10-17', () => {
    const p = phases(26, true);
    expect(count(p, 'foundation')).toBe(9);
    expect(p[8]).toBe('foundation');
    expect(count(p, 'build')).toBe(8);
    expect(p[9]).toBe('build');
    expect(p.slice(17)).toEqual(phases(26, false).slice(17));
  });
  it('applies for new/some with a strength or muscle goal only', () => {
    expect(extraFoundationWeek(full(3, { goals: ['strength'], level: lv('new', 'some', 'some') }))).toBe(true);
    expect(extraFoundationWeek(full(3, { goals: ['muscle'], level: lv('some', 'some', 'some') }))).toBe(true);
    expect(extraFoundationWeek(full(3, { goals: ['strength'], level: lv('experienced', 'some', 'some') }))).toBe(false);
    expect(extraFoundationWeek(full(3, { goals: ['run'], level: lv('new', 'some', 'some') }))).toBe(false);
  });
  it('buildProgram keeps total length and test weeks', () => {
    const p = full(4, { goals: ['strength'], level: lv('new', 'some', 'some') });
    for (const len of [12, 26] as const) {
      const { weeks } = buildProgram(p, [], '2025-03-10', len, 'before', 'x');
      const ns = weeks.filter((w) => w.n >= 1);
      expect(ns).toHaveLength(len);
      const tests = weeks.flatMap((w) => w.items.filter((i) => i.kind === 'test').map((i) => `${i.variant}${w.n}`));
      expect(tests).toEqual(len === 26 ? ['pre0', 'mid13', 'post26'] : ['pre0', 'post12']);
      expect(ns.filter((w) => w.phase === 'foundation')).toHaveLength(len === 12 ? 5 : 9);
    }
  });
  it('speed runs follow the week within the phase when the phase boundaries shift', () => {
    const p = full(4, { goals: ['strength'], level: lv('new', 'some', 'some'), canRun20: true });
    const { weeks } = buildProgram(p, [], '2025-03-10', 12, 'week1', 'x');
    const speed = weeks.filter((w) => wk(w).some((i) => i.variant === 'speed')).map((w) => w.n);
    expect(speed).toEqual([8, 9, 10]); // Build is weeks 6-8, so week 3 of Build is week 8.
  });
});

describe('rebuildFuture (20.12)', () => {
  it('leaves past weeks alone and applies new answers to future weeks', () => {
    const p = full(4, { level: lv('some', 'some', 'some'), minutes: 60 });
    const { program, weeks } = buildProgram(p, [], '2025-03-10', 12, 'week1', 'x');
    const today = weeks[2].weekStart;
    const q = { ...p, level: lv('some', 'experienced', 'some'), canRun20: true };
    const next = rebuildFuture(program, weeks, q, [], today);
    expect(next.slice(0, 3)).toEqual(weeks.slice(0, 3));
    expect(next.map((w) => w.phase)).toEqual(weeks.map((w) => w.phase));
    const build = next.filter((w) => w.phase === 'build');
    expect(build.every((w) => wk(w).some((i) => i.variant === 'speed'))).toBe(true);
    expect(next.every((w) => violations(w).length === 0)).toBe(true);
    expect(rebuildFuture(program, weeks, q, [], today)).toEqual(next);
  });
});

describe('wording', () => {
  it('uses the question words', () => {
    expect(LEVEL_WORDS).toEqual({ new: 'starting out', some: 'getting back into it', experienced: 'training regularly' });
    expect(sportWords({ basketball: true, inSeason: true })).toBe('yes, in season');
    expect(sportWords({ basketball: true, inSeason: false })).toBe('yes, off season');
    expect(sportWords({ basketball: true, inSeason: false, learn: true })).toBe('want to learn');
    expect(sportWords({ basketball: false, inSeason: false })).toBe('no');
  });
  it('answersSummary uses the same words', () => {
    const l = answersSummary({ level: { running: 'new' }, sport: { basketball: true, learn: true } });
    expect(l).toContain('Running: starting out');
    expect(l).toContain('Basketball: want to learn');
  });
});
