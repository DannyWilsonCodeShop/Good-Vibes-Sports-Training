import { describe, expect, it } from 'vitest';
import { buildProgram, focusLine, pauseProgram, phaseFor, programSummary, rebuildFuture, resumeProgram, addDays } from './program';
import { violations } from './rules';
import { defaultProfile, type CoachProfile, type Phase, type ProgramWeek, type Weekday } from './types';

function full(perWeek: number, over: Partial<CoachProfile> = {}): CoachProfile {
  return {
    ...defaultProfile(perWeek),
    equipment: { gym: true, dumbbells: true, court: true, route: true, mat: true },
    ...over,
  };
}
const dow = (s: string) => (new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).getDay() + 6) % 7;
const workouts = (w: ProgramWeek) => w.items.filter((i) => i.kind === 'workout');
const tests = (w: ProgramWeek) => w.items.filter((i) => i.kind === 'test');
const numbered = (ws: ProgramWeek[]) => ws.filter((w) => w.n >= 1);

describe('phaseFor / focusLine', () => {
  it('12-week split', () => {
    const p = Array.from({ length: 12 }, (_, i) => phaseFor(i + 1, 12));
    expect(p).toEqual([...Array(4).fill('foundation'), ...Array(4).fill('build'), 'peak', 'peak', 'taper', 'test']);
  });
  it('26-week split', () => {
    const p = Array.from({ length: 26 }, (_, i) => phaseFor(i + 1, 26));
    expect(p.filter((x) => x === 'foundation')).toHaveLength(8);
    expect(p.filter((x) => x === 'build')).toHaveLength(9);
    expect(p.filter((x) => x === 'peak')).toHaveLength(7);
    expect(p[24]).toBe('taper');
    expect(p[25]).toBe('test');
  });
  it('focus lines are fixed per phase, with an optional goal clause for peak', () => {
    const phases: Phase[] = ['foundation', 'build', 'peak', 'taper', 'test'];
    for (const ph of phases) expect(focusLine(ph, ['general'])).toBeTruthy();
    expect(focusLine('foundation', ['run'])).toBe('Learn the movements and build a routine.');
    expect(focusLine('peak', ['general'])).toBe('Lean into your goals.');
    expect(focusLine('peak', ['run'])).toBe('Lean into your goals. Running comes first.');
  });
});

describe('buildProgram shape', () => {
  for (const len of [12, 26] as const) {
    it(`${len} weeks: consecutive Mondays, phases in order, no violations`, () => {
      const prof = full(5);
      const { program, weeks } = buildProgram(prof, [], '2025-03-12', len, 'week1', 'p1');
      expect(program).toMatchObject({ weeks: len, status: 'active', testChoice: 'week1', createdAt: '2025-03-12T00:00:00' });
      expect(weeks).toHaveLength(len);
      expect(weeks.map((w) => w.n)).toEqual(Array.from({ length: len }, (_, i) => i + 1));
      expect(program.firstWeekStart).toBe('2025-03-17');
      weeks.forEach((w, i) => {
        expect(dow(w.weekStart)).toBe(0);
        expect(w.weekStart).toBe(addDays('2025-03-17', 7 * i));
        expect(w.phase).toBe(phaseFor(w.n, len));
        expect(w.focus).toBe(focusLine(w.phase, prof.goals));
        expect(violations(w)).toEqual([]);
      });
      const order = weeks.map((w) => w.phase).filter((p, i, a) => a.indexOf(p) === i);
      expect(order).toEqual(['foundation', 'build', 'peak', 'taper', 'test']);
    });
  }

  it('taper week: ceil(perWeek/2) workouts and no hard type on its last two days', () => {
    for (const per of [3, 4, 5, 7]) {
      for (const len of [12, 26] as const) {
        const { weeks } = buildProgram(full(per, { goals: ['strength', 'sport'] }), [], '2025-03-10', len, 'week1', 'p');
        const t = weeks.find((w) => w.phase === 'taper')!;
        expect(workouts(t).length).toBeLessThanOrEqual(Math.ceil(per / 2));
        expect(workouts(t).length).toBe(Math.ceil(per / 2));
        expect(t.items.filter((i) => i.kind === 'workout' && i.intensity === 'hard' && i.day >= 5)).toEqual([]);
        expect(violations(t)).toEqual([]);
      }
    }
  });

  it('calisthenics rep note follows the phase', () => {
    const { weeks } = buildProgram(full(5), [], '2025-03-10', 12, 'week1', 'p');
    for (const w of weeks) {
      const note = w.notes.find((n) => n.startsWith('Calisthenics: aim for'));
      const has = workouts(w).some((i) => i.type === 'calisthenics');
      const reps = { foundation: 5, build: 8, peak: 10 }[w.phase as 'foundation' | 'build' | 'peak'];
      if (reps && has) expect(note).toBe(`Calisthenics: aim for ${reps} reps`);
      else expect(note).toBeUndefined();
    }
  });

  it('is deterministic', () => {
    const a = buildProgram(full(4), [], '2025-03-10', 26, 'before', 'x');
    const b = buildProgram(full(4), [], '2025-03-10', 26, 'before', 'x');
    expect(a).toEqual(b);
  });
});

