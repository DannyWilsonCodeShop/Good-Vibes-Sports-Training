import { describe, expect, it } from 'vitest';
import { allowedTypes, canMove, intensityOf, planWeek, violations } from './rules';
import { defaultProfile, type CoachProfile, type PlannedWorkout, type Weekday } from './types';

const WEEK = '2025-01-06';

function full(perWeek: number, over: Partial<CoachProfile> = {}): CoachProfile {
  return {
    ...defaultProfile(perWeek),
    equipment: { gym: true, dumbbells: true, court: true, route: true, mat: true },
    ...over,
  };
}
const types = (w: ReturnType<typeof planWeek>) => w.items.filter((i) => i.kind === 'workout').map((i) => i.type);
const workouts = (w: ReturnType<typeof planWeek>) => w.items.filter((i) => i.kind === 'workout');

describe('allowedTypes', () => {
  it('default profile: no strength (no equipment), no run, no hoops', () => {
    expect(allowedTypes(defaultProfile(3)).sort()).toEqual(['calisthenics', 'jump', 'yoga']);
  });
  it('full equipment allows everything', () => {
    const f = full(3, { sport: { basketball: true, inSeason: false, learn: false } });
    expect(allowedTypes(f).sort()).toEqual(['calisthenics', 'hoops', 'jump', 'run', 'strength', 'yoga']);
  });
  it('dumbbells alone allow strength; gym alone allows strength', () => {
    const p = defaultProfile(3);
    expect(allowedTypes({ ...p, equipment: { ...p.equipment, dumbbells: true } })).toContain('strength');
    expect(allowedTypes({ ...p, equipment: { ...p.equipment, gym: true } })).toContain('strength');
  });
  it('each equipment item gates its type', () => {
    const f = full(3, { sport: { basketball: true, inSeason: false, learn: false } });
    expect(allowedTypes({ ...f, equipment: { ...f.equipment, court: false } })).not.toContain('hoops');
    expect(allowedTypes({ ...f, equipment: { ...f.equipment, route: false } })).not.toContain('run');
    expect(allowedTypes({ ...f, equipment: { ...f.equipment, mat: false } })).not.toContain('yoga');
    expect(allowedTypes({ ...f, equipment: { ...f.equipment, gym: false, dumbbells: false } })).not.toContain('strength');
  });
  it('avoid list and skips remove types', () => {
    const f = full(3);
    expect(allowedTypes({ ...f, avoid: ['hoops', 'run'] })).not.toContain('run');
    expect(allowedTypes({ ...f, skip: ['jumping'] })).not.toContain('jump');
    expect(allowedTypes({ ...f, skip: ['floor'] })).not.toContain('yoga');
    expect(allowedTypes({ ...f, skip: ['running'] })).not.toContain('run');
    expect(allowedTypes({ ...f, skip: ['lifting'] })).not.toContain('strength');
  });
  it('calisthenics stays when strength is unavailable, unless avoided', () => {
    const p = defaultProfile(3);
    expect(allowedTypes(p)).toContain('calisthenics');
    expect(allowedTypes({ ...p, avoid: ['calisthenics'] })).not.toContain('calisthenics');
  });
});

describe('intensityOf', () => {
  it('maps types and variants', () => {
    expect(intensityOf('strength')).toBe('hard');
    expect(intensityOf('jump')).toBe('hard');
    expect(intensityOf('hoops', 'drills')).toBe('hard');
    expect(intensityOf('run')).toBe('moderate');
    expect(intensityOf('run', 'speed')).toBe('hard');
    expect(intensityOf('calisthenics')).toBe('moderate');
    expect(intensityOf('yoga', 'short')).toBe('easy');
    expect(intensityOf('yoga', 'full')).toBe('moderate');
  });
});

