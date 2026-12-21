import { describe, expect, it } from 'vitest';
import { CSV_HEADER, recordsCsv } from './export';
import type { Session } from './types';
import { streak, weekStart, weeklyStats } from './weekly';

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).toISOString();

const workout = (startedAt: string, extra: Partial<Session> = {}): Session => ({
  id: startedAt,
  type: 'strength',
  title: 'Push Day',
  goal: 'strength',
  unit: 'lb',
  startedAt,
  finishedAt: startedAt,
  durationSec: 3600,
  items: [],
  ...extra,
});

describe('weekStart', () => {
  it('is the Monday of the week', () => {
    expect(weekStart(new Date(2027, 0, 20)).getDate()).toBe(18); // Wed Jan 20 -> Mon Jan 18
    expect(weekStart(new Date(2027, 0, 24)).getDate()).toBe(18); // Sun Jan 24 -> Mon Jan 18
    expect(weekStart(new Date(2027, 0, 25)).getDate()).toBe(25); // Mon
  });
});

describe('weeklyStats', () => {
  const now = new Date(2027, 0, 20, 12); // Wed
  const sessions = [
    workout(at(2027, 1, 18), { weeklyGoal: 3 }),
    workout(at(2027, 1, 19), { weeklyGoal: 3 }),
    workout(at(2027, 1, 11), { weeklyGoal: 2 }),
    workout(at(2027, 1, 13), { weeklyGoal: 2 }),
    workout(at(2027, 1, 14), { finishedAt: undefined }),
  ];
  it('counts finished workouts per Monday-Sunday week', () => {
    const s = weeklyStats(sessions, 3, now, 3);
    expect(s.map((w) => w.start)).toEqual(['2027-01-04', '2027-01-11', '2027-01-18']);
    expect(s.map((w) => w.count)).toEqual([0, 2, 2]);
  });
  it('keeps the goal that was set in past weeks', () => {
    const s = weeklyStats(sessions, 3, now, 3);
    expect(s[1]).toMatchObject({ goal: 2, met: true });
    expect(s[2]).toMatchObject({ goal: 3, met: false });
  });
  it('streak ignores an unfinished current week', () => {
    expect(streak(weeklyStats(sessions, 3, now, 3))).toBe(1);
  });
});

describe('recordsCsv', () => {
  it('writes one dated row per set and per height, with escaping', () => {
    const s = workout(at(2027, 1, 18), {
      items: [
        {
          key: 'bench-press',
          name: 'Bench Press',
          group: 'Chest',
          tracking: 'weighted',
          targetSets: 2,
          activeSec: 300,
          sets: [
            { weight: 120, reps: 8, at: at(2027, 1, 18, 10) },
            { weight: 125, reps: 7, at: at(2027, 1, 18, 11) },
          ],
        },
        { key: 'dips', name: 'Dips, weighted "x"', group: 'Chest', tracking: 'bodyweight', targetSets: 1, activeSec: 0, sets: [] },
      ],
    });
    const csv = recordsCsv([s], [{ id: 'h', date: '2027-01-19', inches: 24.5 }]);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe(CSV_HEADER.join(','));
    expect(lines).toHaveLength(5);
    expect(lines[1]).toContain('2027-01-18,10:00,Strength,Push Day,Strength,Chest,Bench Press,1,120,lb,8,reps');
    expect(lines.some((l) => l.includes('"Dips, weighted ""x"""') && l.endsWith('skipped'))).toBe(true);
    expect(lines[4]).toContain('2027-01-19,,Plyometrics,Vertical jump');
    expect(lines[4]).toContain('24.5,inches');
  });
});