describe('test placement', () => {
  it("'week1' with a mid-week start: pre-test on the first available day of week 1, post-test on the last of the last week", () => {
    const prof = full(4, { days: [1, 3, 4, 6] as Weekday[] });
    const { program, weeks } = buildProgram(prof, [], '2025-03-12', 12, 'week1', 'p');
    expect(program.firstWeekStart).toBe('2025-03-17');
    const pre = tests(weeks[0]);
    expect(pre).toHaveLength(1);
    expect(pre[0]).toMatchObject({ variant: 'pre', day: 1 });
    expect(weeks[0].items.filter((i) => i.kind === 'workout' && i.day < 1)).toEqual([]);
    const post = tests(weeks[11]);
    expect(post).toHaveLength(1);
    expect(post[0]).toMatchObject({ variant: 'post', day: 6 });
    expect(tests(weeks[5])).toEqual([]);
  });

  it("'week1' with a Monday start begins that Monday", () => {
    const { program, weeks } = buildProgram(full(3), [], '2025-03-10', 12, 'week1', 'p');
    expect(program.firstWeekStart).toBe('2025-03-10');
    expect(weeks[0].weekStart).toBe('2025-03-10');
    expect(tests(weeks[0])[0]).toMatchObject({ variant: 'pre', day: 0 });
  });

  it("'before': week 0 holds the pre-test on the first available day; week 1 is the next Monday", () => {
    const prof = full(4, { days: [1, 3, 5] as Weekday[] });
    const { program, weeks } = buildProgram(prof, [], '2025-03-12', 12, 'before', 'p'); // Wednesday
    expect(weeks).toHaveLength(13);
    expect(weeks[0].n).toBe(0);
    expect(weeks[0].weekStart).toBe('2025-03-10');
    expect(workouts(weeks[0])).toEqual([]);
    expect(tests(weeks[0])[0]).toMatchObject({ variant: 'pre', day: 3 }); // Wednesday is not available: Thursday
    expect(weeks[0].items.some((i) => i.kind === 'checkin')).toBe(true);
    expect(program.firstWeekStart).toBe('2025-03-17');
    expect(weeks[1].n).toBe(1);
    expect(weeks[1].weekStart).toBe('2025-03-17');
    expect(tests(weeks[1])).toEqual([]);
  });

  it("'before' with a Monday start: pre-test that Monday, week 1 the Monday after", () => {
    const { program, weeks } = buildProgram(full(3), [], '2025-03-10', 12, 'before', 'p');
    expect(tests(weeks[0])[0]).toMatchObject({ variant: 'pre', day: 0 });
    expect(weeks[0].weekStart).toBe('2025-03-10');
    expect(program.firstWeekStart).toBe('2025-03-17');
  });

  it('benchmark is only for 26 weeks, in week 13 on the first available day, with no violations', () => {
    const p26 = buildProgram(full(5, { goals: ['sport'] }), [], '2025-03-10', 26, 'week1', 'p');
    const withMid = p26.weeks.filter((w) => tests(w).some((t) => t.variant === 'mid'));
    expect(withMid.map((w) => w.n)).toEqual([13]);
    expect(tests(withMid[0])[0].day).toBe(0);
    expect(p26.weeks.every((w) => violations(w).length === 0)).toBe(true);
    // The Sunday before a Monday test has no hard workout.
    expect(p26.weeks[11].items.filter((i) => i.kind === 'workout' && i.day === 6 && i.intensity === 'hard')).toEqual([]);
    const p12 = buildProgram(full(5), [], '2025-03-10', 12, 'week1', 'p');
    expect(p12.weeks.flatMap((w) => tests(w)).map((t) => t.variant)).toEqual(['pre', 'post']);
  });

  it('every week has one check-in on its first available day', () => {
    const prof = full(4, { days: [1, 2, 4, 5] as Weekday[] });
    const { weeks } = buildProgram(prof, [], '2025-03-12', 26, 'before', 'p');
    for (const w of weeks) {
      const ci = w.items.filter((i) => i.kind === 'checkin');
      expect(ci).toHaveLength(1);
      expect(ci[0]).toMatchObject({ day: w.n === 0 ? 2 : 1, intensity: 'easy', minutes: 5 });
    }
    // Check-ins do not take a workout day.
    for (const w of numbered(weeks)) expect(workouts(w).length).toBe(Math.min(w.phase === 'taper' ? 2 : 4, 4 - tests(w).length));
  });

  it('no violations in any week, for several profiles', () => {
    for (const per of [1, 3, 5, 7]) {
      for (const choice of ['before', 'week1'] as const) {
        const { weeks } = buildProgram(full(per, { goals: ['sport', 'strength'] }), [], '2025-06-04', 26, choice, 'p');
        for (const w of weeks) expect(violations(w)).toEqual([]);
      }
    }
  });
});