describe('planWeek counts and rules', () => {
  for (const perWeek of [1, 2, 3, 4, 5, 6, 7]) {
    it(`perWeek ${perWeek}: default profile`, () => {
      const w = planWeek(defaultProfile(perWeek), [], WEEK);
      expect(workouts(w)).toHaveLength(perWeek);
      expect(new Set(w.items.map((i) => i.day)).size).toBe(perWeek);
      expect(violations(w)).toEqual([]);
      expect(w.notes).toEqual([]);
      for (const t of types(w)) expect(allowedTypes(defaultProfile(perWeek))).toContain(t);
    });
    it(`perWeek ${perWeek}: full equipment`, () => {
      const p = full(perWeek);
      const w = planWeek(p, [], WEEK);
      expect(workouts(w)).toHaveLength(perWeek);
      expect(new Set(w.items.map((i) => i.day)).size).toBe(perWeek);
      expect(violations(w)).toEqual([]);
      if (perWeek >= 5) expect(workouts(w).some((i) => i.intensity === 'easy')).toBe(true);
      if (perWeek >= 4) {
        const t = types(w);
        expect(t.filter((x) => x === 'strength' || x === 'calisthenics').length).toBeGreaterThanOrEqual(2);
        expect(t.filter((x) => x === 'run' || x === 'calisthenics' || x === 'hoops' || x === 'yoga').length).toBeGreaterThanOrEqual(2);
      }
      if (perWeek >= 3) expect(types(w)).toEqual(expect.arrayContaining(['strength', 'run']));
    });
  }

  it('baseline mixes with full equipment', () => {
    expect(types(planWeek(full(2), [], WEEK)).sort()).toEqual(['run', 'strength']);
    expect(types(planWeek(full(3), [], WEEK)).sort()).toEqual(['run', 'strength', 'yoga']);
    const t6 = types(planWeek(full(6), [], WEEK));
    expect(t6.filter((t) => t === 'strength')).toHaveLength(2);
  });

  it('uses calisthenics instead of strength with no gym and no dumbbells', () => {
    const w = planWeek(defaultProfile(4), [], WEEK);
    expect(types(w)).not.toContain('strength');
    expect(types(w)).toContain('calisthenics');
  });

  it('never schedules excluded types', () => {
    const p = full(6, { avoid: ['jump'], skip: ['running', 'floor'] });
    const t = types(planWeek(p, [], WEEK));
    expect(t).not.toContain('jump');
    expect(t).not.toContain('run');
    expect(t).not.toContain('yoga');
    expect(t).toHaveLength(6);
  });

  it('uses a short calisthenics session as the easy item when yoga is not allowed', () => {
    const p = full(5, { skip: ['floor'] });
    const w = planWeek(p, [], WEEK);
    const easy = workouts(w).filter((i) => i.intensity === 'easy');
    expect(easy.length).toBeGreaterThanOrEqual(1);
    expect(easy.every((i) => i.type === 'calisthenics' && i.variant === 'short')).toBe(true);
  });

  it('ids are stable', () => {
    const w = planWeek(full(3), [], WEEK);
    for (const i of w.items) expect(i.id).toBe(`${WEEK}-${i.day}-${i.type}`);
  });

  it('is deterministic', () => {
    const p = full(5, { goals: ['sport', 'run'], backToBack: false });
    expect(planWeek(p, [], WEEK, { phase: 'peak' })).toEqual(planWeek(p, [], WEEK, { phase: 'peak' }));
  });
});

