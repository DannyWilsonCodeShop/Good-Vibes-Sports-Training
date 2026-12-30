import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { Session, TrainingType } from '../types';
import { adjustProgram, dateOf, dayIndex, markDone, todayItem, weekFor } from './adapt';
import { addDays, buildProgram } from './program';
import { violations } from './rules';
import { defaultProfile, type CoachProfile, type PlannedWorkout, type Program, type ProgramWeek, type Weekday } from './types';

const TYPES: TrainingType[] = ['strength', 'jump', 'calisthenics', 'yoga', 'hoops', 'run'];
const LEVELS = ['new', 'some', 'experienced'] as const;
const GOALS = ['strength', 'muscle', 'run', 'sport', 'general', 'mobility', 'habit'] as const;
const RUNS = { numRuns: 100 };

const arbProfile: fc.Arbitrary<CoachProfile> = fc
  .record({
    perWeek: fc.integer({ min: 1, max: 7 }),
    goals: fc.subarray([...GOALS], { minLength: 0, maxLength: 2 }),
    level: fc.record({ lifting: fc.constantFrom(...LEVELS), running: fc.constantFrom(...LEVELS), yoga: fc.constantFrom(...LEVELS) }),
    days: fc.subarray([0, 1, 2, 3, 4, 5, 6] as Weekday[], { minLength: 1 }),
    backToBack: fc.boolean(),
    minutes: fc.constantFrom(30 as const, 45 as const, 60 as const, 90 as const),
    equipment: fc.record({ gym: fc.boolean(), dumbbells: fc.boolean(), court: fc.boolean(), route: fc.boolean(), mat: fc.boolean() }),
    sport: fc.record({ basketball: fc.boolean(), inSeason: fc.boolean(), learn: fc.boolean() }),
    avoid: fc.subarray(TYPES),
    skip: fc.subarray(['jumping', 'floor', 'running', 'lifting'] as const),
    canRun20: fc.boolean(),
    yogaDay: fc.boolean(),
    adjust: fc.boolean(),
  })
  .map((r) => ({ ...defaultProfile(r.perWeek), ...r, skip: [...r.skip] }) as CoachProfile);

const arbStart = fc.integer({ min: 0, max: 400 }).map((d) => addDays('2025-01-01', d));

function sess(id: string, type: TrainingType, date: string, mode?: 'openplay' | 'yoga'): Session {
  return { id, type, title: id, startedAt: `${date}T10:00:00`, finishedAt: `${date}T11:00:00`, items: [], ...(mode ? { mode } : {}) } as Session;
}

interface Scenario {
  profile: CoachProfile;
  program: Program;
  weeks: ProgramWeek[];
  today: string;
  sessions: Session[];
}

/**
 * `outside`: today may fall a little before or after the program. Sessions are partly built from planned items of the
 * week that holds today (right type, right or later day) and partly random extras.
 */
function arbScenario(outside: boolean): fc.Arbitrary<Scenario> {
  return fc
    .record({
      profile: arbProfile,
      start: arbStart,
      testChoice: fc.constantFrom('before' as const, 'week1' as const),
      todayOff: fc.integer({ min: outside ? -10 : 0, max: outside ? 12 * 7 + 10 : 12 * 7 - 1 }),
      picks: fc.array(fc.record({ pick: fc.nat(), lag: fc.integer({ min: 0, max: 2 }), skip: fc.boolean() }), { maxLength: 8 }),
      extras: fc.array(fc.record({ type: fc.constantFrom(...TYPES), off: fc.integer({ min: -1, max: 7 }) }), { maxLength: 3 }),
      // Push today to the last day of its week and finish what is planned for today, so a missed test has nowhere to go.
      endOfWeek: fc.boolean(),
      blockToday: fc.boolean(),
    })
    .map(({ profile, start, testChoice, todayOff: off, picks, extras, endOfWeek, blockToday }) => {
      const { program, weeks } = buildProgram(profile, [], start, 12, testChoice, 'p');
      const todayOff = endOfWeek && !outside ? Math.floor(off / 7) * 7 + 6 : off;
      const today = addDays(program.firstWeekStart, todayOff);
      const cur = weekFor(weeks, today);
      const sessions: Session[] = [];
      let n = 0;
      if (cur && blockToday) {
        const day = dayIndex(cur.weekStart, today);
        for (const it of cur.items) if (it.kind === 'workout' && it.day === day) sessions.push(sess(`s${n++}`, it.type as TrainingType, today));
      }
      if (cur) {
        const planned = cur.items.filter((i) => i.kind === 'workout');
        if (planned.length) {
          for (const p of picks) {
            if (p.skip) continue;
            const it = planned[p.pick % planned.length];
            sessions.push(sess(`s${n++}`, it.type as TrainingType, dateOf(cur.weekStart, Math.min(6, it.day + p.lag))));
          }
        }
        for (const e of extras) sessions.push(sess(`s${n++}`, e.type, addDays(cur.weekStart, e.off)));
      }
      return { profile, program, weeks, today, sessions };
    });
}