describe('pause / resume / rebuildFuture', () => {
  const prof = full(4);
  const base = () => buildProgram(prof, [], '2025-03-10', 12, 'week1', 'p');

  it('pause marks the program paused', () => {
    const { program, weeks } = base();
    expect(pauseProgram(program, weeks, '2025-03-20')).toMatchObject({ status: 'paused', pausedAt: '2025-03-20' });
  });

  it('resume shifts only not-started weeks by the paused whole weeks (rounded up)', () => {
    const { program, weeks } = base();
    const paused = pauseProgram(program, weeks, '2025-03-20'); // Thursday of week 2
    const r = resumeProgram(paused, weeks, prof, [], '2025-04-02'); // 13 days later -> 2 weeks
    expect(r.program.status).toBe('active');
    expect(r.program.pausedAt).toBeUndefined();
    expect(r.weeks.slice(0, 2)).toEqual(weeks.slice(0, 2));
    for (let i = 2; i < 12; i++) {
      expect(r.weeks[i].weekStart).toBe(addDays(weeks[i].weekStart, 14));
      expect(r.weeks[i].n).toBe(weeks[i].n);
      expect(r.weeks[i].phase).toBe(weeks[i].phase);
      expect(violations(r.weeks[i])).toEqual([]);
    }
    const post = r.weeks[11].items.find((i) => i.variant === 'post')!;
    expect(post).toBeTruthy();
    expect(r.program.firstWeekStart).toBe(program.firstWeekStart);
  });

  it('resume the same day shifts nothing; 7 days shifts one week; 9 days shifts two', () => {
    const { program, weeks } = base();
    const paused = pauseProgram(program, weeks, '2025-03-20');
    expect(resumeProgram(paused, weeks, prof, [], '2025-03-20').weeks).toEqual(weeks);
    const r = resumeProgram(paused, weeks, prof, [], '2025-03-27');
    expect(r.weeks[5].weekStart).toBe(addDays(weeks[5].weekStart, 7));
    const r2 = resumeProgram(paused, weeks, prof, [], '2025-03-29'); // 9 days
    expect(r2.weeks[5].weekStart).toBe(addDays(weeks[5].weekStart, 14));
  });

  it('pausing before the program starts shifts the start too', () => {
    const { program, weeks } = base();
    const paused = pauseProgram(program, weeks, '2025-03-05');
    const r = resumeProgram(paused, weeks, prof, [], '2025-03-12');
    expect(r.program.firstWeekStart).toBe('2025-03-17');
    expect(r.weeks[0].weekStart).toBe('2025-03-17');
  });

  it('rebuildFuture keeps current and past weeks and rebuilds later ones for the new profile', () => {
    const { program, weeks } = base();
    const next = full(2);
    const r = rebuildFuture(program, weeks, next, [], '2025-03-20'); // week 2
    expect(r.slice(0, 2)).toEqual(weeks.slice(0, 2));
    for (let i = 2; i < 12; i++) {
      expect(r[i].weekStart).toBe(weeks[i].weekStart);
      expect(violations(r[i])).toEqual([]);
    }
    expect(workouts(r[3]).length).toBe(2);
    expect(tests(r[11]).map((t) => t.variant)).toEqual(['post']);
  });
});

describe('programSummary', () => {
  it('counts planned and finished workouts and finds test and check-in ids', () => {
    const { program, weeks } = buildProgram(full(3), [], '2025-03-10', 12, 'week1', 'p');
    const w0 = weeks[0];
    const first = w0.items.find((i) => i.kind === 'workout')!;
    first.done = 's1';
    const zero = { raw: { pushups: 1, situps: 1, runSeconds: 1 }, scoring: null, points: null };
    const s = programSummary(
      program,
      weeks,
      [],
      [
        { id: 't1', date: '2025-03-10', kind: 'pre', programId: 'p', ...zero },
        { id: 't2', date: '2025-05-30', kind: 'post', programId: 'p', ...zero },
        { id: 't3', date: '2025-03-10', kind: 'pre', programId: 'other', ...zero },
      ],
      [
        { weekStart: '2025-03-10', kind: 'start', photoIds: [], doneAt: 'x' },
        { weekStart: '2025-05-26', kind: 'end', photoIds: [], doneAt: 'x' },
      ],
    );
    expect(s.finished).toBe(1);
    expect(s.perWeek[0]).toMatchObject({ n: 1, finished: 1 });
    expect(s.planned).toBe(weeks.reduce((a, w) => a + workouts(w).length, 0));
    expect(s.preTestId).toBe('t1');
    expect(s.postTestId).toBe('t2');
    expect(s.midTestId).toBeUndefined();
    expect(s.startCheckInId).toBe('CHECKIN#2025-03-10');
    expect(s.endCheckInId).toBe('CHECKIN#2025-05-26');
  });
});
