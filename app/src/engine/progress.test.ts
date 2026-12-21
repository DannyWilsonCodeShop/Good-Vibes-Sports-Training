import { describe, expect, it } from 'vitest';
import { exerciseEntries, exerciseSummaries, heightPoints, inRange, sprintPoints } from './progress';
import type { Session } from './types';

const s = (date: string, sets: [number, number][], extra: Partial<Session> = {}): Session => ({
  id: date,
  type: 'strength',
  title: 'Push Day',
  goal: 'strength',
  unit: 'lb',
  startedAt: date,
  finishedAt: date,
  items: [
    {
      key: 'bench-press',
      name: 'Bench Press',
      group: 'Chest',
      tracking: 'weighted',
      targetSets: 3,
      activeSec: 300,
      sets: sets.map(([weight, reps]) => ({ weight, reps, at: date })),
    },
  ],
  ...extra,
});

const history = [
  s('2027-01-12T10:00:00Z', [[125, 8], [130, 7], [130, 6]]),
  s('2027-01-05T10:00:00Z', [[120, 8], [125, 9], [125, 7]]),
];

describe('exerciseEntries', () => {
  it('returns dated entries oldest first with the working weight', () => {
    const e = exerciseEntries(history, 'bench-press', 'lb');
    expect(e.map((x) => x.date)).toEqual(['2027-01-05T10:00:00Z', '2027-01-12T10:00:00Z']);
    expect(e.map((x) => x.workingWeight)).toEqual([125, 130]);
    expect(e[1].activeSec).toBe(300);
  });
});

describe('exerciseSummaries', () => {
  it('reports latest value and change since the first workout', () => {
    expect(exerciseSummaries(history, 'lb')[0]).toMatchObject({ key: 'bench-press', latest: 130, change: 5 });
  });
});

describe('points', () => {
  it('sorts heights by date', () => {
    expect(heightPoints([{ id: 'b', date: '2027-02-01', inches: 24 }, { id: 'a', date: '2027-01-01', inches: 23 }]).map((p) => p.value)).toEqual([23, 24]);
  });
  it('averages sprint times', () => {
    const hoops: Session = {
      id: 'h',
      type: 'hoops',
      title: 'Basketball Camp',
      startedAt: '2027-01-02T10:00:00Z',
      finishedAt: '2027-01-02T11:00:00Z',
      items: [
        {
          key: 'sprints/seventeens',
          name: '17s',
          group: 'Sprints',
          tracking: 'seconds',
          targetSets: 3,
          activeSec: 0,
          sets: [62, 64, 66].map((reps) => ({ weight: 0, reps, at: 'x' })),
        },
      ],
    };
    expect(sprintPoints([hoops])).toEqual([{ date: '2027-01-02T10:00:00Z', value: 64 }]);
  });
  it('filters by range', () => {
    const now = Date.parse('2027-03-01T00:00:00Z');
    const pts = [{ date: '2026-10-01', value: 1 }, { date: '2027-02-15', value: 2 }];
    expect(inRange(pts, '1M', now)).toHaveLength(1);
    expect(inRange(pts, 'All', now)).toHaveLength(2);
  });
});
