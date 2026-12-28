import { describe, expect, it } from 'vitest';
import type { Session, TrainingType } from './types';
import { weekDays } from './upnext';

// 2025-06-11 is a Wednesday.
const NOW = new Date(2025, 5, 11, 12);

function at(daysAgo: number, hour = 12): Date {
  return new Date(2025, 5, 11 - daysAgo, hour);
}

function sess(type: TrainingType, when: Date, extra: Partial<Session> = {}): Session {
  return {
    id: `${type}-${when.getTime()}`,
    type,
    title: type,
    startedAt: when.toISOString(),
    finishedAt: new Date(when.getTime() + 3600000).toISOString(),
    items: [],
    ...extra,
  };
}

describe('weekDays', () => {
  it('is all false with no sessions', () => {
    expect(weekDays([], NOW)).toEqual([false, false, false, false, false, false, false]);
  });

  it('flags days with finished sessions, Monday first', () => {
    const s = [sess('run', at(2)), sess('jump', at(0, 8)), sess('strength', at(1), { finishedAt: undefined })];
    expect(weekDays(s, NOW)).toEqual([false, true, false, false, false, false, false].map((_, i) => i === 0 || i === 2));
  });

  it('puts Sunday last and next Monday in the next week', () => {
    const sunday = new Date(2025, 5, 15, 12);
    const nextMonday = new Date(2025, 5, 16, 12);
    const lastSunday = new Date(2025, 5, 8, 12);
    const s = [sess('run', sunday), sess('run', nextMonday), sess('run', lastSunday)];
    expect(weekDays(s, NOW)).toEqual([false, false, false, false, false, false, true]);
    expect(weekDays(s, nextMonday)).toEqual([true, false, false, false, false, false, false]);
    expect(weekDays(s, sunday)[6]).toBe(true);
  });
});
