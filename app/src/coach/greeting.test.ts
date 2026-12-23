import { describe, expect, it } from 'vitest';
import { setupPhrase, warmupPhrase, levelUpPhrase } from './phrases';
import { encouragement, finishGreeting, greeting, startGreeting } from './greeting';

const wk = (count: number, goal = 5) => ({ start: '2027-01-18', count, goal, met: count >= goal });

describe('greeting', () => {
  it('uses the first name and time of day', () => {
    expect(greeting('Dan', new Date(2027, 0, 20, 8))).toBe('Good morning, Dan');
    expect(greeting(undefined, new Date(2027, 0, 20, 19))).toBe('Good evening');
  });
  it('encourages consistency against the weekly goal', () => {
    expect(encouragement(wk(0), 0)).toBe('New week. Every workout counts.');
    expect(encouragement(wk(0), 3)).toMatch(/3-week streak/);
    expect(encouragement(wk(4), 0)).toBe('4 down, 1 to go this week.');
    expect(encouragement(wk(2), 0)).toBe('2 of 5 this week. Keep showing up.');
    expect(encouragement(wk(5), 3)).toBe('Weekly goal met. 3 weeks in a row.');
  });
  it('spoken start and finish lines', () => {
    expect(startGreeting('Dan')).toBe("Let's go, Dan.");
    expect(finishGreeting('Dan', 3, 5)).toBe('Nice work, Dan. 3 of 5 this week. 2 more to hit your goal.');
    expect(finishGreeting(undefined, 5, 5)).toBe('Nice work. 5 of 5 this week. Weekly goal met.');
  });
});

describe('new coach lines', () => {
  it('setup, warm-up and level up', () => {
    expect(setupPhrase('Incline DB Bench Press', 25, 'lb', true)).toBe('Get set up. Incline DB Bench Press. Load 25 pounds for your warm-up set.');
    expect(setupPhrase('Bench Press', null, 'lb', true)).toBe('Get set up. Bench Press. Pick a light weight for your warm-up set.');
    expect(setupPhrase('Bench Press', 125, 'lb', false)).toBe('Get set up. Bench Press. Load 125 pounds.');
    expect(warmupPhrase('Bench Press', 60, 'lb')).toBe("Bench Press. Warm-up set. 60 pounds for 10 easy reps. It doesn't count.");
    expect(levelUpPhrase('Bench Press', 125, 'lb')).toBe('Level up! Bench Press, 125 pounds.');
  });
});