function applied(week: ProgramWeek, sessions: Session[]): ProgramWeek {
  return sessions
    .filter((s) => s.finishedAt)
    .slice()
    .sort((a, b) => (a.finishedAt as string).localeCompare(b.finishedAt as string) || a.id.localeCompare(b.id))
    .reduce((w, s) => markDone(w, s), week);
}

const undoneWorkouts = (w: ProgramWeek) => w.items.filter((i) => i.kind === 'workout' && !i.done);
const tests = (w: ProgramWeek) => w.items.filter((i) => i.kind === 'test');

describe('adapting properties', () => {
  // Feature: ai-training-guide, Property 6: Adjusting is safe
  it('Property 6: Adjusting is safe. Validates: Requirements 5.1, 5.3, 5.5, 6.1, 6.2, 6.3', () => {
    fc.assert(
      fc.property(arbScenario(false), ({ profile, program, weeks, today, sessions }) => {
        const before = JSON.parse(JSON.stringify(weeks)) as ProgramWeek[];
        const r = adjustProgram(program, weeks, profile, sessions, today);
        // Inputs are not mutated.
        expect(weeks).toEqual(before);
        if (!profile.adjust) {
          // Only tests may differ; workouts and check-ins stay as they were.
          const nonTests = (w: ProgramWeek) => w.items.filter((i) => i.kind !== 'test').map((i) => i.id).sort();
          const workoutsOf = (w: ProgramWeek) => w.items.filter((i) => i.kind === 'workout');
          expect(r.weeks.length).toBe(weeks.length);
          weeks.forEach((w, i) => {
            const o = r.weeks[i];
            if (o === w) return;
            const sameDay = (it: PlannedWorkout) => w.items.find((x) => x.id === it.id);
            expect(nonTests(o).filter((id) => !nonTests(w).includes(id))).toEqual([]);
            // A workout may only be displaced or dropped to make room for a test; never changed otherwise.
            for (const it of workoutsOf(o)) expect({ ...it, day: 0, moved: false }).toEqual({ ...(sameDay(it) as PlannedWorkout), day: 0, moved: false });
          });
          if (!r.changes.length) expect(r.weeks).toEqual(weeks);
          return;
        }
        const cur = weekFor(weeks, today) as ProgramWeek;
        const curIdx = weeks.indexOf(cur);
        const todayIdx = dayIndex(cur.weekStart, today);
        // Only the current week and the next week may change.
        expect(r.weeks.length).toBe(weeks.length);
        weeks.forEach((w, i) => {
          if (i !== curIdx && i !== curIdx + 1) expect(r.weeks[i]).toEqual(w);
        });
        const after = applied(r.weeks[curIdx], sessions);
        const was = applied(cur, sessions);
        const next = weeks[curIdx + 1] as ProgramWeek | undefined;
        const nextAfter = r.weeks[curIdx + 1] as ProgramWeek | undefined;

        // Nothing undone before today in the current week (workouts and tests).
        for (const i of after.items) if (i.kind !== 'checkin' && !i.done) expect(i.day).toBeGreaterThanOrEqual(todayIdx);
        // Tests never dropped, counted across the current and the next week.
        const allTests = (a?: ProgramWeek, b?: ProgramWeek) =>
          [...(a ? tests(a) : []), ...(b ? tests(b) : [])].map((t) => t.id).sort();
        expect(allTests(after, nextAfter)).toEqual(allTests(was, next));
        // The next week changes only by gaining the carried tests and moving or dropping at most one workout per test.
        let carried: PlannedWorkout[] = [];
        if (next && nextAfter) {
          const had = new Set(next.items.map((i) => i.id));
          carried = nextAfter.items.filter((i) => !had.has(i.id));
          expect(carried.every((c) => c.kind === 'test' && c.moved === true)).toBe(true);
          for (const c of carried) {
            const origin = was.items.find((o) => o.id === c.id) as PlannedWorkout;
            expect(origin).toBeDefined();
            expect({ id: c.id, kind: c.kind, variant: c.variant }).toEqual({ id: origin.id, kind: origin.kind, variant: origin.variant });
          }
          expect({ ...nextAfter, items: [] }).toEqual({ ...next, items: [] });
          const rest = nextAfter.items.filter((i) => had.has(i.id));
          const dropped = next.items.filter((o) => !rest.some((i) => i.id === o.id));
          const changed = rest.filter((i) => JSON.stringify(i) !== JSON.stringify(next.items.find((o) => o.id === i.id)));
          expect(dropped.length + changed.length).toBeLessThanOrEqual(carried.length);
          for (const c of changed) {
            expect(c.kind).toBe('workout');
            expect(c.moved).toBe(true);
            expect(profile.days).toContain(c.day);
          }
          const oldNext = new Set(violations(next));
          for (const v of violations(nextAfter)) expect(oldNext.has(v)).toBe(true);
        } else if (nextAfter) {
          expect(nextAfter).toEqual(next);
        }
        // Check-ins stay.
        expect(after.items.filter((i) => i.kind === 'checkin').map((i) => i.id).sort()).toEqual(
          was.items.filter((i) => i.kind === 'checkin').map((i) => i.id).sort(),
        );
        // Moved items.
        for (const i of after.items) {
          if (!i.moved) continue;
          const old = was.items.find((o) => o.id === i.id);
          if (old && old.day === i.day) continue;
          expect(i.day).toBeGreaterThanOrEqual(todayIdx);
          const others = after.items.filter((o) => o.id !== i.id && o.kind !== 'checkin' && o.day === i.day);
          if (i.kind === 'workout') {
            expect(profile.days).toContain(i.day);
            expect(others).toEqual([]);
          } else if (i.kind === 'test') {
            expect(others.some((o) => o.kind === 'test')).toBe(false);
          }
        }
        // No new broken rules. The one exception: a test that could not be carried (last week) goes on today and may
        // share the day with a workout finished today (or sit next to a hard one finished yesterday).
        const old = new Set(violations(was));
        const dueToday = after.items.find((i) => i.kind === 'test' && i.moved && i.day === todayIdx && !was.items.some((o) => o.id === i.id && o.day === i.day));
        const finishedToday = after.items.filter((i) => i.kind !== 'checkin' && i.done && i.day === todayIdx);
        const hardFinished = after.items.some((i) => i.kind === 'workout' && i.done && i.intensity === 'hard' && (i.day === todayIdx || i.day === todayIdx - 1));
        const tolerated = new Set<string>();
        if (dueToday && carried.length === 0) {
          if (finishedToday.length > 0) tolerated.add('One workout per day');
          if (hardFinished) tolerated.add('No hard workout on a test day or the day before');
        }
        for (const v of violations(after)) expect(old.has(v) || tolerated.has(v)).toBe(true);
        // Weekly goal is not exceeded by re-planning.
        const finished = sessions.filter((s) => {
          const i = dayIndex(cur.weekStart, (s.finishedAt as string).slice(0, 10));
          return s.finishedAt && i >= 0 && i <= 6;
        }).length;
        const count = (w: ProgramWeek) => finished + undoneWorkouts(w).length;
        const countWas = finished + undoneWorkouts(was).filter((i) => i.day >= todayIdx).length;
        expect(count(after)).toBeLessThanOrEqual(Math.max(profile.perWeek, countWas));
      }),
      RUNS,
    );
  });

  // Feature: ai-training-guide, Property 7: Today resolution
  it('Property 7: Today resolution. Validates: Requirements 5.1, 5.3', () => {
    const arbCase = fc.record({
      s: arbScenario(true),
      status: fc.constantFrom('active' as const, 'active' as const, 'paused' as const, 'complete' as const),
    });
    fc.assert(
      fc.property(arbCase, ({ s, status }) => {
        const program = { ...s.program, status };
        const r = todayItem(program, s.weeks, s.sessions, s.today);
        const raw = weekFor(s.weeks, s.today);
        if (status !== 'active' || !raw) {
          expect(r).toBeNull();
          return;
        }
        const week = applied(raw, s.sessions);
        const day = dayIndex(week.weekStart, s.today);
        const due = week.items.filter((i) => i.day === day && !i.done);
        if (due.length === 0) {
          expect(r).toBeNull();
          return;
        }
        expect(r).not.toBeNull();
        const it = (r as { item: PlannedWorkout }).item;
        expect(it.done).toBeUndefined();
        expect(dateOf((r as { week: ProgramWeek }).week.weekStart, it.day)).toBe(s.today);
        const rank = { test: 0, checkin: 1, workout: 2 };
        for (const o of due) expect(rank[it.kind]).toBeLessThanOrEqual(rank[o.kind]);
      }),
      RUNS,
    );
  });
});
