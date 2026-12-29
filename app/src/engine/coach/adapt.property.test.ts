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
    sport: fc.record({ basketball: fc.boolean(), inSeason: fc.boolean() }),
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
    })
    .map(({ profile, start, testChoice, todayOff, picks, extras }) => {
      const { program, weeks } = buildProgram(profile, [], start, 12, testChoice, 'p');
      const today = addDays(program.firstWeekStart, todayOff);
      const cur = weekFor(weeks, today);
      const sessions: Session[] = [];
      let n = 0;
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
          expect(r.weeks).toEqual(weeks);
          expect(r.changes).toEqual([]);
          return;
        }
        const cur = weekFor(weeks, today) as ProgramWeek;
        const todayIdx = dayIndex(cur.weekStart, today);
        // Other weeks unchanged.
        expect(r.weeks.length).toBe(weeks.length);
        weeks.forEach((w, i) => {
          if (w !== cur) expect(r.weeks[i]).toEqual(w);
        });
        const after = applied(r.weeks[weeks.indexOf(cur)], sessions);
        const was = applied(cur, sessions);

        // Nothing undone before today (workouts and tests).
        for (const i of after.items) if (i.kind !== 'checkin' && !i.done) expect(i.day).toBeGreaterThanOrEqual(todayIdx);
        // Tests never dropped.
        expect(tests(after).map((t) => t.id).sort()).toEqual(tests(was).map((t) => t.id).sort());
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
        // No new broken rules.
        const old = new Set(violations(was));
        for (const v of violations(after)) expect(old.has(v)).toBe(true);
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
