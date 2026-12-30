import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { Session, TrainingType } from './types';
import { dayIndex, weekFor } from './coach/adapt';
import { displayWeeks } from './coach/myProgram';
import { addDays, buildProgram } from './coach/program';
import { hasBanned } from './coach/shared';
import { defaultProfile, type CoachProfile, type Program, type Weekday } from './coach/types';
import { parseTime, weekdayOf, workoutReminders, REMINDER_DAYS, type WorkoutReminderSettings } from './workoutReminders';

// Built from parts so this file does not contain the words it looks for.
const BRAND_BANNED: RegExp[] = [
  new RegExp('\\b' + 'ar' + 'my' + '\\b', 'i'),
  new RegExp('fm ' + '7-22', 'i'),
  new RegExp('field ' + 'manual', 'i'),
  new RegExp('da ' + 'form', 'i'),
  new RegExp('\\b' + 'ap' + 'ft' + '\\b', 'i'),
  new RegExp('mili' + 'tary', 'i'),
  new RegExp('sol' + 'dier', 'i'),
  new RegExp('ym' + 'ca', 'i'),
  new RegExp('air ' + 'alert', 'i'),
];

const LEVELS = ['new', 'some', 'experienced'] as const;
const GOALS = ['strength', 'muscle', 'run', 'sport', 'general', 'mobility', 'habit'] as const;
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
    canRun20: fc.boolean(),
    yogaDay: fc.boolean(),
    adjust: fc.boolean(),
  })
  .map((r) => ({ ...defaultProfile(r.perWeek), ...r }) as CoachProfile);

const arbTime = fc
  .tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }))
  .map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
const arbSettings: fc.Arbitrary<WorkoutReminderSettings> = fc.record({
  on: fc.boolean(),
  time: arbTime,
  perDay: fc.dictionary(fc.constantFrom('0', '1', '2', '3', '4', '5', '6'), arbTime).map((d) => d as unknown as Partial<Record<Weekday, string>>),
});
const TYPES: TrainingType[] = ['strength', 'jump', 'hoops', 'run'];
const arbSession = fc.record({
  type: fc.constantFrom(...TYPES),
  offset: fc.integer({ min: -3, max: 30 }),
  hour: fc.integer({ min: 0, max: 23 }),
  finished: fc.boolean(),
});

const START = '2025-06-02'; // a Monday
const arbCase = fc.record({
  profile: arbProfile,
  len: fc.constantFrom(12 as const, 26 as const),
  status: fc.constantFrom('active' as const, 'active' as const, 'paused' as const, 'complete' as const),
  hasProgram: fc.boolean(),
  settings: fc.option(arbSettings, { nil: undefined }),
  sess: fc.array(arbSession, { maxLength: 12 }),
  nowDay: fc.integer({ min: -3, max: 30 }),
  nowMin: fc.integer({ min: 0, max: 1439 }),
});

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('workoutReminders property', () => {
  // Feature: ai-training-guide, Property 14
  // **Validates: Requirements 23.3, 23.4, 23.5, 23.6**
  it('Property 14: workout reminders match the plan', () => {
    fc.assert(
      fc.property(arbCase, (c) => {
        const built = buildProgram(c.profile, [], START, c.len, 'week1', 'p');
        const program: Program | undefined = c.hasProgram ? { ...built.program, status: c.status } : undefined;
        const [y, m, d] = addDays(START, c.nowDay).split('-').map(Number);
        const now = new Date(y, m - 1, d, Math.floor(c.nowMin / 60), c.nowMin % 60);
        const sessions: Session[] = c.sess.map((s, i) => {
          const at = new Date(y, m - 1, d + s.offset - c.nowDay, s.hour, 5);
          return {
            id: `s${i}`,
            type: s.type,
            title: s.type,
            startedAt: at.toISOString(),
            finishedAt: s.finished ? new Date(at.getTime() + 1800000).toISOString() : undefined,
            items: [],
          } as Session;
        });
        const out = workoutReminders({ program, weeks: built.weeks, sessions, profileDays: c.profile.days, settings: c.settings, now });

        const active = !program || program.status === 'active';
        if (!c.settings || !c.settings.on || !active) {
          expect(out).toEqual([]);
          return;
        }
        // At most one per day, inside the next 14 days, after now, at that day's time.
        const today = ymd(now);
        const dates = out.map((r) => r.date);
        expect(new Set(dates).size).toBe(dates.length);
        const window = Array.from({ length: REMINDER_DAYS }, (_, i) => addDays(today, i));
        const base = parseTime(c.settings.time)!;
        const timeFor = (date: string) => parseTime(c.settings!.perDay?.[weekdayOf(date)]) ?? base;
        for (const r of out) {
          expect(window).toContain(r.date);
          expect(r.dayKey).toBe(r.date);
          const t = timeFor(r.date);
          expect([r.hour, r.minute]).toEqual([t.hour, t.minute]);
          const [ry, rm, rd] = r.date.split('-').map(Number);
          expect(new Date(ry, rm - 1, rd, r.hour, r.minute).getTime()).toBeGreaterThan(now.getTime());
          const text = r.title + ' ' + r.body;
          expect(hasBanned(text)).toBe(false);
          for (const re of BRAND_BANNED) expect(re.test(text)).toBe(false);
        }
        // Exactly the days with an undone planned workout or test (or the chosen days without a Program).
        const shown = program ? displayWeeks(built.weeks.filter((w) => w.programId === program.id), sessions, [], []) : [];
        const expected = window.filter((date) => {
          const t = timeFor(date);
          const [ey, em, ed] = date.split('-').map(Number);
          if (new Date(ey, em - 1, ed, t.hour, t.minute).getTime() <= now.getTime()) return false;
          if (!program) return c.profile.days.includes(weekdayOf(date));
          const week = weekFor(shown, date);
          if (!week) return false;
          const idx = dayIndex(week.weekStart, date);
          return week.items.some(
            (it) =>
              !it.done &&
              ((it.kind === 'workout' && it.day === idx) || (it.kind === 'test' && (it.day === idx || (date === today && it.day < idx)))),
          );
        });
        expect(dates).toEqual(expected);
      }),
      { numRuns: 200 },
    );
  });
});
