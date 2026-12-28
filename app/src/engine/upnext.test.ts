import { describe, expect, it } from 'vitest';
import type { Session, TrainingType } from './types';
import { upNext, weekDays } from './upnext';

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

describe('upNext', () => {
  it('defaults to strength with no sessions', () => {
    expect(upNext([], NOW)).toBe('strength');
  });

  it('picks the type with the most sessions', () => {
    const s = [sess('jump', at(1)), sess('run', at(2)), sess('run', at(3)), sess('strength', at(4))];
    expect(upNext(s, NOW)).toBe('run');
  });

  it('breaks ties by the most recent session', () => {
    const s = [sess('jump', at(5)), sess('hoops', at(1)), sess('jump', at(6)), sess('hoops', at(7))];
    expect(upNext(s, NOW)).toBe('hoops');
  });

  it('ignores sessions older than 28 days but includes day 27', () => {
    expect(upNext([sess('run', at(28)), sess('run', at(29)), sess('jump', at(27))], NOW)).toBe('jump');
  });

  it('ignores future sessions', () => {
    const s = [sess('run', new Date(2025, 5, 12, 12)), sess('run', new Date(2025, 5, 13, 12)), sess('jump', at(1))];
    expect(upNext(s, NOW)).toBe('jump');
  });

  it('ignores unfinished sessions', () => {
    const s = [sess('run', at(1), { finishedAt: undefined }), sess('run', at(2), { finishedAt: undefined }), sess('jump', at(3))];
    expect(upNext(s, NOW)).toBe('jump');
  });

  it('suggests calisthenics when it is the most done type', () => {
    const s = [sess('calisthenics', at(1)), sess('calisthenics', at(2)), sess('run', at(3))];
    expect(upNext(s, NOW)).toBe('calisthenics');
  });
  it('counts open play as hoops', () => {
    const s = [sess('run', at(1)), sess('strength', at(2), { mode: 'openplay' }), sess('strength', at(3), { mode: 'openplay' })];
    expect(upNext(s, NOW)).toBe('hoops');
  });
});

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
