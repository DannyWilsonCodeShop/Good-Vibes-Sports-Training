import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { addDays, buildProgram } from '../engine/coach/program';
import { todayItem } from '../engine/coach/adapt';
import { displayWeeks } from '../engine/coach/myProgram';
import { defaultProfile, type CoachProfile, type PlanType, type Weekday } from '../engine/coach/types';
import type { Session } from '../engine/types';
import { homeState } from './homeState';

const TYPES: PlanType[] = ['strength', 'jump', 'calisthenics', 'yoga', 'hoops', 'run'];
const LEVELS = ['new', 'some', 'experienced'] as const;
const GOALS = ['strength', 'muscle', 'run', 'sport', 'general', 'mobility', 'habit'] as const;

// Copied from engine/coach/program.property.test.ts (not exported there).
const arbProfile: fc.Arbitrary<CoachProfile> = fc
  .record({
    perWeek: fc.integer({ min: 1, max: 7 }),
    goals: fc.subarray([...GOALS], { minLength: 0, maxLength: 2 }).chain((g) => fc.shuffledSubarray(g, { minLength: g.length })),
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

/** A finished session of a planned type on a day within (and a little around) the Program. */
const arbRawSession = fc.record({ n: fc.nat(1000), type: fc.constantFrom(...TYPES), off: fc.integer({ min: 0, max: 12 * 7 + 7 }), hour: fc.integer({ min: 0, max: 23 }) });
const toSession = (start: string, r: { n: number; type: PlanType; off: number; hour: number }): Session => {
  const date = addDays(start, r.off - 7);
  const hh = String(r.hour).padStart(2, '0');
  return { id: `s${r.n}`, type: r.type, title: r.type, startedAt: `${date}T${hh}:00:00`, finishedAt: `${date}T${hh}:30:00`, durationSec: 1800, items: [] } as Session;
};

describe('Home state properties', () => {
  // Feature: starting-line-redesign, Property 2
  // **Validates: Requirements 3.2, 3.4, 3.5**
  it('Property 2: Home shows the right card', () => {
    fc.assert(
      fc.property(
        arbProfile,
        arbStart,
        fc.constantFrom(12 as const, 26 as const),
        fc.constantFrom('before' as const, 'week1' as const),
        fc.integer({ min: -10, max: 12 * 7 + 30 }),
        fc.array(arbRawSession, { maxLength: 40 }),
        (profile, startDate, len, choice, todayOff, raw) => {
          const { program, weeks } = buildProgram(profile, [], startDate, len, choice, 'p');
          const today = addDays(startDate, todayOff);
          const sessions = raw.map((r) => toSession(startDate, r));

          // Active: exactly one of planned / done / rest.
          const st = homeState(program, weeks, sessions, [], [], today);
          expect(['planned', 'done', 'rest']).toContain(st.kind);
          expect(st.paused).toBeUndefined();

          const shown = displayWeeks(weeks, sessions, [], []);
          const cur = shown.find((w) => today >= w.weekStart && today <= addDays(w.weekStart, 6));
          const expected = cur ? cur.items.map((i) => i.id).sort() : [];
          expect(st.items.map((i) => i.id).sort()).toEqual(expected);
          for (let i = 1; i < st.items.length; i++) expect(st.items[i].day).toBeGreaterThanOrEqual(st.items[i - 1].day);

          const t = todayItem(program, shown, sessions, today);
          if (st.kind === 'planned') {
            expect(t).not.toBeNull();
            expect(st.todayItem).toEqual(t!.item);
            expect(st.doneItem).toBeUndefined();
          } else {
            expect(t).toBeNull();
            expect(st.todayItem).toBeUndefined();
            if (st.kind === 'done') expect(st.doneItem?.done).toBeTruthy();
          }

          // Paused is a rest day; complete has no card.
          const paused = homeState({ ...program, status: 'paused' }, weeks, sessions, [], [], today);
          expect(paused.kind).toBe('rest');
          expect(paused.paused).toBe(true);
          expect(paused.items.map((i) => i.id).sort()).toEqual(expected);
          expect(homeState({ ...program, status: 'complete' }, weeks, sessions, [], [], today)).toEqual({ kind: 'none', items: [] });
          expect(homeState(undefined, weeks, sessions, [], [], today)).toEqual({ kind: 'none', items: [] });
        },
      ),
      { numRuns: 100 },
    );
  });
});