describe('goal and phase weighting', () => {
  it('strength goal puts a second strength in at 4 workouts and run goal a second run', () => {
    const base = types(planWeek(full(4), [], WEEK)).filter((t) => t === 'run').length;
    expect(base).toBe(1);
    const run = types(planWeek(full(4, { goals: ['run'] }), [], WEEK, { phase: 'build' }));
    expect(run.filter((t) => t === 'run').length).toBe(2);
    const st = types(planWeek(full(3, { goals: ['muscle'] }), [], WEEK));
    expect(st).toContain('strength');
  });
  it('sport goal adds jump and hoops', () => {
    const t = types(planWeek(full(5, { goals: ['sport'] }), [], WEEK));
    expect(t).toContain('jump');
    expect(t).toContain('hoops');
  });
  it('mobility goal adds yoga and calisthenics', () => {
    const t = types(planWeek(full(3, { goals: ['mobility'] }), [], WEEK));
    expect(t).toContain('yoga');
    expect(t).toContain('calisthenics');
  });
  it('habit goal shortens sessions', () => {
    const w = planWeek(full(3, { goals: ['habit'], minutes: 60 }), [], WEEK);
    expect(workouts(w).every((i) => i.minutes <= 30)).toBe(true);
  });
  it('foundation has fewer hard types than build', () => {
    const p = full(6, { goals: ['sport'] });
    const hard = (ph: 'foundation' | 'build') =>
      workouts(planWeek(p, [], WEEK, { phase: ph })).filter((i) => i.intensity === 'hard').length;
    expect(hard('foundation')).toBeLessThanOrEqual(3);
    expect(hard('foundation')).toBeLessThanOrEqual(hard('build'));
  });
  it('build adds one speed run when the user can run 20 minutes', () => {
    const p = full(5, { canRun20: true, level: { lifting: 'some', running: 'experienced', yoga: 'some' } });
    const speed = (ph: 'foundation' | 'build') =>
      workouts(planWeek(p, [], WEEK, { phase: ph })).filter((i) => i.variant === 'speed');
    expect(speed('build')).toHaveLength(1);
    expect(speed('build')[0].intensity).toBe('hard');
    expect(speed('foundation')).toHaveLength(0);
    expect(workouts(planWeek({ ...p, canRun20: false }, [], WEEK, { phase: 'build' })).some((i) => i.variant === 'speed')).toBe(false);
  });
  it('variants and minutes follow the profile', () => {
    const w = planWeek(full(7, { minutes: 90 }), [], WEEK);
    const yoga = workouts(w).filter((i) => i.type === 'yoga');
    expect(yoga.filter((i) => i.variant === 'full').length).toBeLessThanOrEqual(1);
    for (const i of workouts(w)) {
      if (i.type === 'run') expect([30, 45, 60]).toContain(i.minutes);
      if (i.type === 'calisthenics') expect(i.minutes).toBeLessThanOrEqual(45);
      if (i.type === 'strength') expect(i.minutes).toBe(90);
    }
    const hoops = workouts(w).filter((i) => i.type === 'hoops');
    if (hoops.length) expect(hoops[0].variant).toBe('drills');
    expect(violations(w)).toEqual([]);
  });
});

describe('taper, limited days and tests', () => {
  it('taper halves the weekly goal, rounded up', () => {
    expect(workouts(planWeek(full(5), [], WEEK, { taper: true }))).toHaveLength(3);
    expect(workouts(planWeek(full(4), [], WEEK, { taper: true }))).toHaveLength(2);
    expect(planWeek(full(4), [], WEEK, { taper: true }).phase).toBe('taper');
  });
  it('fewer available days than perWeek adds a note', () => {
    const w = planWeek(full(5, { days: [0, 2, 4] }), [], WEEK);
    expect(workouts(w)).toHaveLength(3);
    expect(w.items.every((i) => [0, 2, 4].includes(i.day))).toBe(true);
    expect(w.notes.join(' ')).toMatch(/3 of 5/);
    expect(violations(w)).toEqual([]);
  });
  it('firstDay and lastDay limit the week', () => {
    const w = planWeek(full(5), [], WEEK, { firstDay: 2, lastDay: 4 });
    expect(workouts(w)).toHaveLength(3);
    expect(w.items.every((i) => i.day >= 2 && i.day <= 4)).toBe(true);
    expect(w.notes.length).toBeGreaterThan(0);
  });
  it('places no hard item on a fixed test day or the day before', () => {
    for (const testDay of [0, 1, 3, 6] as Weekday[]) {
      const test: PlannedWorkout = { id: 't', day: testDay, kind: 'test', intensity: 'hard', minutes: 20, variant: 'pre' };
      const w = planWeek(full(5, { goals: ['sport'] }), [], WEEK, { fixed: [test] });
      expect(w.items.filter((i) => i.kind === 'test')).toHaveLength(1);
      expect(workouts(w)).toHaveLength(5);
      for (const i of workouts(w)) {
        if (i.intensity === 'hard') {
          expect(i.day).not.toBe(testDay);
          expect(i.day).not.toBe(testDay - 1);
        }
      }
      expect(new Set(w.items.map((i) => i.day)).size).toBe(6);
      expect(violations(w)).toEqual([]);
    }
  });
  it('backToBack false avoids consecutive days when possible', () => {
    const w = planWeek(full(3, { backToBack: false }), [], WEEK);
    const d = workouts(w).map((i) => i.day);
    for (let i = 1; i < d.length; i++) expect(d[i] - d[i - 1]).toBeGreaterThan(1);
  });
  it('backToBack false relaxes when impossible', () => {
    const w = planWeek(full(5, { backToBack: false }), [], WEEK);
    expect(workouts(w)).toHaveLength(5);
    expect(violations(w)).toEqual([]);
  });
});

