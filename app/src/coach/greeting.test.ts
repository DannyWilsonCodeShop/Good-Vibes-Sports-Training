import { describe, expect, it } from 'vitest';
import { encouragement, greeting } from './greeting';

const week = (count: number, goal = 5) => ({ start: '2027-01-18', count, goal, met: count >= goal });

describe('display greetings', () => {
  it('uses the first name and time of day', () => {
    expect(greeting('Dan', new Date(2027, 0, 20, 8))).toBe('Good morning, Dan');
    expect(greeting(undefined, new Date(2027, 0, 20, 19))).toBe('Good evening');
  });

  it('encourages consistency against the weekly goal', () => {
    expect(encouragement(week(0), 0)).toBe('New week. Every workout counts.');
    expect(encouragement(week(0), 3)).toMatch(/3-week streak/);
    expect(encouragement(week(4), 0)).toBe('4 down, 1 to go this week.');
    expect(encouragement(week(2), 0)).toBe('2 of 5 this week. Keep showing up.');
    expect(encouragement(week(5), 3)).toBe('Weekly goal met. 3 weeks in a row.');
  });
});