describe('violations and canMove', () => {
  const mk = (items: Array<[Weekday, 'strength' | 'jump' | 'hoops' | 'yoga' | 'run']>) => ({
    programId: 'p',
    n: 1,
    weekStart: WEEK,
    phase: 'build' as const,
    focus: '',
    notes: [],
    items: items.map(([day, type]): PlannedWorkout => ({
      id: `${WEEK}-${day}-${type}`,
      day,
      kind: 'workout',
      type,
      intensity: intensityOf(type, type === 'yoga' ? 'short' : undefined),
      minutes: 30,
    })),
  });
  it('reports each broken rule', () => {
    expect(violations(mk([[0, 'strength'], [1, 'strength']]))[0]).toMatch(/Strength/);
    expect(violations(mk([[0, 'jump'], [1, 'hoops']]))[0]).toMatch(/Basketball/);
    expect(violations(mk([[0, 'hoops'], [1, 'strength'], [2, 'jump']])).join('|')).toMatch(/two hard/);
    expect(violations(mk([[0, 'run'], [3, 'strength']]))).toEqual([]);
  });
  it('rejects a move onto an occupied day and accepts a safe move', () => {
    const p = full(3);
    const w = mk([[0, 'strength'], [2, 'run'], [4, 'yoga']]);
    expect(canMove(w, `${WEEK}-0-strength`, 6, p)).toEqual({ ok: true });
    const r = canMove(w, `${WEEK}-2-run`, 4, p);
    expect(r.ok).toBe(false);
  });
  it('rejects moves that break a rule and names it', () => {
    const p = full(3);
    const w = mk([[0, 'strength'], [3, 'run'], [5, 'yoga']]);
    expect(canMove(w, `${WEEK}-3-run`, 1, p)).toEqual({ ok: true });
    expect(canMove(w, `${WEEK}-0-strength`, 4, p)).toEqual({ ok: true });
    const w2 = mk([[0, 'strength'], [2, 'strength'], [5, 'yoga']]);
    expect(canMove(w2, `${WEEK}-2-strength`, 1, p)).toEqual({ ok: false, rule: 'No Strength on consecutive days' });
  });
  it('rejects unavailable days and tests', () => {
    const p = full(3, { days: [0, 1, 2] });
    const w = mk([[0, 'strength'], [2, 'run']]);
    expect(canMove(w, `${WEEK}-0-strength`, 5, p)).toEqual({ ok: false, rule: 'Not an available day' });
    const withTest = { ...w, items: [...w.items, { id: 't', day: 1 as Weekday, kind: 'test' as const, intensity: 'hard' as const, minutes: 20 }] };
    expect(canMove(withTest, 't', 0, p).ok).toBe(false);
    expect(canMove(withTest, `${WEEK}-0-strength`, 1, p).ok).toBe(false);
  });
});
